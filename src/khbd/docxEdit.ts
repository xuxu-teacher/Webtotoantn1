/**
 * Chỉnh sửa giáo án Word tại chỗ: mọi thao tác là một "lần chèn/thay" tại vị trí xác định trong document.xml gốc.
 * Áp dụng từ cuối văn bản lên đầu để vị trí các chỗ khác không bị lệch. Phần không chạm tới giữ nguyên tuyệt đối.
 */
import type { ActivityTable, CellInfo, DocModel, ParaInfo, RowInfo, TableInfo } from './docxModel'
import { gridCount } from './docxModel'

export interface Edit {
  start: number
  end: number
  text: string
}

export function applyEdits(xml: string, edits: Edit[]): string {
  const sorted = [...edits].sort((a, b) => b.start - a.start || b.end - a.end)
  let out = xml
  let guard = Infinity
  for (const e of sorted) {
    if (e.end > guard) throw new Error('Hai chỉnh sửa chồng lên nhau trong tài liệu — bỏ bớt một sửa lỗi rồi thử lại.')
    out = out.slice(0, e.start) + e.text + out.slice(e.end)
    guard = e.start
  }
  return out
}

export const escXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&')

// ---------------- SỬA CHỮ TRONG MỘT ĐOẠN ----------------

/**
 * Thay `find` bằ̀ng `repl` trong đoạn văn (chỉ chữ thường w:t, không đụng công thức).
 * Chuỗi cần tìm có thể nằm vắt qua nhiều run: phần thay được đặt vào run đầu (giữ định dạng run đó).
 * Trả về các Edit, hoặc null nếu không tìm thấy.
 */
