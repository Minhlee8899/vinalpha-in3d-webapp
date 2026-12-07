# Hướng dẫn đưa VinAlpha In 3D lên Vercel (Miễn phí, không giới hạn số nhân viên)

Web App này lưu **100% dữ liệu trên Google Sheet hiện tại** (`11BBtNh2BaYJ9cQ7JcjyhCNf2BYSgbNoA237sDVO2uZA`), mỗi nhân viên đăng nhập bằng **Mã NV + PIN riêng**, người mới tự đăng ký trên web và Trưởng bộ phận / Trưởng ca duyệt 1 chạm.

---

## Bước 1: Lấy chuỗi JSON 1 dòng của Service Account

Mở PowerShell tại máy tính này và chạy lệnh sau để copy nội dung `service-account.json` thành **1 dòng duy nhất** vào Clipboard:

```powershell
(Get-Content -Raw "C:\Users\lemin\.gemini\antigravity\scratch\vinalpha-engine\service-account.json" | ConvertFrom-Json | ConvertTo-Json -Compress) | Set-Clipboard
```

*(Chuỗi vừa copy dùng để dán vào biến môi trường `GOOGLE_SERVICE_ACCOUNT_JSON` trên Vercel.)*

---

## Bước 2: Đẩy code lên GitHub & Deploy lên Vercel (Hobby Free)

1. Tạo một repository **Private** mới trên GitHub (ví dụ `vinalpha-in3d-webapp`), sau đó push thư mục `vinalpha-webapp` lên:
   ```powershell
   cd C:\Users\lemin\.gemini\antigravity\scratch\vinalpha-webapp
   git init
   git add .
   git commit -m "VinAlpha In 3D Mobile PWA"
   git branch -M main
   git remote add origin https://github.com/<ten-tai-khoan>/vinalpha-in3d-webapp.git
   git push -u origin main
   ```
   *(Lưu ý: `.gitignore` đã tự động loại trừ `.env.local` và `service-account.json`, không lộ khóa bí mật lên GitHub.)*

2. Vào [https://vercel.com/new](https://vercel.com/new) → chọn repo vừa đẩy → mở mục **Environment Variables** và thêm **3 biến** sau:
   - `SPREADSHEET_ID`: `11BBtNh2BaYJ9cQ7JcjyhCNf2BYSgbNoA237sDVO2uZA`
   - `AUTH_SECRET`: Một chuỗi bí mật ngẫu nhiên dài tối thiểu 32 ký tự (ví dụ tự tạo bằng PowerShell `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`)
   - `GOOGLE_SERVICE_ACCOUNT_JSON`: Dán chuỗi JSON 1 dòng đã copy ở Bước 1.

3. Nhấn **Deploy**. Sau khoảng 1 phút bạn sẽ có link HTTPS chính thức (dạng `https://vinalpha-in3d-webapp.vercel.app`) — **HTTPS là bắt buộc để iPhone / Android cho phép mở camera quét mã QR**.

---

## Bước 3: Hướng dẫn anh em xưởng cài ra màn hình chính (như App thật)

- **iPhone (Safari)**: Mở link web → bấm nút **Chia sẻ (Share)** ở thanh dưới → chọn **Thêm vào MH chính (Add to Home Screen)**.
- **Android (Chrome)**: Mở link web → bấm dấu **3 chấm** góc phải → chọn **Cài đặt ứng dụng / Thêm vào màn hình chính**.

### Quy trình tài khoản cho từng người:
1. **17 nhân viên đã có tên trong tab `Nhân viên`**: Mở app → nhập `Mã NV` (ví dụ `4249943`) → app tự nhận tên & vai trò → đặt PIN 4-8 số → vào thẳng xưởng làm việc.
2. **Nhân viên mới chưa có trong danh sách**: Bấm **Đăng ký tài khoản mới** → nhập `Mã NV`, `Họ tên`, chọn `Vai trò`, đặt `PIN` → trạng thái là `Chờ duyệt` → Trưởng bộ phận / Trưởng ca vào tab **Quản trị → Tài khoản → Duyệt vào xưởng** (app tự ghi thêm sang tab `Nhân viên`).
