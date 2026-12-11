/**
 * Vercel Serverless Function (web Trợ lý giáo viên): ĐỌC CHỮ VIẾT TAY / BẢNG ĐÁP ÁN cho phần Chấm phiếu.
 * Chỉ giáo viên đã đăng nhập VÀ đã được quản trị viên duyệt (bảng teachers.approved) mới gọi được.
 * Nhận 1 ảnh phiếu (JPEG base64), gọi AI đọc chữ viết tay, trả JSON thô.
 * Việc chuẩn hoá + chấm điểm làm ở trình duyệt (src/utils/omr.ts) để giáo viên rà lại.
 *
 * Dùng chung biến môi trường với api/gemini.ts:
 *   GEMINI_API_KEY, GEMINI_MODELS (tuỳ chọn), ANTHROPIC_API_KEY (tuỳ chọn), CLAUDE_MODEL (tuỳ chọn)
 *   OMR_MODELS (tuỳ chọn) – danh sách model riêng cho chấm phiếu, ưu tiên hơn GEMINI_MODELS
 *
 * Body: { image: base64, mode: 'key'|'sheet'|'fields'|'keytable', kind?: 'school'|'class'|'english', n1, n2, n3, modelOffset?: number,
 *         p3bubble?: boolean (phiếu lớp mới: Phần III là lưới tô do máy đọc — AI chỉ đọc phần đầu phiếu, gửi kèm n3 = 0),
 *         text?: string (lớp chữ của trang PDF bảng đáp án, nếu có),
 *         images?: string[], texts?: string[] (bảng đáp án NHIỀU TRANG gửi cùng lúc — thay cho image/text) }
 *   modelOffset = 1: bắt đầu từ model thứ hai trong danh sách (dùng cho lần đọc đối chiếu)
 * Trả về: { data, provider, model }
 */

const env = (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env

const DEFAULT_GEMINI_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-2.5-flash']
const DEFAULT_CLAUDE_MODEL = 'claude-haiku-4-5-20251001'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Req = { method?: string; headers: Record<string, string | string[] | undefined>; body?: any }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Res = { status: (code: number) => Res; json: (data: any) => void; setHeader: (k: string, v: string) => void }

interface AiAttempt {
  ok: boolean
  text?: string
  status?: number
  error?: string
}

/** Giáo viên đã đăng nhập và đã được duyệt? (đọc bảng teachers bằng chính phiên của giáo viên — RLS cho xem dòng của mình) */
async function verifyTeacher(authHeader: string | undefined): Promise<'ok' | 'login' | 'pending' | 'config'> {
  const url = env.SUPABASE_URL || env.VITE_SUPABASE_URL
  const anon = env.SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY
  if (!url || !anon) return 'config'
  if (!authHeader?.startsWith('Bearer ')) return 'login'
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: anon, Authorization: authHeader } })
  if (!r.ok) return 'login'
  const user = (await r.json().catch(() => null)) as { id?: string } | null
  if (!user?.id) return 'login'
  const t = await fetch(`${url}/rest/v1/teachers?select=approved&id=eq.${encodeURIComponent(user.id)}`, {
    headers: { apikey: anon, Authorization: authHeader },
  })
  const rows = (await t.json().catch(() => null)) as { approved?: boolean }[] | null
  return t.ok && Array.isArray(rows) && rows[0]?.approved === true ? 'ok' : 'pending'
}

