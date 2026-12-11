# EduHub — App Giao Đề HTML & Tự Động Thu Điểm Trên GitHub (Phiên bản 2)

Kho mã nguồn tĩnh gọn nhẹ, dùng **GitHub làm nơi lưu trữ cả đề HTML (`exams/`) lẫn điểm số (`data/scores.json`)**:
- **`index.html`** (Học sinh): chọn lớp & tên → làm trực tiếp đề HTML → chỉnh cỡ chữ **`A-` / `A+` (10pt–30pt, mặc định 16pt)** → chuyển nhanh **2 chế độ Laptop & Điện thoại (Dọc ưu tiên / Ngang)** → làm xong **tự động gửi điểm về GitHub**.
- **`admin.html`** (Giáo viên): giao diện đơn giản 4 tab (**Đề bài**, **Điểm số**, **Lớp**, **Danh sách**) — tải file đề `.html` trực tiếp trên web tự động đẩy lên GitHub, điểm học sinh tự động đổ về (tự làm mới mỗi 15 giây), tải danh sách từ Excel hoặc cộng thêm thủ công.

## Cấu trúc thư mục đưa lên GitHub

```text
├── index.html                        # Giao diện Học sinh
├── admin.html                        # Giao diện Quản trị Giáo viên (PIN mặc định: 123456)
├── config.js                         # Cấu hình ứng dụng
├── github-db.js                      # Thư viện đọc/ghi GitHub REST API
├── mau-danh-sach-hoc-sinh.xlsx       # File Excel mẫu nhập danh sách học sinh
├── README.md                         # Hướng dẫn sử dụng
├── exams/
│   └── de-mau-toan-10-vecto.html     # Đề HTML mẫu (có sẵn lệnh tự gửi điểm)
└── data/
    ├── classes.json                  # Danh sách lớp
    ├── students.json                 # Danh sách học sinh
    ├── assignments.json              # Danh mục đề HTML đã tải lên
    └── scores.json                   # Bảng điểm tự động gửi về
```

## Cách triển khai lên GitHub Pages

1. Tạo một Repository **Public** mới trên GitHub.
2. Giải nén file `.zip`, kéo thả toàn bộ các file và 2 thư mục `data/`, `exams/` vào ngay **thư mục gốc** của Repository rồi bấm **Commit changes**.
3. Vào **Settings → Pages** → mục **Build and deployment** chọn **Deploy from a branch** → nhánh `main`, thư mục `/ (root)` → bấm **Save**. Chờ 1–2 phút và tải lại trang để thấy link web.
4. Tạo **Fine-grained Personal Access Token** trên GitHub (chọn đúng repo này, cấp quyền **Contents: Read and write**).
5. Mở `admin.html` → bấm **⚙️ GitHub** → nhập `Username`, `Repository`, `Token` → bấm **Lưu & Kiểm tra**.
6. Bấm **🔗 Copy link HS** (ở góc trên bên phải hoặc trên từng đề) gửi cho học sinh: học sinh mở link, làm đề và bấm nộp bài là điểm **tự động lưu thẳng lên GitHub** và hiển thị trên tab **Điểm số** của giáo viên.

## Gợi ý cho file đề HTML tự tạo

`index.html` đã có sẵn bộ nhận diện điểm tự động cho các đề HTML thông thường. Nếu bạn tự tạo đề HTML (hoặc nhờ AI tạo đề HTML), thêm đúng 1 dòng dưới đây trong hàm chấm điểm để gửi điểm chính xác 100%:

```js
if (window.EduSyncSubmitScore) {
  window.EduSyncSubmitScore(diemSo, 10, "Đúng 9/10 câu");
}
```
