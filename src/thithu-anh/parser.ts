/**
 * ĐỌC ĐỀ TIẾNG ANH TỪ XML CỦA FILE WORD (word/document.xml) — hàm thuần, không phụ thuộc trình duyệt.
 *
 * Quy ước (xem thêm file "De_mau_Tieng_Anh_chuan.docx"):
 *  • "PART A" / "PART B" mở từng phần; mỗi nhóm bài bắt đầu bằng dòng LỜI DẪN ("Mark the letter…", "Read the following…",
 *    "Give the correct form…", "Rewrite each…"). Dạng bài được nhận từ lời dẫn, hoặc ép bằng thẻ đầu dòng:
 *    [PRON] [STRESS] [GV] [ARRANGE] [CLOZE] [READING] [WORDFORM] [REWRITE].
 *  • Câu hỏi bắt đầu bằng "Question N." (hoặc "Câu N."); phương án "A. B. C. D." trên cùng dòng hoặc nhiều dòng.
 *  • Giữ nguyên gạch chân / in đậm / in nghiêng của Word thành <u> <b> <i> (gạch chân dùng cho câu phát âm).
 *  • Đáp án Phần A: bảng đáp án cuối file ("Answer 1: A", "1. A", bảng 2 dòng số/chữ), hoặc tô ĐỎ / tô nổi chữ cái đáp án đúng
 *    (A. B. C. D.), hoặc gạch chân CHÍNH chữ cái A./B./C./D. (không gạch cả phương án).
 *  • Đáp án Phần B: "Answer 40: đáp án 1 | đáp án 2" (ngăn nhiều đáp án chấp nhận được bằng dấu |).
 */
import type { EngGroup, EngKind, EngOption, EngPart, EngQuestion, ParsedEngExam, ParseWarning } from './types'

// ---------------------------------------------------------------------------------------------
// 1. XML → khối (đoạn văn / hàng bảng) gồm các "run" có định dạng
// ---------------------------------------------------------------------------------------------
interface Run {
  t: string
  b: boolean
  i: boolean
  u: boolean
  red: boolean
  hl: boolean
  sup: boolean
  sub: boolean
}
interface Block {
  runs: Run[]
  text: string
  /** hàng của bảng: các ô */
  cells?: string[]
}

const decode = (s: string) =>
  s
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&amp;/g, '&')

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function flag(rpr: string, tag: string): boolean {
  const m = new RegExp(`<w:${tag}(?:\\s[^>]*)?/?>`).exec(rpr)
  if (!m) return false
  const v = /w:val="([^"]*)"/.exec(m[0])
  return !(v && /^(0|false|none|off)$/i.test(v[1]))
}

function isRed(hex: string): boolean {
  if (!/^[0-9a-fA-F]{6}$/.test(hex)) return false
  const r = parseInt(hex.slice(0, 2), 16)
  const g = parseInt(hex.slice(2, 4), 16)
  const b = parseInt(hex.slice(4, 6), 16)
  return r >= 0xb0 && g <= 0x70 && b <= 0x70
}

function parseRuns(pXml: string): Run[] {
  const xml = pXml.replace(/<w:del\b[\s\S]*?<\/w:del>/g, '')
  const runs: Run[] = []
  const re = /<w:r(?:\s[^>]*)?>([\s\S]*?)<\/w:r>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) {
    const body = m[1]
    const rprM = /<w:rPr>([\s\S]*?)<\/w:rPr>/.exec(body)
    const rpr = rprM ? rprM[1] : ''
    const col = /<w:color\s[^>]*w:val="([0-9a-fA-F]{6}|auto)"/.exec(rpr)
    const va = /<w:vertAlign\s[^>]*w:val="(superscript|subscript)"/.exec(rpr)
    const hlM = /<w:highlight\s[^>]*w:val="([^"]*)"/.exec(rpr)
    const shd = /<w:shd\s[^>]*w:fill="([0-9a-fA-F]{6})"/.exec(rpr)
    let t = ''
    const tok = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:tab\s*\/>|<w:br(?:\s[^>]*)?\/>/g
    let k: RegExpExecArray | null
    while ((k = tok.exec(body))) {
      if (k[0].startsWith('<w:tab')) t += '\t'
      else if (k[0].startsWith('<w:br')) {
        if (!/w:type="page"/.test(k[0])) t += '\n'
      } else t += decode(k[1])
    }
    if (!t) continue
    runs.push({
      t,
      b: flag(rpr, 'b'),
      i: flag(rpr, 'i'),
      u: flag(rpr, 'u'),
      red: !!col && isRed(col[1]),
      hl: (!!hlM && hlM[1] !== 'none') || (!!shd && !/^f{6}$/i.test(shd[1])),
      sup: !!va && va[1] === 'superscript',
      sub: !!va && va[1] === 'subscript',
    })
  }
  return runs
}

