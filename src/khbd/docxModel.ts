/**
 * Đọc cấu trúc word/document.xml của giáo án (đoạn văn, bảng, dòng, ô) bằng bộ quét thẻ — KHÔNG dựng lại tài liệu.
 * Mọi chỉnh sửa sau đó (docxEdit.ts) chỉ CHÈN/THAY đúng vị trí trong XML gốc, phần còn lại giữ nguyên từng byte:
 * công thức MathType/Equation, hình vẽ, định dạng, bảng biến thiên… không bị động tới.
 */

export interface Span {
  start: number
  end: number
}

export interface ParaInfo extends Span {
  /** số thứ tự đoạn trong toàn văn bản (kể cả đoạn trong bảng) */
  i: number
  /** chữ thường (chỉ w:t, không gồm công thức) */
  text: string
  /** chữ kèm công thức OMML viết dạng ⟦…⟧ — để AI đọc ngữ cảnh */
  full: string
  /** có công thức (OMML hoặc đối tượng MathType OLE) */
  hasMath: boolean
  /** chỉ số bảng chứa đoạn này (null = đoạn ngoài bảng) */
  table: number | null
  /** kiểu đoạn (pStyle) */
  style: string
}

export interface CellInfo extends Span {
  /** số cột lưới mà ô chiếm (w:gridSpan) */
  span: number
  vMerge: 'restart' | 'continue' | null
  text: string
}

export interface RowInfo extends Span {
  cells: CellInfo[]
  gridBefore: number
  gridAfter: number
}

export interface TableInfo extends Span {
  idx: number
  /** độ sâu lồng (0 = bảng ở thân văn bản) */
  depth: number
  rows: RowInfo[]
  gridCols: number[]
  /** vị trí <w:tblGrid>…</w:tblGrid> */
  grid: Span | null
}

export interface DocModel {
  xml: string
  paras: ParaInfo[]
  tables: TableInfo[]
  /** vị trí thẻ <w:sectPr> cuối thân văn bản (chèn nội dung cuối bài TRƯỚC thẻ này) */
  bodyEnd: number
}

const TAG_RE = /<(\/?)w:(p|tbl|tr|tc|tblGrid|sectPr)\b[^>]*?(\/?)>/g

const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

export function wText(xml: string): string {
  let out = ''
  const re = /<w:t(?:\s[^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(xml))) out += m[1] !== undefined ? unesc(m[1]) : ' '
  return out
}

/** Chữ + công thức: mỗi khối m:oMath thay bằng ⟦nội dung m:t⟧, đối tượng MathType OLE thay bằng ⟦công thức⟧ */
function fullText(xml: string): { full: string; hasMath: boolean } {
  let hasMath = false
  const marked = xml
    .replace(/<m:oMath\b[\s\S]*?<\/m:oMath>/g, (mm) => {
      hasMath = true
      const t = [...mm.matchAll(/<m:t(?:\s[^>]*)?>([^<]*)<\/m:t>/g)].map((x) => unesc(x[1])).join('')
      return `<w:t>⟦${t.replace(/</g, '&lt;')}⟧</w:t>`
    })
    .replace(/<w:object\b[\s\S]*?<\/w:object>/g, () => {
      hasMath = true
      return '<w:t>⟦công thức⟧</w:t>'
    })
  return { full: wText(marked), hasMath }
}

function attr(xml: string, re: RegExp): string | null {
  const m = xml.match(re)
  return m ? m[1] : null
}

