/**
 * Cấu hình kho lưu trữ GitHub (đề HTML & điểm số).
 * - Khi chạy trên GitHub Pages, hệ thống tự động nhận diện owner và repo.
 * - KHÔNG điền trực tiếp GitHub Token vào file này nếu repo đang để chế độ Public.
 * - Nhập Token trong admin.html (nút "GitHub"), sau đó bấm "Copy link học sinh"
 *   để học sinh mở link và tự động gửi điểm thẳng về GitHub.
 */
window.APP_CONFIG = {
  appName: "EduHub — Giao Bài & Chấm Điểm",
  owner: "",
  repo: "",
  branch: "main",
  token: "",
  adminPin: "123456"
};
