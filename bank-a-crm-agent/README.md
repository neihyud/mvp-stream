# Bank A CRM AI Agent - 48h Hackathon Skeleton

Dự án này là bộ khung (Skeleton) hoàn chỉnh cho ứng dụng **AI CRM Agent** của Bank A, được thiết kế và tối ưu cho tốc độ phát triển và triển khai nhanh trong 48 giờ.

## 🏗️ Kiến Trúc Hệ Thống (Architecture)

```
                       ┌──────────────────────┐
                       │     Web Browser      │
                       │   (Next.js App)      │
                       └──────────┬───────────┘
                                  │ (SSE Stream)
                                  ▼
                       ┌──────────────────────┐
                       │    Node.js Proxy     │ (Ghi Audit Log vào Postgres)
                       │   (Express Gateway)  │
                       └──────────┬───────────┘
                                  │ (SSE Stream)
                                  ▼
                       ┌──────────────────────┐
                       │   Python AI Worker   │ (Kết nối CRM API & LLM)
                       │      (FastAPI)       │
                       └──────────────────────┘
```

- **Frontend (Next.js - Port 3000)**: Giao diện làm việc (Workspace) của Relationship Manager (RM). Hiển thị chat thời gian thực, danh sách cơ hội bán chéo, bản thảo email và giám sát Audit Log.
- **Node.js Gateway (Express - Port 8000)**: Đóng vai trò là Proxy bảo mật, tiếp nhận các cuộc gọi chat, tự động sinh `audit_id`, kết nối và chuyển tiếp dòng dữ liệu (stream) từ Python BE về FE, đồng thời lưu trữ log giao dịch vào Database.
- **Python AI Worker (FastAPI - Port 8001)**: Xử lý logic nghiệp vụ AI, gọi các mô hình ngôn ngữ lớn (LLM) và stream kết quả trả về từng từ (word-by-word) dạng SSE.
- **Database (PostgreSQL - Port 5432)**: Lưu trữ các log giao dịch (Audit Logs) để đối soát, tuân thủ chuẩn an toàn thông tin ISO 27001 của Bank A.

---

## 🚀 Hướng Dẫn Khởi Chạy Nhanh (Quick Start)

Yêu cầu máy cài sẵn **Docker** và **Docker Compose**.

Tại thư mục gốc của dự án (`bank-a-crm-agent`), chạy lệnh sau để khởi động toàn bộ stack:

```bash
docker compose up --build
```

Sau khi chạy xong, các dịch vụ sẽ khả dụng tại:
- **Frontend Workspace**: `http://localhost:3000`
- **Node.js Gateway API**: `http://localhost:8000` (API xem audit logs: `/api/v1/audit-logs`)
- **Python AI Worker API**: `http://localhost:8001` (Endpoint stream: `/api/v1/chat/stream`)
- **PostgreSQL Database**: `localhost:5432` (User: `banka`, Password: `bankasecret`, DB: `crm_agent`)

---

## 🔒 Cơ Chế Bảo Mật & Audit Log (Bank A Compliance)

1. **Proxy Logging**: Tất cả các yêu cầu chat từ FE đều phải đi qua Node.js Gateway.
2. **Audit Tracing**: Mỗi cuộc hội thoại được cấp một mã `audit_id` duy nhất có định dạng `aud_xxxx`. Mã này được truyền qua toàn bộ vòng đời của request và được lưu trữ trong PostgreSQL cùng với:
   - Số token tiêu thụ (`tokens_used`).
   - Thời gian phản hồi (`latency_ms`).
   - Tên mô hình LLM (`model`).
   - Nội dung câu hỏi (`prompt`).
3. **Mã hóa (Mở rộng cho Dev)**: Để tuân thủ ISO 27001, các trường chứa thông tin nhạy cảm của khách hàng cần được mã hóa đối xứng (AES-256) trước khi ghi xuống database.

---

## 💡 Đề xuất phát triển tiếp theo (Next Steps for Hackathon)
- **Tích hợp LLM thực tế**: Trong `backend-python/main.py`, hãy thay thế hàm `mock_llm_stream` bằng thư viện `langchain` hoặc `google-generativeai` để kết nối trực tiếp với LLM API thực (Gemini, Claude, GPT).
- **Kết nối CRM Sandbox**: Thêm các file client để gọi tới CRM Sandbox API của Bank A tại `backend-python` để nạp dữ liệu khách hàng vào Prompt Context.
