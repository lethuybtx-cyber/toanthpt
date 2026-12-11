/**
 * Cấu hình kết nối GitHub cho ứng dụng Giao Bài & Chấm Điểm.
 *
 * LƯU Ý BẢO MẬT QUAN TRỌNG:
 * - Bạn có thể điền sẵn owner, repo, branch tại đây rồi đẩy lên GitHub.
 * - KHÔNG điền trực tiếp GitHub Token (github_pat_... / ghp_...) vào file này nếu repo để chế độ Public,
 *   vì GitHub Secret Scanning sẽ tự động thu hồi token bị lộ.
 * - Thay vào đó:
 *   1. Giáo viên nhập Token trong trang admin.html -> tab "GitHub" (chỉ lưu trên trình duyệt của giáo viên).
 *   2. Để học sinh tự gửi điểm lên GitHub từ index.html, dùng nút "Tạo link giao bài kèm cấu hình" trong admin.html,
 *      HOẶC để học sinh mở Mã QR kết quả và giáo viên dùng tính năng "Quét màn hình HS" trong admin.html.
 */
window.APP_CONFIG = {
  appName: "EduSync GitHub — Giao Bài & Chấm Điểm",
  owner: "",        // Tên tài khoản GitHub (VD: "nguyenvana")
  repo: "",         // Tên repository (VD: "app-giao-bai")
  branch: "main",   // Nhánh lưu dữ liệu (thường là "main")
  token: "",        // Nên để trống khi đưa lên repo Public
  adminPin: "123456" // Mã PIN mặc định vào trang admin.html (đổi được trong Cài đặt)
};
