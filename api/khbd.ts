/**
 * API phân hệ Soạn KHBD (một hàm duy nhất, chọn việc bằng trường `task`):
 *  - review     : rà soát lỗi giáo án theo 6 lớp (tên bài/chương, số hiệu bài tập & trang SGK, mã NLS, toán học, chính tả)
 *                 đối chiếu văn bản SGK Kết nối tri thức của đúng bài học.
 *  - integrate  : nội dung tích hợp Năng lực số (CV 3456) – An toàn mạng (CV 6206) – AI để CHÈN vào giáo án gốc.
 *  - inclusive  : nội dung điều chỉnh cho học sinh khuyết tật (giáo dục hòa nhập).
 *  - ocr        : đọc (Vision) ảnh / trang PDF chụp SGK do giáo viên tải lên → văn bản để đối chiếu
 *                 (môn khác Toán, hoặc sách chưa có trong thư mục sgk/).
 * AI chỉ viết phần thêm / chỉ ra lỗi — KHÔNG viết lại giáo án. Việc sửa / chèn vào file Word làm ở trình duyệt.
 * Chỉ giáo viên đã đăng nhập mới gọi được (kiểm tra mã phiên Supabase).
 */
import type { VercelRequest, VercelResponse } from '@vercel/node'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash'
const FALLBACK = process.env.GEMINI_FALLBACK_MODEL || 'gemini-2.5-flash'
const url = (m: string) => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`
const BUDGET_MS = 55_000

const NLS = `KHUNG NĂNG LỰC SỐ (Thông tư 02/2025/TT-BGDĐT, hướng dẫn CV 3456/BGDĐT-GDPT), bậc THPT dùng mức NC1, mã dạng [miền].[thành phần].NC1[chỉ báo a/b/c]:
1 Khai thác dữ liệu & thông tin (1.1 tìm kiếm-lọc, 1.2 đánh giá, 1.3 quản lí); 2 Giao tiếp & hợp tác (2.1 tương tác, 2.2 chia sẻ, 2.3 công dân số, 2.4 hợp tác, 2.5 ứng xử, 2.6 danh tính số);
3 Sáng tạo nội dung số (3.1 phát triển, 3.2 tích hợp, 3.3 bản quyền, 3.4 lập trình); 4 An toàn (4.1 thiết bị, 4.2 dữ liệu cá nhân, 4.3 sức khoẻ, 4.4 môi trường);
5 Giải quyết vấn đề (5.1 kĩ thuật, 5.2 xác định nhu cầu & giải pháp công nghệ, 5.3 sử dụng sáng tạo, 5.4 tự cải thiện); 6 Ứng dụng AI (6.1 hiểu biết AI, 6.2 dùng AI có đạo đức, 6.3 đánh giá công cụ/kết quả AI).
Mã trọng tâm môn Toán thường dùng: 2.1.NC1a, 4.1.NC1c, 4.2.NC1a, 5.2.NC1b (GeoGebra, máy tính cầm tay, bảng tính), 6.2.NC1a, 6.3.NC1a.
AN TOÀN MẠNG (CV 6206/BGDĐT-GDPT): ATM3 quản lí danh tính số & dữ liệu cá nhân; ATM4 an toàn thiết bị, tài khoản; ATM7 sử dụng AI an toàn khi học tập (AI có thể sai, cần kiểm chứng). Có thể dùng nhóm khác nếu thật sự phù hợp.`

const DIS: Record<string, string> = {
  nhin: 'khuyết tật nhìn',
  nghe: 'khuyết tật nghe',
  van_dong: 'khuyết tật vận động',
  tri_tue: 'khuyết tật trí tuệ / chậm phát triển',
  ngon_ngu: 'khuyết tật ngôn ngữ – giao tiếp',
  khac: 'dạng khuyết tật khác',
}

interface Body {
  task: 'review' | 'integrate' | 'inclusive' | 'ocr'
  /** môn học (mặc định Toán) */
  subject?: string
  /** tiết theo phân phối chương trình, VD "Tiết 23, 24" */
  ppct?: string
  /** thành phần tích hợp được chọn */
  include?: { nls?: boolean; ai?: boolean; atm?: boolean }
  /** ảnh trang SGK (task ocr): base64 không kèm tiền tố data: */
  images?: { mime: string; data: string }[]
  grade?: string
  lesson?: string
  /** văn bản SGK (OCR) của bài học — máy chủ tự đọc từ thư mục sgk/ (không công khai) theo sgkFile */
  sgk?: string
  /** VD "Lop12/12_B09_Khoang-bien-thien-va-khoang-tu-phan-vi.md" */
  sgkFile?: string
  /** đoạn văn đánh số "[P12] …" */
  paras?: string
  part?: string
  tables?: { index: number; heading: string; gvHs: string; sanPham: string }[]
  activities?: { id: string; head: string; excerpt: string }[]
  objectives?: string
  accommodation?: { types: string[]; notes: string }
  mode?: 'column' | 'end'
}

const subjectOf = (b: Body) => (b.subject || 'Toán').trim() || 'Toán'
const isMath = (b: Body) => /^to[aá]n$/i.test(subjectOf(b))

function reviewPrompt(b: Body): string {
  const mon = subjectOf(b)
  const g4 = isMath(b)
    ? '4 Kiến thức Toán học: tính lại mọi ví dụ, bài tập, đáp án; ký hiệu sai (VN dùng dấu phẩy thập phân, dấu chấm phẩy ngăn cách toạ độ), biến số không nhất quán, đề bị cắt cụt, thiếu đáp án; thuật ngữ không đúng SGK.'
    : `4 Kiến thức – thuật ngữ môn ${mon}: kiến thức sai hoặc lệch so với SGK, thuật ngữ / tên riêng / niên đại / số liệu / đơn vị / công thức không đúng SGK, ví dụ – câu hỏi – đáp án sai, nội dung bị cắt cụt.`
  return `Bạn là tổ trưởng chuyên môn môn ${mon} cấp THPT, rà soát Kế hoạch bài dạy (KHBD) theo Công văn 5512, đối chiếu sách giáo khoa của đúng bài học.
