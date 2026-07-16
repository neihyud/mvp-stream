from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

app = FastAPI(title="Bank A CRM Agent API")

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

@app.get("/health")
def health_check():
    return {"status": "ok", "service": "CRM Agent Backend"}

@app.post("/api/v1/chat")
async def chat_endpoint(request: ChatRequest):
    # Dummy logic for skeleton
    return {
        "reply": f"Received: {request.message}. I am ready to fetch CRM data.",
        "audit_id": "aud_123456"
    }
