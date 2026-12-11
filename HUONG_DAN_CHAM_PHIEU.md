# Chấm phiếu tô ô — Trợ lý giáo viên

Địa chỉ: `<tên miền web tổ>/cham-phieu` (trang soạn KHBD có thêm nút **📷 Chấm phiếu** ở góc trên).

## Cài đặt (làm 1 lần)

### Bước 1 — Tạo Supabase cho tổ
1. Vào supabase.com → **New project** (gói Free). Đặt tên, ví dụ `to-toan-tn1`.
2. Mở **SQL Editor** → dán toàn bộ file `supabase/schema_cham_phieu.sql` → **Run**.
   - Dòng `admin_emails()` trong file là email quản trị viên (đăng ký bằng email này thì tự là quản trị và được duyệt sẵn). Muốn đổi thì sửa rồi chạy lại.
3. **Authentication → Sign In / Providers → Email**: nên **tắt "Confirm email"** (vì cô đã duyệt từng tài khoản; gói Free chỉ gửi được rất ít email mỗi giờ).
4. **Authentication → URL Configuration → Site URL**: điền `https://<tên miền web tổ>/cham-phieu` (dùng cho link "Quên mật khẩu").
5. **Project Settings → API**: chép **Project URL** và khoá **anon public**.

### Bước 2 — Biến môi trường Vercel (project web tổ)
Project Settings → Environment Variables, thêm:

| Tên | Giá trị |
|---|---|
| `VITE_SUPABASE_URL` | Project URL ở bước 1.5 |
| `VITE_SUPABASE_ANON_KEY` | khoá anon public ở bước 1.5 |

`GEMINI_API_KEY` đã có sẵn — dùng chung. Tuỳ chọn: `OMR_MODELS` = danh sách model đọc chữ viết tay (cách nhau dấu phẩy; model 1 và 2 dùng cho 2 lần đọc đối chiếu).

### Bước 3 — Tải code lên GitHub (Upload files, giữ nguyên đường dẫn thư mục) rồi Redeploy

## Sử dụng
1. Cô đăng ký tài khoản bằng email quản trị → dùng được ngay.
2. Giáo viên trong tổ vào `/cham-phieu` → **Đăng ký** → báo cô. Cô vào **🔑 Duyệt giáo viên** → **Duyệt**.
3. (Phiếu lớp) **👥 Lớp & học sinh** → thêm lớp, dán danh sách học sinh đúng thứ tự STT.
4. **📷 Chấm phiếu** → tạo đợt chấm (phiếu trường 40–6–8 cắt phách, phiếu lớp do web in, hoặc phiếu Tiếng Anh) → nhập đáp án → chấm → kết quả, xuất Excel, ghép phách.

## Phiếu Tiếng Anh (35 Trắc nghiệm + 12 Tự luận)
- Phiếu do web tạo, 1 trang A4 (tải PDF / Word / in ngay khi tạo đợt): Họ tên, Lớp, Mã phách (viết); Số báo danh 6 cột + Mã đề 3 chữ số (ghi và tô);
  **Phần A** câu 1–35 tô A/B/C/D (0,2đ/câu = 7đ); **Phần B** câu 36–39 Word form (ô điền từ), câu 40–47 Sentence transformation (2 dòng kẻ), 0,25đ/câu = 3đ.
- Đáp án Phần B nhập dạng chữ; câu có nhiều cách viết đúng thì ngăn bằng dấu `|` (VD `happiness | happyness`).
- **Chấm tay** (mặc định): cô **đánh dấu ✓** (dấu ✗ hoặc tô kín cũng được) vào ô **Đ** (đúng, 0,25đ) hoặc ô **S** (sai) ở cột "GV chấm" bên phải Phần B, bút đỏ hay bút đen → máy đo lượng mực trong ô, tự cộng với Phần A.
  Mỗi câu chỉ đánh dấu MỘT ô; lỡ đánh nhầm thì để nguyên và chấm lại trên màn hình (câu có dấu ở cả 2 ô sẽ tô vàng). Ô trống, không có chữ bên trong — nhãn Đ / S in ở đầu cột.
  Câu nào chưa tô (hoặc chấm trên màn hình): mỗi phiếu có khung "Chấm Phần B" hiện **ảnh cắt từng câu** — bấm Đ / S. Còn câu chưa chấm thì chưa lưu được.
- **Chấm máy (AI/OCR)**: AI đọc chữ viết câu 36–47, so đáp án (không phân biệt hoa/thường, dấu chấm cuối câu, dấu nháy, don't = do not…), đề xuất điểm;
  câu chữ mờ / khó đọc / 2 lần đọc khác nhau tô vàng để cô duyệt. Ô Đ/S cô tô trên giấy hoặc bấm trên màn hình luôn được ưu tiên hơn điểm máy.
- Đổi chế độ chấm bất cứ lúc nào ở trang đợt chấm ("Chấm Phần B") — các phiếu đã lưu được chấm lại ngay.
- Mẫu "Phiếu 35 câu (chữ A B C D trong ô)" cũ đã gỡ: đợt chấm cũ dùng mẫu này vẫn xem / xuất Excel được, không quét thêm.

## Lưu ý về độ chính xác
- Phần I, II đọc bằng xử lý ảnh (không dùng AI). Ô tô 2 lần, tô mờ, vết tẩy, hàng ô không khớp vị trí (ảnh mờ / giấy cong / bị che) → **tô vàng**, không tự đoán.
- **Đáp án đọc từ bảng (PDF/ảnh) luôn phải được cô đối chiếu** với ảnh bảng gốc hiện bên cạnh rồi bấm "Đã rà xong" mới lưu được. PDF xuất từ Word được đọc kèm lớp chữ của PDF (chính xác hơn ảnh scan).
- Cách chắc chắn nhất: tô đáp án lên một tờ phiếu rồi chụp (máy đọc bằng xử lý ảnh), hoặc nhập trực tiếp trên lưới.
- Phần III: học sinh ghi phân số (VD 13/4, hoặc 13 trên 4) có giá trị bằng đáp án (3,25) → tính đúng. Đáp án có từ 2 chữ số thập phân trở lên thì phân số làm tròn bằng đáp án cũng tính đúng (2/3 ≈ 0,67).
- Chụp cả tờ, thấy đủ 6 ô vuông đen ■ quanh Phần I; đặt phẳng, đủ sáng.
