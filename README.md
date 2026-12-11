# EduSync GitHub — Ứng dụng Giao Bài, Quét Màn Hình Điểm Số & Quản Lý Lớp

Bộ mã nguồn tĩnh gồm **giao diện Học sinh (`index.html`)** và **giao diện Giáo viên/Admin (`admin.html`)** riêng biệt, lưu trữ toàn bộ **đề bài**, **lớp**, **danh sách học sinh** và **điểm số** trực tiếp trong kho GitHub (`data/*.json`).

## Cấu trúc thư mục đưa lên GitHub

```text
├── index.html                   # Giao diện Học sinh (làm bài, quét màn hình gửi điểm, xem lịch sử)
├── admin.html                   # Giao diện Quản trị Giáo viên (Tab Lớp, Danh sách, Điểm số, Đề bài, GitHub)
├── config.js                    # Cấu hình tên repo / tên ứng dụng
├── github-db.js                 # Thư viện đọc/ghi GitHub REST API (tự xử lý xung đột khi nộp cùng lúc)
├── mau-danh-sach-hoc-sinh.xlsx  # File Excel mẫu để tải lên danh sách học sinh
├── README.md                    # Hướng dẫn cài đặt
└── data/
    ├── classes.json             # Dữ liệu các lớp học
    ├── students.json            # Danh sách học sinh
    ├── assignments.json         # Kho đề bài lưu trên GitHub
    └── scores.json              # Bảng điểm số lưu trên GitHub
```

## Hướng dẫn đưa lên GitHub Pages (5 phút)

1. **Tạo Repository trên GitHub:**
   - Truy cập GitHub → bấm **New repository** (VD: `app-giao-bai`), chọn chế độ **Public** để bật GitHub Pages miễn phí.
2. **Tải toàn bộ file lên GitHub:**
   - Giải nén file `.zip`, sau đó kéo thả toàn bộ các file và thư mục `data/` vào giao diện **Add file → Upload files** của repository rồi bấm **Commit changes**.
3. **Bật GitHub Pages:**
   - Vào **Settings → Pages** → mục **Build and deployment** chọn **Deploy from a branch** → Branch `main` và thư mục `/ (root)` → bấm **Save**.
   - Sau 1–2 phút, ứng dụng chạy tại:
     - Trang Học sinh: `https://<username>.github.io/<repo>/index.html`
     - Trang Giáo viên: `https://<username>.github.io/<repo>/admin.html` (Mã PIN mặc định: `123456`)
4. **Tạo GitHub Personal Access Token (Fine-Grained PAT) để lưu dữ liệu:**
   - Vào **GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**.
   - Chọn **Only select repositories** → chọn đúng repo vừa tạo.
   - Ở mục **Repository permissions → Contents**, chọn **Read and write**.
   - Copy Token → mở `admin.html` → tab **⚙️ Cấu hình GitHub** → nhập `Username`, `Repository`, `Token` → bấm **Lưu & Kiểm tra kết nối**.

## 2 Cách ghi điểm an toàn (Tránh lộ Token trên Repo Public)

- **Cách 1 (Học sinh tự gửi điểm thẳng về GitHub):** Trong `admin.html` → tab **Đề bài** → bấm **🔗 Link & QR giao bài** (giữ nguyên tùy chọn *Cho phép học sinh gửi điểm thẳng lên GitHub*). Cấu hình được gắn ở phần `#hash` trên đường link gửi cho học sinh, không lưu vào mã nguồn nên không bị GitHub Secret Scanning thu hồi.
- **Cách 2 (Bảo mật tối đa — Không chia sẻ Token cho học sinh):** Tắt tùy chọn gửi kèm cấu hình. Sau khi học sinh làm xong hoặc quét màn hình trên `index.html`, màn hình học sinh hiển thị **Phiếu điểm kèm Mã QR**. Giáo viên mở `admin.html` → tab **Điểm số** → bấm **📷 Quét màn hình HS (QR / OCR)** để quét trực tiếp màn hình học sinh và lưu tức thì lên GitHub bằng quyền của giáo viên.