const textOf = (runs: Run[]) => runs.map((r) => r.t).join('')

function extractBlocks(xml: string): Block[] {
  const blocks: Block[] = []
  const body = /<w:body>([\s\S]*)<\/w:body>/.exec(xml)
  const src = body ? body[1] : xml
  const re = /<w:tbl>[\s\S]*?<\/w:tbl>|<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(src))) {
    if (m[0].startsWith('<w:tbl>')) {
      const rows = m[0].match(/<w:tr(?:\s[^>]*)?>[\s\S]*?<\/w:tr>/g) || []
      for (const row of rows) {
        const cells = (row.match(/<w:tc>[\s\S]*?<\/w:tc>/g) || []).map((c) =>
          (c.match(/<w:p(?:\s[^>]*)?>[\s\S]*?<\/w:p>/g) || []).map((p) => textOf(parseRuns(p)).trim()).join(' ').trim(),
        )
        // ô chứa đề (bảng bố cục tiêu đề) vẫn trả về như một khối văn bản
        blocks.push({ runs: [{ t: cells.join('\t'), b: false, i: false, u: false, red: false, hl: false, sup: false, sub: false }], text: cells.join('\t'), cells })
      }
    } else {
      const runs = parseRuns(m[0])
      blocks.push({ runs, text: textOf(runs) })
    }
  }
  for (const b of blocks) {
    // chuẩn hoá Unicode tổ hợp (tiếng Việt) để regex "TRƯỜNG", "SỞ", "ĐÁP ÁN" khớp
    b.text = b.text.normalize('NFC')
  }
  return blocks
}

// ---------------------------------------------------------------------------------------------
// 2. Cắt run → HTML (giữ <u> <b> <i>)
// ---------------------------------------------------------------------------------------------
const fmtKey = (r: Run) => `${+r.b}${+r.i}${+r.u}${+r.sup}${+r.sub}`

function htmlSlice(runs: Run[], start: number, end: number): string {
  const segs: { key: string; r: Run; t: string }[] = []
  let off = 0
  for (const r of runs) {
    const s = Math.max(start - off, 0)
    const e = Math.min(end - off, r.t.length)
    if (e > s) {
      const piece = r.t.slice(s, e)
      const key = fmtKey(r)
      const last = segs[segs.length - 1]
      if (last && last.key === key) last.t += piece
      else segs.push({ key, r, t: piece })
    }
    off += r.t.length
  }
  return segs
    .map(({ r, t }) => {
      let h = esc(t).replace(/\t/g, ' ').replace(/\n/g, '<br>')
      if (!h.trim()) return h
      // giữ khoảng trắng đầu/cuối NGOÀI thẻ để thẻ không bao khoảng trắng thừa
      const lead = /^\s*/.exec(h)![0]
      const trail = /\s*$/.exec(h)![0]
      h = h.slice(lead.length, h.length - trail.length)
      if (r.sup) h = `<sup>${h}</sup>`
      if (r.sub) h = `<sub>${h}</sub>`
      if (r.u) h = `<u>${h}</u>`
      if (r.i) h = `<i>${h}</i>`
      if (r.b) h = `<b>${h}</b>`
      return lead + h + trail
    })
    .join('')
}

/** Co khoảng [s,e) bỏ khoảng trắng hai đầu */
function trimRange(text: string, s: number, e: number): [number, number] {
  while (s < e && /\s/.test(text[s])) s++
  while (e > s && /\s/.test(text[e - 1])) e--
  return [s, e]
}
function html(runs: Run[], s = 0, e?: number): string {
  const text = textOf(runs)
  const [a, b] = trimRange(text, s, e ?? text.length)
  return htmlSlice(runs, a, b).replace(/(<br>)+$/g, '').replace(/^(<br>)+/g, '')
}

/** Nối nhiều khối thành một dãy run, ngăn cách bằng ký tự xuống dòng */
function joinRuns(parts: Run[][]): Run[] {
  const out: Run[] = []
  parts.forEach((p, i) => {
    if (i > 0) out.push({ t: '\n', b: false, i: false, u: false, red: false, hl: false, sup: false, sub: false })
    out.push(...p)
  })
  return out
}

