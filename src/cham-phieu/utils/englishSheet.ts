/**
 * PHIẾU TRẢ LỜI MÔN TIẾNG ANH (do web tạo) — 35 câu trắc nghiệm + 12 câu tự luận, 1 trang A4.
 *
 *  - Thông tin: Họ và tên, Lớp, Mã phách (viết tay, AI đọc); Số báo danh (6 cột) + Mã đề (3 cột): ghi số vào ô vuông
 *    rồi tô ô chữ số — máy đọc ô tô bằng xử lý ảnh (part 4), chữ viết chỉ để đối chiếu.
 *  - PHẦN A (7,0 điểm): câu 1 – 35, mỗi câu 4 ô A B C D (0,2 điểm/câu) — đọc bằng xử lý ảnh (part 1).
 *  - PHẦN B (3,0 điểm): câu 36 – 39 Word form (ô điền 1 từ), câu 40 – 47 Sentence transformation (2 dòng kẻ / câu),
 *    0,25 điểm/câu. Trong dữ liệu chấm, Phần B nằm ở Phần III (n3 = 12): câu tự luận thứ k = câu 35 + k của đề.
 *  - Cột "GV chấm" bên phải Phần B: mỗi câu 2 ô tròn TRỐNG — cột trái Đ (đạt 0,25đ), cột phải S (không đạt). Giáo viên
 *    đánh dấu ✓ / ✗ hoặc tô vào một ô, bút đỏ hay bút đen (part 5) — máy đo lượng mực trong ô và tự cộng với điểm trắc nghiệm.
 *
 * Định vị: 4 mốc ■ góc + 1 mốc phụ cạnh mốc trên-trái (như phiếu lớp) + 2 mốc ■ ở hai mép giấy ngang giữa Phần B;
 * dãy 16 ô mã cấu trúc ở mép trên mang dấu hiệu riêng của phiếu Tiếng Anh (trường Phần II = 15) -> quét nhầm loại phiếu
 * sẽ bị báo ngay. Đơn vị: mm trên giấy A4.
 */
import type { BubbleRow, Pt, SheetTemplate } from './bubbleOmr'
import { ENGLISH_CODE_N2 } from './sheetTemplates'
import type { ClassLayout, Draw } from './sheetTemplates'

/** Cấu trúc cố định của phiếu Tiếng Anh */
export const ENGLISH = {
  n1: 35,
  p1: 0.2,
  /** số câu tự luận (Phần B) */
  n3: 12,
  p3: 0.25,
  /** câu tự luận đầu tiên mang số 36 trên đề */
  firstEssay: 36,
  /** Phần B mục 1 (Word form): 4 câu đầu; mục 2 (Sentence transformation): 8 câu sau */
  wordForm: 4,
} as const

const W = 210
const PH = 297
const M = 9 // lề tới tâm mốc
const MK = 5 // cạnh mốc
const L = M + 6
const R = W - M - 6
const FULL = R - L
const GREY = '#a6a6a6'
const DIGITS = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9']

/** Mã cấu trúc 16 bit: n1 (6 bit) | 15 (4 bit, dấu hiệu phiếu Tiếng Anh) | n3 (5 bit) | bit chẵn lẻ */
function englishCode(): number {
  const raw = (ENGLISH.n1 & 63) | ((ENGLISH_CODE_N2 & 15) << 6) | ((ENGLISH.n3 & 31) << 10)
  let par = 0
  for (let k = 0; k < 15; k++) par ^= (raw >> k) & 1
  return raw | (par << 15)
}

function describeCode(v: number): string {
  const r = v & 0x7fff
  let p = 0
  for (let k = 0; k < 15; k++) p ^= (r >> k) & 1
  if (p !== v >> 15) return 'mẫu phiếu khác (không đọc được mã cấu trúc)'
  const n2 = (r >> 6) & 15
  if (n2 === ENGLISH_CODE_N2) return `phiếu Tiếng Anh (${r & 63} trắc nghiệm + ${(r >> 10) & 31} tự luận)`
  const n3c = (r >> 10) & 31
  return `phiếu tô ô do web tạo cho đề ${r & 63}–${n2}–${n3c & 15} câu`
}

