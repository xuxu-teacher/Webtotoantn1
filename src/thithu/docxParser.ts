/**
 * ĐỌC ĐỀ THI TỪ FILE WORD (.docx)
 *
 * Đọc thẳng XML của Word theo đúng thứ tự tài liệu nên giữ được:
 *  - bảng số liệu, bảng tần số… (chuyển thành bảng HTML), ảnh đúng vị trí, chỉ số trên/dưới;
 *  - công thức gõ $…$, MathType (qua máy chủ chuyển đổi) và Equation có sẵn của Word;
 *  - số câu / phương án đánh bằng Numbering tự động của Word.
 *
 * Nhận đáp án:
 *  - Phần I: "Chọn B" / "Đáp án: B" trong lời giải, hoặc gạch chân chữ cái phương án, hoặc bảng đáp án cuối đề ("1.A 2.B…");
 *  - Phần II: gạch chân ý đúng, hoặc lời giải ghi "a) Đúng", "b) S", "Vậy c) sai";
 *  - Phần III: dòng "Đáp án:", "Đáp số:", "Trả lời:", "ĐS:".
 * Câu nào chưa chắc chắn được đánh dấu needsReview kèm lí do để giáo viên rà.
 */
import JSZip from 'jszip'
import { XMLParser } from 'fast-xml-parser'
import type { MCQOption, QuestionPart, TrueFalseOption } from './types'
import { attr, child, decodeEntities, kids, ommlToLatex, tagOf } from './ommlToLatex'
import type { XNode } from './ommlToLatex'

// Vite chỉ thay giá trị lúc build khi gặp đúng cú pháp import.meta.env.VITE_… (không dùng ?.)
const MATHTYPE_SERVER_URL: string = (import.meta.env.VITE_MATHTYPE_SERVER_URL || '').replace(/\/+$/, '')

export interface DraftQuestionData {
  key: string
  order_index: number
  part: QuestionPart
  content_html: string
  options: MCQOption[] | TrueFalseOption[]
  correct_answer: string
  explanation_html: string
  points: number
  needsReview: boolean
  reviewNote: string
}

export interface ParseWordResult {
  questions: DraftQuestionData[]
  mathTypeDetected: boolean
  mathTypeServerConfigured: boolean
  mathTypeTotal: number
  mathTypeConvertedCount: number
}

export interface ParseOptions {
  /** báo tiến độ (máy chủ MathType có thể cần 1–2 phút để khởi động) */
  onProgress?: (msg: string) => void
  /** thu nhỏ ảnh trước khi nhúng vào đề */
  shrink?: (dataUrl: string) => Promise<string>
}

// Kí hiệu nội bộ (vùng riêng Unicode): \uE000<số>\uE001 = chỗ chèn HTML (ảnh, bảng, chỉ số); \uE010 = bắt đầu chữ gạch chân
const TOK = /\uE000(\d+)\uE001/g
const UL = '\uE010'
const noUL = (s: string) => s.replace(/\uE010/g, '')

const BAD_FORMULA = '<mark>[công thức chưa đọc được]</mark>'
const BAD_IMAGE = '<mark>[hình dạng WMF/EMF – chèn lại bằng ảnh PNG]</mark>'