// ---------------------------------------------------------------------------------------------
// 3. Nhận dạng lời dẫn / dạng bài
// ---------------------------------------------------------------------------------------------
const TAGS: Record<string, EngKind> = {
  PRON: 'pron', PRONUNCIATION: 'pron', STRESS: 'stress', GV: 'gv', GRAMMAR: 'gv', ARRANGE: 'arrange', ARRANGEMENT: 'arrange',
  CLOZE: 'cloze', READING: 'reading', WORDFORM: 'wordform', WORD_FORM: 'wordform', REWRITE: 'rewrite',
}
const KIND_PART: Record<EngKind, EngPart> = { pron: 'A', stress: 'A', gv: 'A', arrange: 'A', cloze: 'A', reading: 'A', wordform: 'B', rewrite: 'B' }

const INSTR_START = /^\s*(\[[A-Z_]+\]\s*)?(Mark the letter|Read the following|Give the correct form|Rewrite each|Complete each|Complete the|Choose the|Use the correct form|Put the verbs?|Circle the|Write the correct)/i

function classify(text: string): EngKind | null {
  const t = text.replace(/\s+/g, ' ')
  const tag = /^\s*\[([A-Za-z_]+)\]/.exec(t)
  if (tag && TAGS[tag[1].toUpperCase()]) return TAGS[tag[1].toUpperCase()]
  if (/underlined part/i.test(t)) return 'pron'
  if (/position of (the )?(primary )?stress|stress in each/i.test(t)) return 'stress'
  if (/arrangement|arrange|utterances or sentences|meaningful exchange/i.test(t)) return 'arrange'
  if (/numbered blanks|blanks? from \d+ to \d+|best fits each of/i.test(t)) return 'cloze'
  if (/correct form of the words?|word form|in brackets|in capitals?|given in capital/i.test(t)) return 'wordform'
  if (/read the following/i.test(t) && /(questions? from|each of the questions|following questions)/i.test(t)) return 'reading'
  if (/\brewrite\b|meaning stays|same meaning|closest meaning to the (original|given)/i.test(t)) return 'rewrite'
  if (/correct answer to each of the following|best answer|correct answer|correct option/i.test(t)) return 'gv'
  return null
}

const QSTART = /^\s*(?:Question|Câu|Cau)\s*(\d{1,3})\s*[.:)]?\s*/i
const PART_HEAD = /^\s*PART\s+([AB])\b/i
const ANSWER_HEAD = /^\s*(ANSWER\s*KEYS?|ANSWERS?\s*(?:TABLE|SHEET)?|BẢNG\s*ĐÁP\s*ÁN|ĐÁP\s*ÁN)\s*[:.]?\s*$/i
const ANSWER_LINE = /^\s*(?:Answer|Đáp án|ĐA)\s*(\d{1,3})\s*[:.\-–=)]\s*\S/i
const EXPL_LINE = /^\s*(?:Explanation|Giải thích|Lời giải)\s*(\d{1,3})\s*[:.\-–]\s*(.+)$/i
const END_LINE = /^\s*[-–—\s]*THE\s+END[-–—\s]*$/i

const num = (s: string) => parseFloat(s.replace(',', '.'))

// ---------------------------------------------------------------------------------------------
// 4. Đáp án
// ---------------------------------------------------------------------------------------------
function parseAnswerBlocks(blocks: Block[]): { ans: Map<number, string>; expl: Map<number, string> } {
  const ans = new Map<number, string>()
  const expl = new Map<number, string>()
  const pairOnly = /^[\s,;|]*(?:\d{1,3}\s*[.:)\-–=]?\s*[A-Da-d](?![A-Za-z]))(?:[\s,;|]+\d{1,3}\s*[.:)\-–=]?\s*[A-Da-d](?![A-Za-z]))*[\s,;|]*$/
  let pendingNums: number[] | null = null
  for (const b of blocks) {
    const text = b.text.replace(/\t/g, ' ').trim()
    if (!text) continue
    const ex = EXPL_LINE.exec(text)
    if (ex) {
      expl.set(+ex[1], ex[2].trim())
      continue
    }
    // hàng bảng
    if (b.cells) {
      const cells = b.cells.map((c) => c.trim())
      const numeric = (arr: string[]) => arr.length >= 1 && arr.every((c) => /^\d{1,3}$/.test(c))
      // hàng số câu (có thể có ô nhãn "Question"/"Câu" ở đầu)
      if (numeric(cells) && cells.length >= 3) {
        pendingNums = cells.map(Number)
        continue
      }
      if (cells.length >= 3 && !/^\d+$/.test(cells[0]) && numeric(cells.slice(1))) {
        pendingNums = cells.slice(1).map(Number)
        continue
      }
      if (pendingNums && (cells.length === pendingNums.length || cells.length === pendingNums.length + 1)) {
        const vals = cells.length === pendingNums.length ? cells : cells.slice(1)
        vals.forEach((c, i) => c && ans.set(pendingNums![i], c))
        pendingNums = null
        continue
      }
      pendingNums = null
      if (cells.length === 2 && /^\d{1,3}$/.test(cells[0])) {
        ans.set(+cells[0], cells[1])
        continue
      }
      if (pairOnly.test(cells.join(' '))) {
        for (const m of cells.join(' ').matchAll(/(\d{1,3})\s*[.:)\-–=]?\s*([A-Da-d])(?![A-Za-z])/g)) ans.set(+m[1], m[2].toUpperCase())
        continue
      }
    }
    if (pairOnly.test(text)) {
      for (const m of text.matchAll(/(\d{1,3})\s*[.:)\-–=]?\s*([A-Da-d])(?![A-Za-z])/g)) ans.set(+m[1], m[2].toUpperCase())
      continue
    }
    const one = /^\s*(?:Question|Answer|Câu|Đáp án|ĐA)?\s*(\d{1,3})\s*[:.)\-–=]\s*(.+)$/i.exec(text)
    if (one) ans.set(+one[1], one[2].trim())
  }
  return { ans, expl }
}

