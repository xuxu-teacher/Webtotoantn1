/**
 * PHIẾU CHUẨN DẠNG TRƯỜNG (do web tạo)
 *
 * Dựng ĐÚNG hệ toạ độ của phiếu in sẵn của trường (schoolTemplate): đơn vị mẫu với mốc ■ trên-trái (0,0),
 * mốc ■ trên-phải (1000,0); giữ nguyên 6 mốc ■ cũ và toạ độ TỪNG Ô Phần I (40 câu), Phần II (6 câu) của phiếu trường
 * -> phiếu in ra đọc được bằng đúng thuật toán và số đo của phiếu trường (kể cả khi đợt chấm chọn "Phiếu của trường").
 *
 * Bổ sung so với phiếu trường:
 *  - 4 mốc ■ GÓC NGOÀI bao trọn toàn bộ vùng chấm (SBD, Mã đề, Phần I, II, III) -> nắn phối cảnh bằng mốc ở cả 4 phía,
 *    không phải ngoại suy (phiếu trường chỉ có mốc quanh Phần I).
 *  - Vùng tô Số báo danh (6 cột) + Mã đề (3 cột), máy đọc bằng xử lý ảnh (part 4).
 *  - Phần III: 8 ô ghi đáp số (AI đọc như phiếu trường / phiếu lớp viết tay).
 *
 * Mẫu cố định 40 – 6 – 8 câu (như phiếu trường) nên một xấp phiếu in sẵn dùng được cho mọi đề ≤ 40 – 6 – 8.
 * Tỉ lệ in: S mm cho 1 đơn vị mẫu. Phiếu không cần in đúng tỉ lệ (máy định vị theo mốc) — chỉ cần giữ nguyên TỈ LỆ KHUNG.
 */
import type { BubbleRow, Pt, SheetTemplate } from './bubbleOmr'
import { schoolTemplate } from './sheetTemplates'
import type { Draw } from './sheetTemplates'

export const SCHOOL_FORM_LIMITS = { n1: 40, n2: 6, n3: 8 }

/** mm trên giấy cho 1 đơn vị mẫu khi in khổ A4 (khung chấm rộng 194,4 mm) */
export const SF_SCALE = 0.18
/** Khung vùng chấm (đơn vị mẫu) — cũng là vùng ảnh khung chấm xuất sang Word */
export const SF_FRAME = { x: -40, y: -400, w: 1080, h: 1250 }

const MS = 16 // cạnh mốc ■ (như phiếu trường)
const SF_CORNERS: [Pt, Pt, Pt, Pt] = [
  { x: 0, y: -380 },
  { x: 1000, y: -380 },
  { x: 0, y: 830 },
  { x: 1000, y: 830 },
]
/** 6 mốc của phiếu trường giữ nguyên vị trí */
const SCHOOL_MARKS: Pt[] = [
  { x: 0, y: 0 },
  { x: 1000, y: 0 },
  { x: 0, y: 480 },
  { x: 1000, y: 480 },
  { x: 642, y: 3 },
  { x: 641, y: 484.5 },
]

// Vùng tô SBD / Mã đề
const ID_R = 9.5
const ID_ROW0 = -288
const ID_RY = 27
const ID_CX = 30
const SBD_X0 = 600 // tâm cột 1 SBD
const MADE_X0 = 860 // tâm cột 1 Mã đề
const SBD_COLS = 6
const MADE_COLS = 3
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

// Phần III: 8 ô ghi đáp số
const P3_Y = 722
const P3_H = 80
const P3_X0 = 25
const P3_STEP = 120
const P3_W = 110

function idRows(): BubbleRow[] {
  const rows: BubbleRow[] = []
  const add = (q: 1 | 2, x0: number, n: number, block: string) => {
    for (let j = 0; j < n; j++)
      rows.push({
        part: 4,
        q,
        col: j,
        chars: DIGITS,
        block,
        r: ID_R,
        opts: DIGITS.map((_, r) => ({ x: x0 + j * ID_CX, y: ID_ROW0 + r * ID_RY })),
      })
  }
  add(1, SBD_X0, SBD_COLS, 'sbd')
  add(2, MADE_X0, MADE_COLS, 'made')
  return rows
}

/** Mẫu đọc (OMR) của phiếu chuẩn dạng trường */
export function schoolFormTemplate(): SheetTemplate {
  const base = schoolTemplate()
  return {
    kind: 'school',
    corners: SF_CORNERS,
    extraMarkers: SCHOOL_MARKS,
    markerSize: MS,
    bubbleR: base.bubbleR,
    // Phần I, II: CHÍNH các hàng ô của phiếu trường (cùng toạ độ, cùng bán kính)
    rows: [...base.rows, ...idRows()],
    crops: [
      { id: 'header', x: 18, y: -368, w: 514, h: 128 },
      { id: 'p3', x: 18, y: 698, w: 974, h: 110 },
    ],
    p3Boxes: Array.from({ length: SCHOOL_FORM_LIMITS.n3 }, (_, k) => ({ q: k + 1, x: P3_X0 + k * P3_STEP, y: P3_Y, w: P3_W, h: P3_H })),
    frame: SF_FRAME,
  }
}