// ==================================================================
// CHUẨN HOÁ VĂN BẢN
// ==================================================================
function normalize(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\\\[([\s\S]*?)\\\]/g, (_, m) => `$$${m}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_, m) => `$${m}$`)
    .replace(/\\begin\{align\*?\}/g, '\\begin{aligned}')
    .replace(/\\end\{align\*?\}/g, '\\end{aligned}')
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\$ (?=[.,;:?!)])/g, '$')
    .replace(/\( \$/g, '($')
    .trim()
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')

/** Đáp số: "$22{,}9$" → "22,9"; "\dfrac{1}{2}" → "1/2"; "280 (nghìn đồng)." → "280". Không phải số → null */
export function cleanNumber(raw: string): string | null {
  let s = raw
    .replace(TOK, '')
    .replace(/\\(?:left|right|displaystyle|,|;|!|:| |mathrm|text|quad)/g, '')
    .replace(/\\[dt]?frac\s*\{([^{}]+)\}\s*\{([^{}]+)\}/g, '$1/$2')
    .replace(/\\approx|≈/g, '')
    .replace(/[${}\s\u00a0~]/g, '')
    .replace(/[−–]/g, '-')
    .replace(/^=+/, '')
  // "S=12", "a=86" → lấy vế phải
  s = s.replace(/^[A-Za-z][\w()]{0,6}=(?=[-+\d])/, '')
  const m = s.match(/^([-+]?\d+(?:[.,]\d+)?(?:\/\d+(?:[.,]\d+)?)?)(.*)$/)
  if (!m) return null
  // phần còn lại chỉ được là dấu câu hoặc đơn vị; "2x+1", "3\pi", "2^5" không phải đáp số thuần
  if (m[2] && !/^(?:[.;]|%|\\%|°|\([^)]*\)\.?|[\p{L}]{1,}[\p{L}\d/²³]*\.?)$/u.test(m[2])) return null
  if (/^[a-z](?![\p{L}])/u.test(m[2]) && !/^[gmls]/.test(m[2])) return null
  return m[1].replace(/^\+/, '').replace('.', ',')
}

// ==================================================================
// ĐỌC XML → DÒNG VĂN BẢN
// ==================================================================
interface Line {
  text: string
  /** như text nhưng còn kí hiệu \uE010 trước chỗ gạch chân */
  marked: string
  /** dòng chỉ gồm ảnh / bảng */
  only: boolean
  /** nội dung các ô nếu là bảng (để dò bảng đáp án) */
  cells?: string[][]
}

interface Level { fmt: string; text: string; start: number }
interface Ctx {
  html: string[]
  ole: Map<string, string>
  media: Map<string, string>
  nums: Map<string, { abs: string; levels: Record<number, Level> }>
  styleNum: Map<string, { numId: string; ilvl: number }>
  counters: Map<string, number[]>
}

const roman = (n: number) => {
  let o = ''
  for (const [v, s] of [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']] as [number, string][]) while (n >= v) { o += s; n -= v }
  return o
}
const fmtNum = (n: number, f: string) =>
  f === 'upperLetter' ? String.fromCharCode(64 + ((n - 1) % 26) + 1) : f === 'lowerLetter' ? String.fromCharCode(96 + ((n - 1) % 26) + 1) : f === 'upperRoman' ? roman(n) : f === 'lowerRoman' ? roman(n).toLowerCase() : String(n)

/** Nhãn đánh số tự động ("Câu 1.", "A.", "a)") của đoạn văn */
function autoLabel(p: XNode, c: Ctx): string {
  const pPr = child(p, 'w:pPr')
  const np = child(pPr, 'w:numPr')
  const st = c.styleNum.get(attr(child(pPr, 'w:pStyle'), 'w:val') || '')
  const numId = attr(child(np, 'w:numId'), 'w:val') ?? st?.numId
  if (!numId || numId === '0') return ''
  const lv = +(attr(child(np, 'w:ilvl'), 'w:val') ?? st?.ilvl ?? 0)
  const def = c.nums.get(numId)
  const L = def?.levels[lv]
  if (!def || !L) return ''
  // các danh sách dùng chung định nghĩa đếm tiếp nhau, trừ khi danh sách mới khai báo bắt đầu lại
  const cnt = c.counters.get(def.abs) || []
  cnt[lv] = cnt[lv] === undefined ? L.start : cnt[lv] + 1
  cnt.length = lv + 1
  c.counters.set(def.abs, cnt)
  if (L.fmt === 'bullet' || L.fmt === 'none') return ''
  return L.text.replace(/%(\d)/g, (_, d) => fmtNum(cnt[+d - 1] ?? def.levels[+d - 1]?.start ?? 1, def.levels[+d - 1]?.fmt || 'decimal'))
}

function parseNumbering(xml: XNode[] | null, styles: XNode[] | null, c: Ctx) {
  const root = xml?.find((n) => tagOf(n) === 'w:numbering')
  const readLevel = (l: XNode): Level => ({
    fmt: attr(child(l, 'w:numFmt'), 'w:val') || 'decimal',
    text: decodeEntities(attr(child(l, 'w:lvlText'), 'w:val') || ''),
    start: +(attr(child(l, 'w:start'), 'w:val') || 1),
  })
  const abs = new Map<string, Record<number, Level>>()
  for (const n of kids(root)) {
    if (tagOf(n) !== 'w:abstractNum') continue
    const lv: Record<number, Level> = {}
    for (const l of kids(n)) if (tagOf(l) === 'w:lvl') lv[+(attr(l, 'w:ilvl') || 0)] = readLevel(l)
    abs.set(attr(n, 'w:abstractNumId') || '', lv)
  }
  for (const n of kids(root)) {
    if (tagOf(n) !== 'w:num') continue
    const id = attr(n, 'w:numId') || ''
    const a = attr(child(n, 'w:abstractNumId'), 'w:val') || ''
    const levels = { ...(abs.get(a) || {}) }
    let restart = false
    for (const o of kids(n)) {
      if (tagOf(o) !== 'w:lvlOverride') continue
      const i = +(attr(o, 'w:ilvl') || 0)
      const l = child(o, 'w:lvl')
      if (l) levels[i] = readLevel(l)
      const so = attr(child(o, 'w:startOverride'), 'w:val')
      if (so !== undefined && levels[i]) {
        levels[i] = { ...levels[i], start: +so }
        restart = true
      }
    }
    c.nums.set(id, { abs: restart ? `num${id}` : a, levels })
  }
  for (const s of kids(styles?.find((n) => tagOf(n) === 'w:styles'))) {
    if (tagOf(s) !== 'w:style') continue
    const np = child(child(s, 'w:pPr'), 'w:numPr')
    const numId = attr(child(np, 'w:numId'), 'w:val')
    if (numId) c.styleNum.set(attr(s, 'w:styleId') || '', { numId, ilvl: +(attr(child(np, 'w:ilvl'), 'w:val') || 0) })
  }
}

function find(n: XNode, tag: string): XNode | undefined {
  if (tagOf(n) === tag) return n
  for (const c of kids(n)) {
    const r = find(c, tag)
    if (r) return r
  }
  return undefined
}

function paraText(p: XNode, c: Ctx): string {
  let out = ''
  let afterMath = false
  const put = (s: string) => {
    if (!s) return
    if (afterMath && /^[\p{L}\d$(]/u.test(noUL(s))) out += ' '
    afterMath = false
    out += s
  }
  const math = (latex: string) => {
    const s = latex.replace(/\s*\n\s*/g, ' ').trim()
    if (!s) return
    if (out && !/[\s(]$/.test(out)) out += ' '
    out += /^\$[\s\S]*\$$/.test(s) ? s : `$${s}$`
    afterMath = true
  }
  const token = (h: string) => {
    c.html.push(h)
    put(`\uE000${c.html.length - 1}\uE001`)
  }
  const image = (rid: string | undefined) => {
    const src = rid && c.media.get(rid)
    if (src === undefined || src === '') return
    token(src === 'legacy' ? BAD_IMAGE : `<img src="${src}" style="max-width:100%">`)
  }
  const walk = (n: XNode, fmt: { u: boolean; v: string }) => {
    const t = tagOf(n)
    switch (t) {
      case 'w:pPr': case 'w:rPr': case 'w:del': case 'w:moveFrom': case 'w:instrText': case 'w:txbxContent': case '#text':
        return
      case 'w:r': {
        const pr = child(n, 'w:rPr')
        const u = child(pr, 'w:u')
        const f = { u: !!u && attr(u, 'w:val') !== 'none', v: attr(child(pr, 'w:vertAlign'), 'w:val') || '' }
        kids(n).forEach((k) => walk(k, f))
        return
      }
      case 'w:t': {
        const s = kids(n).map((k) => decodeEntities(String(k['#text'] ?? ''))).join('')
        if (fmt.v === 'superscript' && s.trim()) return token(`<sup>${escapeHtml(s)}</sup>`)
        if (fmt.v === 'subscript' && s.trim()) return token(`<sub>${escapeHtml(s)}</sub>`)
        return put(fmt.u && s.trim() ? s.replace(/\S/, (m) => UL + m) : s)
      }
      case 'w:tab': return put('\t')
      case 'w:br': case 'w:cr': return attr(n, 'w:type') === 'page' ? undefined : put('\n')
      case 'w:noBreakHyphen': return put('-')
      case 'm:oMath': return math(ommlToLatex(n))
      case 'w:object': {
        const o = find(n, 'o:OLEObject')
        if (!o) return image(attr(find(n, 'v:imagedata'), 'r:id'))
        const rid = attr(o, 'r:id') || ''
        const latex = c.ole.get(rid)
        if (latex) return math(latex)
        // không chuyển được: dùng ảnh xem trước nếu trình duyệt hiện được, không thì báo rõ (không bỏ im lặng)
        const pv = c.media.get(attr(find(n, 'v:imagedata'), 'r:id') || '')
        return token(pv && pv !== 'legacy' ? `<img src="${pv}">` : BAD_FORMULA)
      }
      case 'w:drawing': return image(attr(find(n, 'a:blip'), 'r:embed'))
      case 'w:pict': return image(attr(find(n, 'v:imagedata'), 'r:id'))
      case 'mc:AlternateContent': {
        const ch = child(n, 'mc:Choice')
        const fb = child(n, 'mc:Fallback')
        const pick = ch && (find(ch, 'a:blip') || !fb) ? ch : fb
        if (pick) kids(pick).forEach((k) => walk(k, fmt))
        return
      }
      default:
        kids(n).forEach((k) => walk(k, fmt))
    }
  }
  const label = autoLabel(p, c)
  if (label) {
    const u = child(child(child(p, 'w:pPr'), 'w:rPr'), 'w:u')
    put(`${u && attr(u, 'w:val') !== 'none' ? UL : ''}${label} `)
  }
  kids(p).forEach((k) => walk(k, { u: false, v: '' }))
  return out
}

function toLines(raw: string): Line[] {
  return raw
    .split('\n')
    .map((s) => {
      const marked = normalize(s)
      const text = normalize(noUL(marked))
      return { marked, text, only: !!text && !text.replace(TOK, '').trim() }
    })
    .filter((l) => l.text)
}

/** Bảng dùng để dàn trang (chứa "Câu 1.", "A. …") → đọc như văn bản; bảng số liệu → bảng HTML */
const LAYOUT_CELL = /^(?:Câu\s*\d+\s*[.:]|[A-D]\s*[.)]\s*\S|[a-d]\)\s*\S|PHẦN\s+[IVX\d]+)/u

function blockLines(nodes: XNode[], c: Ctx): Line[] {
  const out: Line[] = []
  for (const n of nodes) {
    const t = tagOf(n)
    if (t === 'w:p') out.push(...toLines(paraText(n, c)))
    else if (t === 'w:tbl') {
      const rows = kids(n).filter((r) => tagOf(r) === 'w:tr').map((r) => kids(r).filter((x) => tagOf(x) === 'w:tc').map((tc) => ({ tc, lines: blockLines(kids(tc), c) })))
      const cells = rows.map((r) => r.map((x) => x.lines.map((l) => l.text).join(' ')))
      const flat = rows.flat()
      if (flat.length <= 1 || flat.some((x) => x.lines.some((l) => LAYOUT_CELL.test(l.text)))) {
        out.push(...flat.flatMap((x) => x.lines))
        continue
      }
      if (!flat.some((x) => x.lines.length)) continue
      const h = rows
        .map((r) => '<tr>' + r.map(({ tc, lines }) => {
          const span = +(attr(child(child(tc, 'w:tcPr'), 'w:gridSpan'), 'w:val') || 1)
          return `<td${span > 1 ? ` colspan="${span}"` : ''}>${lines.map((l) => fill(escapeHtml(l.text), c)).join('<br/>')}</td>`
        }).join('') + '</tr>')
        .join('')
      c.html.push(`<table class="tt-tbl">${h}</table>`)
      const tk = `\uE000${c.html.length - 1}\uE001`
      out.push({ text: tk, marked: tk, only: true, cells })
    } else if (t === 'w:sdt' || t === 'w:sdtContent' || t === 'w:ins' || t === 'w:customXml') out.push(...blockLines(kids(n), c))
  }
  return out
}

/** Thay kí hiệu nội bộ bằng HTML thật */
const fill = (s: string, c: Ctx): string => noUL(s).replace(TOK, (_, i) => c.html[+i] || '')

// ==================================================================
// MÁY CHỦ MATHTYPE
// ==================================================================
async function convertOle(items: { id: string; ole_b64: string }[], say: (m: string) => void): Promise<Map<string, string>> {
  const map = new Map<string, string>()
  const timed = async (url: string, ms: number, init?: RequestInit) => {
    const ac = new AbortController()
    const t = setTimeout(() => ac.abort(), ms)
    try {
      return await fetch(url, { ...init, signal: ac.signal })
    } finally {
      clearTimeout(t)
    }
  }
  try {
    say('Đang khởi động máy chủ công thức MathType (lần đầu có thể mất 1–2 phút)…')
    // máy chủ miễn phí tự ngủ khi không dùng: gọi đánh thức trước, thử lại một lần nếu chưa kịp dậy
    await timed(`${MATHTYPE_SERVER_URL}/health`, 90_000).catch(() => timed(`${MATHTYPE_SERVER_URL}/health`, 60_000))
  } catch {
    return map
  }
  let todo = items
  for (let round = 0; round < 2 && todo.length; round++) {
    // chia lô để file nhiều công thức không bị quá giờ
    for (let i = 0; i < todo.length; i += 150) {
      say(`Đang chuyển công thức MathType: ${map.size}/${items.length}…`)
      try {
        const res = await timed(`${MATHTYPE_SERVER_URL}/v1/convert`, 120_000, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ items: todo.slice(i, i + 150), wrap: true }),
        })
        if (!res.ok) continue
        const data = await res.json()
        for (const r of data.results || []) if (r.id && r.latex && !r.error) map.set(r.id, String(r.latex).trim())
      } catch {
        /* lô này lỗi — vòng sau thử lại */
      }
    }
    todo = items.filter((x) => !map.has(x.id))
  }
  return map
}

// ==================================================================
// TÁCH CÂU HỎI
// ==================================================================
interface Raw {
  number: number
  part: QuestionPart
  text: string[]
  options: { key: string; text: string; underlined: boolean }[]
  answer: string
  sol: string[]
  /** kết luận Đúng/Sai đọc được trong lời giải */
  tf: Record<string, boolean>
  inSol: boolean
}

const HEAD = /^PH[ẦA]N\s*(IV|III|II|I|[1-4]|[A-D])(?![\p{L}\d])/iu
const HEAD2 = /^(?:(?:[A-D]|IV|I{1,3}|[1-4])\s*[.):-]\s*)?(?:CÂU\s+)?(?:TRẮC NGHIỆM|TỰ LUẬN|TRẢ LỜI NGẮN|ĐÚNG\s*[/,-]?\s*SAI)(?![\p{Ll}])/u
const END = /^[-–—_.*=\s]*HẾT[-–—_.*=\s]*$/iu
const CAU = /^(?:Câu|Question)\s*(\d+)\s*((?:[[(][^\])]{0,40}[\])]\s*)*)([.:)])?\s*(.*)$/isu
const SOL = /^(?:Lời\s*giải|Hướng\s*dẫn\s*(?:giải|chấm)?|Giải(?:\s*chi\s*tiết)?(?=\s*[:.]?\s*$))(?:\s*chi\s*tiết)?\s*[:.]?\s*(.*)$/isu
const PICK_LINE = /^(?:Vậy\s*)?(?:Đáp\s*án(?:\s*đúng)?(?:\s*là)?|Chọn(?:\s*(?:đáp|phương)\s*án)?)\s*:?\s*\$?([A-D])\$?\s*[.;]?\s*$/iu
const PICK_TAIL = /[Cc]họn\s*(?:(?:đáp|phương)\s*án)?\s*:?\s*\$?([A-D])\$?\s*[.;]?\s*$/u
const ANS = /^[*\s]*(?:Đáp\s*(?:án|số)|ĐS|Trả\s*lời|Kết\s*quả|KQ)(?:\s*đúng)?\s*[:=]\s*(.+)$/isu
const ANS_LOOSE = /^[*\s]*Đáp\s*(?:án|số)\s+([-+$\d].*)$/isu

function headPart(t: string): QuestionPart | null {
  const m = t.match(HEAD)
  if (!m && !HEAD2.test(t)) return null
  if (/tự\s*luận/iu.test(t)) return 'essay'
  if (/đúng\s*[/,-]?\s*(?:hoặc\s*)?sai/iu.test(t) && !/nhiều\s*(?:phương\s*án|lựa\s*chọn)/iu.test(t)) return 'true_false'
  if (/trả\s*lời\s*ngắn/iu.test(t)) return 'short_answer'
  if (/trắc\s*nghiệm|lựa\s*chọn/iu.test(t)) return 'mcq'
  const k = (m?.[1] || '').toUpperCase()
  return ({ I: 'mcq', '1': 'mcq', A: 'mcq', II: 'true_false', '2': 'true_false', III: 'short_answer', '3': 'short_answer', IV: 'essay', '4': 'essay', B: 'essay' } as Record<string, QuestionPart>)[k] || null
}

/** Tách "A. … B. … C. … D. …" trên một dòng (đủ 4 hay chỉ 1–2 phương án đều được), bỏ qua phần nằm trong $…$ */
function splitOptions(marked: string, expect: number): { key: string; text: string; underlined: boolean }[] | null {
  const L = ['A', 'B', 'C', 'D']
  const pos: { at: number; from: number; ul: boolean }[] = []
  let inMath = false
  for (let i = 0; i < marked.length; i++) {
    if (marked[i] === '$' && marked[i - 1] !== '\\') inMath = !inMath
    if (inMath || expect + pos.length > 3 || marked[i] !== L[expect + pos.length]) continue
    const before = noUL(marked.slice(0, i))
    if (before ? !/[\s\uE001.;]$/.test(before) : false) continue
    const m = noUL(marked.slice(i + 1, i + 5)).match(/^\s?[.)]/)
    if (!m) continue
    if (!pos.length && before.trim()) return null // dòng phải bắt đầu bằng phương án
    pos.push({ at: i, from: marked.indexOf(m[0].trim(), i + 1) + 1, ul: marked[i - 1] === UL })
  }
  if (!pos.length) return null
  const segs = pos.map((p, k) => marked.slice(p.from, k + 1 < pos.length ? pos[k + 1].at : undefined))
  // gạch chân đúng chữ cái là chắc nhất; nếu không có, chấp nhận khi đúng một phương án có nội dung gạch chân
  const strong = pos.some((p) => p.ul)
  const weak = segs.map((s) => s.replace(/\uE010$/, '').includes(UL))
  return pos.map((p, k) => ({
    key: L[expect + k],
    text: normalize(noUL(segs[k])).replace(/\s*[.;]$/, ''),
    underlined: strong ? p.ul : weak.filter(Boolean).length === 1 && weak[k],
  }))
}

function noteTf(q: Raw, t: string) {
  const m = t.match(/^([a-d])\s*[).:]\s*(?:(?:Mệnh\s*đề|Khẳng\s*định|Ý)\s*(?:này\s*)?)?(?:(đúng|sai)(?!\p{L})|([ĐS])\s*[.;]?\s*$)/iu)
  if (m) {
    q.tf[m[1].toLowerCase()] ??= /^đ/iu.test(m[2] || m[3])
    return
  }
  for (const v of t.matchAll(/(?:vậy|nên|suy ra|mệnh đề|khẳng định|ý|câu)\s*([a-d])\s*\)?\s*(?:là\s*)?(?:(?:mệnh đề|khẳng định)\s*)?(đúng|sai)(?!\p{L})/giu)) q.tf[v[1].toLowerCase()] ??= /^đ/iu.test(v[2])
}

function parseQuestions(lines: Line[]): Raw[] {
  const out: Raw[] = []
  let part: QuestionPart = 'mcq'
  let headed = false
  let q: Raw | null = null
  const close = () => {
    if (!q) return
    // đề không ghi "PHẦN …": đoán dạng câu theo cấu trúc
    if (!headed) q.part = q.options.some((o) => /[A-D]/.test(o.key)) ? 'mcq' : q.options.length >= 2 ? 'true_false' : q.answer ? 'short_answer' : 'essay'
    out.push(q)
    q = null
  }
  for (const ln of lines) {
    const t = ln.text
    const h = headPart(t)
    if (h && !(q?.inSol && !HEAD.test(t))) {
      close()
      part = h
      headed = true
      continue
    }
    const cm = t.match(CAU)
    // "Câu 3" đứng một mình trong lời giải của chính câu 3 chỉ là tiêu đề nhắc lại
    if (cm && (cm[3] || cm[2] || !cm[4]) && !(q?.inSol && q.number === +cm[1])) {
      close()
      q = { number: +cm[1], part, text: [], options: [], answer: '', sol: [], tf: {}, inSol: false }
      if (cm[4].trim()) q.text.push(cm[4].trim())
      continue
    }
    if (!q) continue
    const sm = t.match(SOL)
    if (sm && !q.inSol) {
      q.inSol = true
      if (sm[1].trim()) {
        const pick = sm[1].match(PICK_LINE)
        if (q.part === 'mcq' && pick) q.answer ||= pick[1].toUpperCase()
        else q.sol.push(sm[1].trim())
      }
      continue
    }
    const mc = q.part === 'mcq' || !headed
    if (mc && (q.inSol || q.options.length >= 2)) {
      const p = t.match(PICK_LINE)
      if (p) {
        q.answer ||= p[1].toUpperCase()
        q.inSol = true
        continue
      }
      const tail = q.inSol && t.match(PICK_TAIL)
      if (tail) q.answer ||= tail[1]
    }
    if (q.part === 'short_answer' || !headed) {
      const a = t.match(ANS) || t.match(ANS_LOOSE)
      if (a && !q.options.length) {
        const vals = a[1].split(';').map((x) => cleanNumber(x))
        if (!q.answer || !cleanNumber(q.answer)) q.answer = vals.every((x) => x !== null) ? vals.join(';') : normalize(a[1]).replace(/[.;]$/, '')
        continue
      }
    }
    if (q.inSol) {
      if (q.part === 'true_false' || !headed) noteTf(q, t)
      q.sol.push(t)
      continue
    }
    if (mc && !ln.only && !q.options.some((o) => /[a-d]/.test(o.key))) {
      const o = splitOptions(ln.marked, q.options.length)
      if (o) {
        q.options.push(...o)
        continue
      }
    }
    if (q.part === 'true_false' || (!headed && !q.options.some((o) => /[A-D]/.test(o.key)))) {
      const s = t.match(/^([a-d])\s*[).]\s*(.*)$/su)
      if (s && s[1] === 'abcd'[q.options.length]) {
        q.options.push({ key: s[1], text: s[2].trim(), underlined: ln.marked.includes(UL) })
        continue
      }
    }
    const last = q.options[q.options.length - 1]
    if (!last) q.text.push(t)
    else if (ln.only) {
      // ảnh/bảng sau phương án: của phương án nếu phương án còn trống, ngược lại là hình của câu hỏi
      if (!last.text) last.text = t
      else q.text.push(t)
    } else if (/^\(/.test(t)) q.text.push(t) // ghi chú chung: "(Kết quả làm tròn…)"
    else {
      last.text = `${last.text} ${t}`.trim()
      if (ln.marked.includes(UL)) last.underlined ||= q.part === 'true_false'
    }
  }
  close()
  return out
}

/** Bảng đáp án cuối đề: "1.A 2.B 3.C" hoặc bảng 2 hàng (số câu / đáp án) */
function answerKey(lines: Line[]): Record<number, string> {
  const key: Record<number, string> = {}
  for (const l of lines) {
    if (l.cells) {
      for (let r = 0; r + 1 < l.cells.length; r++) {
        const a = l.cells[r]
        const b = l.cells[r + 1]
        a.forEach((x, i) => {
          const n = x.match(/^(?:Câu\s*)?(\d{1,2})\.?$/iu)
          const v = (b[i] || '').match(/^([A-D])\.?$/)
          if (n && v) key[+n[1]] ??= v[1]
        })
      }
    }
    const src = l.cells ? l.cells.flat().join(' ') : l.text
    const hits = [...src.matchAll(/(?:^|\s)(\d{1,2})\s*[.:)-]?\s*([A-D])(?=\s|[.;,]|$)/gu)]
    if (hits.length >= 3) for (const m of hits) key[+m[1]] ??= m[2]
  }
  return key
}

function toDraft(q: Raw, index: number, c: Ctx): DraftQuestionData {
  const H = (s: string) => fill(escapeHtml(s), c)
  // bảng/ảnh đứng riêng dòng, không cần thêm <br>
  const J = (a: string[]) => H(a.join('\n')).replace(/<br\/>(?=<table)/g, '').replace(/(<\/table>)<br\/>/g, '$1')
  const notes: string[] = []
  const content_html = J(q.text)
  const explanation_html = J(q.sol)
  let options: MCQOption[] | TrueFalseOption[] = []
  let correct_answer = ''
  let points = 0.25
  if (q.part === 'mcq') {
    options = ['A', 'B', 'C', 'D'].map((key) => ({ key, html: H(q.options.find((o) => o.key === key)?.text || '') }))
    const ul = q.options.filter((o) => o.underlined)
    const u = ul.length === 1 ? ul[0].key : ''
    correct_answer = q.answer || u || ''
    if (!correct_answer) notes.push('chưa nhận ra đáp án')
    else if (q.answer && u && u !== q.answer) notes.push(`gạch chân ${u} nhưng lời giải chọn ${q.answer}`)
    if (options.some((o) => !o.html)) notes.push('thiếu phương án')
  } else if (q.part === 'true_false') {
    points = 1
    const ul = q.options.some((o) => o.underlined)
    const said = Object.keys(q.tf).length
    options = ['a', 'b', 'c', 'd'].map((key) => {
      const o = q.options.find((x) => x.key === key)
      return { key, html: H(o?.text || ''), correct: ul ? !!o?.underlined : !!q.tf[key] }
    })
    if (!ul && said < 4) notes.push(said ? 'lời giải chưa kết luận đủ 4 ý' : 'chưa nhận ra ý đúng/sai')
    const diff = ul ? (options as TrueFalseOption[]).filter((o) => q.tf[o.key] !== undefined && q.tf[o.key] !== o.correct).map((o) => o.key) : []
    if (diff.length) notes.push(`ý ${diff.join(', ')}: gạch chân và lời giải không khớp`)
    if (options.some((o) => !o.html)) notes.push('thiếu ý a, b, c, d')
  } else if (q.part === 'short_answer') {
    points = 0.5
    correct_answer = noUL(q.answer).replace(TOK, '').trim()
    if (!correct_answer) notes.push('chưa có đáp số')
    else if (correct_answer.split(';').some((x) => cleanNumber(x) === null)) notes.push('đáp số không phải dạng số')
  } else points = 1
  const all = [content_html, explanation_html, ...options.map((o) => o.html)].join(' ')
  if (all.includes(BAD_FORMULA)) notes.push('có công thức chưa đọc được')
  if (all.includes(BAD_IMAGE)) notes.push('có hình WMF/EMF')
  if ((all.match(/\\left(?![a-z])/g) || []).length !== (all.match(/\\right(?![a-z])/g) || []).length) notes.push('công thức thiếu ngoặc')
  if (!content_html) notes.push('thiếu nội dung câu hỏi')
  return { key: `q_${index}`, order_index: index + 1, part: q.part, content_html, options, correct_answer, explanation_html, points, needsReview: notes.length > 0, reviewNote: notes.join('; ') }
}

// ==================================================================
// HÀM CHÍNH
// ==================================================================
export async function parseWordExam(file: File, opt: ParseOptions = {}): Promise<ParseWordResult> {
  const say = opt.onProgress || (() => {})
  if (/\.doc$/i.test(file.name)) throw new Error('đây là file .doc đời cũ. Mở bằng Word rồi chọn "Lưu thành" (Save As) → .docx.')
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    throw new Error('file bị hỏng hoặc không phải .docx.')
  }
  const xp = new XMLParser({ preserveOrder: true, ignoreAttributes: false, attributeNamePrefix: '@_', trimValues: false, parseTagValue: false, parseAttributeValue: false, processEntities: false })
  const read = async (p: string): Promise<XNode[] | null> => {
    const s = await zip.file(p)?.async('string')
    return s ? (xp.parse(s) as XNode[]) : null
  }
  const doc = await read('word/document.xml')
  if (!doc) throw new Error('không tìm thấy nội dung văn bản trong file.')

  const c: Ctx = { html: [], ole: new Map(), media: new Map(), nums: new Map(), styleNum: new Map(), counters: new Map() }
  parseNumbering(await read('word/numbering.xml'), await read('word/styles.xml'), c)

  const MIME: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', bmp: 'image/bmp', svg: 'image/svg+xml' }
  const oleItems: { id: string; ole_b64: string }[] = []
  const rels = await read('word/_rels/document.xml.rels')
  for (const r of kids(rels?.find((n) => tagOf(n) === 'Relationships'))) {
    const id = attr(r, 'Id') || ''
    const target = decodeEntities(attr(r, 'Target') || '')
    const path = target.startsWith('/') ? target.slice(1) : `word/${target.replace(/^\.\//, '')}`
    const f = zip.file(path)
    if (!f) continue
    if (/oleObject$/i.test(attr(r, 'Type') || '')) oleItems.push({ id, ole_b64: await f.async('base64') })
    else if (/\/image$/i.test(attr(r, 'Type') || '')) {
      const mime = MIME[path.split('.').pop()?.toLowerCase() || '']
      if (!mime) {
        c.media.set(id, 'legacy')
        continue
      }
      const url = `data:${mime};base64,${await f.async('base64')}`
      c.media.set(id, opt.shrink ? await opt.shrink(url).catch(() => url) : url)
    }
  }
  if (oleItems.length && MATHTYPE_SERVER_URL) c.ole = await convertOle(oleItems, say)

  say('Đang tách câu hỏi…')
  const lines = blockLines(kids(child(doc.find((n) => tagOf(n) === 'w:document'), 'w:body')), c)

  // Phần sau "HẾT" (hoặc sau khi "PHẦN I" xuất hiện lần hai) là đáp án / lời giải chi tiết
  const first = lines.findIndex((l) => headPart(l.text) === 'mcq')
  let cut = lines.findIndex((l) => END.test(l.text))
  const again = lines.findIndex((l, i) => first >= 0 && i > first && HEAD.test(l.text) && headPart(l.text) === 'mcq')
  if (cut < 0 || (again > 0 && again < cut)) cut = again
  const main = cut > 0 ? lines.slice(0, cut) : lines
  const tail = cut > 0 ? lines.slice(cut) : []

  const raws = parseQuestions(main)
  const extra = tail.length ? parseQuestions(tail) : []
  for (const e of extra) {
    const q = raws.find((x) => x.part === e.part && x.number === e.number)
    if (!q) continue
    const s = e.text.join(' ')
    if (!q.answer) q.answer = e.answer || (q.part === 'mcq' ? s.match(PICK_LINE)?.[1] || s.match(/^([A-D])\s*[.;]?$/)?.[1] || '' : '')
    for (const o of e.options) if (o.underlined) { const z = q.options.find((x) => x.key === o.key); if (z) z.underlined = true }
    q.tf = { ...e.tf, ...q.tf }
    if (!q.sol.length) q.sol = e.sol
  }
  if (raws.some((q) => q.part === 'mcq' && !q.answer && !q.options.some((o) => o.underlined))) {
    const key = answerKey(tail.length ? tail : main.slice(-12))
    for (const q of raws) if (q.part === 'mcq' && !q.answer && !q.options.some((o) => o.underlined)) q.answer = key[q.number] || ''
  }

  const order: QuestionPart[] = ['mcq', 'true_false', 'short_answer', 'essay']
  const sorted = order.flatMap((p) => raws.filter((q) => q.part === p))
  return {
    questions: sorted.map((q, i) => toDraft(q, i, c)),
    mathTypeDetected: oleItems.length > 0,
    mathTypeServerConfigured: !!MATHTYPE_SERVER_URL,
    mathTypeTotal: oleItems.length,
    mathTypeConvertedCount: c.ole.size,
  }
}
