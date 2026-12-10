# Chạy Vinalpha dự phòng

Bản dự phòng chạy Next.js trên một máy khác hoặc máy trong xưởng. Máy cần Node.js LTS tương thích với dự án và truy cập được Google Sheets API.

## Cấu hình trên máy dự phòng

Tạo tệp `.env.local` tại thư mục dự án hoặc khai báo các biến trong trình quản lý dịch vụ của máy.

| Biến | Giá trị |
|---|---|
| `SPREADSHEET_ID` | Cùng ID với Google Sheet của bản chính |
| `AUTH_SECRET` | Cùng giá trị với bản chính để nhân viên đăng nhập được bằng PIN hiện có. PIN đã lưu được băm với giá trị này |
| `GOOGLE_SERVICE_ACCOUNT_PATH` hoặc `GOOGLE_SERVICE_ACCOUNT_JSON` | Tài khoản dịch vụ được cấp quyền phù hợp trên đúng Google Sheet. Dùng đường dẫn tuyệt đối nếu cấu hình bằng tệp |
| `NEXT_PUBLIC_APP_URL` | Địa chỉ HTTPS của bản dự phòng nếu đã có tên miền, khai báo trước khi build |
| `BACKUP_PORT` | Cổng nội bộ, mặc định `3010` |
| `BACKUP_HOST` | Địa chỉ lắng nghe, mặc định `127.0.0.1` |

Giữ `.env.local` và khóa tài khoản dịch vụ ngoài Git. Khi bản dự phòng đang chờ, để trống thông tin bot Telegram và giữ tác vụ gửi báo cáo định kỳ ở bản chính.

## Khởi động

```sh
npm ci
npm run build
npm run start:backup
```

Mở `http://127.0.0.1:3010` trên máy đang chạy dịch vụ. Để điện thoại và các máy khác dùng được, trỏ một địa chỉ HTTPS vào cổng nội bộ qua reverse proxy. Dùng trình quản lý dịch vụ để chạy `npm run start:backup` sau khi máy khởi động lại.

## Chuyển sang bản dự phòng

1. Kiểm tra đăng nhập bằng một tài khoản có sẵn và đối chiếu dữ liệu xưởng ở chế độ chỉ đọc. Kiểm thử thao tác ghi trên Google Sheet thử nghiệm trước ngày chuyển.
2. Khi cần chuyển, thông báo một địa chỉ duy nhất cho cả xưởng và ngừng dùng bản chính để ghi. Hai máy chủ có bộ nhớ đệm riêng trong khi thao tác ghi dùng chung một Google Sheet.
3. Đăng nhập lại ở địa chỉ dự phòng và kiểm tra In 3D, Bàn giao, Hậu kỳ. Dữ liệu được lưu trực tiếp vào cùng Google Sheet.
4. Khi chuyển lại bản chính, yêu cầu xưởng ngừng thao tác trên bản dự phòng rồi mở lại địa chỉ chính. Xác nhận trạng thái cuối trên bản chính trước khi tiếp tục.