let cache: ClassLayout | null = null

/** Bố cục phiếu Tiếng Anh (dùng chung cho lúc in và lúc quét) */
export function englishLayout(): ClassLayout {
  if (cache) return cache
  const draws: Draw[] = []
  const rows: BubbleRow[] = []
  const crops: SheetTemplate['crops'] = []
  const p3Boxes: NonNullable<SheetTemplate['p3Boxes']> = []
  const text = (x: number, y: number, s: string, size: number, o: Partial<Extract<Draw, { t: 'text' }>> = {}) =>
    draws.push({ t: 'text', x, y, s, size, ...o })

  // ---- mốc định vị + mã cấu trúc ----
  const corners: [Pt, Pt, Pt, Pt] = [
    { x: M, y: M },
    { x: W - M, y: M },
    { x: M, y: PH - M },
    { x: W - M, y: PH - M },
  ]
  const extra: Pt[] = [{ x: M + 9, y: M }]
  const CODE_SZ = 3
  const codeValue = englishCode()
  const codeBits: Pt[] = Array.from({ length: 16 }, (_, k) => ({ x: M + 17 + k * 4.2, y: M }))
  codeBits.forEach((p, k) =>
    draws.push({ t: 'rect', x: p.x - CODE_SZ / 2, y: p.y - CODE_SZ / 2, w: CODE_SZ, h: CODE_SZ, fill: !!((codeValue >> k) & 1), sw: 0.3 }),
  )

  // ---- tiêu đề ----
  text(W / 2, 17, 'PHIẾU TRẢ LỜI – MÔN TIẾNG ANH', 4.6, { bold: true, anchor: 'middle' })
  text(W / 2, 21.4, 'Phần A: tô kín một ô bằng bút chì 2B hoặc bút mực đen · Phần B: viết chữ in rõ ràng, đúng ô / đúng dòng kẻ', 2.7, {
    anchor: 'middle',
  })

  // ---- khung thông tin (viết tay) ----
  const yInfo = 24
  const BOXH = 12
  let fx = L
  for (const f of [
    { label: 'Họ và tên:', w: 0.5 },
    { label: 'Lớp:', w: 0.17 },
    { label: 'Mã phách:', w: 0.33 },
  ]) {
    const fw = FULL * f.w
    draws.push({ t: 'rect', x: fx, y: yInfo, w: fw, h: BOXH, sw: 0.3 })
    text(fx + 1.5, yInfo + 3.6, f.label, 3, { bold: true })
    fx += fw
  }
  crops.push({ id: 'header', x: L - 2, y: yInfo - 1, w: FULL + 4, h: BOXH + 2 })

  // ---- SỐ BÁO DANH + MÃ ĐỀ (ghi số + tô ô) ----
  const yB = 40
  const CX = 5
  const RY = 4.5
  const IR = 1.9
  const rowY = (r: number) => yB + 13.5 + r * RY
  const idBlock = (title: string, q: 1 | 2, x0: number, n: number) => {
    const fw = n * CX + 1.5
    draws.push({ t: 'rect', x: x0, y: yB, w: fw, h: 57.5, sw: 0.35 })
    text(x0 + fw / 2, yB + 2.6, title, 2.5, { bold: true, anchor: 'middle' })
    for (let j = 0; j < n; j++) {
      const cx = x0 + 0.75 + CX / 2 + j * CX
      draws.push({ t: 'rect', x: cx - 2.2, y: yB + 3.6, w: 4.4, h: 6, sw: 0.3 })
      const opts: Pt[] = DIGITS.map((_, r) => ({ x: cx, y: rowY(r) }))
      opts.forEach((o, r) => {
        draws.push({ t: 'circle', x: o.x, y: o.y, r: IR, sw: 0.4 })
        text(o.x, o.y + 0.78, DIGITS[r], 2.2, { anchor: 'middle', fill: GREY, sans: true })
      })
      rows.push({ part: 4, q, col: j, chars: DIGITS, block: q === 1 ? 'sbd' : 'made', r: IR, opts })
    }
  }
  idBlock('SỐ BÁO DANH', 1, L, 6)
  idBlock('MÃ ĐỀ', 2, L + 6 * CX + 1.5 + 3, 3)
  // chữ số viết trong ô vuông (đối chiếu khi ô tô không rõ)
  crops.push({ id: 'header', x: L - 1, y: yB - 0.5, w: 6 * CX + 1.5 + 3 + 3 * CX + 1.5 + 2, h: 11 })

  // ---- PHẦN A: 35 câu A B C D ----
  const xA = 70
  const LBL = 7
  const DX = 5.4
  const DY = 5
  const BR = 2
  const COLW = LBL + 4 * DX + 1
  const GAP = (R - xA - 4 * COLW) / 3
  text(xA, yB + 2.2, 'PHẦN A. TRẮC NGHIỆM (7,0 điểm) — Câu 1 – 35: tô kín một ô A, B, C hoặc D', 3, { bold: true })
  const yA = yB + 4.5
  const colH = 5 + 10 * DY + 1
  for (let k = 0; k < 4; k++) {
    const gx = xA + k * (COLW + GAP)
    draws.push({ t: 'rect', x: gx, y: yA, w: COLW, h: colH, sw: 0.3 })
    ;['A', 'B', 'C', 'D'].forEach((s, i) => text(gx + LBL + i * DX + BR, yA + 3.8, s, 3, { bold: true, anchor: 'middle' }))
    for (let r = 0; r < 10; r++) {
      const q = k * 10 + r + 1
      if (q > ENGLISH.n1) break
      const cy = yA + 5 + r * DY + DY / 2
      text(gx + LBL - 2.2, cy + 1.1, String(q), 3, { bold: true, anchor: 'end' })
      const opts: Pt[] = []
      for (let i = 0; i < 4; i++) {
        const cx = gx + LBL + i * DX + BR
        opts.push({ x: cx, y: cy })
        draws.push({ t: 'circle', x: cx, y: cy, r: BR })
      }
      rows.push({ part: 1, q, block: `p1c${k}`, opts })
    }
  }

  // ---- PHẦN B: tự luận ----
  const yP = 104
  const xT = R - 22 // cột "GV chấm"
  const xEnd = xT - 3 // mép phải vùng viết
  const GR = 2.4 // bán kính ô điểm GV (ô lớn, TRỐNG — đủ chỗ đánh dấu ✓)
  const gvX = [xT + 6.5, xT + 15.5]
  text(L, yP + 2, 'PHẦN B. TỰ LUẬN (3,0 điểm)', 3.3, { bold: true })
  text(xEnd, yP + 2, 'Cột "GV chấm" dành cho giáo viên: đánh dấu ✓ (hoặc tô) vào ô Đ (đúng, 0,25 điểm) hoặc ô S (sai)', 2.3, { anchor: 'end' })

  const gvRow = (q: number, cy: number) => {
    gvX.forEach((x) => draws.push({ t: 'circle', x, y: cy, r: GR, sw: 0.4 }))
    rows.push({ part: 5, q, block: 'gv', r: GR, opts: gvX.map((x) => ({ x, y: cy })) })
  }
  /** nhãn cột Đ / S (in phía trên ô — trong ô để trống cho giáo viên đánh dấu) */
  const gvHead = (y: number) => gvX.forEach((x, i) => text(x, y, i === 0 ? 'Đ' : 'S', 2.8, { anchor: 'middle', bold: true }))

  // I. Word form
  const yI = yP + 8
  text(L, yI, 'I. WORD FORM (1,0 điểm) — Câu 36 – 39: viết dạng đúng của từ trong ngoặc vào ô.', 3, { bold: true })
  gvHead(yI + 2.2)
  const WF_H = 8.5
  for (let k = 0; k < ENGLISH.wordForm; k++) {
    const yr = yI + 3 + k * WF_H
    const n = ENGLISH.firstEssay + k
    text(L + 1, yr + 5.6, `${n}.`, 3.2, { bold: true })
    draws.push({ t: 'rect', x: L + 10, y: yr + 0.8, w: 72, h: 6.8, sw: 0.35 })
    gvRow(k + 1, yr + 4.2)
    p3Boxes.push({ q: k + 1, x: L - 0.5, y: yr, w: 84, h: WF_H })
  }

  // II. Sentence transformation
  const yII = yI + 3 + ENGLISH.wordForm * WF_H + 3
  const nST = ENGLISH.n3 - ENGLISH.wordForm
  text(L, yII, `II. SENTENCE TRANSFORMATION (2,0 điểm) — Câu ${ENGLISH.firstEssay + ENGLISH.wordForm} – ${ENGLISH.firstEssay + ENGLISH.n3 - 1}: viết lại câu sao cho nghĩa không đổi.`, 2.9, {
    bold: true,
  })
  gvHead(yII)
  const ST_H = 14.5
  for (let k = 0; k < nST; k++) {
    const yr = yII + 3 + k * ST_H
    const n = ENGLISH.firstEssay + ENGLISH.wordForm + k
    text(L + 1, yr + 5.6, `${n}.`, 3.2, { bold: true })
    draws.push({ t: 'line', x1: L + 9, y1: yr + 6.6, x2: xEnd, y2: yr + 6.6, sw: 0.22 })
    draws.push({ t: 'line', x1: L + 9, y1: yr + 13.2, x2: xEnd, y2: yr + 13.2, sw: 0.22 })
    gvRow(ENGLISH.wordForm + k + 1, yr + 7.2)
    p3Boxes.push({ q: ENGLISH.wordForm + k + 1, x: L - 0.5, y: yr, w: xEnd - L + 1, h: ST_H })
  }
  const yEnd = yII + 3 + nST * ST_H

  // khung cột GV chấm
  draws.push({ t: 'rect', x: xT, y: yI - 4, w: R - xT, h: yEnd - yI + 5, sw: 0.35 })
  text(xT + (R - xT) / 2, yI - 0.6, 'GV chấm', 2.6, { bold: true, anchor: 'middle' })
  // vùng chữ viết Phần B gửi AI đọc (chế độ chấm máy)
  crops.push({ id: 'p3', x: L - 1.5, y: yI - 4, w: xEnd - L + 3, h: yEnd - yI + 5 })

  // 2 mốc ■ phụ ở mép trái / phải, ngang giữa Phần B
  const yMid = (yI + yEnd) / 2
  for (const p of [
    { x: M, y: yMid },
    { x: W - M, y: yMid },
  ])
    extra.push(p)
  for (const p of [...corners, ...extra]) draws.push({ t: 'rect', x: p.x - MK / 2, y: p.y - MK / 2, w: MK, h: MK, fill: true })

  // chân phiếu (giáo viên ghi điểm — máy không đọc)
  text(L, yEnd + 6.5, 'Điểm Phần A: ………………   Điểm Phần B: ………………   Tổng điểm: ………………   Giám khảo (ký, ghi rõ họ tên): ……………………………', 2.8)

  const template: SheetTemplate = {
    kind: 'class',
    corners,
    extraMarkers: extra,
    code: { bits: codeBits, size: CODE_SZ, value: codeValue, describe: describeCode },
    markerSize: MK,
    bubbleR: BR,
    rows,
    crops,
    p3Boxes,
    p3Grid: false,
    frame: { x: 0, y: 0, w: W, h: PH },
  }
  cache = { size: 'A4', style: 'std', width: W, height: PH, template, draws, contentBottom: yEnd + 7 }
  return cache
}

export function englishTemplate(): SheetTemplate {
  return englishLayout().template
}