Bài: ${b.lesson || '(chưa rõ)'} — Lớp ${b.grade || '?'}${b.part ? ` — ${b.part}` : ''}.${b.ppct ? `\nTheo phân phối chương trình (PPCT) của nhà trường, bài này dạy: ${b.ppct}.` : ''}

NHIỆM VỤ: CHỈ RA LỖI, KHÔNG viết lại giáo án. Kiểm tra theo 5 nhóm:
1 Tên bài – chương – mục tiêu – cấu trúc: tên bài/chương sai so với SGK; mục tiêu, yêu cầu cần đạt lệch nội dung bài; mô tả năng lực, lời dẫn, "Hướng dẫn về nhà" chép nhầm từ bài khác (râu ông nọ cắm cằm bà kia); bài chuẩn bị tiếp theo sai; cấu trúc KHBD sai Công văn 5512 (đánh số mục I, II, III / các hoạt động sai thứ tự, tiêu đề a) Mục tiêu b) Nội dung c) Sản phẩm d) Tổ chức thực hiện sai tên).
2 Số hiệu bài tập, số trang, số liệu SGK${b.ppct ? ', PPCT' : ''}: số hiệu bài tập / ví dụ / hoạt động / số trang không khớp SGK hoặc không thống nhất trong giáo án; bảng số liệu chép sai SGK; lời giải dán nhầm của bài khác${b.ppct ? `; số tiết, tiết thứ ghi trong giáo án khác PPCT (${b.ppct})` : ''}.
3 Mã năng lực số: mã sai định dạng, sai bậc (THPT là NC1), lệch giữa mục I và các hoạt động.
${g4}
5 Chính tả – đánh máy – văn phong: sai dấu, dính chữ, lặp từ.
Công thức trong giáo án hiển thị dạng ⟦…⟧ (có thể chỉ là ⟦công thức⟧ nếu là MathType) — chỉ nêu lỗi công thức khi chắc chắn.