export function replaceInPara(xml: string, p: ParaInfo, find: string, repl: string): Edit[] | null {
  if (!find) return null
  const pxml = xml.slice(p.start, p.end)
  // vùng công thức OMML: không sửa bên trong
  const mathZones = [...pxml.matchAll(/<m:oMath\b[\s\S]*?<\/m:oMath>/g)].map((m) => [m.index!, m.index! + m[0].length])
  const nodes: { open: Span2; inner: Span2; text: string }[] = []
  const re = /(<w:t(?:\s[^>]*)?>)([^<]*)<\/w:t>/g
  let m: RegExpExecArray | null
  while ((m = re.exec(pxml))) {
    if (mathZones.some(([a, b]) => m!.index >= a && m!.index < b)) continue
    const s = p.start + m.index
    nodes.push({ open: { start: s, end: s + m[1].length }, inner: { start: s + m[1].length, end: s + m[1].length + m[2].length }, text: unesc(m[2]) })
  }
  const all = nodes.map((n) => n.text).join('')
  let at = all.indexOf(find)
  let len = find.length
  if (at < 0) {
    // khớp lỏng: bỏ qua khác biệt khoảng trắng
    const rx = new RegExp(find.trim().split(/\s+/).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+'))
    const mm = all.match(rx)
    if (!mm || mm.index === undefined) return null
    at = mm.index
    len = mm[0].length
  }
  const edits: Edit[] = []
  let pos = 0
  let placed = false
  for (const n of nodes) {
    const a = pos
    const b = pos + n.text.length
    pos = b
    if (b <= at || a >= at + len) continue
    const keepL = n.text.slice(0, Math.max(0, at - a))
    const keepR = n.text.slice(Math.max(0, Math.min(n.text.length, at + len - a)))
    const mid = placed ? '' : repl
    placed = true
    const nt = keepL + mid + keepR
    edits.push({ start: n.inner.start, end: n.inner.end, text: escXml(nt) })
    // giữ khoảng trắng đầu/cuối
    if (/^\s|\s$/.test(nt)) edits.push({ start: n.open.start, end: n.open.end, text: '<w:t xml:space="preserve">' })
  }
  return edits.length ? edits : null
}
interface Span2 {
  start: number
  end: number
}

// ---------------- DỰNG ĐOẠN VĂN / Ô / BẢNG MỚI ----------------

export interface RunFmt {
  /** khai báo font (w:rFonts) lấy từ tài liệu gốc */
  fonts: string
  /** cỡ chữ (nửa điểm) */
  sz: number
}

/** Định dạng chữ của đoạn mốc (font + cỡ) để đoạn chèn thêm hoà vào văn bản */
export function runFmtOf(xml: string, p: ParaInfo | null, fallbackSz = 26): RunFmt {
  const px = p ? xml.slice(p.start, p.end) : ''
  const rpr = px.match(/<w:r\b[^>]*>\s*<w:rPr>([\s\S]*?)<\/w:rPr>/)?.[1] || ''
  const fonts = rpr.match(/<w:rFonts\b[^>]*\/>/)?.[0] || '<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman" w:eastAsia="Times New Roman"/>'
  const sz = +(rpr.match(/<w:sz w:val="(\d+)"/)?.[1] || 0) || docDefaultSz(xml) || fallbackSz
  return { fonts, sz }
}
function docDefaultSz(xml: string): number {
  return +(xml.match(/<w:sz w:val="(\d+)"/)?.[1] || 0)
}

/**
 * Một dòng chữ -> các run. Hỗ trợ **đậm** kiểu markdown; mã chỉ báo đầu dòng (5.2.NC1b:, ATM7:, 6.3.NC1a – ATM7:) tự in đậm.
 */
function runs(line: string, f: RunFmt, base: { b?: boolean; i?: boolean } = {}): string {
  let s = line
  const codeHead = s.match(/^(\s*(?:[•\-–]\s*)?(?:Mã\s+)?(?:\d\.\d\.NC\d[a-z]?|ATM\s?\d+)(?:\s*[–,-]\s*(?:\d\.\d\.NC\d[a-z]?|ATM\s?\d+))*\s*:)/)
  if (codeHead && !s.startsWith('**')) s = `**${codeHead[1]}**${s.slice(codeHead[1].length)}`
  const parts = s.split(/(\*\*[^*]+\*\*)/).filter((x) => x !== '')
  return parts
    .map((part) => {
      const bold = base.b || /^\*\*[^*]+\*\*$/.test(part)
      const t = bold && part.startsWith('**') ? part.slice(2, -2) : part
      const rPr = `<w:rPr>${f.fonts}${bold ? '<w:b/><w:bCs/>' : ''}${base.i ? '<w:i/><w:iCs/>' : ''}<w:sz w:val="${f.sz}"/><w:szCs w:val="${f.sz}"/></w:rPr>`
      return `<w:r>${rPr}<w:t xml:space="preserve">${escXml(t)}</w:t></w:r>`
    })
    .join('')
}

export interface ParaOpts {
  b?: boolean
  i?: boolean
  jc?: 'left' | 'center' | 'both' | 'right'
  /** thụt đầu dòng (twip) */
  ind?: number
  before?: number
  after?: number
}

export function paraXml(line: string, f: RunFmt, o: ParaOpts = {}): string {
  const pPr = `<w:pPr><w:spacing w:before="${o.before ?? 0}" w:after="${o.after ?? 40}"/>${o.ind ? `<w:ind w:left="${o.ind}"/>` : ''}<w:jc w:val="${o.jc || 'both'}"/></w:pPr>`
  return `<w:p>${pPr}${runs(line, f, o)}</w:p>`
}

/** Nhiều dòng (tách theo \n) -> nhiều đoạn */
export function parasXml(text: string, f: RunFmt, o: ParaOpts = {}): string {
  const lines = text
    .split('\n')
    .map((l) => l.trimEnd())
    .filter((l) => l.trim() !== '')
  return lines.map((l) => paraXml(l, f, o)).join('')
}

function cellXml(w: number, inner: string, o: { fill?: string; vMerge?: 'restart' | 'continue'; span?: number } = {}): string {
  const tcPr = `<w:tcPr><w:tcW w:w="${Math.round(w)}" w:type="dxa"/>${o.span && o.span > 1 ? `<w:gridSpan w:val="${o.span}"/>` : ''}${
    o.vMerge ? (o.vMerge === 'restart' ? '<w:vMerge w:val="restart"/>' : '<w:vMerge/>') : ''
  }${o.fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>` : ''}</w:tcPr>`
  return `<w:tc>${tcPr}${inner || '<w:p/>'}</w:tc>`
}

const BORDERS =
  '<w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/></w:tblBorders>'

/** Bảng mới (bố cục cố định, viền đơn, hàng đầu là tiêu đề) — độ rộng theo tỉ lệ ratios trên bề rộng width (twip) */
export function tableXml(rows: string[][], ratios: number[], width: number, f: RunFmt, headFill = 'E8F3EC'): string {
  const sum = ratios.reduce((a, b) => a + b, 0)
  const ws = ratios.map((r) => Math.round((r / sum) * width))
  const grid = ws.map((w) => `<w:gridCol w:w="${w}"/>`).join('')
  const body = rows
    .map((r, ri) => {
      const cells = r
        .map((txt, ci) => cellXml(ws[ci], parasXml(txt || ' ', f, { b: ri === 0, jc: ri === 0 ? 'center' : 'left', after: 0 }) || '<w:p/>', ri === 0 ? { fill: headFill } : {}))
        .join('')
      return `<w:tr>${ri === 0 ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : ''}${cells}</w:tr>`
    })
    .join('')
  return `<w:tbl><w:tblPr><w:tblW w:w="${width}" w:type="dxa"/>${BORDERS}<w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar><w:tblLook w:val="04A0"/></w:tblPr><w:tblGrid>${grid}</w:tblGrid>${body}</w:tbl>`
}

/** Bề rộng vùng chữ của trang (twip), đọc từ sectPr cuối văn bản */
export function textWidth(xml: string): number {
  const sect = xml.slice(xml.lastIndexOf('<w:sectPr'))
  const w = +(sect.match(/<w:pgSz\b[^>]*w:w="(\d+)"/)?.[1] || 11906)
  const l = +(sect.match(/<w:pgMar\b[^>]*w:left="(\d+)"/)?.[1] || 1701)
  const r = +(sect.match(/<w:pgMar\b[^>]*w:right="(\d+)"/)?.[1] || 1134)
  return Math.max(5000, w - l - r)
}

// ---------------- THÊM MỘT CỘT VÀO BẢNG HOẠT ĐỘNG ----------------

export interface NewColumn {
  header: string
  /** nội dung ô (nhiều dòng tách \n) */
  body: string
  /** tỉ lệ bề rộng cột mới so với cả bảng (0..1) */
  ratio: number
  headFill?: string
}

/**
 * Thêm 1 cột vào cuối bảng mà KHÔNG làm bảng rộng ra (co tỉ lệ các cột cũ) — bảng không tràn lề, không vỡ trang.
 *  - Hàng tiêu đề: ô tiêu đề mới (in đậm, tô nền).
 *  - Hàng gộp cả bảng (VD "TIẾT 1"): kéo dài ô gộp thêm 1 cột.
 *  - Các hàng nội dung liền nhau: một ô gộp dọc (vMerge) chứa nội dung; mỗi nhóm hàng sau dòng gộp là một ô gộp mới.
 */
export function addColumnEdits(xml: string, at: ActivityTable, col: NewColumn, f: RunFmt): Edit[] {
  const t: TableInfo = at.table
  const n = gridCount(t)
  const edits: Edit[] = []
  let cols = t.gridCols.length === n ? [...t.gridCols] : Array.from({ length: n }, () => 0)
  let total = cols.reduce((a, b) => a + b, 0)
  if (!total) {
    const tblW = +(xml.slice(t.start, t.end).match(/<w:tblW w:w="(\d+)" w:type="dxa"/)?.[1] || 0)
    total = tblW || textWidth(xml)
    cols = cols.map(() => total / n)
  }
  const newW = Math.max(1500, Math.round(total * col.ratio))
  const k = (total - newW) / total
  const scaled = cols.map((c) => Math.round(c * k))
  // lưới cột
  if (t.grid) {
    edits.push({ start: t.grid.start, end: t.grid.end, text: `<w:tblGrid>${scaled.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}<w:gridCol w:w="${newW}"/></w:tblGrid>` })
  }
  const ownTcPr = (c: CellInfo) => {
    const cx = xml.slice(c.start, c.end)
    const firstP = cx.search(/<w:(p|tbl)\b/)
    const head = cx.slice(0, firstP < 0 ? cx.length : firstP)
    const m = head.match(/<w:tcPr>[\s\S]*?<\/w:tcPr>/)
    return m ? { start: c.start + m.index!, end: c.start + m.index! + m[0].length, xml: m[0] } : null
  }
  const scaleCell = (c: CellInfo, extraSpan = 0) => {
    const tp = ownTcPr(c)
    if (!tp) {
      // ô không có tcPr: chỉ cần thêm gridSpan khi kéo dài
      if (extraSpan) edits.push({ start: c.start + '<w:tc>'.length, end: c.start + '<w:tc>'.length, text: `<w:tcPr><w:gridSpan w:val="${c.span + extraSpan}"/></w:tcPr>` })
      return
    }
    let px = tp.xml.replace(/<w:tcW w:w="(\d+)" w:type="dxa"\s*\/>/, (_m, w) => `<w:tcW w:w="${Math.round(+w * k) + (extraSpan ? newW : 0)}" w:type="dxa"/>`)
    if (extraSpan) {
      if (/<w:gridSpan\b/.test(px)) px = px.replace(/<w:gridSpan w:val="\d+"\s*\/>/, `<w:gridSpan w:val="${c.span + extraSpan}"/>`)
      else px = px.replace(/<w:tcPr>/, `<w:tcPr><w:gridSpan w:val="${c.span + extraSpan}"/>`).replace(/(<w:tcPr><w:gridSpan[^>]*\/>)(<w:tcW[^>]*\/>)/, '$2$1')
    }
    if (px !== tp.xml) edits.push({ start: tp.start, end: tp.end, text: px })
  }
  const isFullSpan = (r: RowInfo) => r.cells.length === 1 && r.cells[0].span + r.gridBefore + r.gridAfter >= n && n > 1
  // nhóm các hàng nội dung liền nhau (ngắt bởi hàng gộp toàn bảng)
  const rows = t.rows
  let firstBodyDone = false
  for (let ri = 0; ri < rows.length; ri++) {
    const r = rows[ri]
    const endPos = r.end - '</w:tr>'.length
    if (ri === 0) {
      r.cells.forEach((c) => scaleCell(c))
      edits.push({ start: endPos, end: endPos, text: cellXml(newW, parasXml(col.header, f, { b: true, jc: 'center', after: 0 }), { fill: col.headFill || 'E8F3EC' }) })
      continue
    }
    if (isFullSpan(r)) {
      scaleCell(r.cells[0], 1)
      continue
    }
    r.cells.forEach((c) => scaleCell(c))
    const prevBody = ri > 1 && !isFullSpan(rows[ri - 1])
    const nextBody = ri + 1 < rows.length && !isFullSpan(rows[ri + 1])
    if (!prevBody) {
      // đầu nhóm: nội dung chỉ đặt ở nhóm đầu tiên
      const inner = firstBodyDone ? '<w:p/>' : parasXml(col.body, f, { jc: 'left', after: 40 }) || '<w:p/>'
      firstBodyDone = true
      edits.push({ start: endPos, end: endPos, text: cellXml(newW, inner, nextBody ? { vMerge: 'restart' } : {}) })
    } else {
      edits.push({ start: endPos, end: endPos, text: cellXml(newW, '<w:p/>', { vMerge: 'continue' }) })
    }
  }
  return edits
}

/** Chèn khối XML ngay TRƯỚC đoạn p */
export function insertBefore(p: { start: number }, blockXml: string): Edit {
  return { start: p.start, end: p.start, text: blockXml }
}
/** Chèn khối XML ngay SAU đoạn p */
export function insertAfter(p: { end: number }, blockXml: string): Edit {
  return { start: p.end, end: p.end, text: blockXml }
}

/** Kiểm tra nhanh tính hợp lệ: thẻ w:p, w:tbl, w:tr, w:tc cân bằng */
export function checkBalanced(xml: string): string | null {
  for (const tag of ['w:tbl', 'w:tr', 'w:tc', 'w:p', 'w:body']) {
    const open = (xml.match(new RegExp(`<${tag}(?=[\\s>])[^>]*?(?<!/)>`, 'g')) || []).length
    const close = (xml.match(new RegExp(`</${tag}>`, 'g')) || []).length
    if (open !== close) return `${tag}: mở ${open}, đóng ${close}`
  }
  return null
}

export type { DocModel }