// ---------------------------------------------------------------------------------------------
// 5. Phân tích phương án A–D trong thân câu
// ---------------------------------------------------------------------------------------------
interface Marker {
  key: string
  /** vị trí bắt đầu nhãn (ký tự chữ) */
  at: number
  /** vị trí bắt đầu nội dung phương án */
  from: number
}

function findMarkers(text: string): Marker[] | null {
  const re = (k: string) => new RegExp(`(?:^|[\\s\\t])(${k})\\s*[.)]\\s*`, 'g')
  const keys = ['A', 'B', 'C', 'D']
  const startsA: number[] = []
  {
    const r = re('A')
    let m: RegExpExecArray | null
    while ((m = r.exec(text))) startsA.push(m.index)
  }
  for (const sa of startsA) {
    const found: Marker[] = []
    let pos = sa
    let ok = true
    for (const k of keys) {
      const r = re(k)
      r.lastIndex = pos
      const m = r.exec(text)
      if (!m) {
        ok = false
        break
      }
      const at = m.index + m[0].indexOf(k)
      found.push({ key: k, at, from: m.index + m[0].length })
      pos = m.index + m[0].length
    }
    if (ok) return found
  }
  return null
}

function marked(runs: Run[], s: number, e: number, pick: (r: Run) => boolean, ratio = 0.6): boolean {
  let tot = 0
  let hit = 0
  let off = 0
  for (const r of runs) {
    const a = Math.max(s - off, 0)
    const b = Math.min(e - off, r.t.length)
    for (let i = a; i < b; i++) {
      if (/\s/.test(r.t[i])) continue
      tot++
      if (pick(r)) hit++
    }
    off += r.t.length
  }
  return tot > 0 && hit / tot >= ratio
}

// ---------------------------------------------------------------------------------------------
// 6. Hàm chính
// ---------------------------------------------------------------------------------------------
let seq = 0
const gid = () => 'g' + Date.now().toString(36) + (seq++).toString(36)
const qid = () => 'q' + Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36) + (seq++).toString(36)

interface RawQ {
  no: number
  runs: Run[][] // đoạn văn của thân câu (đoạn đầu = phần sau "Question N.")
  groupIdx: number
  part: EngPart
}