VĂN BẢN SGK CỦA BÀI (OCR / trích từ ảnh trang sách, có thể lỗi ký tự — dùng để đối chiếu tên bài, kiến thức, thuật ngữ, số hiệu bài tập, số trang, số liệu; đừng bắt lỗi theo lỗi OCR):
"""${(b.sgk || '(không có)').slice(0, 30000)}"""

GIÁO ÁN (mỗi đoạn có mã [Pn]; [Pn|bảng] là đoạn trong bảng):
"""${(b.paras || '').slice(0, 60000)}"""

TRẢ VỀ JSON đúng dạng:
{"lesson":{"title":"tên bài đúng theo SGK","chuong":"chương (số La Mã) nếu biết"},
 "errors":[{"p":12,"nhom":5,"sai":"chuỗi sai","sua":"chuỗi đúng","lyDo":"giải thích ngắn","tuDong":true}]}
Quy tắc:
- "p" là số của đoạn chứa lỗi. "sai" phải CHÉP NGUYÊN VĂN, đúng từng ký tự, một đoạn NGẮN (≤ 80 ký tự) nằm trong chữ thường của đoạn đó (không nằm trong ⟦…⟧).
- "sua" là chuỗi thay thế cho đúng phần "sai" (giữ nguyên các chữ đúng xung quanh nếu có trong "sai").
- "tuDong": true nếu chỉ cần thay "sai" bằng "sua" là xong; false nếu lỗi nằm trong công thức, cần viết lại cả đoạn, hoặc cần giáo viên tự quyết (khi đó "sua" là gợi ý sửa).
- Không báo lỗi về việc thiếu nội dung NLS/ATM/AI hay thiếu cột học sinh khuyết tật (đã có bước riêng). Không báo lỗi văn phong theo sở thích. Không bịa lỗi; không có lỗi thì "errors": [].
- Không có văn bản SGK thì chỉ rà soát theo kiến thức chuẩn của môn và tính thống nhất trong giáo án; không đoán số trang.`
}

function integratePrompt(b: Body): string {
  const mon = subjectOf(b)
  const inc = { nls: b.include?.nls !== false, ai: b.include?.ai !== false, atm: b.include?.atm !== false }
  const parts = [inc.nls && 'Năng lực số', inc.ai && 'Trí tuệ nhân tạo (AI)', inc.atm && 'An toàn thông tin – an toàn mạng'].filter(Boolean).join(' – ')
  const tag = [inc.nls && 'NLS', inc.atm && 'ATM', inc.ai && 'AI'].filter(Boolean).join(' – ')
  const tools = isMath(b)
    ? 'công cụ cụ thể (GeoGebra, Quizizz, Google Forms – tắt thu thập email, máy tính cầm tay, bảng tính…)'
    : `công cụ số cụ thể, phù hợp môn ${mon} (phần mềm mô phỏng / thí nghiệm ảo, bản đồ số, kho học liệu, từ điển trực tuyến, Quizizz, Google Forms – tắt thu thập email, Padlet…)`
  const rule = [
    inc.nls
      ? `4–5 mã NLS trọng tâm, có 5.2.NC1b, 2.1.NC1a và 1 mã miền 4${inc.ai ? ', phải có 1 mã miền 6 (6.3.NC1a hoặc 6.2.NC1a)' : ', KHÔNG dùng mã miền 6 (không tích hợp AI)'}.`
      : inc.ai
        ? '2–3 mã thuộc miền 6 – Ứng dụng AI (6.1.NC1…, 6.2.NC1a, 6.3.NC1a), có thể thêm 1 mã miền 4 về an toàn dữ liệu; không dùng mã miền 1, 2, 3, 5.'
        : '"nls": [] (không tích hợp năng lực số, không tích hợp AI).',
    inc.ai ? 'Có ít nhất 1 hoạt động HS kiểm chứng/phát hiện lỗi sai của nội dung do AI tạo.' : 'Không đưa hoạt động dùng AI.',
    inc.atm ? '2–3 nhóm ATM phù hợp.' : '"atm": [] (không tích hợp an toàn mạng).',
  ].join(' ')
  const tables = (b.tables || [])
    .map((t) => `--- BẢNG #${t.index} | ${t.heading || '(không rõ hoạt động)'}\nGV–HS: ${t.gvHs.slice(0, 1500)}\nSản phẩm: ${t.sanPham.slice(0, 900)}`)
    .join('\n')
  const acts = (b.activities || []).map((a) => `--- ${a.id} | ${a.head}\n${a.excerpt.slice(0, 900)}`).join('\n')
  return `Bạn là giáo viên môn ${mon} THPT cốt cán, giúp TÍCH HỢP ${parts} vào giáo án CÓ SẴN của giáo viên.
Bài: ${b.lesson || '(chưa rõ)'} — Lớp ${b.grade || '?'}. TUYỆT ĐỐI không viết lại nội dung giáo án; chỉ viết phần thêm, bám đúng hoạt động đang có, hành vi quan sát được, ${tools}.
${isMath(b) ? NLS : NLS.replace(/\nMã trọng tâm môn Toán[^\n]*/, '')}

MỤC TIÊU HIỆN CÓ CỦA GIÁO ÁN (trích):
"""${(b.objectives || '').slice(0, 3000)}"""

CÁC BẢNG TỔ CHỨC HOẠT ĐỘNG (sẽ thêm cột "${tag}"):
${tables || '(không có)'}

CÁC HOẠT ĐỘNG (sẽ chèn 1 dòng "* Tích hợp ${tag}:" ngay sau "a) Mục tiêu"):
${acts || '(không có)'}

TRẢ VỀ JSON đúng dạng:
{"nls":["• Mã 5.2.NC1b (Xác định nhu cầu và giải pháp công nghệ): HS dùng GeoGebra … (Hoạt động 2)", "..."],
 "atm":["ATM7 – Sử dụng AI an toàn khi học tập: …", "..."],
 "mucTieuTichHop":"1–2 câu gắn mục tiêu Toán của bài với các mã NLS và nhóm ATM",
 "hocLieuSo":["Phần mềm GeoGebra (geogebra.org) …", "Lời giải mẫu gắn nhãn \\"Nội dung do AI tạo\\" có cài 1 lỗi sai để HS phát hiện", "..."],
 "tables":[{"index":0,"text":"5.2.NC1b: …\\n6.3.NC1a – ATM7: …"}],
 "activities":[{"id":"A1","line":"6.3.NC1a – ATM7: … ; 2.1.NC1a: …"}],
 "bangKiem":[{"ma":"5.2.NC1b","tieuChi":"hành vi / sản phẩm quan sát được"}]}
Quy tắc: ${rule}
Mọi mã dùng trong "tables", "activities" PHẢI nằm trong "nls"/"atm"; "bangKiem" liệt kê đúng các mã đó. Mỗi ô "tables" 2–3 dòng ngắn. Có mặt đủ mọi BẢNG # và mọi hoạt động A… đã cho. Không dùng markdown.`
}