export function parseDocument(xml: string): DocModel {
  const paras: ParaInfo[] = []
  const tables: TableInfo[] = []
  // ngăn xếp các phần tử đang mở
  const stack: { kind: string; start: number; ref?: TableInfo | RowInfo | CellInfo }[] = []
  let sectPr = -1
  TAG_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = TAG_RE.exec(xml))) {
    const [tag, close, kind, self] = m
    const pos = m.index
    if (kind === 'sectPr') {
      // sectPr của thân văn bản: không nằm trong đoạn nào
      if (!close && !stack.some((s) => s.kind === 'p')) sectPr = pos
      continue
    }
    if (kind === 'tblGrid') {
      if (close) {
        const t = [...stack].reverse().find((s) => s.kind === 'tbl')?.ref as TableInfo | undefined
        if (t && !t.grid) {
          const gs = xml.lastIndexOf('<w:tblGrid', pos)
          t.grid = { start: gs, end: pos + tag.length }
          t.gridCols = [...xml.slice(gs, pos).matchAll(/<w:gridCol\b[^>]*w:w="(\d+)"/g)].map((x) => +x[1])
        }
      }
      continue
    }
    if (self) {
      // <w:p/> rỗng: vẫn đếm là một đoạn
      if (kind === 'p') {
        const tblOpen = [...stack].reverse().find((s) => s.kind === 'tbl')?.ref as TableInfo | undefined
        paras.push({ i: paras.length, start: pos, end: pos + tag.length, text: '', full: '', hasMath: false, table: tblOpen ? tblOpen.idx : null, style: '' })
      }
      continue
    }
    if (!close) {
      if (kind === 'tbl') {
        const t: TableInfo = { idx: tables.length, depth: stack.filter((s) => s.kind === 'tbl').length, start: pos, end: -1, rows: [], gridCols: [], grid: null }
        tables.push(t)
        stack.push({ kind, start: pos, ref: t })
      } else if (kind === 'tr') {
        const r: RowInfo = { start: pos, end: -1, cells: [], gridBefore: 0, gridAfter: 0 }
        const t = [...stack].reverse().find((s) => s.kind === 'tbl')?.ref as TableInfo | undefined
        t?.rows.push(r)
        stack.push({ kind, start: pos, ref: r })
      } else if (kind === 'tc') {
        const c: CellInfo = { start: pos, end: -1, span: 1, vMerge: null, text: '' }
        const r = [...stack].reverse().find((s) => s.kind === 'tr')?.ref as RowInfo | undefined
        r?.cells.push(c)
        stack.push({ kind, start: pos, ref: c })
      } else stack.push({ kind, start: pos })
      continue
    }
    // thẻ đóng
    const end = pos + tag.length
    let k = stack.length - 1
    while (k >= 0 && stack[k].kind !== kind) k--
    if (k < 0) continue
    const open = stack[k]
    stack.length = k
    if (kind === 'p') {
      const pxml = xml.slice(open.start, end)
      const { full, hasMath } = fullText(pxml)
      const tblOpen = [...stack].reverse().find((s) => s.kind === 'tbl')?.ref as TableInfo | undefined
      paras.push({
        i: paras.length,
        start: open.start,
        end,
        text: wText(pxml.replace(/<m:oMath\b[\s\S]*?<\/m:oMath>/g, '')),
        full,
        hasMath,
        table: tblOpen ? tblOpen.idx : null,
        style: attr(pxml, /<w:pStyle w:val="([^"]+)"/) || '',
      })
    } else if (kind === 'tbl') {
      ;(open.ref as TableInfo).end = end
    } else if (kind === 'tr') {
      const r = open.ref as RowInfo
      r.end = end
      const trPr = xml.slice(open.start, r.cells[0]?.start ?? end)
      r.gridBefore = +(attr(trPr, /<w:gridBefore w:val="(\d+)"/) || 0)
      r.gridAfter = +(attr(trPr, /<w:gridAfter w:val="(\d+)"/) || 0)
    } else if (kind === 'tc') {
      const c = open.ref as CellInfo
      c.end = end
      const cx = xml.slice(open.start, end)
      const tcPr = cx.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/)?.[0] || ''
      c.span = +(attr(tcPr, /<w:gridSpan w:val="(\d+)"/) || 1)
      const vm = tcPr.match(/<w:vMerge(?:\s+w:val="(\w+)")?\s*\/>/)
      c.vMerge = vm ? (vm[1] === 'restart' ? 'restart' : 'continue') : null
      c.text = wText(cx).trim()
    }
  }
  paras.sort((a, b) => a.start - b.start)
  paras.forEach((p, i) => (p.i = i))
  const bodyClose = xml.lastIndexOf('</w:body>')
  return { xml, paras, tables, bodyEnd: sectPr >= 0 ? sectPr : bodyClose }
}

/** Số cột lưới của bảng */
export function gridCount(t: TableInfo): number {
  if (t.gridCols.length) return t.gridCols.length
  return Math.max(0, ...t.rows.map((r) => r.gridBefore + r.gridAfter + r.cells.reduce((s, c) => s + c.span, 0)))
}

// ---------------- Nhận diện các phần của giáo án ----------------

const ACT_HEAD = /HOẠT\s*ĐỘNG\s*CỦA\s*(GV|GIÁO\s*VIÊN)/i
const SP_HEAD = /SẢN\s*PHẨM/i
export const NLS_HEAD = /NLS|NĂNG\s*LỰC\s*SỐ|ATM\s*[–-]\s*AI/i
export const KT_HEAD = /HÒA\s*NHẬP|HOÀ\s*NHẬP|HSKT|KHUYẾT\s*TẬT/i

export interface ActivityTable {
  table: TableInfo
  headerTexts: string[]
  hasNls: boolean
  hasKt: boolean
  /** tiêu đề hoạt động gần nhất phía trước bảng */
  heading: string
  gvHs: string
  sanPham: string
}

