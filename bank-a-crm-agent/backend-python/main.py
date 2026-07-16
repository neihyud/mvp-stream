import asyncio
import json
from fastapi import FastAPI
from fastapi.responses import StreamingResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Bank A CRM AI Worker")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class ChatRequest(BaseModel):
    message: str
    user_id: str
    audit_id: str

async def mock_llm_stream(prompt: str, audit_id: str):
    """Giả lập stream từng token từ LLM dưới dạng JSON SSE"""
    words = f"Chào RM! Đây là phản hồi giả lập cho câu hỏi: '{prompt}'. Hệ thống đang phân tích hồ sơ tín dụng khách hàng của Bank A...".split()
    
    # 1. Gửi event bắt đầu
    yield f"data: {json.dumps({'type': 'start', 'audit_id': audit_id})}\n\n"
    await asyncio.sleep(0.1)

    # 2. Stream từng từ (chunk)
    for word in words:
        yield f"data: {json.dumps({'type': 'chunk', 'content': word + ' '})}\n\n"
        await asyncio.sleep(0.1)  # Giả lập delay sinh chữ của LLM

    # 3. Gửi event hoàn thành kèm thông số Tokens (để làm Audit Log)
    yield f"data: {json.dumps({'type': 'done', 'metadata': {'tokens_used': len(words) * 2, 'model': 'gemini-1.5-flash'}})}\n\n"

@app.post("/api/v1/chat/stream")
def chat_stream(request: ChatRequest):
    return StreamingResponse(
        mock_llm_stream(request.message, request.audit_id),
        media_type="text/event-stream"
    )

@app.get("/health")
def health():
    return {"status": "ok", "service": "python-ai-worker"}
