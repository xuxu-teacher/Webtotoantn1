/**
 * Luồng xử lý của phân hệ Soạn KHBD (chạy ở trình duyệt):
 *  Phần 1 — rà soát lỗi đối chiếu SGK + chèn tích hợp NLS – ATM – AI vào đúng chỗ, GIỮ NGUYÊN file Word gốc.
 *  Phần 2 — giáo dục hòa nhập: thêm cột điều chỉnh cho HSKT hoặc phụ lục cuối bài.
 */
import JSZip from 'jszip'
import { supabase } from '../cham-phieu/lib/supabase'
import { activityBlocks, activityTables, findPara, parseDocument } from './docxModel'
import type { DocModel, ParaInfo } from './docxModel'
import { addColumnEdits, applyEdits, checkBalanced, insertAfter, insertBefore, paraXml, parasXml, replaceInPara, runFmtOf, tableXml, textWidth } from './docxEdit'
import type { Edit } from './docxEdit'
import sgkIndex from './sgkIndex.json'

export interface SgkEntry {
  grade: number
  code: string
  title: string
  vol: number
  from: number
  to: number
  file: string
  chuong?: string
}
export const SGK: SgkEntry[] = sgkIndex as SgkEntry[]

export interface LoadedDoc {
  name: string
  /** nội dung file gốc — mỗi lần xuất dựng từ bản gốc, không ghi đè */
  bytes: ArrayBuffer
  xml: string
  doc: DocModel
}

export async function loadDocx(file: Blob, name: string): Promise<LoadedDoc> {
  if (!/\.docx$/i.test(name)) throw new Error('Chỉ nhận file Word .docx (file .doc cũ: mở bằng Word → Lưu thành .docx).')
  const bytes = await file.arrayBuffer()
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(bytes)
  } catch {
    throw new Error('Không mở được file — file hỏng hoặc không phải .docx thật (thử mở bằng Word rồi Lưu thành lại).')
  }
  const f = zip.file('word/document.xml')
  if (!f) throw new Error('File .docx không hợp lệ (không có word/document.xml).')
  const xml = await f.async('text')
  return { name, bytes, xml, doc: parseDocument(xml) }
}

export async function saveDocx(d: LoadedDoc, xml: string): Promise<Blob> {
  const err = checkBalanced(xml)
  if (err) throw new Error(`Không ghi được file (cấu trúc XML lệch: ${err}). Hãy gửi file giáo án này cho người phát triển kiểm tra.`)
  const zip = await JSZip.loadAsync(d.bytes)
  zip.file('word/document.xml', xml)
  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' })
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

// ---------------- SGK ----------------

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Đoán bài học SGK từ phần đầu giáo án (khối lớp + "Bài N" + tên bài) */
export function guessLesson(doc: DocModel, grade?: number): SgkEntry | null {
  const head = doc.paras
    .slice(0, 40)
    .map((p) => p.text)
    .join(' \n ')
  const g = grade || +(head.match(/(?:lớp|toán|khối)\s*(1[012])\b/i)?.[1] || 0)
  const pool = SGK.filter((e) => !g || e.grade === g)
  const fh = fold(head)
  let best: { e: SgkEntry; s: number } | null = null
  for (const e of pool) {
    const words = fold(e.title.replace(/^Bài \d+\.\s*/, '')).split(' ').filter((w) => w.length > 1)
    let s = words.filter((w) => fh.includes(w)).length / Math.max(1, words.length)
    const num = e.title.match(/^Bài (\d+)\./)?.[1]
    if (num && new RegExp(`\\bbai\\s*${num}\\b`).test(fh)) s += 0.6
    if (e.code.startsWith('BTC') && /bai tap cuoi chuong/.test(fh)) {
      const r = e.code.slice(3)
      s += new RegExp(`chuong\\s*${['', 'i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix'][+r]}\\b`).test(fh) ? 1 : 0.2
    }
    if (!best || s > best.s) best = { e, s }
  }
  return best && best.s >= 0.6 ? best.e : null
}

export const lessonLabel = (e: SgkEntry) =>
  `Toán ${e.grade} – ${e.title}${e.chuong ? ` (Chương ${e.chuong})` : ''} – SGK tập ${e.vol}, tr. ${e.from}–${e.to}`

// ---------------- GỌI API ----------------

async function api<T>(body: Record<string, unknown>): Promise<T> {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const r = await fetch('/api/khbd', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  })
  const j = await r.json().catch(() => ({ error: `Lỗi máy chủ (HTTP ${r.status}).` }))
  if (!r.ok) throw new Error(j.error || `Lỗi máy chủ (HTTP ${r.status}).`)
  return j as T
}