function systemPrompt(n1: number, n2: number, n3: number, mode: 'key' | 'sheet'): string {
  const who = mode === 'key' ? 'giáo viên ghi ĐÁP ÁN' : 'học sinh ghi BÀI LÀM'
  return `Bạn là máy đọc phiếu trả lời trắc nghiệm môn Toán (đề thi THPT Việt Nam), chữ ${who} viết tay bằng bút.
Nhiệm vụ DUY NHẤT: chép lại CHÍNH XÁC những gì được viết trong từng ô. KHÔNG giải toán, KHÔNG đoán đáp án đúng, KHÔNG tự sửa.

CẤU TRÚC PHIẾU (từ trên xuống)
- Phần đầu (nếu có): Họ và tên, Lớp, Mã đề (viết tay).
- "Phần 1": bảng 2 hàng × ${n1} cột. Hàng trên in sẵn "Câu 1" … "Câu ${n1}"; hàng dưới là chữ cái viết tay A, B, C hoặc D.
- "Phần 2": bảng có ${n2} cột "Câu 1" … "Câu ${n2}". Dưới hàng tiêu đề có 4 hàng, TỪ TRÊN XUỐNG lần lượt là ý a), b), c), d) (có thể có hoặc không có cột nhãn a, b, c, d bên trái).
  Mỗi ô ghi "Đ" hoặc "S", hoặc ghi đầy đủ "Đúng" hoặc "Sai". Chữ Đ viết tay thường có nét gạch ngang, dễ nhìn giống D hoặc A; chữ S viết tay dễ nhìn giống số 5 hoặc chữ s thường.
- "Phần 3": bảng 2 hàng × ${n3} cột "Câu 1" … "Câu ${n3}"; hàng dưới là đáp số viết tay (số nguyên hoặc số thập phân, có thể có dấu trừ "-" và dấu phẩy ",").

QUY TẮC ĐỌC
1. Xác định ô theo KẺ BẢNG và cột "Câu …". Chữ viết lệch, tràn qua đường kẻ hoặc nằm giữa hai hàng: gán vào ô mà phần lớn nét chữ nằm trong, và đưa ô đó vào "uncertain".
2. Ô trống, chỉ có vết bẩn/chấm mực: ghi "" (chuỗi rỗng). Không bao giờ tự điền.
3. Có gạch xoá rồi viết lại: lấy chữ viết sau cùng (chữ không bị gạch). Nếu không phân biệt được chữ nào là chữ cuối, hoặc trong ô có hai đáp án: chép chữ dễ thấy nhất và đưa ô vào "uncertain".
4. Phần 1: ghi đúng một chữ cái in hoa "A"/"B"/"C"/"D".
5. Phần 2: chép đúng như viết: "Đ", "S", "Đúng" hoặc "Sai". Không đổi sang true/false.
6. Phần 3: chép nguyên đáp số, giữ dấu "-" và dấu "," ; không làm tròn, không đổi dấu phẩy thành dấu chấm. Chú ý phân biệt 1 và 7, 4 và 9, 0 và 6, 5 và S, dấu trừ và nét gạch chân.
7. Mọi ô bạn không chắc chắn ≥ 95% đều phải có trong "uncertain", ghi theo mã: "P1.<câu>", "P2.<câu><ý>" (ví dụ "P2.3b"), "P3.<câu>".
8. Không đọc được Họ tên/Lớp/Mã đề thì để "".
9. Ảnh có thể chụp nghiêng, lệch sáng, có bàn phím hay giấy khác lọt vào khung: chỉ đọc phiếu trả lời chính.

CHỈ TRẢ VỀ JSON đúng dạng sau (mảng p1 có đúng ${n1} phần tử, p2 có đúng ${n2} mảng con, mỗi mảng con 4 phần tử theo thứ tự a,b,c,d; p3 có đúng ${n3} phần tử):
{"ho_ten":"","lop":"","ma_de":"","p1":["A",...],"p2":[["Đ","S","Đúng",""],...],"p3":["-1",...],"uncertain":["P1.9"],"ghi_chu":""}`
}

/**
 * Phiếu Tiếng Anh (35 trắc nghiệm + 12 tự luận): ảnh ghép các vùng chữ viết tay đã nắn thẳng
 *  1. hàng "Họ và tên / Lớp / Mã phách"; 2. ô chữ số viết tay trên vùng tô SỐ BÁO DANH, MÃ ĐỀ;
 *  3. (chỉ khi n3 > 0) PHẦN B: câu 36–39 (Word form, 1 từ trong ô), câu 40–47 (Sentence transformation, 2 dòng kẻ).
 * Ô tô (Phần A, SBD, Mã đề, ô điểm GV) máy đã đọc bằng xử lý ảnh — AI không đọc.
 */
