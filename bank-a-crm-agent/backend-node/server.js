const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const port = process.env.PORT || 8000;

app.use(cors());
app.use(express.json());

// 1. Cấu hình kết nối PostgreSQL
const pool = new Pool({
  connectionString: process.env.DATABASE_URL || 'postgresql://banka:bankasecret@db:5432/crm_agent'
});

// Khởi tạo DB Schema (Audit Log Table)
const initDb = async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        audit_id VARCHAR(50) UNIQUE NOT NULL,
        user_id VARCHAR(50) NOT NULL,
        prompt TEXT NOT NULL,
        response_preview TEXT,
        model VARCHAR(50),
        tokens_used INT DEFAULT 0,
        latency_ms INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);
    console.log("PostgreSQL Table 'audit_logs' initialized successfully.");
  } catch (err) {
    console.error("Failed to initialize PostgreSQL table:", err);
  }
};
initDb();

// 2. HTTP Endpoint cho SSE Chat (Proxy/Gateway)
app.post('/api/v1/chat', async (req, res) => {
  const { message, user_id } = req.body;
  const audit_id = `aud_${crypto.randomUUID()}`;
  const start_time = Date.now();

  if (!message || !user_id) {
    return res.status(400).json({ error: "Missing 'message' or 'user_id'" });
  }

  // Thiết lập Headers cho luồng Server-Sent Events (SSE)
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  console.log(`[Proxy] Starting SSE stream. audit_id: ${audit_id}, user_id: ${user_id}`);

  let fullResponse = "";
  let tokensUsed = 0;
  let modelName = "unknown";

  try {
    // 3. Gọi dịch vụ Python AI Worker qua HTTP Stream
    const pythonUrl = process.env.PYTHON_WORKER_URL || 'http://backend-python:8001/api/v1/chat/stream';
    const response = await fetch(pythonUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, user_id, audit_id })
    });

    if (!response.body) {
      throw new Error("No response body from Python AI Worker");
    }

    const decoder = new TextDecoder();
    let buffer = "";

    for await (const chunk of response.body) {
      // Giải mã chunk nhị phân thành text
      const textChunk = decoder.decode(chunk, { stream: true });
      buffer += textChunk;

      // Xử lý gói tin SSE (chia theo dòng trống \n\n)
      const parts = buffer.split('\n\n');
      buffer = parts.pop(); // Giữ lại phần chưa hoàn thành ở cuối buffer

      for (const part of parts) {
        if (part.trim().startsWith('data:')) {
          // Gửi trực tiếp chunk này về cho Frontend
          res.write(`${part}\n\n`);

          // Phân tích dữ liệu JSON SSE để trích xuất metadata lưu audit log
          try {
            const rawData = part.replace(/^data:\s*/, '').trim();
            const parsed = JSON.parse(rawData);

            if (parsed.type === 'chunk') {
              fullResponse += parsed.content;
            } else if (parsed.type === 'done') {
              tokensUsed = parsed.metadata?.tokens_used || 0;
              modelName = parsed.metadata?.model || 'unknown';
            }
          } catch (e) {
            // Bỏ qua lỗi parse JSON cho các dòng không phải JSON chuẩn
          }
        }
      }
    }

    // Kết thúc stream gửi về FE
    res.write(`data: ${JSON.stringify({ type: 'end', audit_id })}\n\n`);
    res.end();

    // 4. Lưu Audit Log vào PostgreSQL khi stream kết thúc thành công
    const latency_ms = Date.now() - start_time;
    await pool.query(
      `INSERT INTO audit_logs (audit_id, user_id, prompt, response_preview, model, tokens_used, latency_ms)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [audit_id, user_id, message, fullResponse.substring(0, 200) + '...', modelName, tokensUsed, latency_ms]
    );
    console.log(`[AuditLog] Logged transaction: ${audit_id} (Latency: ${latency_ms}ms, Tokens: ${tokensUsed})`);

  } catch (error) {
    console.error(`[Error] Proxy Stream failed:`, error);
    res.write(`data: ${JSON.stringify({ type: 'error', message: error.message })}\n\n`);
    res.end();
  }
});

// Endpoint phụ: Xem lịch sử Audit Log ngay trên UI Demo
app.get('/api/v1/audit-logs', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 50');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: "ok", service: "node-gateway" });
});

app.listen(port, () => {
  console.log(`Node.js Gateway is running on port ${port}`);
});
