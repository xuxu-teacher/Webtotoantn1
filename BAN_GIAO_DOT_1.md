# Bàn giao Đợt 1 — Giao diện mới + Chấm phiếu

## Thay đổi chính
- Giao diện xanh rừng / ngọc lục bảo, font Plus Jakarta Sans – Inter, dùng chung cho mọi trang.
- Trang đầu `/`: giới thiệu ngắn + thẻ đăng nhập kính mờ (Email/Mật khẩu, Quên mật khẩu, Đăng ký, Google).
- Bảng điều khiển `/` (sau đăng nhập): tìm kiếm không dấu (`khbd`, `cham phieu`, `noterenderer`, `thi thu`, `lop`…), thẻ phân hệ theo nhóm. Phím `/` hoặc `Ctrl+K` để nhảy vào ô tìm.
- Đường dẫn: `/khbd` (Soạn KHBD), `/cham-phieu` (Chấm phiếu), `/bang-giang` (Đợt 3), `/thi-thu` (Đợt 4). `/noterenderer` tự chuyển sang `/bang-giang`.
- **Mọi phân hệ đều cần đăng nhập + được duyệt** (trước đây trang KHBD mở tự do). Gõ thẳng URL khi chưa đăng nhập sẽ về trang đầu.
- Chấm phiếu – mẫu web theo số câu:
  - Tuỳ chọn **Khung chuẩn Phần I đủ 40 câu** (bật mặc định cho đợt mới): phiếu luôn in 4 cột × 10 câu; máy chỉ chấm đúng số câu nhập ở bước 3, bỏ qua câu dư. Nút chọn nhanh 12/18/20/24/28/35/40.
  - Đợt chấm cũ giữ nguyên bố cục cũ (phiếu đã in vẫn quét được).
  - Nút **Tải phiếu (Word .docx)** cho mọi mẫu web tạo (trước chỉ có ở phiếu chuẩn dạng trường). Dòng tiêu đề Trường | Kỳ thi sửa được, chiều cao cố định; khung chấm là 1 ảnh 300 dpi khoá tỉ lệ.

## Việc cô cần làm trên Supabase / Vercel
1. Supabase → Authentication → URL Configuration: thêm `https://xuxu-website.vercel.app/` vào **Redirect URLs** (link quên mật khẩu và Google giờ trả về trang gốc `/`).
2. Muốn dùng nút Google: Supabase → Authentication → Providers → **Google** → bật, dán Client ID/Secret tạo ở Google Cloud Console (Authorized redirect URI = `https://<mã-dự-án>.supabase.co/auth/v1/callback`). Chưa bật thì nút Google báo lỗi rõ ràng, đăng nhập email vẫn chạy.
3. Không cần chạy thêm SQL. Tài khoản Google mới vẫn vào bảng `teachers` qua trigger cũ và chờ duyệt.

## File mới
- `src/shell/theme.css`, `src/shell/AppShell.tsx`, `src/shell/Landing.tsx`, `src/shell/Dashboard.tsx`, `src/shell/modules.ts`, `src/shell/icons.tsx`

## File sửa
- `index.html`, `src/main.tsx`, `src/App.tsx`, `src/index.css`, `src/components/SchoolLogo.tsx`
- `src/cham-phieu/PaperApp.tsx`, `paper.css`, `pages/LoginPage.tsx`, `pages/BatchList.tsx`, `pages/BatchDetail.tsx`
- `src/cham-phieu/utils/sheetTemplates.ts`, `omr.ts`, `printSheets.ts`, `sheetDocx.ts`
- Các file `.tsx/.css` khác trong `src/` chỉ đổi mã màu sang bảng màu xanh.

# Bàn giao Đợt 2 — Soạn KHBD (2 phần)

## Phần 1 — Rà soát & tích hợp NLS – ATM – AI (`/khbd`)
- Tải giáo án Word gốc → web tự nhận bài học trong SGK KNTT (mục lục + văn bản SGK lấy từ `D:\SACH GIAO KHOA PDF\SGK_Toan_KNTT_MD`, đóng gói trong thư mục `sgk/`, chỉ API đọc khi giáo viên đã đăng nhập).
- **Rà soát lỗi** theo 5 nhóm của bộ quy chuẩn tổ (tên bài–chương, số hiệu bài tập/trang/số liệu SGK, mã NLS, toán học, chính tả). Mỗi lỗi hiện chữ sai → chữ đúng, lí do, đoạn chứa lỗi; giáo viên tích chọn lỗi nào thì máy sửa lỗi đó. Lỗi nằm trong công thức được đánh dấu "cần tự sửa".
- **Tích hợp** (CV 3456, CV 6206): mã NLS & nhóm ATM chèn trước mục "Phẩm chất"; học liệu số chèn cuối mục II; cột "NLS – ATM – AI" thêm vào các bảng hoạt động (co tỉ lệ cột cũ, bảng không rộng ra); dòng "* Tích hợp NLS – ATM – AI" sau "a) Mục tiêu" từng hoạt động; bảng kiểm + lưu ý an toàn dữ liệu cuối bài. Phần nào giáo án đã có thì giữ nguyên.
- **Giữ nguyên giáo án gốc**: chỉ chèn/thay đúng vị trí trong XML của file Word; công thức MathType/Equation, hình vẽ, định dạng không bị dựng lại.