// ---------------- PHẦN 1a: RÀ SOÁT ----------------

export interface ReviewError {
  p: number
  nhom: number
  sai: string
  sua: string
  lyDo: string
  tuDong: boolean
  /** sửa tự động được trong file (tìm thấy chuỗi sai trong đoạn) */
  canApply: boolean
  /** trích đoạn chứa lỗi để giáo viên xem */
  context: string
}

export const GROUP_NAMES: Record<number, string> = {
  1: 'Tên bài – chương – mục tiêu',
  2: 'Số hiệu bài tập, trang, số liệu SGK',
  3: 'Mã năng lực số',
  4: 'Toán học – lời giải – đáp án',
  5: 'Chính tả – đánh máy',
}

function numberedParas(doc: DocModel): string[] {
  return doc.paras.filter((p) => p.full.trim()).map((p) => `[P${p.i}${p.table !== null ? '|bảng' : ''}] ${p.full.trim()}`)
}

/** Chia giáo án thành các phần ≤ maxChars để AI đọc kĩ (giáo án dài) */
function chunks(lines: string[], maxChars = 24000): string[] {
  const out: string[] = []
  let cur = ''
  for (const l of lines) {
    if (cur && cur.length + l.length > maxChars) {
      out.push(cur)
      cur = ''
    }
    cur += l + '\n'
  }
  if (cur) out.push(cur)
  return out
}