export function parseEnglishDocXml(xml: string): ParsedEngExam {
  let blocks = extractBlocks(xml)
  // File mẫu có phần hướng dẫn phía trên: bỏ mọi thứ trước dòng "=== BẮT ĐẦU ĐỀ THI ==="
  const startAt = blocks.findIndex((b) => /^\s*=+\s*(BẮT\s*ĐẦU|BAT\s*DAU|START)/i.test(b.text))
  if (startAt >= 0) blocks = blocks.slice(startAt + 1)
  const warnings: ParseWarning[] = []
  const warn = (msg: string, no?: number) => warnings.push({ msg, no })

  // ---- tiêu đề đề thi: mọi thứ trước "PART A" ----
  let firstPart = blocks.findIndex((b) => PART_HEAD.test(b.text) || QSTART.test(b.text) || INSTR_START.test(b.text))
  if (firstPart < 0) firstPart = blocks.length
  const headText = blocks.slice(0, firstPart).map((b) => b.text).join('\n')
  const header: ParsedEngExam['header'] = {}
  const dept = /(S[ởỞ]\s*(?:GD|Giáo dục)[^\t\n]*?)(?=TRƯỜNG|Trường|\t|\n|$)/.exec(headText)
  if (dept) header.dept = dept[1].replace(/[-_\s]+$/g, '').trim()
  const school = /((?:TRƯỜNG|Trường)[^\t\n\-–_]*)/.exec(headText)
  if (school) header.school = school[1].trim()
  const examName = headText
    .split(/[\t\n]/)
    .map((x) => x.replace(/NĂM\s*HỌC.*$/i, '').replace(/MÔN\s*:.*$/i, '').replace(/^[-_–—\s]+|[-_–—\s]+$/g, ''))
    .find((x) => /(KIỂM TRA|THI THỬ|ĐỀ THI|KÌ THI|KỲ THI|ĐỀ KIỂM TRA|KHẢO SÁT)/i.test(x))
  if (examName) header.exam_name = examName
  const year = /NĂM\s*HỌC\s*[:.]?\s*(\d{4}\s*[-–]\s*\d{4})/i.exec(headText)
  if (year) header.school_year = year[1].replace(/\s+/g, ' ')
  const subj = /MÔN\s*[:.]?\s*([^\n\t]+)/i.exec(headText)
  if (subj) header.subject = subj[1].trim()
  const code = /Mã\s*đề\s*[:.]?\s*([A-Za-z0-9]+)/i.exec(headText)
  if (code) header.code = code[1]
  const dur = /Thời\s*gian[^\d\n]*(\d{2,3})/i.exec(headText)
  const duration_min = dur ? +dur[1] : undefined

  // ---- quét thân đề ----
  const groups: EngGroup[] = []
  const raws: RawQ[] = []
  let curGroup = -1
  let curPart: EngPart | null = null
  let partTotals: Partial<Record<EngPart, number>> = {}
  const groupTotals = new Map<string, number>()
  let cur: RawQ | null = null
  let passage: Block[] = []
  let collectingPassage = false
  let ansStart = -1
  let ended = false
  const answerExtra: Block[] = []

  const closeQ = () => {
    if (cur) raws.push(cur)
    cur = null
  }

  for (let bi = firstPart; bi < blocks.length; bi++) {
    const b = blocks[bi]
    const text = b.text.trim()
    if (ANSWER_HEAD.test(text) && !b.cells) {
      closeQ()
      ansStart = bi + 1
      break
    }
    if (END_LINE.test(text)) {
      closeQ()
      ended = true
      continue
    }
    if (ended) {
      // sau "THE END": có thể còn bảng đáp án không tiêu đề
      answerExtra.push(b)
      continue
    }
    if (!text) {
      continue
    }
    const ph = PART_HEAD.exec(text)
    if (ph) {
      closeQ()
      curPart = ph[1].toUpperCase() as EngPart
      const pts = /\((\d+(?:[.,]\d+)?)\s*(?:pts?|points?|điểm)\)/i.exec(text)
      if (pts) partTotals[curPart] = num(pts[1])
      collectingPassage = false
      passage = []
      continue
    }
    if (ANSWER_LINE.test(text)) {
      closeQ()
      answerExtra.push(b)
      continue
    }
    if (EXPL_LINE.test(text)) {
      closeQ()
      answerExtra.push(b)
      continue
    }
    const qs = QSTART.exec(b.text)
    if (qs && !b.cells) {
      closeQ()
      // gắn đoạn văn đang chờ vào nhóm hiện tại
      if (collectingPassage && curGroup >= 0) {
        flushPassage(groups[curGroup], passage)
        passage = []
        collectingPassage = false
      }
      const no = +qs[1]
      const first = trimmed(b.runs, qs[0].length)
      if (curGroup < 0) {
        // không có lời dẫn → tạo nhóm tạm, kiểu sẽ đoán sau
        groups.push({ id: gid(), kind: curPart === 'B' ? 'rewrite' : 'gv', part: curPart || 'A', instruction_html: '' })
        curGroup = groups.length - 1
        warn('Câu hỏi nằm ngoài nhóm có lời dẫn — máy tự đoán dạng bài, hãy kiểm tra.', no)
      }
      cur = { no, runs: [first], groupIdx: curGroup, part: groups[curGroup].part }
      continue
    }
    if (INSTR_START.test(text) && !b.cells) {
      closeQ()
      if (collectingPassage && curGroup >= 0) {
        flushPassage(groups[curGroup], passage)
        passage = []
      }
      const kind = classify(text) || (curPart === 'B' ? 'rewrite' : 'gv')
      const part = KIND_PART[kind]
      if (!classify(text)) warn(`Không nhận ra dạng bài của lời dẫn: "${text.slice(0, 60)}…" — đặt tạm là ${kind}.`)
      const instr = html(b.runs).replace(/^(?:<[^>]+>)*\[[A-Za-z_]+\]\s*(?:<\/[^>]+>)*/, '')
      const g: EngGroup = { id: gid(), kind, part, instruction_html: instr }
      const pts = /\((\d+(?:[.,]\d+)?)\s*(?:pts?|points?|điểm)\)/i.exec(text)
      if (pts && part === 'B') groupTotals.set(g.id, num(pts[1]))
      groups.push(g)
      curGroup = groups.length - 1
      collectingPassage = kind === 'cloze' || kind === 'reading'
      passage = []
      continue
    }
    // đoạn văn thường
    if (cur) {
      ;(cur as RawQ).runs.push(b.runs)
    } else if (collectingPassage) {
      passage.push(b)
    } else if (curGroup >= 0 && !b.cells) {
      // dòng bổ sung của lời dẫn (không phải đoạn văn)
      groups[curGroup].instruction_html += '<br>' + html(b.runs)
    }
  }
  closeQ()
  if (collectingPassage && curGroup >= 0) flushPassage(groups[curGroup], passage)

  // ---- đáp án ----
  const ansBlocks = [...(ansStart >= 0 ? blocks.slice(ansStart) : []), ...answerExtra]
  const { ans, expl } = parseAnswerBlocks(ansBlocks)

  // ---- dựng câu hỏi ----
  const questions: EngQuestion[] = []
  const seen = new Set<number>()
  for (const r of raws) {
    const g = groups[r.groupIdx]
    if (seen.has(r.no)) warn(`Số câu ${r.no} bị trùng.`, r.no)
    seen.add(r.no)
    const q = buildQuestion(r, g, warn)
    questions.push(q)
  }
  // Áp đáp án từ bảng (ưu tiên hơn đánh dấu trong thân câu)
  for (const q of questions) {
    const a = ans.get(q.no)
    if (a !== undefined) {
      if (q.part === 'A') {
        const k = a.trim().toUpperCase().replace(/[^A-D]/g, '')
        if (k.length === 1) q.correct = k
        else warn(`Đáp án "${a}" của câu ${q.no} không phải A/B/C/D.`, q.no)
      } else {
        q.answers = a.split('|').map((x) => x.trim()).filter(Boolean)
      }
    }
    const ex = expl.get(q.no)
    if (ex) q.explanation_html = esc(ex)
    if (q.part === 'A' && !q.correct) {
      q.review = true
      q.review_note = 'Chưa có đáp án đúng'
    }
    if (q.part === 'B' && (!q.answers || q.answers.length === 0)) {
      q.review = true
      q.review_note = 'Chưa có đáp án'
    }
  }
  const missingA = questions.filter((q) => q.part === 'A' && !q.correct).length
  const missingB = questions.filter((q) => q.part === 'B' && !(q.answers && q.answers.length)).length
  if (missingA) warn(`${missingA} câu Phần A chưa có đáp án đúng — hãy bổ sung bảng đáp án hoặc chọn đáp án trong màn hình chỉnh sửa.`)
  if (missingB) warn(`${missingB} câu Phần B chưa có đáp án — nhập "Answer N: …" ở cuối file hoặc điền trong màn hình chỉnh sửa.`)

  // ---- điểm ----
  const nA = questions.filter((q) => q.part === 'A').length
  const nB = questions.filter((q) => q.part === 'B').length
  const totalA = partTotals.A ?? 7
  const totalB = partTotals.B ?? 3
  assignPoints(questions, groups, 'A', totalA, groupTotals)
  assignPoints(questions, groups, 'B', totalB, groupTotals)
  if (nA === 0) warn('Không tìm thấy câu hỏi Phần A.')
  if (nB === 0) warn('Không tìm thấy câu hỏi Phần B (nếu đề không có Phần B, bỏ qua).')

  // bỏ nhóm rỗng
  const used = new Set(questions.map((q) => q.group))
  const outGroups = groups.filter((g) => used.has(g.id))

  return { header, duration_min, part_a_points: totalA, part_b_points: totalB, groups: outGroups, questions, warnings }
}

