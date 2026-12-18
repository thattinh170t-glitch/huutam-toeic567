# TOEIC Part 5-6-7 – trang web luyện thi (GitHub Pages)

23 bài lý thuyết + **1033 câu có lời giải** (Part 5: 280, Part 6: 218, Part 7: 535).
Đây là trang web tĩnh, không cần server hay Apps Script. Dữ liệu, ảnh và giao diện đều nằm trong repo.

## Đưa lên GitHub Pages
1. Tạo repo mới trên GitHub (ví dụ `toeic`).
2. Upload **toàn bộ nội dung thư mục này** vào gốc repo: `index.html`, `assets/`, `data/`, `images/`, `.nojekyll`
   (trang repo → *Add file → Upload files*, kéo thả cả thư mục; hoặc dùng `git add . && git commit && git push`).
3. Vào *Settings → Pages* → Source: **Deploy from a branch** → Branch: `main`, thư mục `/ (root)` → Save.
4. Sau 1-2 phút trang chạy tại `https://<tên-github>.github.io/<tên-repo>/`.

Cập nhật dữ liệu: thay file trong `data/` (hoặc `images/`) rồi commit. Số `?v=` trong `index.html` giúp trình duyệt tải bản mới.

Chạy thử trên máy: mở thẳng `index.html` bằng trình duyệt, không cần cài gì.

## Lưu tiến độ
GitHub Pages không ghi dữ liệu lên server nên tiến độ lưu ngay trong trình duyệt (localStorage), riêng cho từng máy/trình duyệt.
- Trang **Tổng quan** (cuối trang) có nút **Tải file sao lưu** và **Khôi phục từ file** để chuyển sang máy khác hoặc phòng khi lỡ xóa dữ liệu trình duyệt.
- Chế độ ẩn danh hoặc xóa cookie/dữ liệu trang sẽ làm mất tiến độ nếu chưa sao lưu.

## Lưu ý về nội dung
Repo public (miễn phí cho Pages) nghĩa là ai cũng xem được câu hỏi và ảnh. Phần lớn nội dung là đề ETS/Study4 có bản quyền;
nếu muốn riêng tư, dùng repo private (Pages cho repo private cần gói trả phí) hoặc chỉ mở `index.html` trên máy.

## Cấu trúc
- `index.html`, `assets/style.css`, `assets/app.js`: giao diện
- `data/lessons.js`, `data/questions.js`: bài giảng và ngân hàng câu hỏi
- `images/`: ảnh đoạn văn gốc của 73 đoạn văn (Part 6 và Part 7) có nguồn dạng ảnh (JPEG nén). Nếu ảnh không tải được, app tự hiện bản chữ.
  Muốn luôn dùng bản chữ: đặt `window.TOEIC_IMAGE_BASE = false` trong `index.html`.

## Nguồn dữ liệu
68 câu ví dụ từ bài giảng (soạn tay), 265 câu từ `toeic-part567-practice-full.json` (Part 5, 1 câu Part 7),
111 câu Part 6 từ `part6-passages.json`, 75 câu Part 7 nhiều đoạn từ `activity7355-clean.json`.
Câu có nhãn "Claude suy luận" nghĩa là file gốc không nêu rõ đáp án. 
Đợt bổ sung: 89 câu Part 6 (đợt 1, bỏ 59 câu trùng), 321 câu Part 7 (đợt 2: Act. 7354/7356/7357; đợt 3: Act. 7358-7361).
Dạng câu (`type`) của các câu mới được gán tự động theo từ khóa trong câu hỏi, Part 6 chủ yếu là "Tổng hợp", nên có thể lệch; sửa trực tiếp trong `data/questions.js`.

## Đối chiếu với website (cập nhật 2026-12-18)
- Part 5, Part 6: đã đủ (Part 6: 7342–7350; 2 câu trùng với câu soạn tay).
- Part 7: đã đủ cả hoạt động theo loại văn bản (7354–7361) lẫn theo kỹ năng. Đợt 4 thêm 104 câu: Tìm thông tin 7351 (19),
  Suy luận 7352 (18), Điền câu 7353 (12), Chủ đề/mục đích 7381 (16), Chi tiết sai 7382 (13), Đồng nghĩa 7630 (14), Hàm ý 7631 (12).
  Dạng câu (`type`) của đợt 4 lấy trực tiếp theo hoạt động nguồn nên chính xác. Câu 406264 trùng với câu đã có nên bị bỏ.
- Hai mục PRACTICE ZONE (9837, 9838) là đề thi động nên không đưa vào.

## Đối chiếu Part 5 với web (2026-12-18)
- Đã đối chiếu 264/277 câu `ver="file"` với STUDY4: stem, 4 lựa chọn, đáp án đều khớp 100%. 13 câu p5-04…p5-16 (id nội bộ) không có problem_id trên web, đã tự giải, đáp án đúng; 3 câu `ver="claude"` cũng đã tự giải.
- Đã sửa: 4 lỗi tách chữ trong lời giải (n ghĩa, t rở, H ành, E valuation), thêm xuống dòng giữa A./B./C./D. ở 35 lời giải, điền `sub` cho 48 câu còn trống, đổi `type` 7 câu (5 câu từ loại → từ vựng, 2 câu từ vựng → ngữ pháp), đổi `sub` 2 câu (p5-406065 → Trạng từ, p5-406093 → Danh từ).
- Giữ nguyên các lời giải dài hơn bản web (thêm nghĩa các lựa chọn, mục Từ vựng).
- Còn lưu ý: p5-406132 có `sub` "Mệnh đề quan hệ" nhưng thực chất là mệnh đề danh từ (how to V), chưa có sub phù hợp trong danh sách. Stem cụt số ở cả web lẫn ngân hàng: p5-405156, p5-405185, p5-406093.
sdf