export async function reviewLesson(
  d: LoadedDoc,
  grade: string,
  lesson: SgkEntry | null,
  onProgress: (msg: string) => void,
): Promise<{ errors: ReviewError[]; lessonTitle?: string }> {
  const parts = chunks(numberedParas(d.doc))
  const all: ReviewError[] = []
  let lessonTitle: string | undefined
  for (let k = 0; k < parts.length; k++) {
    onProgress(parts.length > 1 ? `AI đang rà soát phần ${k + 1}/${parts.length}…` : 'AI đang rà soát toàn bộ giáo án…')
    const r = await api<{ lesson?: { title?: string }; errors?: Omit<ReviewError, 'canApply' | 'context'>[] }>({
      task: 'review',
      grade,
      lesson: lesson ? lessonLabel(lesson) : '',
      sgkFile: lesson?.file || '',
      paras: parts[k],
      part: parts.length > 1 ? `phần ${k + 1}/${parts.length} của giáo án` : '',
    })
    lessonTitle = lessonTitle || r.lesson?.title
    for (const e of r.errors || []) {
      const p = d.doc.paras[Number(e.p)]
      if (!p || !e.sai) continue
      const canApply = !!e.tuDong && e.sai !== e.sua && !!replaceInPara(d.xml, p, String(e.sai), String(e.sua ?? ''))
      all.push({
        p: p.i,
        nhom: Number(e.nhom) || 5,
        sai: String(e.sai),
        sua: String(e.sua ?? ''),
        lyDo: String(e.lyDo || ''),
        tuDong: !!e.tuDong,
        canApply,
        context: p.full.trim().slice(0, 260),
      })
    }
  }
  // bỏ trùng
  const seen = new Set<string>()
  const errors = all.filter((e) => {
    const k = `${e.p}|${e.sai}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
  errors.sort((a, b) => a.p - b.p)
  return { errors, lessonTitle }
}

/** Áp dụng các lỗi đã chọn vào XML (chỉ lỗi sửa tự động được); lỗi chồng lên nhau trong cùng đoạn thì bỏ lỗi sau */
export function applyFixes(d: LoadedDoc, picked: ReviewError[]): { xml: string; applied: number; skipped: number } {
  const edits: Edit[] = []
  let applied = 0
  let skipped = 0
  const usedRanges: [number, number][] = []
  for (const e of picked) {
    const p = d.doc.paras[e.p]
    const ed = p && replaceInPara(d.xml, p, e.sai, e.sua)
    if (!ed) {
      skipped++
      continue
    }
    const lo = Math.min(...ed.map((x) => x.start))
    const hi = Math.max(...ed.map((x) => x.end))
    if (usedRanges.some(([a, b]) => lo < b && hi > a)) {
      skipped++
      continue
    }
    usedRanges.push([lo, hi])
    edits.push(...ed)
    applied++
  }
  return { xml: applyEdits(d.xml, edits), applied, skipped }
}

// ---------------- PHẦN 1b: TÍCH HỢP NLS – ATM – AI ----------------

interface IntegrateOut {
  nls?: string[]
  atm?: string[]
  mucTieuTichHop?: string
  hocLieuSo?: string[]
  tables?: { index: number; text: string }[]
  activities?: { id: string; line: string }[]
  bangKiem?: { ma: string; tieuChi: string }[]
}

export interface IntegrateReport {
  tables: number
  activities: number
  objectives: boolean
  hocLieu: boolean
  checklist: boolean
  notes: string[]
}

const SAFETY_RULES = [
  'Ưu tiên tài khoản, nền tảng do nhà trường quản lí; không yêu cầu HS tự tạo tài khoản mạng xã hội hay tài khoản AI công cộng bằng thông tin cá nhân.',
  'Học liệu AI dùng trong giờ học phải được gắn nhãn "Nội dung do AI tạo"; không dùng hình ảnh, giọng nói của HS hay người thật để tạo nội dung AI.',
  'Không công khai kết quả học tập cá nhân kèm họ tên đầy đủ; chỉ hiển thị bảng xếp hạng theo mã số/biệt danh.',
  'Khi HS lỡ mở đường dẫn lạ, nhập thông tin vào trang giả mạo: hướng dẫn dừng thao tác ngay, không đổ lỗi, không ép kể trước lớp; báo đầu mối an toàn số của nhà trường khi cần.',
  'Lớp chưa đủ thiết bị: làm theo nhóm luân phiên hoặc phiếu in giấy; chỉ ghi nhận minh chứng NLS khi HS thực sự thao tác.',
]

function objectivesRange(doc: DocModel): { from: ParaInfo | null; to: ParaInfo | null } {
  const from = findPara(doc, /MỤC\s*TIÊU/i)
  const to = findPara(doc, /^\s*(II\.?|2\.)?\s*(THIẾT\s*BỊ|CHUẨN\s*BỊ)/i, from?.start || 0) || findPara(doc, /TIẾN\s*TRÌNH/i, from?.start || 0)
  return { from, to }
}

export async function buildIntegration(d: LoadedDoc, xml: string, grade: string, lesson: SgkEntry | null, onProgress: (m: string) => void): Promise<{ xml: string; report: IntegrateReport }> {
  const doc = parseDocument(xml)
  const acts = activityTables(doc)
  const blocks = activityBlocks(doc)
  const { from, to } = objectivesRange(doc)
  const objParas = doc.paras.filter((p) => p.table === null && (!from || p.start >= from.start) && (!to || p.start < to.start))
  const objText = objParas.map((p) => p.text).join('\n')
  const objHasNls = /năng\s*lực\s*số/i.test(objText)

  onProgress('AI đang soạn nội dung tích hợp NLS – ATM – AI…')
  const tablesNeed = acts.map((a, index) => ({ a, index })).filter((x) => !x.a.hasNls)
  const out = await api<IntegrateOut>({
    task: 'integrate',
    grade,
    lesson: lesson ? lessonLabel(lesson) : '',
    objectives: objText,
    tables: tablesNeed.map(({ a, index }) => ({ index, heading: a.heading, gvHs: a.gvHs, sanPham: a.sanPham })),
    activities: blocks.filter((b) => b.goal).map((b) => ({ id: b.id, head: b.head.text, excerpt: b.excerpt })),
  })

  const f = runFmtOf(xml, objParas.find((p) => p.text.trim().length > 20) || doc.paras[0] || null)
  const edits: Edit[] = []
  const report: IntegrateReport = { tables: 0, activities: 0, objectives: false, hocLieu: false, checklist: false, notes: [] }

  // 1) Mục tiêu: NLS & AI + ATM
  if (objHasNls) report.notes.push('Mục I đã có phần Năng lực số — giữ nguyên, không chèn thêm.')
  else if ((out.nls || []).length) {
    const anchor =
      objParas.find((p) => /^\s*(\d+[.)]|[a-dđ][.)]|[-–•*])?\s*(Về\s+)?phẩm\s*chất/i.test(p.text)) || to || null
    const block =
      parasXml('*** Năng lực số & Trí tuệ nhân tạo (theo Công văn 3456/BGDĐT-GDPT) – MÃ NĂNG LỰC SỐ & AI TRỌNG TÂM:**', f) +
      parasXml((out.nls || []).join('\n'), f, { ind: 284 }) +
      parasXml('*** Giáo dục An toàn mạng (theo Công văn 6206/BGDĐT-GDPT) – NHÓM NỘI DUNG ATM ĐƯỢC TÍCH HỢP:**', f) +
      parasXml((out.atm || []).map((x) => `• ${x.replace(/^[•\-–]\s*/, '')}`).join('\n'), f, { ind: 284 }) +
      (out.mucTieuTichHop ? paraXml(`**Mục tiêu tích hợp:** ${out.mucTieuTichHop}`, f) : '')
    if (anchor) {
      edits.push(insertBefore(anchor, block))
      report.objectives = true
    } else report.notes.push('Không tìm thấy mục "Phẩm chất" / "II. Thiết bị" để đặt phần NLS — bỏ qua mục tiêu.')
  }

  // 2) Học liệu số: cuối mục II (ngay trước "III. Tiến trình")
  const tienTrinh = findPara(doc, /TIẾN\s*TRÌNH/i)
  if ((out.hocLieuSo || []).length && tienTrinh) {
    edits.push(insertBefore(tienTrinh, parasXml('*** Học liệu số & phần mềm ứng dụng:**', f) + parasXml(out.hocLieuSo!.map((x) => `- ${x.replace(/^[-•–]\s*/, '')}`).join('\n'), f, { ind: 284 })))
    report.hocLieu = true
  }

  // 3) Cột NLS – ATM – AI cho các bảng hoạt động
  const byIndex = new Map((out.tables || []).map((t) => [Number(t.index), String(t.text || '')]))
  for (const { a, index } of tablesNeed) {
    const text = byIndex.get(index)
    if (!text) continue
    edits.push(...addColumnEdits(xml, a, { header: 'NLS – ATM – AI', body: text, ratio: 0.2, headFill: 'E3F4EA' }, f))
    report.tables++
  }
  if (acts.length && acts.every((a) => a.hasNls)) report.notes.push('Các bảng hoạt động đã có cột NLS — giữ nguyên.')
  if (!acts.length) report.notes.push('Giáo án không có bảng "Hoạt động của GV và HS | Sản phẩm dự kiến" — chỉ chèn dòng tích hợp sau mục tiêu từng hoạt động.')

  // 4) Dòng tích hợp sau "a) Mục tiêu" của từng hoạt động
  const lineById = new Map((out.activities || []).map((x) => [x.id, String(x.line || '')]))
  for (const b of blocks) {
    const line = lineById.get(b.id)
    if (!b.goal || !line || /Tích\s*hợp\s*(NLS|năng\s*lực\s*số)/i.test(doc.paras[b.goal.i + 1]?.text || '')) continue
    edits.push(insertAfter(b.goal, paraXml(`*** Tích hợp NLS – ATM – AI:** ${line}`, f, { i: true })))
    report.activities++
  }

  // 5) Bảng kiểm + lưu ý an toàn ở cuối giáo án
  const hasChecklist = doc.paras.some((p) => /BẢNG\s*KIỂM/i.test(p.text))
  if (!hasChecklist && (out.bangKiem || []).length) {
    const W = textWidth(xml)
    const rows = [['STT', 'Mã chỉ báo NLS / Nhóm ATM & AI', 'Tiêu chí đánh giá (hành vi, sản phẩm quan sát được)', 'Đánh giá']].concat(
      out.bangKiem!.map((r, k) => [String(k + 1), r.ma, r.tieuChi, '☐ Đạt   ☐ Chưa đạt']),
    )
    const block =
      paraXml('**BẢNG KIỂM ĐÁNH GIÁ NĂNG LỰC SỐ, AI VÀ AN TOÀN MẠNG CỦA HỌC SINH (THEO CÔNG VĂN 3456, 6206)**', f, { before: 200, after: 80, jc: 'left' }) +
      tableXml(rows, [0.07, 0.25, 0.48, 0.2], W, f) +
      paraXml('**LƯU Ý AN TOÀN TÂM LÍ VÀ BẢO VỆ DỮ LIỆU HỌC SINH**', f, { before: 200, after: 60, jc: 'left' }) +
      parasXml(SAFETY_RULES.map((x) => `- ${x}`).join('\n'), f)
    edits.push({ start: doc.bodyEnd, end: doc.bodyEnd, text: block })
    report.checklist = true
  }

  return { xml: applyEdits(xml, edits), report }
}

// ---------------- PHẦN 2: GIÁO DỤC HÒA NHẬP ----------------

interface InclusiveOut {
  tables?: { index: number; text: string }[]
  dacDiem?: string
  mucTieu?: string[]
  hoatDong?: { ten: string; dieuChinh: string; hoTro: string }[]
  danhGia?: string[]
}

export const DISABILITY_LABELS: [string, string][] = [
  ['nhin', 'Khuyết tật nhìn'],
  ['nghe', 'Khuyết tật nghe'],
  ['van_dong', 'Khuyết tật vận động'],
  ['tri_tue', 'Khuyết tật trí tuệ / chậm phát triển'],
  ['ngon_ngu', 'Khuyết tật ngôn ngữ – giao tiếp'],
  ['khac', 'Dạng khác'],
]

export async function buildInclusive(
  d: LoadedDoc,
  grade: string,
  lesson: SgkEntry | null,
  acc: { types: string[]; notes: string },
  mode: 'column' | 'end',
  onProgress: (m: string) => void,
): Promise<{ xml: string; tables: number; activities: number; notes: string[] }> {
  const xml = d.xml
  const doc = d.doc
  const acts = activityTables(doc)
  const blocks = activityBlocks(doc)
  const notes: string[] = []
  const need = acts.map((a, index) => ({ a, index })).filter((x) => !x.a.hasKt)
  if (mode === 'column' && !acts.length) throw new Error('Giáo án không có bảng "Hoạt động của GV và HS | Sản phẩm dự kiến" để thêm cột — hãy chọn hình thức "Mục riêng cuối bài".')
  if (mode === 'column' && !need.length) throw new Error('Các bảng hoạt động đã có cột hòa nhập / HSKT.')
  onProgress('AI đang soạn nội dung điều chỉnh cho học sinh khuyết tật…')
  const out = await api<InclusiveOut>({
    task: 'inclusive',
    grade,
    lesson: lesson ? lessonLabel(lesson) : '',
    accommodation: acc,
    mode,
    tables: mode === 'column' ? need.map(({ a, index }) => ({ index, heading: a.heading, gvHs: a.gvHs, sanPham: a.sanPham })) : [],
    activities: blocks.map((b) => ({ id: b.id, head: b.head.text, excerpt: b.excerpt })),
  })
  const f = runFmtOf(xml, doc.paras.find((p) => p.table === null && p.text.trim().length > 20) || null)
  const edits: Edit[] = []
  let tables = 0
  if (mode === 'column') {
    const byIndex = new Map((out.tables || []).map((t) => [Number(t.index), String(t.text || '')]))
    for (const { a, index } of need) {
      const text = byIndex.get(index)
      if (!text) continue
      edits.push(...addColumnEdits(xml, a, { header: 'Điều chỉnh cho HSKT', body: text, ratio: 0.22, headFill: 'FBEFD9' }, f))
      tables++
    }
    if (tables < need.length) notes.push(`AI chưa viết đủ cho ${need.length - tables} bảng — thử chạy lại nếu cần.`)
  } else {
    const W = textWidth(xml)
    const types = acc.types.map((t) => DISABILITY_LABELS.find(([k]) => k === t)?.[1] || t).join(', ')
    const rows = [['Hoạt động', 'Nội dung, yêu cầu điều chỉnh', 'Biện pháp, phương tiện hỗ trợ']].concat(
      (out.hoatDong || []).map((h) => [h.ten, h.dieuChinh, h.hoTro]),
    )
    const block =
      paraXml('**PHỤ LỤC. ĐIỀU CHỈNH KẾ HOẠCH BÀI DẠY CHO HỌC SINH KHUYẾT TẬT (GIÁO DỤC HÒA NHẬP)**', f, { before: 240, after: 80, jc: 'center' }) +
      paraXml(`**1. Đặc điểm học sinh:** ${types ? `${types}. ` : ''}${out.dacDiem || acc.notes || ''}`, f) +
      paraXml('**2. Mục tiêu điều chỉnh:**', f) +
      parasXml((out.mucTieu || []).map((x) => `- ${x.replace(/^[-•–]\s*/, '')}`).join('\n'), f, { ind: 284 }) +
      paraXml('**3. Điều chỉnh trong từng hoạt động:**', f, { after: 60 }) +
      tableXml(rows, [0.24, 0.42, 0.34], W, f, 'FBEFD9') +
      paraXml('**4. Đánh giá:**', f, { before: 120 }) +
      parasXml((out.danhGia || []).map((x) => `- ${x.replace(/^[-•–]\s*/, '')}`).join('\n'), f, { ind: 284 })
    edits.push({ start: doc.bodyEnd, end: doc.bodyEnd, text: block })
  }
  return { xml: applyEdits(xml, edits), tables, activities: (out.hoatDong || []).length, notes }
}

export function baseName(name: string): string {
  return name.replace(/\.docx$/i, '').replace(/[\\/:*?"<>|]+/g, '_')
}