/** Bảng "HOẠT ĐỘNG CỦA GV VÀ HS | SẢN PHẨM DỰ KIẾN" ở thân văn bản */
export function activityTables(doc: DocModel): ActivityTable[] {
  const out: ActivityTable[] = []
  for (const t of doc.tables) {
    if (t.depth > 0 || !t.rows.length) continue
    const head = t.rows[0].cells.map((c) => c.text)
    if (!head.some((h) => ACT_HEAD.test(h)) || !head.some((h) => SP_HEAD.test(h))) continue
    const body = t.rows.slice(1)
    const col = (k: number) =>
      body
        .map((r) => (r.cells.length > 1 ? r.cells[k]?.text || '' : ''))
        .filter(Boolean)
        .join('\n')
    out.push({
      table: t,
      headerTexts: head,
      hasNls: head.some((h) => NLS_HEAD.test(h) || /(^|[^A-Za-zÀ-ỹ])(AI|ATM)([^A-Za-zÀ-ỹ]|$)/.test(h)),
      hasKt: head.some((h) => KT_HEAD.test(h)),
      heading: headingBefore(doc, t.start),
      gvHs: col(0).slice(0, 2200),
      sanPham: col(1).slice(0, 1600),
    })
  }
  return out
}

const ACTIVITY_RE = /^\s*(?:[IVX]+\.\s*)?(?:\d+(?:\.\d+)*[.)]?\s*)?(?:HOẠT\s*ĐỘNG|Hoạt\s*động)\s*(\d+|[A-ZĐ][^\s:.]*)?\s*[:.–-]?/
const SUB_ACTIVITY_RE = /^\s*\d+\.\d+[.)]?\s+\S/

/** Tiêu đề hoạt động / mục gần nhất trước vị trí pos (đoạn ngoài bảng) */
export function headingBefore(doc: DocModel, pos: number): string {
  for (let k = doc.paras.length - 1; k >= 0; k--) {
    const p = doc.paras[k]
    if (p.start >= pos || p.table !== null) continue
    const t = p.text.trim()
    if (!t) continue
    if (ACTIVITY_RE.test(t) || SUB_ACTIVITY_RE.test(t) || /^Heading/i.test(p.style)) return t.slice(0, 160)
  }
  return ''
}

export interface ActivityBlock {
  id: string
  /** đoạn tiêu đề hoạt động */
  head: ParaInfo
  /** đoạn "a) Mục tiêu" của hoạt động (nếu có) */
  goal: ParaInfo | null
  /** nội dung hoạt động (rút gọn) để AI có ngữ cảnh */
  excerpt: string
  /** hoạt động đã có bảng NLS / dòng tích hợp NLS */
  hasNls: boolean
}

/** Các hoạt động (Hoạt động 1, 2, 2.1, 3, 4…) trong phần Tiến trình dạy học */
export function activityBlocks(doc: DocModel): ActivityBlock[] {
  const outside = doc.paras.filter((p) => p.table === null)
  const heads = outside.filter((p) => {
    const t = p.text.trim()
    return t.length < 160 && (ACTIVITY_RE.test(t) || SUB_ACTIVITY_RE.test(t)) && !/^\s*\d+\.\s*(Kiến thức|Năng lực|Phẩm chất)/i.test(t)
  })
  // chỉ lấy từ sau mục "TIẾN TRÌNH" (nếu tìm thấy)
  const tienTrinh = outside.find((p) => /TIẾN\s*TRÌNH/i.test(p.text))
  const list = tienTrinh ? heads.filter((h) => h.start > tienTrinh.start) : heads
  return list.map((h, k) => {
    const nextStart = list[k + 1]?.start ?? doc.bodyEnd
    const inside = doc.paras.filter((p) => p.start > h.start && p.start < nextStart)
    const goal = inside.find((p) => p.table === null && /^\s*a\s*[).]\s*Mục\s*tiêu/i.test(p.text)) || null
    const excerpt = inside
      .map((p) => p.full.trim())
      .filter(Boolean)
      .join('\n')
      .slice(0, 1400)
    const hasNls = inside.some((p) => /Tích\s*hợp\s*(NLS|năng\s*lực\s*số|ATM|AI\b)/i.test(p.text)) || activityTables(doc).some((a) => a.hasNls && a.table.start > h.start && a.table.start < nextStart)
    return { id: `A${k + 1}`, head: h, goal, excerpt, hasNls }
  })
}

/** Đoạn ngoài bảng đầu tiên khớp mẫu (tính từ sau vị trí from) */
export function findPara(doc: DocModel, re: RegExp, from = 0): ParaInfo | null {
  return doc.paras.find((p) => p.table === null && p.start >= from && re.test(p.text.trim())) || null
}
