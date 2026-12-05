# NoteRenderer – Sổ tay Toán

Ứng dụng web cài được (PWA): viết tay bằng bút/chuột/ngón tay, chạy trên Windows, macOS, Android, iPad/iPhone.
**Dùng được khi không có mạng**: sau lần mở đầu tiên (có mạng), toàn bộ ứng dụng được lưu trên máy;
sổ, trang, ảnh, PDF lưu trong trình duyệt (IndexedDB) – không cần máy chủ, không cần đăng nhập.

## Tính năng giai đoạn 1

| Nhóm | Có trong bản này |
|---|---|
| Viết tay | Bút có lực nhấn, **5 kiểu ngòi** (bi, chì, máy, dạ, bút lông dẹt), **độ mảnh chỉnh liên tục** (thanh trượt + xem trước nét), con trỏ hình cây bút theo màu mực; 5 màu (bấm lại vào màu đang chọn để đổi màu); dạ quang; nét đứt; bút nháp tự mờ; bút laser |
| Nắn hình | Giữ yên bút cuối nét → đường thẳng (tự bắt ngang/dọc/45°); nét khép kín → tròn, elip, tam giác, chữ nhật, vuông, tứ giác, đa giác |
| Tẩy | Tẩy cả nét / tẩy từng đoạn; đầu tẩy của bút hoặc nút bên thân bút = tẩy tạm thời |
| Căn dòng | Chọn vùng (hoặc cả trang) → "Căn dòng": chữ xiêu được đưa về cùng dòng kẻ, dấu thanh đi theo chữ |
| Gõ chữ | 6 phông (có phông viết tay đủ dấu tiếng Việt), cỡ, đậm, nghiêng, màu; tay nắm cắt xén khối chữ |
| Ảnh | Chèn từ tệp, dán thẳng (Ctrl+V), kéo-thả; di chuyển, phóng to, xoay, cắt xén |
| Chọn vùng | Lasso, kéo di chuyển, co giãn, đổi màu, sao chép/cắt/dán/nhân bản, đưa lên/xuống. **Ctrl+C chép vùng chọn thành ảnh PNG** (đồ thị, BBT, miền nghiệm, hình không gian, chữ viết tay…) → dán thẳng vào Word bằng Ctrl+V; dán lại trong sổ vẫn giữ bản gốc sửa được. Hộp thoại đồ thị và hình không gian có nút *Sao chép ảnh* |
| Chèn khoảng trống | Kéo xuống để chèn (nội dung tự đẩy xuống, tràn sang trang mới); kéo lên để xoá khoảng trống |
| Sổ & trang | Thư viện theo dự án, nhiều tab, thêm/xoá/nhân bản/sắp xếp trang |
| Giấy | Trắng, kẻ ngang, ô ly (vở 4 ô), ô vuông, chấm; 4 màu nền; giấy riêng từ ảnh/PDF |
| PDF | Nhập PDF đề thi để viết lên; chèn thêm trang từ PDF |
| Xuất | PDF (cả sổ / trang hiện tại / chọn trang), PNG; trên Android/iPad có nút "Gửi…" sang Zalo, Messenger |
| Lưu | Tự động lưu; sao lưu/khôi phục từng sổ ra tệp `.noterenderer.json` |
| Giao diện | Tiếng Việt / tiếng Anh, phím tắt (xem Cài đặt › Phím tắt) |

## Giai đoạn 2: Hình học động và đồ dùng

- **Hình học động** (nút tam giác + compa, phím G): điểm, đoạn, đường thẳng, tia, vectơ, đa giác, đa giác đều (3–36 cạnh), đường tròn (tâm–điểm, qua 3 điểm, compa);
  trung điểm, đường vuông góc, song song, đường cao (chân đường cao + kí hiệu góc vuông), trung trực, phân giác, tiếp tuyến, giao điểm;
  phép đối xứng tâm/trục, tịnh tiến, quay; kí hiệu góc vuông, góc có số đo, kí hiệu đoạn bằng nhau, hiện độ dài (cm), đặt tên điểm.
- **Vẽ nhanh**: tam giác, tam giác vuông/cân/đều, hình vuông, chữ nhật, thoi, bình hành, thang, đa giác đều, đường tròn — kéo từ đỉnh A sang B.
- **Kéo điểm** (công cụ Di chuyển): cả hình thay đổi theo; chạm đối tượng để đổi màu, nét đứt, ẩn/hiện, tên, độ dài, kí hiệu; xoá kéo theo đối tượng phụ thuộc.
- **Đồ dùng** (nút thước): thước kẻ 16 cm, ê-ke 30°–60° và 45°, thước đo độ (hiện số đo theo con trỏ), compa (kéo núm cam để mở, kéo đầu chì để vẽ cung), thước parabol (kéo chấm đỏ để đổi độ mở).
  Kéo thân để di chuyển, nút xanh để xoay (bắt góc 15°). Bút kẻ sát cạnh → nét thẳng đúng theo cạnh, có hiện độ dài.

## Đồ thị – bảng biến thiên – miền nghiệm (nút đồ thị)