function trimmed(runs: Run[], from: number): Run[] {
  const out: Run[] = []
  let off = 0
  for (const r of runs) {
    if (off + r.t.length > from) out.push({ ...r, t: r.t.slice(Math.max(from - off, 0)) })
    off += r.t.length
  }
  return out
}

function flushPassage(g: EngGroup, blocks: Block[]) {
  if (!blocks.length) return
  let list = blocks.slice()
  // nguồn trích dẫn
  const last = list[list.length - 1]
  if (/^\s*(adapted|source|nguồn|retrieved)\b/i.test(last.text)) {
    g.source_html = html(last.runs)
    list = list.slice(0, -1)
  }
  // tiêu đề: dòng đầu, in đậm toàn bộ, ngắn, không có số chỗ trống
  if (list.length > 1) {
    const f = list[0]
    const allBold = f.runs.length > 0 && f.runs.every((r) => r.b || !r.t.trim())
    if (allBold && f.text.trim().length <= 90 && !/\(\d+\)/.test(f.text) && !/[.!?]$/.test(f.text.trim())) {
      g.title = f.text.trim()
      list = list.slice(1)
    }
  }
  g.passage_html = list.map((b) => `<p>${html(b.runs)}</p>`).join('')
}

function assignPoints(qs: EngQuestion[], groups: EngGroup[], part: EngPart, total: number, groupTotals: Map<string, number>) {
  const list = qs.filter((q) => q.part === part)
  if (!list.length) return
  const byGroup = new Map<string, EngQuestion[]>()
  for (const q of list) byGroup.set(q.group, [...(byGroup.get(q.group) || []), q])
  let remaining = total
  const free: EngQuestion[] = []
  for (const [g, arr] of byGroup) {
    const t = groupTotals.get(g)
    if (t !== undefined && part === 'B') {
      arr.forEach((q) => (q.points = round4(t / arr.length)))
      remaining -= t
    } else free.push(...arr)
  }
  if (free.length) {
    const each = remaining > 0 ? remaining / free.length : total / list.length
    free.forEach((q) => (q.points = round4(each)))
  }
  void groups
}
const round4 = (x: number) => Math.round(x * 10000) / 10000