function englishFieldsPrompt(n3: number): string {
  const essay =
    n3 > 0
      ? `
- PHẦN DƯỚI: "PHẦN B. TỰ LUẬN" — học sinh viết TIẾNG ANH bằng tay:
  • Câu 36, 37, 38, 39 (WORD FORM): MỘT từ (hoặc cụm rất ngắn) viết trong ô chữ nhật sau số câu.
  • Câu 40 … 47 (SENTENCE TRANSFORMATION): một câu tiếng Anh viết trên 2 dòng kẻ sau số câu (dòng 2 là phần tiếp của câu).
  Mảng "p3" có đúng ${n3} phần tử theo thứ tự câu 36, 37, …, ${35 + n3}. Chép NGUYÊN VĂN chữ học sinh viết, giữ đúng chính tả
  (kể cả viết sai chính tả, sai ngữ pháp — TUYỆT ĐỐI KHÔNG sửa, KHÔNG tự hoàn thiện câu, KHÔNG dịch), giữ dấu nháy (don't), dấu phẩy, dấu chấm.
  Ghép 2 dòng của một câu thành một chuỗi (cách nhau 1 dấu cách). Bỏ qua chữ in sẵn (số câu, nhãn "I. WORD FORM"…) và cột "GV chấm" bên phải.
  Câu bỏ trống -> "". Chữ bị gạch xoá: bỏ phần bị gạch, lấy phần viết lại.
  Chữ khó đọc (mờ, nét dính, có thể là nhiều từ khác nhau), viết tràn sang câu khác, hoặc bạn không chắc ≥ 95% -> vẫn chép cách đọc khả dĩ nhất
  và đưa câu đó vào "uncertain" theo mã "B<số câu>" (VD "B41").`
      : `
- KHÔNG đọc Phần B (tự luận) — luôn trả "p3": [].`
  return `Bạn là máy đọc chữ viết tay trên PHIẾU TRẢ LỜI MÔN TIẾNG ANH (trường THPT Việt Nam). Ảnh gồm các vùng đã cắt từ phiếu và nắn thẳng,
ngăn bởi vạch xám. Nhiệm vụ DUY NHẤT: chép lại CHÍNH XÁC chữ/số viết tay. KHÔNG chấm bài, KHÔNG đoán, KHÔNG tự sửa.

- Vùng 1: hàng ô "Họ và tên:", "Lớp:", "Mã phách:" -> ho_ten (tiếng Việt, đủ dấu, viết hoa chữ cái đầu mỗi từ), lop, ma_phach.
  Ô "Mã phách" có thể có thêm một số NHỎ viết bằng MỰC ĐỎ ở góc (số phách) -> so_phach; không có thì so_phach = "".
- Vùng 2: các ô vuông nhỏ trên cột "SỐ BÁO DANH" (6 ô) và "MÃ ĐỀ" (3 ô), mỗi ô một chữ số viết tay -> stt (ghép các chữ số SBD), ma_de (ghép 3 chữ số).
  Bỏ qua các ô tròn có chữ số in xám bên dưới.${essay}

QUY TẮC
1. Chú ý phân biệt 1 và 7, 4 và 9, 0 và 6, 5 và S, 2 và Z; chữ a/o, u/v, n/h, r/v, l/I trong tiếng Anh.
2. Có gạch xoá rồi viết lại: lấy phần viết sau cùng (không bị gạch).
3. Chữ in sẵn trên phiếu (nhãn, số câu, dòng kẻ, chữ xám) không phải bài làm.
4. Ô thông tin không chắc ≥ 95% đưa vào "uncertain" theo mã: "MA_DE", "MA_PHACH", "SO_PHACH", "HO_TEN", "STT", "LOP".

CHỈ TRẢ VỀ JSON${n3 > 0 ? ` (p3 có đúng ${n3} phần tử)` : ''}:
{"ma_de":"","ma_phach":"","so_phach":"","ho_ten":"","stt":"","lop":"","p3":[${n3 > 0 ? '"",...' : ''}],"uncertain":[],"ghi_chu":""}`
}

