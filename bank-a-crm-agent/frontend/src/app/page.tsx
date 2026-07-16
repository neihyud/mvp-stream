"use client";

import { useState, useEffect, useRef } from 'react';

interface AuditLog {
  id: number;
  audit_id: string;
  user_id: string;
  prompt: string;
  response_preview: string;
  model: string;
  tokens_used: number;
  latency_ms: number;
  created_at: string;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
  auditId?: string;
  tokens?: number;
  latency?: number;
  isStreaming?: boolean;
}

interface Opportunity {
  customer: string;
  product: string;
  reason: string;
  probability: string;
}

interface EmailDraft {
  to: string;
  subject: string;
  body: string;
}

export default function Home() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: "Xin chào Relationship Manager (RM). Tôi là AI CRM Agent của Bank A. Bạn cần hỗ trợ tác vụ gì hôm nay?" }
  ]);
  const [inputValue, setInputValue] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [opportunities, setOpportunities] = useState<Opportunity[]>([
    { customer: "Nguyễn Văn An", product: "Bảo hiểm liên kết tín dụng", reason: "Có khoản vay mua nhà 2 tỷ, tỷ lệ chuyển đổi cao", probability: "40%" },
    { customer: "Lê Thị Bình", product: "Gói tiết kiệm kỳ hạn ngắn", reason: "Tiết kiệm 500tr sắp đáo hạn tuần này", probability: "65%" },
    { customer: "Trần Minh Cường", product: "Thẻ tín dụng Signature", reason: "Số dư tài khoản thanh toán trung bình cao", probability: "55%" }
  ]);
  const [emailDrafts, setEmailDrafts] = useState<EmailDraft[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const fetchAuditLogs = async () => {
    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      const res = await fetch(`${apiUrl}/api/v1/audit-logs`);
      if (res.ok) {
        const data = await res.json();
        setAuditLogs(data);
      }
    } catch (err) {
      console.error("Failed to fetch audit logs", err);
    }
  };

  useEffect(() => {
    fetchAuditLogs();
    const interval = setInterval(fetchAuditLogs, 5000); // Tự động làm mới log mỗi 5s
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSendMessage = async (text: string) => {
    if (!text.trim() || isStreaming) return;

    const userMessage = text.trim();
    setInputValue("");
    setIsStreaming(true);

    // 1. Thêm message của user
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);

    // 2. Chuẩn bị message trống cho assistant để cập nhật stream
    setMessages(prev => [...prev, { role: 'assistant', content: "", isStreaming: true }]);

    try {
      const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
      
      // Khởi tạo kết nối POST qua API Gateway (Node.js) để nhận stream SSE
      const response = await fetch(`${apiUrl}/api/v1/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: userMessage, user_id: 'RM_009' })
      });

      if (!response.ok) {
        throw new Error("Không thể kết nối đến máy chủ");
      }

      const reader = response.body?.getReader();
      const decoder = new TextDecoder();
      let assistantReply = "";
      let currentAuditId = "";

      if (!reader) throw new Error("Không tìm thấy Readable Stream");

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        const chunkText = decoder.decode(value);
        const lines = chunkText.split('\n\n');

        for (const line of lines) {
          if (line.trim().startsWith('data:')) {
            const rawJson = line.replace(/^data:\s*/, '').trim();
            try {
              const data = JSON.parse(rawJson);

              if (data.type === 'start') {
                currentAuditId = data.audit_id;
                setMessages(prev => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  if (last && last.role === 'assistant') {
                    last.auditId = currentAuditId;
                  }
                  return updated;
                });
              } else if (data.type === 'chunk') {
                assistantReply += data.content;
                setMessages(prev => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  if (last && last.role === 'assistant') {
                    last.content = assistantReply;
                  }
                  return updated;
                });
              } else if (data.type === 'done') {
                setMessages(prev => {
                  const updated = [...prev];
                  const last = updated[updated.length - 1];
                  if (last && last.role === 'assistant') {
                    last.tokens = data.metadata?.tokens_used;
                  }
                  return updated;
                });
              } else if (data.type === 'end') {
                // Đóng stream
              }
            } catch (err) {
              // Bỏ qua lỗi parse JSON dòng lẻ
            }
          }
        }
      }

      // 3. Nghiệp vụ giả lập: Nếu nhắc khách hàng có sổ tiết kiệm đến hạn
      if (userMessage.toLowerCase().includes("tiết kiệm đến hạn")) {
        setEmailDrafts([
          { to: "lethibinh@example.com", subject: "[Bank A] Nhắc nhở đáo hạn sổ tiết kiệm & Gợi ý ưu đãi đặc quyền", body: "Kính gửi Chị Bình,\n\nKhoản tiết kiệm 500,000,000 VND của Chị tại Bank A sẽ đáo hạn vào ngày 20/07/2026. Chúng tôi trân trọng gợi ý phương án tái tục với lãi suất ưu đãi đặc quyền tăng thêm 0.5%/năm dành riêng cho khách hàng VIP.\n\nTrân trọng,\nRelationship Manager" },
          { to: "nguyenvanan@example.com", subject: "[Bank A] Thông báo đáo hạn tiết kiệm", body: "Kính gửi Anh An,\n\nKhoản tiết kiệm của Anh An sắp đến hạn đáo hạn trong tuần này. Trân trọng kính mời anh ghé chi nhánh gần nhất hoặc phản hồi email này để được hướng dẫn tối ưu dòng tiền.\n\nTrân trọng,\nRM Bank A" }
        ]);
      }

      // Xóa flag streaming
      setMessages(prev => {
        const updated = [...prev];
        const last = updated[updated.length - 1];
        if (last && last.role === 'assistant') {
          last.isStreaming = false;
        }
        return updated;
      });
      setIsStreaming(false);
      fetchAuditLogs(); // Cập nhật danh sách audit log ngay lập tức

    } catch (err: any) {
      console.error(err);
      setMessages(prev => {
        const updated = [...prev];
        const last = updated[updated.length - 1];
        if (last && last.role === 'assistant') {
          last.content = `[Lỗi hệ thống]: ${err.message}`;
          last.isStreaming = false;
        }
        return updated;
      });
      setIsStreaming(false);
    }
  };

  return (
    <main className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Navbar Premium */}
      <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md sticky top-0 z-50 px-6 py-4 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-emerald-500 to-cyan-500 flex items-center justify-center font-bold text-white shadow-lg shadow-emerald-500/20">
            A
          </div>
          <div>
            <h1 className="text-lg font-semibold tracking-wide bg-gradient-to-r from-emerald-400 to-cyan-400 bg-clip-text text-transparent">
              Bank A CRM AI Agent
            </h1>
            <p className="text-xs text-slate-400">Relationship Manager Workspace</p>
          </div>
        </div>
        <div className="flex items-center space-x-4">
          <span className="flex h-3 w-3 relative">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
          </span>
          <span className="text-sm font-medium text-slate-300 bg-slate-800/80 px-3 py-1 rounded-full border border-slate-700">
            Mã RM: RM_009
          </span>
        </div>
      </header>

      {/* Main Container */}
      <div className="flex-1 flex overflow-hidden">
        {/* Left Section: Chat workspace */}
        <section className="flex-1 flex flex-col border-r border-slate-800 bg-slate-900/20">
          {/* Chat Messages */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {messages.map((msg, index) => (
              <div key={index} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-2xl rounded-2xl p-4 shadow-md ${
                  msg.role === 'user'
                    ? 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white rounded-br-none'
                    : 'bg-slate-900 border border-slate-800 rounded-bl-none text-slate-100'
                }`}>
                  <p className="whitespace-pre-line leading-relaxed text-sm">{msg.content}</p>
                  
                  {/* Streaming Indicator */}
                  {msg.isStreaming && (
                    <span className="inline-flex space-x-1 items-center ml-1">
                      <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                      <span className="w-1.5 h-1.5 bg-emerald-400 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
                    </span>
                  )}

                  {/* Message Audit Info */}
                  {msg.role === 'assistant' && msg.auditId && (
                    <div className="mt-3 pt-2 border-t border-slate-800/60 flex flex-wrap items-center gap-x-4 gap-y-1 text-[10px] text-slate-400">
                      <span>Audit ID: <span className="text-cyan-400 font-mono">{msg.auditId}</span></span>
                      {msg.tokens && (
                        <span>Tokens: <span className="text-emerald-400">{msg.tokens}</span></span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Tasks / Shortcuts */}
          <div className="px-6 py-3 bg-slate-900/50 border-t border-slate-800 flex items-center space-x-3 overflow-x-auto">
            <span className="text-xs text-slate-400 font-medium whitespace-nowrap">Đề xuất tác vụ:</span>
            <button
              onClick={() => handleSendMessage("Nhắc tôi những khách hàng có tiết kiệm đến hạn trong tuần này.")}
              disabled={isStreaming}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-slate-200 transition whitespace-nowrap"
            >
              📅 Đáo hạn tiết kiệm tuần này
            </button>
            <button
              onClick={() => handleSendMessage("Khách hàng Nguyễn Văn An có cơ hội mua bảo hiểm nào phù hợp không?")}
              disabled={isStreaming}
              className="text-xs px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-slate-600 text-slate-200 transition whitespace-nowrap"
            >
              🛡️ Khảo sát bảo hiểm anh An
            </button>
          </div>

          {/* Input Box */}
          <div className="p-6 bg-slate-900/80 border-t border-slate-800">
            <div className="relative flex items-center">
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage(inputValue)}
                disabled={isStreaming}
                placeholder={isStreaming ? "AI đang trả lời..." : "Hỏi về danh sách khách hàng, soạn email đáo hạn, cơ hội bán chéo..."}
                className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-emerald-500 rounded-xl px-5 py-4 text-sm text-slate-100 placeholder-slate-500 outline-none transition pr-16"
              />
              <button
                onClick={() => handleSendMessage(inputValue)}
                disabled={isStreaming || !inputValue.trim()}
                className="absolute right-3 px-4 py-2 bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-emerald-500/10 transition disabled:opacity-50"
              >
                Gửi
              </button>
            </div>
          </div>
        </section>

        {/* Right Section: CRM Context & Live Audit Log */}
        <aside className="w-[450px] flex flex-col border-l border-slate-800 bg-slate-950/60 p-6 overflow-y-auto space-y-6">
          {/* Opportunities / Cross-selling */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center space-x-2">
              <span className="text-emerald-400">💡</span>
              <h3 className="text-sm font-semibold tracking-wide text-slate-200 uppercase">Cơ hội Bán chéo (CRM API)</h3>
            </div>
            <div className="space-y-3">
              {opportunities.map((opp, idx) => (
                <div key={idx} className="bg-slate-950/80 border border-slate-800/80 rounded-lg p-3 space-y-1">
                  <div className="flex justify-between items-center">
                    <span className="text-xs font-bold text-emerald-400">{opp.customer}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-300 font-semibold border border-emerald-500/20">{opp.probability}</span>
                  </div>
                  <p className="text-xs font-medium text-slate-300">{opp.product}</p>
                  <p className="text-[10px] text-slate-500">{opp.reason}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Email Draft Workspace */}
          {emailDrafts.length > 0 && (
            <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 space-y-4">
              <div className="flex items-center space-x-2">
                <span className="text-cyan-400">✉️</span>
                <h3 className="text-sm font-semibold tracking-wide text-slate-200 uppercase">Bản thảo Email nhắc hạn</h3>
              </div>
              <div className="space-y-3 max-h-64 overflow-y-auto">
                {emailDrafts.map((draft, idx) => (
                  <div key={idx} className="bg-slate-950 border border-slate-800 rounded-lg p-3 space-y-2">
                    <div className="text-[10px] text-slate-400 space-y-0.5">
                      <div>Gửi: <span className="text-slate-200 font-mono">{draft.to}</span></div>
                      <div>Tiêu đề: <span className="text-slate-200 font-medium">{draft.subject}</span></div>
                    </div>
                    <pre className="text-[10px] text-slate-300 whitespace-pre-wrap font-sans bg-slate-900 p-2 rounded border border-slate-800/60 max-h-32 overflow-y-auto">
                      {draft.body}
                    </pre>
                    <button
                      onClick={() => alert(`Đã gửi email tới ${draft.to}`)}
                      className="w-full py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded text-[10px] font-semibold transition"
                    >
                      Gửi Email ngay
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Real-time Audit logs */}
          <div className="bg-slate-900/60 border border-slate-800 rounded-xl p-5 flex-1 flex flex-col min-h-[300px]">
            <div className="flex items-center justify-between pb-3 border-b border-slate-850">
              <div className="flex items-center space-x-2">
                <span className="text-cyan-400">📊</span>
                <h3 className="text-sm font-semibold tracking-wide text-slate-200 uppercase">Live Audit Logs (PostgreSQL DB)</h3>
              </div>
              <button
                onClick={fetchAuditLogs}
                className="text-[10px] px-2.5 py-1 bg-slate-850 hover:bg-slate-800 rounded border border-slate-700 text-slate-300 transition"
              >
                Làm mới
              </button>
            </div>
            
            <div className="flex-1 overflow-y-auto mt-3 space-y-2.5 pr-1 max-h-[350px]">
              {auditLogs.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">Chưa có giao dịch LLM nào được log.</p>
              ) : (
                auditLogs.map((log) => (
                  <div key={log.id} className="bg-slate-950 border border-slate-850/80 rounded-lg p-3 text-[10px] space-y-1.5">
                    <div className="flex justify-between items-center">
                      <span className="text-cyan-400 font-mono font-semibold">{log.audit_id}</span>
                      <span className="text-slate-500">{new Date(log.created_at).toLocaleTimeString()}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-slate-400">
                      <div>RM ID: <span className="text-slate-200 font-mono">{log.user_id}</span></div>
                      <div>Model: <span className="text-slate-200">{log.model || 'N/A'}</span></div>
                      <div>Tokens: <span className="text-emerald-400 font-semibold">{log.tokens_used}</span></div>
                      <div>Trễ (Latency): <span className="text-amber-400 font-semibold">{log.latency_ms}ms</span></div>
                    </div>
                    <div className="text-[9px] text-slate-500 border-t border-slate-900 pt-1.5 mt-1 overflow-hidden text-ellipsis whitespace-nowrap">
                      Prompt: <span className="text-slate-400 font-mono">"{log.prompt}"</span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </aside>
      </div>
    </main>
  );
}