// ---------------- HÌNH VẼ (đơn vị mẫu) ----------------

const SW = 1.7 // nét khung ≈ 0,3 mm
const SWB = 1.8 // nét ô tròn
const FS = 15 // cỡ chữ thường ≈ 2,7 mm

let drawsCache: Draw[] | null = null

export function schoolFormDraws(): Draw[] {
  if (drawsCache) return drawsCache
  const d: Draw[] = []
  const t = schoolFormTemplate()
  const text = (x: number, y: number, s: string, size = FS, bold = false, anchor: 'start' | 'middle' | 'end' = 'start') =>
    d.push({ t: 'text', x, y, s, size, bold, anchor })
  const rect = (x: number, y: number, w: number, h: number, sw = SW) => d.push({ t: 'rect', x, y, w, h, sw })

  // 10 mốc ■
  for (const p of [...SF_CORNERS, ...SCHOOL_MARKS]) d.push({ t: 'rect', x: p.x - MS / 2, y: p.y - MS / 2, w: MS, h: MS, fill: true })

  // ---- Thông tin thí sinh (viết tay, AI đọc) ----
  rect(25, -362, 500, 58)
  text(33, -340, 'Họ và tên thí sinh:', FS, true)
  rect(25, -296, 240, 50)
  text(33, -276, 'Lớp:', FS, true)
  rect(275, -296, 250, 50)
  text(283, -276, 'Mã đề:', FS, true)
  const guide = [
    'HƯỚNG DẪN TÔ PHIẾU',
    '• Dùng bút chì 2B hoặc bút mực đen tô kín ô tròn ●.',
    '• Ghi SBD, mã đề vào ô vuông rồi tô ô số ở mỗi cột.',
    '• Phần III: ghi đáp số vào ô (số thập phân dùng dấu phẩy).',
    '• Giữ phiếu phẳng, sạch; không viết lên các ô vuông đen ■.',
  ]
  guide.forEach((s, i) => text(30, -212 + i * 24, s, i ? 13.5 : 14, i === 0))
  text(30, -60, 'Chữ ký giám thị 1: ....................', 13.5)
  text(290, -60, 'Chữ ký giám thị 2: ....................', 13.5)

  // ---- Vùng tô SBD / Mã đề ----
  const idBlock = (title: string, x0: number, n: number) => {
    const lx = x0 - 28
    const L = lx - 20,
      R = x0 + (n - 1) * ID_CX + 18
    // khung dưới cách mốc ■ (642; 3) của phiếu trường đủ xa để máy tách được mốc
    const bottom = ID_ROW0 + 9 * ID_RY + ID_R + 8.5
    rect(L, -368, R - L, bottom + 368)
    text((L + R) / 2, -352, title, 14, true, 'middle')
    for (let j = 0; j < n; j++) rect(x0 + j * ID_CX - 13, -343, 26, 30, 1.4)
    d.push({ t: 'line', x1: L, y1: -306, x2: R, y2: -306, sw: 1 })
    DIGITS.forEach((ch, r) => {
      const y = ID_ROW0 + r * ID_RY
      text(lx, y + 4.8, ch, 13.5, true, 'middle')
      for (let j = 0; j < n; j++) d.push({ t: 'circle', x: x0 + j * ID_CX, y, r: ID_R, sw: SWB })
    })
  }
  idBlock('SỐ BÁO DANH', SBD_X0, SBD_COLS)
  idBlock('MÃ ĐỀ', MADE_X0, MADE_COLS)

  // ---- PHẦN I ----
  text(25, 45, 'PHẦN I. Câu trắc nghiệm nhiều phương án lựa chọn', 16, true)
  const p1 = t.rows.filter((r) => r.part === 1)
  for (let g = 0; g < 4; g++) {
    const rows = p1.filter((r) => r.block === `p1g${g}`)
    const xs = rows[0].opts.map((o) => o.x)
    rect(xs[0] - 52, 64, xs[3] + 24 - (xs[0] - 52), 388)
    ;['A', 'B', 'C', 'D'].forEach((L, i) => text(xs[i], 88, L, FS, true, 'middle'))
    for (const r of rows) {
      const y = r.opts[0].y
      text(xs[0] - 24, y + 5, String(r.q), FS, true, 'end')
      for (const o of r.opts) d.push({ t: 'circle', x: o.x, y: o.y, r: r.r ?? t.bubbleR, sw: SWB })
    }
  }

  // ---- PHẦN II ----
  text(25, 525, 'PHẦN II. Câu trắc nghiệm đúng sai', 16, true)
  const p2 = t.rows.filter((r) => r.part === 2)
  for (let q = 1; q <= 6; q++) {
    const rows = p2.filter((r) => r.q === q)
    const [xD, xS] = rows[0].opts.map((o) => o.x)
    rect(xD - 36, 532, xS + 20 - (xD - 36), 154)
    text((xD + xS) / 2, 550, `Câu ${q}`, FS, true, 'middle')
    text(xD, 570, 'Đúng', 12, false, 'middle')
    text(xS, 570, 'Sai', 12, false, 'middle')
    for (const r of rows) {
      const y = r.opts[0].y
      text(xD - 24, y + 4.5, `${'abcd'[r.sub ?? 0]})`, 13)
      for (const o of r.opts) d.push({ t: 'circle', x: o.x, y: o.y, r: r.r ?? t.bubbleR, sw: 1.6 })
    }
  }

  // ---- PHẦN III ----
  text(25, 712, 'PHẦN III. Câu trắc nghiệm trả lời ngắn (ghi đáp số vào ô)', 16, true)
  for (const b of t.p3Boxes || []) {
    rect(b.x, b.y, b.w, b.h)
    text(b.x + 6, b.y + 18, `Câu ${b.q}`, 13.5, true)
  }
  drawsCache = d
  return d
}