## Phần 2 — Giáo dục hòa nhập (`/khbd?phan=2`)
- Nhận file gốc hoặc file vừa tạo ở Phần 1 (nút "Chuyển file này sang Phần 2").
- Chọn dạng khuyết tật + đặc điểm, chọn **Dạng theo cột** (cột "Điều chỉnh cho HSKT" trong mỗi bảng tiến trình, gộp dọc theo nhóm dòng, không vỡ lề) hoặc **Dạng cuối bài** (phụ lục: đặc điểm HS, mục tiêu điều chỉnh, bảng điều chỉnh từng hoạt động, đánh giá).

## Kĩ thuật
- File mới: `api/khbd.ts` (Gemini, kiểm tra phiên đăng nhập Supabase), `src/khbd/` (docxModel, docxEdit, flows, KhbdStudio, khbd.css, sgkIndex.json), `sgk/` (118 bài SGK dạng văn bản — chỉ máy chủ đọc, không công khai).
- Biến môi trường dùng lại: `GEMINI_API_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (API đọc 2 biến Supabase để chặn người chưa đăng nhập).
- Chế độ soạn cũ (AI viết lại toàn bộ) vẫn mở được ở `/khbd/cu`.

# Bàn giao Đợt 3 — Bảng giảng Toán (trước là NoteRenderer)

- Mã nguồn NoteRenderer (`E:\WEB 2026\HO TRO DAY HOC`) đưa vào thư mục `bang-giang/`, đổi tên **Bảng giảng Toán**, đổi sang bảng màu xanh rừng/ngọc lục bảo. Chạy tại `/bang-giang/` (mở cả trang, vẫn dùng được khi mất mạng); có nút ⌂ về bảng điều khiển. Chưa đăng nhập web tổ Toán thì tự chuyển về trang đăng nhập.
- **Nét bút mượt hơn**:
  - bộ lọc One Euro thích nghi tốc độ (viết chậm thì khử rung tay mạnh, gạch nhanh thì bám sát đầu bút, không trễ);
  - nội suy Catmull-Rom hướng tâm (không còn gai/vòng xoắn ở chỗ bẻ gắt);
  - độ dày nét được làm mượt dọc nét (không to nhỏ giật cục khi lực nhấn dao động);
  - ổn định nét sau khi nhấc bút; thu điểm tại chỗ (nét dài không chậm dần).
  - Đo trên nét có rung tay giả lập: độ "răng cưa" giảm từ 45 → 0,5 (vòng tròn), 105 → 6,8 (chữ S), sai lệch so với đường lý tưởng giảm ~35–45%.
- **Độ dày nét**: 5 nấc nhanh (Rất mảnh 0,8 · Mảnh 1,5 · Vừa 2,5 · Đậm 4,2 · Rất đậm 7) cạnh thanh trượt chỉnh liên tục; phím `[` `]` giảm/tăng một nấc. Thanh **Độ mượt** (0–100%) chỉnh mức khử rung tay.
- **Máy tính**: mặc định bố cục fx-580VN X; thêm nút thu gọn (chỉ giữ màn hình); vẫn kéo thả, phóng to/thu nhỏ, đóng/mở như trước. Toàn bộ chức năng tính (phân số, căn, log, lượng giác, tổ hợp, d/dx, ∫, Σ, phương trình bậc 2–4, hệ 2–4 ẩn, bất phương trình, TABLE, CMPLX, MATRIX, VECTOR, STAT, phân phối) giữ nguyên và qua lại bộ kiểm thử.
- Build: `npm run build` tự cài và dựng thêm `bang-giang` vào `dist/bang-giang` (gói phụ thuộc riêng, không đụng pdf.js của web chính).

## Đợt 4 — Thi thử trực tuyến đa môn

**Việc cần làm 1 lần:** Supabase → SQL Editor → dán toàn bộ `supabase/schema_thi_thu.sql` → Run (chạy sau `schema_cham_phieu.sql`; chạy lại nhiều lần vẫn an toàn).

- Giáo viên: `/thi-thu` — tạo đề theo môn/khối (12 môn, cấu trúc mặc định theo đề Bộ 2025), nhập Word, sửa câu (LaTeX `$...$`, ảnh, bảng `| a | b |`, đoạn đọc hiểu), mã phòng, giờ mở/đóng, trộn câu/phương án, chế độ xem kết quả.
- Kết quả: `/thi-thu/<id>/ket-qua` — phổ điểm, tỉ lệ đúng từng câu, phương án nhiễu, chấm tự luận, xuất Excel.
- Học sinh: `/thi` hoặc `/thi/<MÃ>` — không cần tài khoản; đề gửi xuống đã bỏ đáp án; chấm trên máy chủ.
- Kiểm thử: SQL trên Postgres 16 thật (RLS, chấm điểm, nộp muộn); e2e trình duyệt 15/15 (học sinh) và 17/17 (giáo viên), 0 lỗi console.