/** Phiếu tô ô: chỉ còn các ô VIẾT TAY (thông tin đầu phiếu + Phần III) cần AI đọc */
function fieldsPrompt(kind: 'school' | 'class' | 'english', n3: number, p3bubble = false): string {
  if (kind === 'english') return englishFieldsPrompt(n3)
  const header =
    kind === 'school'
      ? `- PHẦN TRÊN: đầu phiếu của trường gồm các ô "MÃ ĐỀ", "Mã phách", "Điểm TN", "Điểm TL", "Tổng điểm", "Số phách", "Số tờ".
  CHỈ đọc 3 ô: "MÃ ĐỀ" -> ma_de; "Mã phách" -> ma_phach (thường gồm chữ và số, VD "T106"); "Số phách" -> so_phach (thường là số, có thể viết mực đỏ, VD "01").
  KHÔNG đọc Điểm TN, Điểm TL, Tổng điểm, Số tờ.`
      : `- PHẦN TRÊN: hàng ô "Họ và tên", "STT", "Lớp", "Mã đề" (học sinh viết tay). Đọc lần lượt -> ho_ten, stt, lop, ma_de.
  Họ tên tiếng Việt: chép đủ dấu, viết hoa chữ cái đầu mỗi từ.`
  // Đợt chấm không chấm Phần III (n3 = 0): ảnh chỉ còn phần đầu phiếu, không nhắc gì tới Phần III
  if (n3 === 0)
    return `Bạn là máy đọc chữ viết tay trên phiếu trả lời trắc nghiệm (THPT Việt Nam).
Ảnh là PHẦN ĐẦU phiếu đã cắt và nắn thẳng. Nhiệm vụ DUY NHẤT: chép lại CHÍNH XÁC chữ/số viết tay. KHÔNG đoán, KHÔNG tự sửa.

${header}
${
  p3bubble
    ? '- KHÔNG đọc Phần III (Phần III là lưới tô ô, máy đã đọc bằng xử lý ảnh; ảnh gửi kèm không có Phần III) — luôn trả "p3": [].'
    : '- KHÔNG đọc Phần III (đợt chấm này không chấm Phần III) — luôn trả "p3": [].'
}

QUY TẮC
1. Chú ý phân biệt 1 và 7, 4 và 9, 0 và 6, 5 và S, 2 và Z.
2. Có gạch xoá rồi viết lại: lấy phần viết sau cùng (không bị gạch).
3. Chữ in sẵn trên phiếu (nhãn, dấu chấm) không phải bài làm.
4. Ô bạn không chắc ≥ 95% phải có trong "uncertain" theo mã: "MA_DE", "MA_PHACH", "SO_PHACH", "HO_TEN", "STT", "LOP".

CHỈ TRẢ VỀ JSON:
{"ma_de":"","ma_phach":"","so_phach":"","ho_ten":"","stt":"","lop":"","p3":[],"uncertain":[],"ghi_chu":""}`
  const p3 =
    kind === 'school'
      ? `- PHẦN DƯỚI: "PHẦN III." với dòng "Câu 1. ...... Câu 2. ...... … Câu 8. ......": đáp số viết tay trên dòng chấm ngay SAU chữ "Câu k." là đáp án câu k.`
      : `- PHẦN DƯỚI: "PHẦN III." gồm các ô có nhãn "Câu 1" … "Câu ${n3}" ở trên; đáp số viết trong ô.`
  return `Bạn là máy đọc chữ viết tay trên phiếu trả lời trắc nghiệm môn Toán (THPT Việt Nam).
Ảnh gồm 2 phần đã cắt từ phiếu và nắn thẳng. Nhiệm vụ DUY NHẤT: chép lại CHÍNH XÁC chữ/số viết tay. KHÔNG giải toán, KHÔNG đoán, KHÔNG tự sửa.

${header}
${p3}
  Chỉ đọc ${n3} câu đầu (Câu 1 … Câu ${n3}). Đáp số là số nguyên, số thập phân (dấu phẩy ","), có thể có dấu trừ "-".
  Học sinh có thể viết PHÂN SỐ: kiểu gạch ngang (13/4), hoặc tử số viết TRÊN, mẫu số viết DƯỚI một vạch ngang ngắn
  (VD số 13 ở trên, số 4 ở dưới) -> chép thành "13/4"; phân số âm -> "-13/4". KHÔNG tự tính ra số thập phân.
  Ô/dòng trống -> "".

QUY TẮC
1. Chú ý phân biệt 1 và 7, 4 và 9, 0 và 6, 5 và S, dấu phẩy và vết bẩn, dấu trừ và nét gạch chân/đường chấm in sẵn.
2. Có gạch xoá rồi viết lại: lấy phần viết sau cùng (không bị gạch).
3. Chữ in sẵn trên phiếu (nhãn, dấu chấm) không phải bài làm.
4. Mọi ô bạn không chắc ≥ 95% phải có trong "uncertain" theo mã: "P3.<câu>", "MA_DE", "MA_PHACH", "SO_PHACH", "HO_TEN", "STT", "LOP".

CHỈ TRẢ VỀ JSON (p3 có đúng ${n3} phần tử):
{"ma_de":"","ma_phach":"","so_phach":"","ho_ten":"","stt":"","lop":"","p3":["",...],"uncertain":[],"ghi_chu":""}`
}

