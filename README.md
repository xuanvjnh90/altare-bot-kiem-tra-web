# Bot kiểm tra trang web (chạy trên Altare)

Bot Node tối giản, không cần thư viện ngoài, không chứa token nào.

## Việc bot làm
- Kiểm tra mỗi 5 phút 7 trang: pinoenglish.tech, be-on-gioi.vercel.app, ctv.vdtech.io.vn, ksk.vdtech.io.vn, medit.vdtech.io.vn, thietbi.vdtech.io.vn, tragia.vdtech.io.vn.
- Lỗi 2 lần liên tiếp mới coi là sập (tránh báo giả khi mạng chớp). Hồi phục thì ghi sự kiện.
- Trang trạng thái công khai: `GET /`
- JSON trạng thái: `GET /api/status` — gồm danh sách trang sập (`down`), chi tiết từng trang, sự kiện gần nhất.
- Kiểm tra bot còn sống: `GET /healthz`

## Cảnh báo Zalo
Token Zalo nằm trong kho bảo mật của Muse, không đưa lên Altare.
Phía Muse đọc `/api/status` theo lịch, thấy trang mới sập hoặc hồi phục thì gửi Zalo bằng connector sẵn có.
Bot trên Altare chỉ kiểm tra và phơi trạng thái.

## Chạy tại chỗ
```bash
node server.js
# mở http://localhost:3000/ và http://localhost:3000/api/status
```

## Biến môi trường (không bắt buộc)
- `PORT`: cổng nghe, Altare tự cấp.
- `CHECK_INTERVAL_MS`: chu kỳ kiểm tra, mặc định 300000 (5 phút).
- `CHECK_TIMEOUT_MS`: thời gian chờ mỗi trang, mặc định 15000.
- `SITES`: danh sách trang ngăn cách bằng dấu phẩy, ghi đè danh sách mặc định.

## Lưu ý
- Trạng thái lưu trong bộ nhớ: app khởi động lại thì đếm lỗi từ đầu, sự kiện cũ mất. Chấp nhận được cho bản thử.
- App đặt ở Prague nên thời gian phản hồi đo từ châu Âu, chỉ dùng để biết sập hay không, không phải tốc độ người dùng Việt Nam thấy.
