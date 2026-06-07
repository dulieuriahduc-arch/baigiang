# AI Slide Generator (cơ bản)

Module này giúp tạo nhanh **slide nội dung** và nhiều **loại câu hỏi** từ văn bản bạn dán vào trong Visual Editor.

## Cách dùng

1. Mở Visual Editor: `http://localhost:3000/visual-editor.html`
2. Bấm nút **🤖 AI** trên thanh header.
3. Dán nội dung vào ô.
4. Chọn số câu hỏi cần tạo.
5. Chọn loại câu hỏi muốn AI sinh.
6. Bấm **Tạo & chèn slide**.

Các slide mới sẽ được chèn **ngay sau slide đang chọn** (nếu có), hoặc chèn vào cuối nếu chưa chọn slide.

## Định dạng nhập (khuyên dùng)

### A) Chỉ nội dung (tạo 1 slide nội dung)
Dán nội dung tự do. Module sẽ tạo 1 slide `content` (layout `textOnly`).

### B) Tạo câu hỏi theo mẫu Q/A (chính xác)
Dùng các khối bắt đầu bằng `Q:` và các đáp án `A.` `B.` `C.` `D.`.

Ví dụ:

```
# Bài: An toàn thông tin

Q: Mật khẩu mạnh nên có đặc điểm nào?
A. Chỉ gồm số
B. Có chữ hoa, chữ thường, số và ký tự đặc biệt
C. Trùng với tên đăng nhập
D. Dễ đoán
Đáp án: B

Q: Không nên làm gì khi nhận email lạ?
A. Bấm vào link ngay
B. Kiểm tra người gửi
C. Báo cho giáo viên
D. Xóa email
Đáp án: A
```

### C) Tạo câu hỏi tự động từ gạch đầu dòng (cơ bản)
Nếu bạn không viết `Q:` rõ ràng, module sẽ lấy các dòng bắt đầu bằng `-` hoặc `•` làm "mệnh đề".
Sau đó nó tạo câu hỏi dạng **"Chọn phát biểu đúng"** với 4 lựa chọn lấy từ chính các gạch đầu dòng.

Ví dụ:

```
# Bài: Máy tính
- CPU là bộ xử lý trung tâm.
- RAM là bộ nhớ tạm.
- Ổ cứng dùng để lưu trữ dữ liệu.
- Thiết bị nhập gồm bàn phím, chuột.
```

## Bật “AI thật” (OpenAI hoặc Ollama)

Module đã hỗ trợ gọi AI phía server qua API:
- `GET /api/ai/status`
- `POST /api/ai/generate-slides`

Nếu server **chưa cấu hình AI**, client sẽ **tự động fallback** về chế độ cơ bản (không lỗi).

### 1) Dùng OpenAI

Trên Windows PowerShell (cùng phiên terminal chạy server):

```powershell
$env:OPENAI_API_KEY = "YOUR_KEY"
$env:OPENAI_MODEL = "gpt-4o-mini"   # tuỳ chọn
# $env:OPENAI_BASE_URL = "https://api.openai.com/v1"  # tuỳ chọn
npm start
```

### 2) Dùng Ollama (chạy local)

1) Cài Ollama và chạy model, ví dụ:

```powershell
ollama pull llama3.1
```

2) Chạy server với biến môi trường:

```powershell
$env:AI_PROVIDER = "ollama"
$env:OLLAMA_URL = "http://127.0.0.1:11434"  # mặc định
$env:OLLAMA_MODEL = "llama3.1"
npm start
```

## Ghi chú
- Khi bật AI server, form AI có thể sinh các loại: `choice`, `multiple`, `boolean`, `fill`, `fillkeotha`, `sort`, `sapxepcau`, `ghepnoi`, `ghephinh`, `quantam`, `binhchonsao`, `essay`, `upload`.
- Chế độ fallback cục bộ vẫn ưu tiên tạo nhanh câu hỏi `choice` từ mẫu `Q:/A./Đáp án:` hoặc từ gạch đầu dòng.
- OpenAI/Ollama key chỉ nằm ở server (không đưa lên trình duyệt).