/** Ảnh/trang PDF có BẢNG ĐÁP ÁN của đề (một hoặc nhiều mã đề). english = đề Tiếng Anh 35 trắc nghiệm + 12 tự luận */
function keyTablePrompt(n1: number, n2: number, n3: number, hasText: boolean, nPages = 1, english = false): string {
  const parts = [
    `Phần I ${n1} câu trắc nghiệm 4 phương án (A/B/C/D)`,
    n2 ? `Phần II ${n2} câu Đúng/Sai, mỗi câu 4 ý a), b), c), d)` : 'KHÔNG có Phần II (p2 = [])',
    english
      ? `phần TỰ LUẬN câu 36 – ${35 + n3} (${n3} câu: Word form 36–39, Sentence transformation 40–${35 + n3}) -> mảng "p3" ${n3} phần tử theo thứ tự câu 36, 37, …: chép NGUYÊN VĂN đáp án (từ / câu tiếng Anh, giữ dấu nháy, dấu phẩy); câu có nhiều đáp án chấp nhận thì ghép lại, ngăn bằng " | "`
      : n3
        ? `Phần III ${n3} câu trả lời ngắn (đáp số)`
        : 'KHÔNG có Phần III (p3 = [])',
  ]
  return `Bạn đọc BẢNG ĐÁP ÁN của đề kiểm tra THPT (Việt Nam; có thể là môn Toán, Lịch sử, Tiếng Anh…). KHÔNG giải đề, CHỈ chép đáp án có sẵn. Sai một ô là cả lớp bị chấm sai, nên phải cực kì cẩn thận.
Cần lấy: ${parts.join('; ')}. Bảng có thể ghi phần trắc nghiệm là "Phần I", "PHẦN 1", "Part A", "Trắc nghiệm"…${english ? ' Phần tự luận có thể ghi "Part B", "Writing", "Tự luận"; đáp án câu 1–35 vào p1, câu 36 trở đi vào p3.' : ' Bỏ qua phần tự luận.'}
${
  hasText
    ? `Kèm theo ảnh là LỚP CHỮ trích từ chính trang PDF đó (dấu " | " ngăn cách các ô bảng nằm cùng hàng). Lớp chữ chính xác tuyệt đối về kí tự: chép kí tự theo lớp chữ, dùng ảnh để hiểu bố cục bảng (ô nào thuộc câu nào, ý nào, mã đề nào).`
    : 'Chỉ có ảnh (trang scan / ảnh chụp).'
}${
  nPages > 1
    ? `
CÓ ${nPages} TRANG (ảnh "TRANG 1", "TRANG 2", … theo thứ tự). Đây là CÙNG MỘT bộ đáp án trải trên nhiều trang:
- Bảng có thể bị ngắt giữa chừng: trang sau tiếp nối các câu của trang trước (VD trang 1 Phần I câu 1–10, trang 2 câu 11–16 rồi Phần II).
- Hàng/cột tiêu đề "Mã đề" có thể CHỈ có ở trang đầu: ở trang sau, các cột (hoặc hàng) vẫn theo ĐÚNG THỨ TỰ mã đề như trang đầu
  (trừ khi trang sau có tiêu đề mã đề riêng thì theo tiêu đề đó).
- Ghép tất cả thành MỘT danh sách "keys", mỗi mã đề đúng một phần tử chứa đủ đáp án từ mọi trang. Không tạo phần tử trùng mã đề.`
    : ''
}

CÁCH XÁC ĐỊNH ĐÚNG Ô
1. Tìm nhãn của từng hàng và từng cột ("Câu", "Mã đề", "a", "b", "c", "d", "Ý"...). Bảng có thể NẰM NGANG (hàng = câu) hoặc NẰM DỌC/CHUYỂN VỊ
   (cột = câu, hàng = ý a, b, c, d) — xác định theo nhãn, KHÔNG đoán theo vị trí.
2. Phần I: các kiểu "1C 2D 3A", "1.C", bảng 2 hàng (hàng trên số câu, hàng dưới đáp án), nhiều mã đề mỗi mã một hàng/cột. Đếm lại số câu cho khớp nhãn.
3. Phần II: các kiểu "Câu 1: a) Đ b) S c) S d) Đ", "a-Đ, b-S", "ĐSSĐ" (theo thứ tự a,b,c,d), "Đúng/Sai", "Đ/S", "T/F", bảng có cột ý a,b,c,d,
   hoặc bảng mỗi câu chiếm 4 dòng a), b), c), d). Không được hoán đổi các ý, không được lệch sang câu bên cạnh.
4. Phần III: chép đáp số, giữ dấu "-" và dấu phẩy thập phân; phân số chép dạng "a/b".
5. Nhiều mã đề: mỗi mã đề một phần tử trong "keys". Không thấy mã đề thì ma_de = "".
6. Câu không có trong ảnh -> "" (KHÔNG tự điền). Ảnh không có bảng đáp án -> "keys": [].

KIỂM TRA CHÉO (bắt buộc)
- "p1_raw": chép NGUYÊN VĂN phần đáp án Phần I theo dạng "số câu + chữ cái", VD "1C 2D 3A ... ${n1}B" (ghép từ bảng nếu bảng tách hàng số câu và hàng đáp án).
- "p2_raw": mảng ${n2} chuỗi, chuỗi thứ k chép NGUYÊN VĂN đáp án câu k Phần II kèm nhãn ý, VD "a) Đ b) S c) S d) Đ".
- Ô bạn không chắc ≥ 95% đưa vào "uncertain" dạng "<mã đề>:P1.<câu>", "<mã đề>:P2.<câu><ý>", ${english ? '"<mã đề>:B<số câu>" (câu tự luận, VD "501:B42")' : '"<mã đề>:P3.<câu>"'}.

CHỈ TRẢ VỀ JSON: {"keys":[{"ma_de":"101","p1":["A",...${n1} phần tử],"p2":[["Đ","S","Đ","S"],...${n2} mảng],"p3":["-1,5",...${n3} phần tử],"p1_raw":"1A 2B ...","p2_raw":["a) Đ b) S c) Đ d) S",...]}],"uncertain":[],"ghi_chu":""}`
}