function inclusivePrompt(b: Body): string {
  const types = (b.accommodation?.types || []).map((t) => DIS[t] || t).join(', ') || '(giáo viên chưa chọn — xem ghi chú)'
  const notes = b.accommodation?.notes?.trim() || ''
  const tables = (b.tables || []).map((t) => `--- BẢNG #${t.index} | ${t.heading}\nGV–HS: ${t.gvHs.slice(0, 1200)}\nSản phẩm: ${t.sanPham.slice(0, 600)}`).join('\n')
  const acts = (b.activities || []).map((a) => `--- ${a.id} | ${a.head}\n${a.excerpt.slice(0, 700)}`).join('\n')
  return `Bạn là giáo viên môn ${subjectOf(b)} THPT có kinh nghiệm giáo dục hòa nhập. Lớp có học sinh ${types}${notes ? ` (ghi chú của giáo viên: ${notes})` : ''}.
Bài: ${b.lesson || '(chưa rõ)'} — Lớp ${b.grade || '?'}. Viết ĐIỀU CHỈNH cho HS khuyết tật bám đúng từng hoạt động của giáo án (không viết lại giáo án, không chung chung):
điều chỉnh mục tiêu/yêu cầu (giảm độ khó, chọn bài tập cốt lõi), cách giao nhiệm vụ, phương tiện hỗ trợ (phiếu chữ to, hình nổi, video phụ đề, bạn học hỗ trợ…), cách đánh giá.

${b.mode === 'column' ? `CÁC BẢNG HOẠT ĐỘNG (sẽ thêm cột "Điều chỉnh cho HSKT"):\n${tables || '(không có)'}` : ''}
CÁC HOẠT ĐỘNG:
${acts || '(không có)'}

TRẢ VỀ JSON đúng dạng:
{"tables":[{"index":0,"text":"2–4 dòng ngắn, mỗi dòng một điều chỉnh"}],
 "dacDiem":"1–2 câu mô tả đặc điểm học tập cần lưu ý của HS",
 "mucTieu":["Kiến thức: …","Kĩ năng: …","Thái độ – phẩm chất: …"],
 "hoatDong":[{"ten":"Hoạt động 1: …","dieuChinh":"nội dung / yêu cầu điều chỉnh","hoTro":"biện pháp, phương tiện hỗ trợ"}],
 "danhGia":["cách đánh giá điều chỉnh", "..."]}
${b.mode === 'column' ? 'Có mặt đủ mọi BẢNG #.' : '"tables": [] (không cần).'} "hoatDong" có đủ mọi hoạt động đã cho, theo thứ tự. Không dùng markdown.`
}