- **Hàm số**: nhập `x^3-3x+2`, `(2x-1)/(x+1)`, `sqrt(x)`, `ln(x)`… → đồ thị hoặc bảng biến thiên (tự tính cực trị, giới hạn, tiệm cận; giá trị dạng đẹp $1-\sqrt3$, $\tfrac12$).
- **Miền nghiệm hệ bất phương trình bậc nhất hai ẩn** — gõ tự do, **không cần dấu cách**:
  `x+y<=6`, `2x+y<=8`, `0<=x<=3` (bất phương trình kép), nhiều bất phương trình một dòng ngăn bằng `;` hoặc `,`, dấu `≤ ≥`, `=<`, chữ "và",
  dán thẳng LaTeX (`\begin{cases} x+y\le 6 \\ … \end{cases}`), số thập phân `1,5`.
  Tuỳ chọn: gạch bỏ phần không thuộc miền nghiệm hoặc tô miền nghiệm, tên đường $d_1, d_2,…$, ghi toạ độ các đỉnh.
- **Dán ảnh hệ bất phương trình** (Ctrl+V trong hộp thoại, hoặc *Chọn ảnh đề…*): Gemini đọc ảnh, điền sẵn hệ để cô soát rồi vẽ.
  Cần khoá Gemini nhập trong **Cài đặt (bánh răng) › Khoá Gemini** — khoá chỉ lưu trên máy này.

## Hình không gian (nút hình hộp)

**Hình cơ bản**: hình chóp (đáy tam giác thường/đều/vuông/cân, vuông, chữ nhật, thoi, bình hành, thang vuông/cân, lục giác đều;
chân đường cao ở tâm đáy, tại một đỉnh hoặc trung điểm cạnh), chóp cụt, lăng trụ đứng/xiên, hình hộp, tứ diện (đều), hệ trục Oxyz,
tự dựng từ toạ độ điểm; trụ, nón, nón cụt, cầu, khối quay đồ thị quanh Ox. **Nét khuất tự xác định** (xét che khuất thật trong không gian).

**Dựng thêm** — mỗi dòng một lệnh (có menu *Chèn lệnh mẫu* và mục *Cú pháp* ngay trong hộp thoại):

| Nhóm | Lệnh |
|---|---|
| Điểm | `M = trung điểm SC` · `N = SB(1/3)` · `G = trọng tâm SAB` · `O = tâm ABCD` · `I = giao AC BD` · `K = giao SO (AMN)` · `H = hình chiếu A lên SB` / `lên (SBC)` · `A' = đối xứng A qua O` / `qua BD` / `qua (SBD)` · `I = tâm ngoại tiếp SAB` · `H = trực tâm ABC` · `J = tâm nội tiếp ABC` · `E = A + C - B` · `P(1;2;3)` |
| Đoạn | `nối AM, SO` · `SAB` (khép kín) · `~AB` luôn đứt · `=AB` luôn liền · `SH>` mũi tên · `kéo dài AB` |
| Thiết diện | `thiết diện (MNP)` · `thiết diện qua M song song (SBC)` · `thiết diện qua MN song song SC` · `thiết diện qua M vuông góc SC` — tự tìm giao điểm với các cạnh, tự đặt tên (hoặc `: E, F`), tô nhạt |
| Kí hiệu | `vuông SAB` (góc vuông tại A) · `góc SBA 2` · `bằng SA, SB` |
| Đường tròn, mặt cầu | `đường tròn ngoại tiếp ABC` · `đường tròn tâm O bán kính 2 (ABC)` · `đường tròn đường kính AB` · `mặt cầu ngoại tiếp, xích đạo` · `mặt cầu tâm I qua S` |
| Khác | `tô SAC` · `chữ "a" AB` · `ẩn O` · `ẩn cạnh AC` · thêm `màu đỏ` (xanh, lục, cam, tím, xám…) cuối dòng |

**Góc nhìn**: SGK (chiếu xiên, chỉnh góc xiên và tỉ lệ), SGK 30°, chính diện, từ trên, bên, đẳng cự, xoay tự do (kéo trên hình hoặc thanh trượt).
**Kiểu vẽ**: độ dày nét, cỡ chữ, nét khuất vẽ đứt hoặc ẩn, chấm mọi điểm, cỡ ảnh.
Trên hình xem trước: **kéo tên điểm** để dời chỗ (tên trùng nhau tự tránh), **bấm vào điểm** để chèn tên vào ô lệnh.
Hình đã chèn **sửa lại được**: chọn hình → nút *Sửa hình không gian* (hoặc nhấp đúp) → *Cập nhật hình* (hoàn tác được).

## Máy tính khoa học (nút máy tính)