/** Nội dung gửi AI: 1 ảnh (phiếu) hoặc nhiều trang (bảng đáp án), mỗi trang kèm lớp chữ PDF nếu có */
function pageLabel(i: number, n: number, text: string): string {
  const head = n > 1 ? `TRANG ${i + 1}/${n}` : ''
  const t = text.trim() ? `LỚP CHỮ CỦA ${n > 1 ? `TRANG ${i + 1}` : 'TRANG'}:\n${text}` : ''
  return [head, t].filter(Boolean).join('\n')
}

async function geminiRequest(model: string, apiKey: string, system: string, images: string[], texts: string[], highRes: boolean) {
  const generationConfig: Record<string, unknown> = { temperature: 0, responseMimeType: 'application/json' }
  // Độ phân giải ảnh cao giúp đọc ô chữ viết tay nhỏ (model cũ không hỗ trợ -> gọi lại không có tham số)
  if (highRes) generationConfig.mediaResolution = 'MEDIA_RESOLUTION_HIGH'
  const parts: Record<string, unknown>[] = []
  images.forEach((img, i) => {
    const label = pageLabel(i, images.length, texts[i] || '')
    if (images.length > 1 && label) parts.push({ text: label.split('\n')[0] })
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: img } })
    const rest = images.length > 1 ? label.split('\n').slice(1).join('\n') : label
    if (rest) parts.push({ text: rest })
  })
  parts.push({ text: 'Đọc theo hướng dẫn và trả JSON.' })
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: 'user', parts }],
      generationConfig,
    }),
  })
  const data = await r.json().catch(() => null)
  return { r, data }
}