function ocrPrompt(b: Body): string {
  return `Đây là ảnh chụp / scan các trang sách giáo khoa môn ${subjectOf(b)} lớp ${b.grade || '?'} (THPT, Việt Nam) của bài học giáo viên đang soạn giáo án.
Hãy CHÉP LẠI NGUYÊN VĂN nội dung chữ trên từng ảnh theo đúng thứ tự đọc: tên chương, tên bài, mục, định nghĩa, định lí / kiến thức trọng tâm, ví dụ, hoạt động, luyện tập, bài tập (giữ đúng số hiệu), chú thích hình, số trang in trên sách.
Công thức viết bằng LaTeX trong $…$. Bảng viết mỗi hàng một dòng, các ô ngăn bằng " | ". Bỏ qua hình trang trí; hình có nội dung thì mô tả ngắn trong [Hình: …]. Không thêm lời bình, không tóm tắt, không sửa lỗi của sách.
TRẢ VỀ JSON: {"tenBai":"tên bài nếu thấy trên ảnh, không thấy thì để rỗng","pages":[{"trang":"số trang in trên sách, không thấy thì để rỗng","text":"toàn bộ chữ của ảnh"}]} — mỗi ảnh một phần tử, đúng thứ tự ảnh.`
}

async function verifyUser(req: VercelRequest): Promise<string | null> {
  const sbUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL
  const anon = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY
  if (!sbUrl || !anon) return null // chưa cấu hình Supabase: không chặn (giữ hành vi cũ)
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return 'Cần đăng nhập để dùng chức năng này.'
  try {
    const r = await fetch(`${sbUrl}/auth/v1/user`, { headers: { apikey: anon, Authorization: `Bearer ${token}` } })
    return r.ok ? null : 'Phiên đăng nhập đã hết hạn — tải lại trang và đăng nhập lại.'
  } catch {
    return null
  }
}

function parseJson(text: string): any {
  const s = text.replace(/```json|```/g, '').trim()
  const a = s.indexOf('{')
  const z = s.lastIndexOf('}')
  if (a < 0 || z < a) throw new Error('no json')
  return JSON.parse(s.slice(a, z + 1))
}

type Part = { text: string } | { inline_data: { mime_type: string; data: string } }