// ---------------------------------------------------------------------------------------------
// 7. Dựng một câu hỏi theo dạng bài
// ---------------------------------------------------------------------------------------------
function buildQuestion(r: RawQ, g: EngGroup, warn: (m: string, no?: number) => void): EngQuestion {
  const q: EngQuestion = { id: qid(), no: r.no, group: g.id, kind: g.kind, part: g.part, stem_html: '', options: [], points: 0 }
  const runs = joinRuns(r.runs)
  const text = textOf(runs)
  const isB = g.part === 'B'

  if (!isB) {
    const mk = findMarkers(text)
    let stemEnd = text.length
    if (mk) {
      stemEnd = mk[0].at
      const flagged: string[] = []
      mk.forEach((m, i) => {
        const end = i + 1 < mk.length ? mk[i + 1].at : text.length
        const opt: EngOption = { key: m.key, html: html(runs, m.from, end) }
        q.options.push(opt)
        const letterRed = marked(runs, m.at, m.at + 1, (x) => x.red || x.hl, 1)
        const letterU = marked(runs, m.at, m.at + 1, (x) => x.u, 1) && !marked(runs, m.from, end, (x) => x.u, 0.6)
        const optRed = marked(runs, m.from, end, (x) => x.red || x.hl, 0.8)
        if (letterRed || letterU || optRed) flagged.push(m.key)
      })
      if (flagged.length === 1) q.correct = flagged[0]
      else if (flagged.length > 1) warn(`Câu ${r.no}: có ${flagged.length} phương án được tô/gạch chân — không xác định được đáp án.`, r.no)
    } else {
      warn(`Câu ${r.no}: không tìm thấy đủ 4 phương án A, B, C, D.`, r.no)
      q.review = true
      q.review_note = 'Không nhận diện đủ phương án'
    }
    const [s0, s1] = trimRange(text, 0, stemEnd)
    if (g.kind === 'arrange') {
      const lines: { label: string; html: string }[] = []
      const opening: string[] = []
      const closing: string[] = []
      // tách theo dòng, giữ run
      let off = 0
      const stemText = text.slice(s0, s1)
      for (const ln of stemText.split('\n')) {
        const start = s0 + off
        const lineText = ln
        off += ln.length + 1
        if (!lineText.trim()) continue
        const m = /^\s*([a-eA-E])\s*[.)]\s*/.exec(lineText)
        if (m && /[a-e]/.test(m[1])) {
          lines.push({ label: m[1].toLowerCase(), html: html(runs, start + m[0].length, start + lineText.length) })
        } else if (lines.length === 0) opening.push(html(runs, start, start + lineText.length))
        else closing.push(html(runs, start, start + lineText.length))
      }
      q.lines = lines
      if (opening.length) q.opening = opening.join('<br>')
      if (closing.length) q.closing = closing.join('<br>')
      if (lines.length < 3) {
        q.review = true
        q.review_note = 'Không nhận diện đủ các dòng a., b., c.'
        warn(`Câu ${r.no}: Arrangement chỉ nhận ${lines.length} dòng (a., b., c.…).`, r.no)
      }
    } else {
      q.stem_html = html(runs, s0, s1)
    }
    return q
  }

  // ---- Phần B ----
  if (g.kind === 'wordform') {
    let cutS = -1
    let cutE = -1
    const re = /\(\s*([A-ZÀ-Ỹ][A-ZÀ-Ỹ\s\-']*)\s*\)/g
    let m: RegExpExecArray | null
    while ((m = re.exec(text))) {
      if (m[1].trim().length >= 2) {
        cutS = m.index
        cutE = m.index + m[0].length
        q.cue = m[1].trim()
      }
    }
    if (cutS >= 0) q.stem_html = (html(runs, 0, cutS) + ' ' + html(runs, cutE)).replace(/\s+/g, ' ').trim()
    else {
      q.stem_html = html(runs)
      warn(`Câu ${r.no}: không thấy từ gợi ý in hoa trong ngoặc, ví dụ (PROTECTION).`, r.no)
      q.review = true
      q.review_note = 'Thiếu từ gợi ý'
    }
    if (!/_{2,}|…{2,}|\.{4,}/.test(q.stem_html)) q.stem_html += ' ' // ô nhập sẽ hiện bên dưới
    q.stem_html = q.stem_html.replace(/(?:_{2,}|…{2,}|\.{4,})/, '_____')
    return q
  }

  // rewrite: đoạn đầu = câu gốc (+ yêu cầu), đoạn có mũi tên → = gợi ý + chỗ trống
  const paras = r.runs
  const arrowIdx = paras.findIndex((p) => /^\s*(?:→|->|=>|⇒|➔|➜)/.test(textOf(p)))
  let stemRuns: Run[]
  let arrowRuns: Run[] | null = null
  if (arrowIdx >= 0) {
    stemRuns = joinRuns(paras.slice(0, arrowIdx))
    arrowRuns = paras[arrowIdx]
  } else {
    // mũi tên nằm cùng đoạn (cách nhau bằng xuống dòng mềm)
    const all = joinRuns(paras)
    const am = /(→|->|=>|⇒|➔|➜)/.exec(textOf(all))
    if (am) {
      const t = textOf(all)
      stemRuns = sliceRuns(all, 0, am.index)
      arrowRuns = sliceRuns(all, am.index, t.length)
    } else {
      stemRuns = all
      warn(`Câu ${r.no}: không thấy mũi tên → trước phần học sinh điền.`, r.no)
      q.review = true
      q.review_note = 'Thiếu mũi tên →'
    }
  }
  let st = textOf(stemRuns)
  // yêu cầu trong ngoặc ở cuối
  const rq = /\(([^()]*)\)\s*\.?\s*$/.exec(st)
  if (rq) {
    const inner = rq[1]
    const italic = marked(stemRuns, rq.index, st.length, (x) => x.i, 0.6)
    if (italic || /^(change|combine|rewrite|use|using|begin|start|join|make|turn|write|complete|finish|express|paraphrase|transform|convert|add|replace|keep|do not|don't|in|with|without|reported)/i.test(inner.trim())) {
      q.requirement_html = html(stemRuns, rq.index + 1, rq.index + 1 + inner.length)
      stemRuns = sliceRuns(stemRuns, 0, rq.index)
      st = textOf(stemRuns)
    }
  }
  q.stem_html = html(stemRuns)
  if (arrowRuns) {
    const at = textOf(arrowRuns)
    const after = /^\s*(?:→|->|=>|⇒|➔|➜)\s*/.exec(at)![0].length
    const blank = /(?:_{3,}|…{2,}|\.{4,}|[_…]\s*){3,}/.exec(at.slice(after)) || /[_…]{2,}/.exec(at.slice(after))
    if (blank) {
      const bs = after + blank.index
      const be = bs + blank[0].length
      q.lead_html = html(arrowRuns, after, bs)
      const rest = at.slice(be).trim()
      q.tail = rest
    } else {
      q.lead_html = html(arrowRuns, after)
      q.tail = ''
      warn(`Câu ${r.no}: không thấy chỗ trống ____ sau mũi tên.`, r.no)
    }
  } else {
    q.lead_html = ''
    q.tail = ''
  }
  return q
}

function sliceRuns(runs: Run[], s: number, e: number): Run[] {
  const out: Run[] = []
  let off = 0
  for (const r of runs) {
    const a = Math.max(s - off, 0)
    const b = Math.min(e - off, r.t.length)
    if (b > a) out.push({ ...r, t: r.t.slice(a, b) })
    off += r.t.length
  }
  return out
}