async function callGemini(model: string, apiKey: string, system: string, images: string[], texts: string[]): Promise<AiAttempt> {
  let { r, data } = await geminiRequest(model, apiKey, system, images, texts, true)
  if (r.status === 400) ({ r, data } = await geminiRequest(model, apiKey, system, images, texts, false))
  if (!r.ok) return { ok: false, status: r.status, error: data?.error?.message || `HTTP ${r.status}` }
  return extractGemini(data)
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractGemini(data: any): AiAttempt {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const out: any[] = data?.candidates?.[0]?.content?.parts || []
  const text = out
    .filter((x) => !x.thought)
    .map((x) => x.text || '')
    .join('')
  return text ? { ok: true, text } : { ok: false, status: 502, error: 'Gemini không trả về nội dung.' }
}

async function callClaude(model: string, apiKey: string, system: string, images: string[], texts: string[]): Promise<AiAttempt> {
  const content: Record<string, unknown>[] = []
  images.forEach((img, i) => {
    const label = pageLabel(i, images.length, texts[i] || '')
    if (images.length > 1) content.push({ type: 'text', text: `TRANG ${i + 1}/${images.length}` })
    content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: img } })
    const rest = images.length > 1 ? label.split('\n').slice(1).join('\n') : label
    if (rest) content.push({ type: 'text', text: rest })
  })
  content.push({ type: 'text', text: 'Đọc theo hướng dẫn. Chỉ trả về JSON, không giải thích, không markdown.' })
  const r = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': apiKey, 'anthropic-version': '2023-06-01' },
    body: JSON.stringify({ model, max_tokens: 8000, temperature: 0, system, messages: [{ role: 'user', content }] }),
  })
  const data = await r.json().catch(() => null)
  if (!r.ok) return { ok: false, status: r.status, error: data?.error?.message || `HTTP ${r.status}` }
  const text = (data?.content ?? [])
    .map((b: { type: string; text?: string }) => (b.type === 'text' ? b.text : ''))
    .join('')
  return text ? { ok: true, text } : { ok: false, status: 502, error: 'Claude không trả về nội dung.' }
}

function shouldFallback(a: AiAttempt): boolean {
  return a.status === 429 || a.status === 404 || (a.status !== undefined && a.status >= 500) || /quota|not found|overloaded/i.test(a.error || '')
}

