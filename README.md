# Học từ vựng

Web học từ vựng tiếng Anh cá nhân: collocation, ôn ngắt quãng (FSRS), luyện viết và nói, đo giờ học và streak.
Dữ liệu chỉ lưu trong trình duyệt (IndexedDB); dùng Cài đặt → Sao lưu để giữ an toàn.

- Chạy thử: `npm install && npm run dev`
- Kiểm thử: `npm test`
- Đăng: push lên `main`, GitHub Actions tự build và đăng lên GitHub Pages.

Định dạng file nhập `vocab-v1`: xem `public/sample-vocab.json`.
Mỗi từ có thể có thêm `"folders": ["Tên thư mục", ...]` để tự xếp vào thư mục chủ đề; trường `"folder"` ở cấp ngoài cùng xếp mọi từ trong file vào một thư mục. Thư mục chưa có sẽ được tạo.