Cửa sổ nổi có **dạng máy cầm tay**: màn hình tinh thể lỏng (chỉ báo S, A, M, D/R/G), phím SHIFT/ALPHA với chức năng phụ in trên phím,
cụm phím mũi tên tròn. Chọn **bố cục fx-580VN X** (SHIFT, ALPHA, OPTN, CALC, MENU/SETUP, ON, =) hoặc **bố cục fx-880BTG**
(HOME, SETTINGS, VARIABLE, CATALOG, TOOLS, BACK, FORMAT, OK, EXE) — vị trí các phím chính theo máy; màu sắc, hình dáng là thiết kế riêng, không dùng tên, logo hay hình ảnh của hãng.
Thao tác như máy thật: bấm phép toán ngay sau "=" thì nối tiếp Ans; ▲▼ xem lại phép tính cũ; CALC hỏi giá trị từng biến; SHIFT CALC (SOLVE);
S⇔D / FORMAT; ENG; STO/RECALL, M+/M−; OPTN/TOOLS/CATALOG/VARIABLE/SETUP hiện danh sách ngay trên màn hình.
Ở các chế độ dạng bảng (phương trình, thống kê…), phím số nhập vào ô đang chọn và "=" / EXE để giải. Nút **A− / A+** phóng to máy để trình chiếu;
mục *Lịch sử tính* bên dưới máy để chèn kết quả vào trang.
Chế độ: Tính toán (d/dx, ∫, Σ, Π, nCr, nPr, logₐb, Pol/Rec, GCD/LCM, biến A–F, M, X, Y, Ans, PreAns), Số phức, Cơ số N, Ma trận (≤ 4×4), Vectơ,
Thống kê – hồi quy, Phân phối, Bảng giá trị, Phương trình bậc 2–4 và hệ 2–4 ẩn, Bất phương trình, Tỉ lệ; bố cục 880 thêm Hộp toán và Kiểm tra.

## Đưa lên GitHub + Vercel (một lần)

1. Đăng nhập GitHub → **New repository** → đặt tên `noterenderer` → *Create repository*.
2. Trong trang repo mới, bấm **uploading an existing file**, kéo **toàn bộ nội dung** thư mục này
   (các tệp `package.json`, `index.html`, `vercel.json`, thư mục `src`, `public`, `scripts`, `tests`…) vào → *Commit changes*.
   (Hoặc dùng GitHub Desktop: *Add existing repository* → *Publish*.)
3. Vào Vercel → **Add New… › Project** → chọn repo `noterenderer` → **Deploy**.
   Vercel tự đọc `vercel.json` (lệnh build `npm run build`, thư mục `dist`), không cần chỉnh gì.
4. Mở đường link Vercel cấp (ví dụ `noterenderer.vercel.app`):
   - **Windows (Chrome/Edge):** biểu tượng "Cài đặt ứng dụng" trên thanh địa chỉ.
   - **Android (Chrome):** menu ⋮ → *Thêm vào màn hình chính / Cài đặt ứng dụng*.
   - **iPad/iPhone (Safari):** nút Chia sẻ → *Thêm vào MH chính*.
   Sổ tay vẫn mở được khi mất mạng; riêng đọc ảnh bằng AI cần mạng.

Mỗi lần sửa mã và đẩy lên GitHub, Vercel tự triển khai lại; ứng dụng trên máy sẽ báo "Có bản mới – tải lại".

## Lưu ý về dữ liệu

- Dữ liệu nằm **trong trình duyệt của từng máy** (không tự đồng bộ giữa laptop và máy tính bảng).
  Muốn chuyển sổ sang máy khác: Thư viện → ⋯ → *Sao lưu ra tệp*, rồi máy kia *Mở tệp sao lưu*.
- Không xoá "dữ liệu trang web" của trang ứng dụng trong cài đặt trình duyệt. Nên **cài ứng dụng ra màn hình chính**
  để trình duyệt giữ dữ liệu lâu dài, và sao lưu định kỳ các sổ quan trọng.

## Dành cho người phát triển

```bash
npm install
npm run dev        # build + chạy thử tại http://localhost:5173
npm run typecheck  # kiểm tra kiểu TypeScript
npm test           # kiểm thử đơn vị (hình học, nét, bất phương trình, hình không gian, máy tính…)
node tests/e2e.mjs # kiểm thử trên trình duyệt (cần Playwright + máy chủ dev đang chạy); tương tự solid-e2e, region-e2e, pen-e2e…
```

Cấu trúc: `src/editor.ts` (khung vẽ, công cụ, thao tác bút), `src/stroke.ts` (nét lực nhấn),
`src/recognize.ts` (nhận dạng hình), `src/erase.ts`, `src/align.ts`, `src/space.ts`,
`src/store.ts` + `src/db.ts` (lưu trữ IndexedDB, hoàn tác), `src/app.ts` (giao diện), `src/sw.template.js` (chạy offline),
`src/ai/gemini.ts` (gọi Gemini bằng khoá của người dùng),
`src/solid/` (`model.ts` dựng hình 3D + ngôn ngữ lệnh dựng, `render.ts` chiếu + nét khuất, `dialog.ts`), `src/calc/` (`engine.ts` bộ tính, `num.ts` thuật toán số, `modes.ts`, `ui.ts`),
`src/math/` (`expr.ts` biểu thức an toàn, `analyze.ts` khảo sát hàm số, `ineq.ts` đọc hệ bất phương trình, `plot.ts` vẽ đồ thị/BBT/miền nghiệm, `dialog.ts`).