// ---------------- SVG ----------------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

function drawsToSvg(draws: Draw[]): string {
  const out: string[] = []
  for (const d of draws) {
    if (d.t === 'rect')
      out.push(
        `<rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" ${d.fill ? 'fill="#000"' : `fill="none" stroke="#000" stroke-width="${d.sw ?? SW}"`}/>`,
      )
    else if (d.t === 'circle') out.push(`<circle cx="${d.x}" cy="${d.y}" r="${d.r}" fill="none" stroke="#000" stroke-width="${d.sw ?? SWB}"/>`)
    else if (d.t === 'line') out.push(`<line x1="${d.x1}" y1="${d.y1}" x2="${d.x2}" y2="${d.y2}" stroke="#000" stroke-width="${d.sw ?? SW}"/>`)
    else
      out.push(
        `<text x="${d.x}" y="${d.y}" font-size="${d.size}" font-family="Times New Roman, Times, serif"${d.bold ? ' font-weight="bold"' : ''}${d.anchor ? ` text-anchor="${d.anchor}"` : ''}>${esc(d.s)}</text>`,
      )
  }
  return out.join('')
}

/** Ruột khung chấm (đơn vị mẫu) */
export function schoolFormBlockInner(): string {
  return drawsToSvg(schoolFormDraws())
}

/** SVG riêng KHUNG CHẤM (để xuất ảnh vào Word): nền trong suốt, kích thước thật khi in A4 */
export function schoolFormBlockSvg(): string {
  const f = SF_FRAME
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f.w * SF_SCALE}mm" height="${f.h * SF_SCALE}mm" viewBox="${f.x} ${f.y} ${f.w} ${f.h}">${schoolFormBlockInner()}</svg>`
}

/** Kích thước khung chấm khi in A4 (mm) */
export const SF_BLOCK_MM = { w: SF_FRAME.w * SF_SCALE, h: SF_FRAME.h * SF_SCALE }

/** Thông tin tiêu đề phiếu (giáo viên sửa được) */
export interface SheetHeader {
  soGD: string
  truong: string
  kyThi: string
  mon: string
  thoiGian: string
}

export const DEFAULT_HEADER: SheetHeader = {
  soGD: 'SỞ GD&ĐT QUẢNG NGÃI',
  truong: 'TRƯỜNG THPT SỐ 1 TƯ NGHĨA',
  kyThi: 'KIỂM TRA',
  mon: 'TOÁN',
  thoiGian: '90 phút',
}

/** Vị trí khung chấm trên trang A4 (mm) — dùng chung cho PDF và xem trước */
export const SF_PAGE = { x: (210 - SF_BLOCK_MM.w) / 2, y: 44 }

/** SVG cả trang A4 (210 × 297 mm): tiêu đề + khung chấm */
export function schoolFormPageSvg(h: SheetHeader, footer = ''): string {
  const T = (x: number, y: number, s: string, size: number, bold = false, anchor = 'middle', fill = '#000') =>
    `<text x="${x}" y="${y}" font-size="${size}" font-family="Times New Roman, Times, serif"${bold ? ' font-weight="bold"' : ''} text-anchor="${anchor}" fill="${fill}">${esc(s)}</text>`
  const head = [
    T(52, 14, h.soGD.toUpperCase(), 3.6),
    T(52, 19.5, h.truong.toUpperCase(), 3.6, true),
    `<line x1="37" y1="21.5" x2="67" y2="21.5" stroke="#000" stroke-width="0.25"/>`,
    T(150, 14, h.kyThi.toUpperCase(), 3.6, true),
    T(150, 19.5, `Môn: ${h.mon}`, 3.6, true),
    T(150, 24.5, `Thời gian làm bài: ${h.thoiGian}`, 3.3, false, 'middle'),
    T(105, 36, 'PHIẾU TRẢ LỜI TRẮC NGHIỆM', 6, true),
  ].join('')
  const f = SF_FRAME
  const block = `<g transform="translate(${SF_PAGE.x} ${SF_PAGE.y}) scale(${SF_SCALE}) translate(${-f.x} ${-f.y})">${schoolFormBlockInner()}</g>`
  const foot = footer ? T(105, 290, footer, 2.6, false, 'middle', '#666') : ''
  return `<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297"><rect x="0" y="0" width="210" height="297" fill="#fff"/>${head}${block}${foot}</svg>`
}
