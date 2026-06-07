# Thư viện trò chơi (Games Library)

Mục tiêu: lưu các trò chơi web **mượt**, **dễ nhúng vào slide**, và có cấu trúc module rõ ràng để sau này mở rộng.

## Cấu trúc

- `games/manifest.json`: danh sách game có thể dùng
- `games/<gameId>/teacher.html`: giao diện dành cho giáo viên (host / điều khiển)
- `games/<gameId>/student.html`: giao diện dành cho học sinh (chơi)
- `games/<gameId>/game.js`: logic game (ưu tiên canvas + requestAnimationFrame)

## Quy ước giao tiếp (dùng socket.io)

Game chạy trong iframe (cùng origin), tự kết nối `socket.io` qua `/socket.io/socket.io.js`.

Sự kiện đề xuất (Master câu hỏi WebGame):
- Student → Server: `masterWebGameSubmitScore` `{ masterSlideNumber, score, done }`
- Server → Teacher: `masterWebGameScoresUpdate` (realtime)

Khuyến nghị khi nhúng trong `student.html`:
- **Không** mở socket mới và gọi `joinStudent` trong iframe (sẽ gây xung đột đăng nhập trùng tên).
- Thay vào đó, iframe dùng `postMessage` gửi yêu cầu lên parent (`student.html`), và parent sẽ dùng socket hiện có để:
	- forward `masterWebGameSubmitScore`
	- (nếu game cần câu hỏi) gọi `masterWebGameRequestQuestionPack` rồi trả dữ liệu lại cho iframe.

> Lưu ý: thư viện này là nền tảng. Các game mới chỉ cần tuân theo manifest + quy ước event là có thể nhúng.