async function callGemini(prompt: string, key: string, t0: number, extra: Part[] = []): Promise<any> {
  const models = [MODEL, FALLBACK].filter((m, i, arr) => arr.indexOf(m) === i)
  let lastErr = ''
  for (const model of models) {
    for (let attempt = 0; attempt < 2; attempt++) {
      const left = BUDGET_MS - (Date.now() - t0)
      if (left < 8000) throw new Error(lastErr || 'Hết thời gian chờ AI — thử lại với giáo án ngắn hơn.')
      const ctrl = new AbortController()
      const timer = setTimeout(() => ctrl.abort(), left - 2000)
      try {
        const r = await fetch(url(model), {
          method: 'POST',
          // khoá đặt ở header (không ở ?key=) để không lộ trong nhật kí truy cập
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          signal: ctrl.signal,
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [...extra, { text: prompt }] }],
            generationConfig: { temperature: 0.2, maxOutputTokens: 16384, responseMimeType: 'application/json' },
          }),
        })
        if (r.status === 429 || r.status === 503) {
          lastErr = r.status === 429 ? 'AI đang bị giới hạn lượt gọi (429) — chờ 1 phút rồi thử lại.' : 'AI đang quá tải (503) — thử lại sau ít phút.'
          await new Promise((res) => setTimeout(res, 1500))
          continue
        }
        if (!r.ok) {
          lastErr = `Lỗi Gemini ${r.status}: ${(await r.text()).slice(0, 300)}`
          break
        }
        const data = await r.json()
        const text = (data.candidates?.[0]?.content?.parts || [])
          .filter((p: any) => typeof p.text === 'string' && !p.thought)
          .map((p: any) => p.text)
          .join('')
        try {
          return parseJson(text)
        } catch {
          lastErr = 'AI trả về sai định dạng — thử lại.'
        }
      } catch (e: any) {
        lastErr = e?.name === 'AbortError' ? 'AI xử lý quá lâu — thử lại hoặc chia giáo án ngắn hơn.' : String(e?.message || e)
      } finally {
        clearTimeout(timer)
      }
    }
  }
  throw new Error(lastErr || 'Không gọi được AI.')
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') return void res.status(405).json({ error: 'Chỉ hỗ trợ POST' })
  const key = process.env.GEMINI_API_KEY
  if (!key) return void res.status(500).json({ error: 'Thiếu GEMINI_API_KEY trên Vercel (Settings → Environment Variables).' })
  const authErr = await verifyUser(req)
  if (authErr) return void res.status(401).json({ error: authErr })
  const b = req.body as Body
  if (b?.sgkFile && /^Lop1[012]\/[\w.-]+\.md$/.test(b.sgkFile)) {
    // văn bản SGK chỉ đọc ở máy chủ, chỉ phục vụ giáo viên đã đăng nhập — không đặt trong public/
    try {
      b.sgk = await readFile(join(process.cwd(), 'sgk', b.sgkFile), 'utf8')
    } catch {
      b.sgk = ''
    }
  }
  let extra: Part[] = []
  if (b?.task === 'ocr') {
    const imgs = (b.images || []).filter((x) => x && /^image\/(jpeg|png|webp)$/.test(x.mime) && typeof x.data === 'string' && x.data.length > 100)
    if (!imgs.length) return void res.status(400).json({ error: 'Chưa có ảnh trang SGK hợp lệ.' })
    if (imgs.length > 6) return void res.status(400).json({ error: 'Mỗi lần đọc tối đa 6 trang.' })
    extra = imgs.map((x) => ({ inline_data: { mime_type: x.mime, data: x.data } }))
  }
  const prompt =
    b?.task === 'review' ? reviewPrompt(b) : b?.task === 'integrate' ? integratePrompt(b) : b?.task === 'inclusive' ? inclusivePrompt(b) : b?.task === 'ocr' ? ocrPrompt(b) : ''
  if (!prompt) return void res.status(400).json({ error: 'Thiếu hoặc sai trường task.' })
  try {
    const out = await callGemini(prompt, key, Date.now(), extra)
    res.status(200).json(out)
  } catch (e: any) {
    res.status(502).json({ error: e?.message || String(e) })
  }
}