/** Bóc JSON từ câu trả lời (phòng khi AI bọc trong ```json ... ```) */
function parseJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?/i, '').replace(/```$/, '').trim()
  try {
    return JSON.parse(t)
  } catch {
    const s = t.indexOf('{')
    const e = t.lastIndexOf('}')
    if (s >= 0 && e > s) return JSON.parse(t.slice(s, e + 1))
    throw new Error('AI trả về không đúng định dạng JSON.')
  }
}

function clampInt(v: unknown, def: number, min: number, max: number): number {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def
}

export default async function handler(req: Req, res: Res) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return res.status(405).json({ error: 'Chỉ hỗ trợ POST.' })

  const auth = req.headers['authorization']
  const who = await verifyTeacher(Array.isArray(auth) ? auth[0] : auth)
  if (who === 'config') return res.status(500).json({ error: 'Máy chủ chưa cấu hình VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY trên Vercel.' })
  if (who === 'login') return res.status(401).json({ error: 'Phiên đăng nhập đã hết hạn. Hãy đăng nhập lại.' })
  if (who === 'pending') return res.status(403).json({ error: 'Tài khoản chưa được quản trị viên duyệt.' })

  let body
  try {
    body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
  } catch {
    return res.status(400).json({ error: 'Yêu cầu không hợp lệ.' })
  }
  const images: string[] = Array.isArray(body?.images)
    ? body.images.filter((x: unknown) => typeof x === 'string' && x.length >= 1000).slice(0, 8)
    : typeof body?.image === 'string' && body.image.length >= 1000
      ? [body.image]
      : []
  if (!images.length) return res.status(400).json({ error: 'Thiếu ảnh phiếu.' })
  const n1 = clampInt(body?.n1, 12, 0, 50)
  const n2 = clampInt(body?.n2, 4, 0, 10)
  const n3 = clampInt(body?.n3, 6, 0, 20)
  const offset = clampInt(body?.modelOffset, 0, 0, 10)
  // mode: 'key' | 'sheet' (phiếu viết tay kiểu cũ), 'fields' (phiếu tô ô: chỉ đọc chữ viết tay), 'keytable' (bảng đáp án)
  const m = String(body?.mode || 'sheet')
  // lớp chữ PDF của từng trang (bảng đáp án)
  const texts: string[] =
    m !== 'keytable'
      ? []
      : Array.isArray(body?.texts)
        ? images.map((_, i) => (typeof body.texts[i] === 'string' ? body.texts[i].slice(0, 20000) : ''))
        : [typeof body?.text === 'string' ? body.text.slice(0, 20000) : '']
  const hasText = texts.some((t) => t.trim())
  const system =
    m === 'fields'
      ? fieldsPrompt(body?.kind === 'class' ? 'class' : body?.kind === 'english' ? 'english' : 'school', body?.p3bubble === true ? 0 : n3, body?.p3bubble === true)
      : m === 'keytable'
        ? keyTablePrompt(n1, n2, n3, hasText, images.length, body?.kind === 'english')
        : systemPrompt(n1, n2, n3, m === 'key' ? 'key' : 'sheet')

  const geminiKey = env.GEMINI_API_KEY
  const claudeKey = env.ANTHROPIC_API_KEY
  if (!geminiKey && !claudeKey)
    return res.status(500).json({ error: 'Máy chủ chưa cấu hình GEMINI_API_KEY hoặc ANTHROPIC_API_KEY trên Vercel.' })

  const log: string[] = []
  let quotaHit = false

  if (geminiKey) {
    const list = (env.OMR_MODELS || env.GEMINI_MODELS || '').split(',').map((s) => s.trim()).filter(Boolean)
    const base = list.length ? list : DEFAULT_GEMINI_MODELS
    // Xoay vòng danh sách theo offset: lần đọc đối chiếu dùng model khác lần đọc chính
    const models = base.slice(offset % base.length).concat(base.slice(0, offset % base.length))
    for (const model of models) {
      const a = await callGemini(model, geminiKey, system, images, texts)
      if (a.ok) {
        try {
          return res.status(200).json({ data: parseJson(a.text || ''), provider: 'gemini', model })
        } catch (e) {
          log.push(`${model}: ${(e as Error).message}`)
          continue
        }
      }
      if (a.status === 429) quotaHit = true
      log.push(`${model}: ${a.status} ${(a.error || '').slice(0, 120)}`)
      if (!shouldFallback(a)) break
    }
  }

  if (claudeKey) {
    const model = env.CLAUDE_MODEL || DEFAULT_CLAUDE_MODEL
    const a = await callClaude(model, claudeKey, system, images, texts)
    if (a.ok) {
      try {
        return res.status(200).json({ data: parseJson(a.text || ''), provider: 'claude', model })
      } catch (e) {
        log.push(`${model}: ${(e as Error).message}`)
      }
    } else log.push(`${model}: ${a.status} ${(a.error || '').slice(0, 120)}`)
  }

  const msg = quotaHit
    ? 'Đã hết lượt AI miễn phí trong ngày (Gemini). Hạn mức tự làm mới lúc khoảng 14–15 giờ chiều (giờ Việt Nam).'
    : 'Không đọc được phiếu bằng AI.'
  return res.status(502).json({ error: `${msg}\nChi tiết: ${log.join(' | ')}` })
}
