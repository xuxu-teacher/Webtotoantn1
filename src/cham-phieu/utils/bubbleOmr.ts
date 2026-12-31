/**
 * ĐỌC Ô TÔ (bubble) TRÊN PHIẾU TRẢ LỜI BẰNG XỬ LÝ ẢNH — KHÔNG DÙNG AI
 *
 * Phần I (A/B/C/D), Phần II (Đúng/Sai) và Phần III lưới tô (dấu −, dấu phẩy, chữ số — phiếu lớp mới)
 * được đọc bằng toạ độ điểm ảnh nên kết quả
 * ổn định, không "đoán". Các bước:
 *   1. Ảnh -> ảnh xám (lấy kênh tối nhất để mực xanh cũng thành đậm), thu nhỏ hợp lí.
 *   2. Nhị phân hoá cục bộ -> tìm các ô vuông đen ■ (mốc định vị).
 *   3. Tìm khung phiếu: thử 4 mốc góc; mốc bị che / dính đường kẻ / mờ thì chỉ cần 3 mốc góc + 1 mốc phụ
 *      (phân biệt mốc VUÔNG với ô tròn đã tô), thử thêm ở độ phân giải thấp hơn; đúng cả khi ảnh xoay.
 *   4. Nắn phẳng (phép biến đổi phối cảnh) về hệ toạ độ chuẩn của mẫu phiếu.
 *   5. Từng khối ô: dò lại tâm ô thật (giấy cong, in lệch vẫn bám đúng).
 *   6. Đo độ đậm lòng mỗi ô, so với nền giấy tại chỗ -> chọn đáp án;
 *      tô nhiều ô / ô mờ / vết tẩy -> đánh dấu để giáo viên quyết.
 *
 * File này chỉ chứa thuật toán thuần (không dùng DOM) để chạy được cả trong trình duyệt lẫn khi kiểm thử.
 */

// ---------------- KIỂU DỮ LIỆU ----------------

/** Ảnh xám: d[y*w+x] = độ sáng 0..255 */
export interface Gray {
  w: number
  h: number
  d: Uint8Array | Uint8ClampedArray | Float32Array
}

export interface Pt {
  x: number
  y: number
}

/**
 * Một hàng lựa chọn: Phần I = 4 ô A..D, Phần II = 2 ô Đúng/Sai, Phần III = MỘT CỘT của lưới tô (10–11 ô dọc),
 * part 4 = MỘT CỘT chữ số 0..9 của vùng tô Số báo danh (q = 1) hoặc Mã đề (q = 2) — phiếu chuẩn dạng trường, phiếu Tiếng Anh,
 * part 5 = Ô ĐIỂM CỦA GIÁO VIÊN cho câu tự luận thứ q (phiếu Tiếng Anh): 2 ô Đ (đạt) / S (không đạt) — giáo viên đánh dấu ✓ / ✗
 *          hoặc tô kín, bút đỏ hay bút đen đều được; đo bằng LƯỢNG MỰC trong ô (markCoverage), không cần tô kín như ô của học sinh.
 */
export interface BubbleRow {
  part: 1 | 2 | 3 | 4 | 5
  q: number // số thứ tự câu (bắt đầu 1); part 4: 1 = SBD, 2 = Mã đề; part 5: câu tự luận thứ q (1 = câu đầu Phần B)
  sub?: number // Phần II: ý 0..3 (a..d)
  col?: number // Phần III / part 4: cột 0..
  chars?: string[] // Phần III / part 4: ký tự của từng ô trong cột ('-', ',', '0'..'9')
  block: string // các hàng cùng khối được căn chỉnh chung
  r?: number // bán kính ô (tâm nét viền), mặc định = template.bubbleR
  opts: Pt[] // tâm các ô (toạ độ mẫu)
}

export interface SheetTemplate {
  kind: 'school' | 'class'
  /** 4 mốc góc theo thứ tự: trên-trái, trên-phải, dưới-trái, dưới-phải (toạ độ mẫu) */
  corners: [Pt, Pt, Pt, Pt]
  /** Các mốc phụ (để xác nhận đúng phiếu và đúng chiều) */
  extraMarkers: Pt[]
  markerSize: number // cạnh ô mốc (đơn vị mẫu)
  bubbleR: number // bán kính ô tô (đơn vị mẫu)
  rows: BubbleRow[]
  /** Vùng chữ viết tay gửi cho AI đọc (đơn vị mẫu) */
  crops: { id: 'header' | 'p3'; x: number; y: number; w: number; h: number }[]
  /** Mã cấu trúc in trên phiếu (ô vuông đặc = 1, ô rỗng = 0) để chống dùng nhầm phiếu của đề khác */
  code?: { bits: Pt[]; size: number; value: number; describe: (v: number) => string }
  /** Khung bao toàn phiếu (đơn vị mẫu) — để vẽ ảnh đối chiếu */
  frame: { x: number; y: number; w: number; h: number }
  /** Ô ghi đáp số Phần III (phiếu lớp viết tay) hoặc khung khối câu Phần III (lưới tô) — để đánh dấu đúng/sai trên ảnh đối chiếu */
  p3Boxes?: { q: number; x: number; y: number; w: number; h: number }[]
  /** Phần III là lưới tô ô (đọc bằng xử lý ảnh, không gửi AI) */
  p3Grid?: boolean
}

export interface BubbleRead {
  /** Phần I: chỉ số câu (0-based) -> 'A'..'D' | null */
  p1: (string | null)[]
  /** Phần II: [câu][ý] -> true/false/null */
  p2: (boolean | null)[][]
  /** Phần III lưới tô: chuỗi đáp số ghép từ các cột ("-1,5"); 'INVALID' = tô đúp / chuỗi không phải số; null = bỏ trống */
  p3: (string | null)[]
  /**
   * Vùng tô Số báo danh / Mã đề (chỉ phiếu có vùng này, khi opt.ids): chuỗi chữ số đã tô; null = không đọc được chắc chắn
   * (bỏ trống / tô đúp / cột không liền) — lý do trong notes.
   */
  ids?: { sbd: string | null; made: string | null; notes: { sbd?: string; made?: string } }
  /**
   * Ô điểm giáo viên (part 5, chỉ khi opt.gv > 0): value[k] = true (tô Đ – đạt), false (tô S – không đạt), null (chưa tô / không chắc);
   * notes[k] = lý do khi không chắc ('' = không có gì). blank[k] = true khi giáo viên chưa tô ô nào (bình thường ở chế độ chấm máy).
   */
  gv?: { value: (boolean | null)[]; notes: string[]; blank: boolean[] }
  flags: Record<string, string>
  /** Điểm đậm từng ô theo hàng (để vẽ ảnh đối chiếu, gỡ lỗi). marks: Phần III — các ô máy coi là đã tô trong cột */
  detail: { row: BubbleRow; centers: Pt[]; scores: number[]; rings: number[]; chosen: number | null; flagged: boolean; marks?: number[] }[]
  /** Ma trận đồng nhất: toạ độ mẫu -> toạ độ ảnh gốc */
  H: number[]
  /** Ma trận riêng cho vùng Họ tên / Mã đề khi mép trên giấy bị cong (cắt đúng khung chữ viết tay) */
  Hhead?: number[]
  quality: number // 0..1: độ khớp mẫu
  inkLevel: number
}

export class OmrError extends Error {}

// ---------------- ẢNH XÁM ----------------

/**
 * RGBA -> ảnh xám: bút chì, bút đen, mực xanh/tím thành "đậm"; mực đỏ (giáo viên chấm) và nền giấy sáng.
 * suppressRed = false: giữ mực đỏ (dùng cho ảnh chữ viết gửi AI — số phách thường viết mực đỏ — và ảnh đối chiếu).
 * Thu nhỏ để cạnh dài ≤ maxSide.
 * Cân bằng trắng trước: ảnh chụp dưới đèn vàng (buổi tối) làm kênh xanh lam tối hẳn -> min(R,G,B) của giấy trắng
 * cũng tối, ô trống bị coi như "tô mờ". Mỗi kênh được nhân hệ số để màu giấy (phân vị 92%) trở về trung tính.
 */
export function rgbaToGray(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, maxSide = 2000, suppressRed = true): Gray {
  const s = Math.min(1, maxSide / Math.max(w, h))
  const W = Math.max(1, Math.round(w * s))
  const Hh = Math.max(1, Math.round(h * s))
  const out = new Uint8Array(W * Hh)
  // --- cân bằng trắng theo màu giấy ---
  const hist = [new Uint32Array(256), new Uint32Array(256), new Uint32Array(256)]
  const stepPx = Math.max(1, Math.floor((w * h) / 200000))
  let cnt = 0
  for (let i = 0; i < w * h; i += stepPx) {
    const j = i * 4
    hist[0][rgba[j]]++
    hist[1][rgba[j + 1]]++
    hist[2][rgba[j + 2]]++
    cnt++
  }
  const pct = (hh: Uint32Array) => {
    let acc = 0
    for (let v = 0; v < 256; v++) {
      acc += hh[v]
      if (acc >= cnt * 0.92) return Math.max(1, v)
    }
    return 255
  }
  const P = hist.map(pct)
  const top = Math.max(...P)
  const luts = P.map((p) => {
    const gain = Math.min(2.5, top / p)
    const lut = new Uint8Array(256)
    for (let v = 0; v < 256; v++) lut[v] = Math.min(255, Math.round(v * gain))
    return lut
  })
  const [LR, LG, LB] = luts
  // min(R,G,B) (sau cân bằng trắng): bút chì, bút đen, mực xanh/tím đều thành "đậm".
  // MỰC ĐỎ của giáo viên chấm bài (khoanh, gạch chéo đè lên ô) — kể cả đỏ sẫm — bị nâng sáng theo độ "đỏ"
  // (R vượt hẳn G, B) -> không bị coi là ô tô.
  const px = (j: number) => {
    const r = LR[rgba[j]],
      g = LG[rgba[j + 1]],
      b = LB[rgba[j + 2]]
    const mn = r < g ? (r < b ? r : b) : g < b ? g : b
    // trừ 4 để bỏ qua nhiễu màu nhỏ của ảnh JPEG (vùng tối, ảnh nhiễu)
    const red = r - (g > b ? g : b)
    const v = suppressRed && red > 4 ? mn + 8 * (red - 4) : mn
    return v > 255 ? 255 : v
  }
  if (s === 1) {
    for (let i = 0, j = 0; i < out.length; i++, j += 4) out[i] = px(j)
    return { w: W, h: Hh, d: out }
  }
  // thu nhỏ bằng trung bình ô (box filter)
  const inv = 1 / s
  for (let y = 0; y < Hh; y++) {
    const y0 = Math.floor(y * inv),
      y1 = Math.min(h, Math.max(y0 + 1, Math.floor((y + 1) * inv)))
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * inv),
        x1 = Math.min(w, Math.max(x0 + 1, Math.floor((x + 1) * inv)))
      let sum = 0,
        n = 0
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          sum += px((yy * w + xx) * 4)
          n++
        }
      out[y * W + x] = sum / n
    }
  }
  return { w: W, h: Hh, d: out }
}

/** Nhị phân hoá theo trung bình cục bộ (ảnh tích phân): 1 = đậm */
export function adaptiveBinarize(g: Gray, win: number, c: number): Uint8Array {
  const { w, h, d } = g
  const W1 = w + 1
  const I = new Float64Array(W1 * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) {
      row += d[y * w + x]
      I[(y + 1) * W1 + x + 1] = I[y * W1 + x + 1] + row
    }
  }
  const r = Math.max(2, Math.floor(win / 2))
  const out = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - r),
      yb = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const xa = Math.max(0, x - r),
        xb = Math.min(w, x + r + 1)
      const sum = I[yb * W1 + xb] - I[ya * W1 + xb] - I[yb * W1 + xa] + I[ya * W1 + xa]
      const mean = sum / ((yb - ya) * (xb - xa))
      out[y * w + x] = d[y * w + x] < mean - c ? 1 : 0
    }
  }
  return out
}

interface Blob {
  x0: number
  y0: number
  x1: number
  y1: number
  area: number
  cx: number
  cy: number
  vxx: number // phương sai toạ độ (bất biến khi xoay: vxx + vyy)
  vyy: number
  vxy: number
}

/** Tìm các vùng liên thông (8 hướng) của ảnh nhị phân */
export function components(bin: Uint8Array, w: number, h: number, maxSide: number): Blob[] {
  const lab = new Int32Array(w * h)
  const out: Blob[] = []
  const stack = new Int32Array(w * h)
  let id = 0
  for (let p = 0; p < w * h; p++) {
    if (!bin[p] || lab[p]) continue
    id++
    let sp = 0
    stack[sp++] = p
    lab[p] = id
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      area = 0,
      sx = 0,
      sy = 0,
      sxx = 0,
      syy = 0,
      sxy = 0,
      big = false
    while (sp) {
      const q = stack[--sp]
      const qx = q % w,
        qy = (q - qx) / w
      area++
      sx += qx
      sy += qy
      sxx += qx * qx
      syy += qy * qy
      sxy += qx * qy
      if (qx < x0) x0 = qx
      if (qx > x1) x1 = qx
      if (qy < y0) y0 = qy
      if (qy > y1) y1 = qy
      if (x1 - x0 > maxSide || y1 - y0 > maxSide) big = true
      for (let dy = -1; dy <= 1; dy++) {
        const ny = qy + dy
        if (ny < 0 || ny >= h) continue
        for (let dx = -1; dx <= 1; dx++) {
          const nx = qx + dx
          if (nx < 0 || nx >= w) continue
          const n = ny * w + nx
          if (bin[n] && !lab[n]) {
            lab[n] = id
            stack[sp++] = n
          }
        }
      }
    }
    if (!big) {
      const cx = sx / area,
        cy = sy / area
      out.push({ x0, y0, x1, y1, area, cx, cy, vxx: sxx / area - cx * cx, vyy: syy / area - cy * cy, vxy: sxy / area - cx * cy })
    }
  }
  return out
}

// ---------------- PHÉP BIẾN ĐỔI PHỐI CẢNH ----------------

/** Giải hệ Ax=b (Gauss, chọn trụ) */
function solve(A: number[][], b: number[]): number[] | null {
  const n = b.length
  const M = A.map((r, i) => [...r, b[i]])
  for (let c = 0; c < n; c++) {
    let p = c
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r
    if (Math.abs(M[p][c]) < 1e-12) return null
    ;[M[c], M[p]] = [M[p], M[c]]
    for (let r = 0; r < n; r++) {
      if (r === c) continue
      const f = M[r][c] / M[c][c]
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]
    }
  }
  return M.map((r, i) => r[n] / r[i])
}

/** Ma trận H (3x3, h33 = 1) biến src[i] -> dst[i] (4 cặp điểm) */
export function homography(src: Pt[], dst: Pt[]): number[] | null {
  const A: number[][] = []
  const b: number[] = []
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]
    const { x: u, y: v } = dst[i]
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y])
    b.push(u)
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y])
    b.push(v)
  }
  const s = solve(A, b)
  return s ? [...s, 1] : null
}

export function applyH(H: number[], p: Pt): Pt {
  const z = H[6] * p.x + H[7] * p.y + H[8]
  return { x: (H[0] * p.x + H[1] * p.y + H[2]) / z, y: (H[3] * p.x + H[4] * p.y + H[5]) / z }
}

/** Lấy mẫu độ sáng tại (x,y) bằng nội suy song tuyến; ngoài ảnh = 255 */
export function sampleGray(g: Gray, x: number, y: number): number {
  if (x < 0 || y < 0 || x > g.w - 1 || y > g.h - 1) return 255
  const x0 = Math.floor(x),
    y0 = Math.floor(y)
  const x1 = Math.min(g.w - 1, x0 + 1),
    y1 = Math.min(g.h - 1, y0 + 1)
  const fx = x - x0,
    fy = y - y0
  const d = g.d
  const a = d[y0 * g.w + x0] * (1 - fx) + d[y0 * g.w + x1] * fx
  const b = d[y1 * g.w + x0] * (1 - fx) + d[y1 * g.w + x1] * fx
  return a * (1 - fy) + b * fy
}

/**
 * Nắn phẳng: tạo ảnh xám trong hệ toạ độ mẫu, vùng [x0, x0+w] × [y0, y0+h], tỉ lệ `scale` px / đơn vị mẫu.
 */
export function warp(g: Gray, H: number[], x0: number, y0: number, w: number, h: number, scale: number): Gray {
  const W = Math.round(w * scale),
    Hh = Math.round(h * scale)
  const out = new Float32Array(W * Hh)
  for (let j = 0; j < Hh; j++)
    for (let i = 0; i < W; i++) {
      const p = applyH(H, { x: x0 + (i + 0.5) / scale, y: y0 + (j + 0.5) / scale })
      out[j * W + i] = sampleGray(g, p.x, p.y)
    }
  return { w: W, h: Hh, d: out }
}

// ---------------- TÌM MỐC ■ ----------------

interface Cand extends Pt {
  side: number
  fill: number
}

/** Mốc đã tìm của từng ảnh: một ảnh được dò nhiều lần (nhiều cách, nhiều mẫu phiếu) nhưng chỉ cần tìm mốc 1 lần */
const candCache = new WeakMap<Gray, Cand[]>()
function markerCandidates(g: Gray): Cand[] {
  let c = candCache.get(g)
  if (!c) candCache.set(g, (c = findMarkers(g)))
  return c
}

function findMarkers(g: Gray): Cand[] {
  const long = Math.max(g.w, g.h)
  const win = Math.max(15, Math.round(long / 25)) | 1
  const bin = adaptiveBinarize(g, win, 12)
  const maxSide = Math.round(long * 0.06)
  const minSide = Math.max(4, Math.round(long * 0.005))
  const out: Cand[] = []
  for (const b of components(bin, g.w, g.h, maxSide)) {
    const bw = b.x1 - b.x0 + 1,
      bh = b.y1 - b.y0 + 1
    if (bw < minSide || bh < minSide) continue
    // Hình đặc, gọn (vuông/tròn đặc) — không phụ thuộc góc xoay:
    // vuông đặc: diện tích / (vxx+vyy) = 6; tròn đặc: 2π ≈ 6.28; hình rỗng/chữ: nhỏ hơn nhiều
    const tr = b.vxx + b.vyy + 1 / 6
    const k = b.area / tr
    if (k < 4.9 || k > 7) continue
    const det = Math.sqrt(Math.max(0, ((b.vxx - b.vyy) / 2) ** 2 + b.vxy * b.vxy))
    const l1 = (b.vxx + b.vyy) / 2 + det,
      l2 = (b.vxx + b.vyy) / 2 - det
    if (l2 <= 0 || l1 / l2 > 2.2) continue // kéo dài -> không phải ô vuông
    out.push({ x: b.cx, y: b.cy, side: Math.sqrt(b.area), fill: k })
  }
  // giữ các vùng lớn nhất (mốc thường to hơn chữ, chấm bẩn)
  out.sort((a, b) => b.side - a.side)
  return out.slice(0, 90)
}

/** Đồng hồ (ms) — có cả trong trình duyệt, luồng phụ và khi kiểm thử */
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now())

/**
 * Phép affine (6 hệ số) biến 3 điểm mẫu P, Q, R -> 3 điểm ảnh: x' = a x + b y + c, y' = d x + e y + f.
 * 3 điểm mẫu cố định nên nghịch đảo tính sẵn 1 lần, mỗi bộ điểm ảnh chỉ còn vài phép nhân.
 */
function affineSolver(P: Pt, Q: Pt, R: Pt): ((A: Pt, B: Pt, C: Pt) => number[]) | null {
  const x1 = Q.x - P.x,
    y1 = Q.y - P.y,
    x2 = R.x - P.x,
    y2 = R.y - P.y
  const det = x1 * y2 - x2 * y1
  if (Math.abs(det) < 1e-12) return null
  const one = (a: number, b: number, c: number) => {
    const u = b - a,
      v = c - a
    const kx = (u * y2 - v * y1) / det,
      ky = (x1 * v - x2 * u) / det
    return [kx, ky, a - kx * P.x - ky * P.y]
  }
  return (A, B, C) => [...one(A.x, B.x, C.x), ...one(A.y, B.y, C.y)]
}

/** Ma trận đồng nhất từ n ≥ 4 cặp điểm (bình phương tối thiểu, có chuẩn hoá toạ độ cho ổn định số) */
export function homographyLS(src: Pt[], dst: Pt[]): number[] | null {
  if (src.length < 4) return null
  if (src.length === 4) return homography(src, dst)
  const norm = (ps: Pt[]) => {
    const mx = ps.reduce((s, p) => s + p.x, 0) / ps.length
    const my = ps.reduce((s, p) => s + p.y, 0) / ps.length
    const d = ps.reduce((s, p) => s + Math.hypot(p.x - mx, p.y - my), 0) / ps.length || 1
    const k = Math.SQRT2 / d
    return { k, mx, my, pts: ps.map((p) => ({ x: (p.x - mx) * k, y: (p.y - my) * k })) }
  }
  const S = norm(src),
    D = norm(dst)
  const AtA = Array.from({ length: 8 }, () => new Array(8).fill(0))
  const Atb = new Array(8).fill(0)
  const add = (row: number[], v: number) => {
    for (let i = 0; i < 8; i++) {
      Atb[i] += row[i] * v
      for (let j = 0; j < 8; j++) AtA[i][j] += row[i] * row[j]
    }
  }
  S.pts.forEach((p, i) => {
    const q = D.pts[i]
    add([p.x, p.y, 1, 0, 0, 0, -q.x * p.x, -q.x * p.y], q.x)
    add([0, 0, 0, p.x, p.y, 1, -q.y * p.x, -q.y * p.y], q.y)
  })
  const h = solve(AtA, Atb)
  if (!h) return null
  // H = Td^-1 · Hn · Ts
  const Hn = [...h, 1]
  const Ts = [S.k, 0, -S.k * S.mx, 0, S.k, -S.k * S.my, 0, 0, 1]
  const Tdi = [1 / D.k, 0, D.mx, 0, 1 / D.k, D.my, 0, 0, 1]
  const mul = (X: number[], Y: number[]) => {
    const R = new Array(9).fill(0)
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) R[i * 3 + j] += X[i * 3 + k] * Y[k * 3 + j]
    return R
  }
  const Hm = mul(Tdi, mul(Hn, Ts))
  return Hm.map((v) => v / Hm[8])
}

/**
 * Chọn bộ mốc khớp mẫu tốt nhất.
 * Phiếu có nhiều mốc (phiếu trường: 6 ô ■). Chỉ cần thấy 3 mốc góc bất kì + ít nhất 1 mốc nữa là định vị được —
 * mốc bị ngón tay che, dính vào đường kẻ khung, mờ… vẫn chấm được. Thử mọi cách gán 3 mốc ảnh cho 3 mốc góc,
 * dự đoán vị trí các mốc còn lại, rồi tính H bằng bình phương tối thiểu trên mọi mốc khớp.
 * Điểm chọn: độ rõ vòng tròn ô tô ở đúng chỗ (chính), số mốc khớp (phụ).
 */
function locateRobust(g: Gray, t: SheetTemplate, squareOnly = false, deadline = Infinity): { H: number[]; quality: number } {
  // squareOnly: chỉ xét hình VUÔNG đặc (mốc ■), bỏ ô tròn đã tô — tròn đặc có tỉ số diện tích/phương sai ≈ 6,28, vuông ≈ 6,0
  const all = markerCandidates(g)
  const cands = squareOnly ? all.filter((c) => c.fill < 6.17) : all
  if (cands.length < 4) throw new OmrError('Không tìm thấy đủ các ô vuông đen định vị (■) trên ảnh.')
  const allMarks: Pt[] = [...t.corners, ...t.extraMarkers]
  const roleSets = [
    [0, 1, 2],
    [0, 1, 3],
    [0, 2, 3],
    [1, 2, 3],
  ]
  const probeRows = t.rows.filter((_, i) => i % 3 === 0).slice(0, 40)
  const longSide = Math.max(g.w, g.h)
  const n = cands.length
  const tried = new Set<string>()
  const hyps: { H: number[]; matched: number }[] = []
  // khoảng cách giữa mọi cặp mốc tính sẵn (vòng lặp bên dưới chạy hàng trăm nghìn lượt)
  const dist = new Float64Array(n * n)
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) dist[i * n + j] = Math.hypot(cands[i].x - cands[j].x, cands[i].y - cands[j].y)

  for (const roles of roleSets) {
    const [P, Q, R] = roles.map((i) => t.corners[i])
    const tPQ = Math.hypot(Q.x - P.x, Q.y - P.y)
    const tPR = Math.hypot(R.x - P.x, R.y - P.y)
    const toAffine = affineSolver(P, Q, R)
    if (!toAffine) continue
    for (let a = 0; a < n; a++) {
      if (now() > deadline) break
      for (let b = 0; b < n; b++) {
        if (b === a) continue
        const A = cands[a],
          B = cands[b]
        const dAB = dist[a * n + b]
        if (dAB < longSide * 0.15) continue
        for (let c = 0; c < n; c++) {
          if (c === a || c === b) continue
          const C = cands[c]
          const dAC = dist[a * n + c]
          const rr = dAB / dAC / (tPQ / tPR)
          if (rr < 0.6 || rr > 1.65) continue
          const M = toAffine(A, B, C)
          const [ma, mb, , md, me] = M
          const det = ma * me - mb * md
          if (det <= 0) continue // ảnh lật gương -> sai
          const sx = Math.hypot(ma, md),
            sy = Math.hypot(mb, me)
          if (sx / sy < 0.6 || sx / sy > 1.65) continue
          if (Math.abs(ma * mb + md * me) / (sx * sy) > 0.35) continue // lệch góc quá nhiều
          const unit = Math.sqrt(det)
          const expSide = t.markerSize * unit
          // ghép các mốc còn lại theo dự đoán affine
          const src: Pt[] = [P, Q, R]
          const dst: Pt[] = [A, B, C]
          const used = new Set([a, b, c])
          // dung sai nhỏ: giấy cong lệch vài mm vẫn khớp, nhưng không "bắt nhầm" ô tô đậm gần đó
          const tol = Math.max(expSide * 1.6, 0.035 * Math.min(sx, sy) * 1000)
          const triSide = (A.side + B.side + C.side) / 3
          for (const m of allMarks) {
            if (m === P || m === Q || m === R) continue
            const px = M[0] * m.x + M[1] * m.y + M[2],
              py = M[3] * m.x + M[4] * m.y + M[5]
            let bi = -1,
              bd = Infinity
            for (let k = 0; k < n; k++) {
              if (used.has(k)) continue
              const ex = cands[k].x - px,
                ey = cands[k].y - py
              const e = ex * ex + ey * ey
              if (e < bd) {
                bd = e
                bi = k
              }
            }
            if (bi >= 0 && Math.sqrt(bd) < tol && cands[bi].side > triSide * 0.65 && cands[bi].side < triSide * 1.5) {
              used.add(bi)
              src.push(m)
              dst.push(cands[bi])
            }
          }
          if (src.length < 4) continue
          const sides = [...used].map((k) => cands[k].side)
          const sMax = Math.max(...sides),
            sMin = Math.min(...sides)
          if (sMax > sMin * 1.9) continue
          const avgSide = sides.reduce((s2, v) => s2 + v, 0) / sides.length
          if (avgSide < expSide * 0.45 || avgSide > expSide * 2) continue
          // tính H; mốc nào lệch nhiều (ghép nhầm) thì bỏ rồi tính lại, miễn còn ≥ 4 mốc
          const errLim = Math.max(expSide * 1.5, longSide * 0.012)
          let H: number[] | null = null
          while (src.length >= 4) {
            H = homographyLS(src, dst)
            if (!H) break
            let wi = -1,
              we = 0
            src.forEach((p, i) => {
              const q = applyH(H!, p)
              const e = Math.hypot(q.x - dst[i].x, q.y - dst[i].y)
              if (e > we) {
                we = e
                wi = i
              }
            })
            if (we <= errLim) break
            if (wi < 3 || src.length === 4) {
              H = null // một trong 3 mốc gốc lệch -> bộ này sai
              break
            }
            src.splice(wi, 1)
            dst.splice(wi, 1)
          }
          if (!H) continue
          // cùng một cách ghép mốc có thể gặp lại qua bộ 3 khác -> bỏ trùng
          const key = src
            .map((p, i) => `${p.x},${p.y}>${Math.round(dst[i].x)},${Math.round(dst[i].y)}`)
            .sort()
            .join('|')
          if (tried.has(key)) continue
          tried.add(key)
          hyps.push({ H, matched: src.length })
        }
      }
    }
  }
  if (!hyps.length)
    throw new OmrError(
      'Không xác định được khung phiếu: chưa thấy đủ các ô vuông đen ■ (cần ít nhất 4 ô, trong đó 3 ô ở góc). Hãy chụp thẳng, rõ, lọt trọn cả vùng trả lời trắc nghiệm.',
    )
  // chỉ chấm độ rõ vòng tròn cho các giả thuyết khớp nhiều mốc nhất (tiết kiệm thời gian)
  // Lọc nhanh bằng vài hàng ô, rồi chấm kĩ các giả thuyết tốt nhất trên nhiều hàng hơn
  const maxM = Math.max(...hyps.map((h) => h.matched))
  const quickRows = t.rows.filter((_, i) => i % 7 === 0).slice(0, 14)
  const pool = hyps
    .filter((h) => h.matched >= Math.max(4, maxM - 2))
    .sort((x, y) => y.matched - x.matched)
    .slice(0, 400)
    .map((h) => ({ ...h, q: ringEvidence(g, h.H, t, quickRows) + 0.02 * h.matched }))
    .sort((x, y) => y.q - x.q)
    .slice(0, 8)
  let best: { H: number[]; score: number } | null = null
  for (const h of pool) {
    const score = ringEvidence(g, h.H, t, probeRows) + 0.02 * h.matched
    if (!best || score > best.score) best = { H: h.H, score }
  }
  return { H: best!.H, quality: ringEvidence(g, best!.H, t, t.rows) }
}

/** Thu nhỏ ảnh xám (trung bình ô) */
const smallCache = new WeakMap<Gray, Map<number, Gray>>()
function downscale(g: Gray, f: number): Gray {
  let m = smallCache.get(g)
  if (!m) smallCache.set(g, (m = new Map()))
  let s = m.get(f)
  if (!s) m.set(f, (s = shrink(g, f)))
  return s
}

function shrink(g: Gray, f: number): Gray {
  const W = Math.max(1, Math.round(g.w * f)),
    Hh = Math.max(1, Math.round(g.h * f))
  const out = new Float32Array(W * Hh)
  const inv = 1 / f
  for (let y = 0; y < Hh; y++) {
    const y0 = Math.floor(y * inv),
      y1 = Math.min(g.h, Math.max(y0 + 1, Math.floor((y + 1) * inv)))
    for (let x = 0; x < W; x++) {
      const x0 = Math.floor(x * inv),
        x1 = Math.min(g.w, Math.max(x0 + 1, Math.floor((x + 1) * inv)))
      let s = 0,
        c = 0
      for (let yy = y0; yy < y1; yy++)
        for (let xx = x0; xx < x1; xx++) {
          s += g.d[yy * g.w + xx]
          c++
        }
      out[y * W + x] = s / c
    }
  }
  return { w: W, h: Hh, d: out }
}

/** Khung phiếu đã định vị; code = mã cấu trúc đọc được trên ảnh (chỉ mẫu phiếu có mã) */
interface Located {
  H: number[]
  quality: number
  code?: { v: number; at?: Pt[] }
}

/** Đường nhanh: thấy đủ 4 mốc góc + mọi mốc phụ (ảnh chụp tốt — đa số trường hợp) */
function locateFast(g: Gray, t: SheetTemplate): { H: number[]; quality: number } {
  const cands = markerCandidates(g)
  if (cands.length < 4) throw new OmrError('Không tìm thấy đủ 4 ô vuông đen định vị (■) trên ảnh.')
  const [TL, TR, BL, BR] = t.corners
  const tw = Math.hypot(TR.x - TL.x, TR.y - TL.y)
  const th = Math.hypot(BL.x - TL.x, BL.y - TL.y)
  const ratio = tw / th
  // vài hàng ô mẫu để kiểm tra (ô trống phải có vòng tròn)
  const probeRows = t.rows.filter((_, i) => i % 3 === 0).slice(0, 40)
  let best: { H: number[]; score: number; quality: number } | null = null
  const n = cands.length
  for (let a = 0; a < n; a++)
    for (let b = 0; b < n; b++) {
      if (b === a) continue
      const A = cands[a],
        B = cands[b]
      const dAB = Math.hypot(B.x - A.x, B.y - A.y)
      if (dAB < Math.max(g.w, g.h) * 0.2) continue
      for (let c = 0; c < n; c++) {
        if (c === a || c === b) continue
        const C = cands[c]
        const dAC = Math.hypot(C.x - A.x, C.y - A.y)
        const r = dAB / dAC
        if (r < ratio * 0.7 || r > ratio * 1.4) continue
        // AB ⟂ AC (gần vuông góc) và chiều quay đúng (B ở "bên phải" của A khi nhìn theo AC xuống)
        const cos = ((B.x - A.x) * (C.x - A.x) + (B.y - A.y) * (C.y - A.y)) / (dAB * dAC)
        if (Math.abs(cos) > 0.35) continue
        const cross = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x)
        if (cross <= 0) continue
        const pred = { x: B.x + C.x - A.x, y: B.y + C.y - A.y }
        let D: Cand | null = null
        let dd = Infinity
        for (let k = 0; k < n; k++) {
          if (k === a || k === b || k === c) continue
          const e = Math.hypot(cands[k].x - pred.x, cands[k].y - pred.y)
          if (e < dd) {
            dd = e
            D = cands[k]
          }
        }
        if (!D || dd > 0.25 * Math.min(dAB, dAC)) continue
        const sides = [A.side, B.side, C.side, D.side]
        const sMax = Math.max(...sides),
          sMin = Math.min(...sides)
        if (sMax > sMin * 1.8) continue
        const H = homography([TL, TR, BL, BR], [A, B, C, D])
        if (!H) continue
        // kích thước mốc phải khớp mẫu
        const unit = dAB / tw
        const expSide = t.markerSize * unit
        const avgSide = sides.reduce((s, v) => s + v, 0) / 4
        if (avgSide < expSide * 0.5 || avgSide > expSide * 1.9) continue
        let score = 0
        let missing = 0
        // mốc phụ: phải có đủ (xác định đúng phiếu, đúng chiều)
        for (const m of t.extraMarkers) if (!markerAt(g, H, m, t.markerSize)) missing++
        if (missing) continue
        // vòng tròn ô tô
        const ring = ringEvidence(g, H, t, probeRows)
        score += ring * 10
        if (!best || score > best.score) best = { H, score, quality: ring }
      }
    }
  if (!best) throw new OmrError('Không xác định được khung phiếu: chưa thấy đủ các ô vuông đen ■ đúng vị trí. Hãy chụp thẳng, rõ, lọt trọn cả tờ phiếu (đủ 4 góc).')
  // kiểm tra lại trên toàn bộ ô của mẫu
  best.quality = ringEvidence(g, best.H, t, t.rows)
  return { H: best.H, quality: best.quality }
}

/**
 * Định vị phiếu, theo thứ tự:
 *  1. Đường nhanh (đủ 4 mốc góc + mốc phụ) — ảnh chụp tốt.
 *  2. Đường bền: chỉ cần 3 mốc góc + 1 mốc bất kì (mốc bị che, dính đường kẻ, mờ).
 *  3. Lặp lại ở độ phân giải thấp hơn (ảnh lớn đôi khi làm mốc ■ vỡ nét / dính chữ bên cạnh).
 * Lấy kết quả có vòng tròn ô tô hiện rõ nhất; đổi H về toạ độ ảnh gốc.
 */
function locateMulti(g: Gray, t: SheetTemplate, deadline = Infinity, fastOnly = false): Located {
  const OK = 0.9
  // Giấy cong làm nhiều ô lệch khỏi vị trí dự kiến nên "độ khớp" thấp dù đúng phiếu. Nếu đọc được ĐÚNG mã cấu trúc in trên
  // phiếu thì vẫn nhận khung (từng khối ô được căn riêng và kiểm lại sau trong readBubbles).
  const OK_CODE = 0.7
  const MIN_CODE = 0.5
  let best: Located | null = null
  let firstErr: Error | null = null
  const consider = (r: { H: number[]; quality: number }, f: number) => {
    const H = f === 1 ? r.H : r.H.map((v, i) => (i < 6 ? v / f : v))
    if (best && r.quality <= best.quality) return
    best = { H, quality: r.quality }
    if (t.code && r.quality >= MIN_CODE) best.code = readCode(g, H, t.code.bits, t.code.size, t.code.value)
  }
  const codeOk = () => !!best && !!t.code && best.code?.v === t.code.value
  const attempt = (fn: (x: Gray, tt: SheetTemplate) => { H: number[]; quality: number }, img: Gray, f: number) => {
    if (now() > deadline) return false
    try {
      consider(fn(img, t), f)
    } catch (e) {
      if (!firstErr) firstErr = e as Error
    }
    return !!best && (best.quality >= OK || (!fastOnly && best.quality >= OK_CODE && codeOk()))
  }
  if (attempt(locateFast, g, 1)) return best!
  const robustSq = (x: Gray, tt: SheetTemplate) => locateRobust(x, tt, true, deadline)
  const robust = (x: Gray, tt: SheetTemplate) => locateRobust(x, tt, false, deadline)
  if (fastOnly) {
    // cách nhanh chưa khớp rõ (≥ 90%) thì coi như không phải mẫu này
    throw firstErr || new OmrError('Không định vị được phiếu.')
  }
  if (attempt(robustSq, g, 1)) return best!
  if (attempt(robust, g, 1)) return best!
  const long = Math.max(g.w, g.h)
  for (const side of [1400, 1000]) {
    if (side >= long * 0.85) continue
    const f = side / long
    if (now() > deadline) break
    const small = downscale(g, f)
    if (attempt(locateFast, small, f)) return best!
    if (attempt(robustSq, small, f)) return best!
    if (attempt(robust, small, f)) return best!
  }
  if (best && ((best as Located).quality >= 0.8 || codeOk())) return best
  if (best)
    throw new OmrError('Ảnh không khớp mẫu phiếu đã chọn (không thấy rõ các ô tròn ở vị trí cần). Kiểm tra lại loại phiếu, hoặc chụp lại gần hơn, thẳng hơn, đủ sáng.')
  throw firstErr || new OmrError('Không định vị được phiếu.')
}

/** Mã 16 bit hợp lệ: khác 0 và bit 15 = chẵn lẻ của 15 bit đầu */
function codeParityOk(v: number, nbits: number): boolean {
  if (!v || nbits !== 16) return !!v
  let p = 0
  for (let k = 0; k < 15; k++) p ^= (v >> k) & 1
  return p === (v >> 15)
}

/**
 * Lần theo dãy ô mã trên giấy CONG. Mép trên tờ giấy hay vểnh / võng nên dãy mã có thể lệch tới ~1 cm so với
 * đường thẳng nối 2 mốc góc, và lệch khác nhau ở từng ô. Mỗi ô vuông (đặc hoặc rỗng) được chấm độ rõ tại mọi độ lệch,
 * rồi quy hoạch động chọn đường đi trơn nhất qua cả dãy (hai ô liền nhau chỉ được lệch nhau rất ít).
 * Trả về null nếu không thấy một dãy ô vuông rõ ràng — không đoán.
 */
function trackCode(g: Gray, H: number[], bits: Pt[], size: number, expected: number): { v: number; at: Pt[] } | null {
  const lum = (x: number, y: number) => {
    const w = H[6] * x + H[7] * y + H[8]
    return sampleGray(g, (H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w)
  }
  const SX = 0.5,
    SY = 0.25
  const NX = 4, // ±2 mm: chưa tới nửa bước ô mã (4,2 mm) -> không thể đọc lệch sang ô bên cạnh
    NY = 40 // ±10 mm
  const wx = 2 * NX + 1,
    wy = 2 * NY + 1,
    S = wx * wy
  const h = size / 2
  const cell = (cx: number, cy: number): { ev: number; solid: boolean } => {
    // lòng ô
    let inside = 0
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) inside += lum(cx + a * size * 0.2, cy + b * size * 0.2)
    inside /= 9
    // từng cạnh ô và nền ngay ngoài cạnh đó
    let outSum = 0
    const edge: number[] = []
    const gap: number[] = []
    for (const [ux, uy] of [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ]) {
      let e = 0,
        o = 0
      for (const k of [-0.6, 0, 0.6]) {
        const px = cx + ux * h + (uy ? k * h : 0),
          py = cy + uy * h + (ux ? k * h : 0)
        e += lum(px, py)
        // khe giữa 2 ô chỉ 1,2 mm -> đo nền ở giữa khe
        const d = ux ? 0.6 : 1
        o += lum(px + ux * d, py + uy * d)
      }
      edge.push(e / 3)
      gap.push(o / 3)
      outSum += o / 3
    }
    const paper = Math.max(40, outSum / 4)
    const solid = inside < paper * 0.62
    // độ rõ = cạnh YẾU nhất: ô vuông thật phải có đủ 4 cạnh; ô rỗng thì lòng phải sáng hơn cạnh
    let weak = Infinity
    for (let i = 0; i < 4; i++) {
      const outer = solid ? gap[i] - (edge[i] + inside) / 2 : Math.min(gap[i] - edge[i], inside - edge[i])
      weak = Math.min(weak, outer / paper)
    }
    return { ev: Math.max(-0.1, Math.min(0.3, weak)), solid }
  }
  const n = bits.length
  const ev = bits.map(() => new Float64Array(S))
  const sol = bits.map(() => new Uint8Array(S))
  for (let i = 0; i < n; i++)
    for (let a = 0; a < wx; a++)
      for (let b = 0; b < wy; b++) {
        const c = cell(bits[i].x + (a - NX) * SX, bits[i].y + (b - NY) * SY)
        ev[i][a * wy + b] = c.ev
        sol[i][a * wy + b] = c.solid ? 1 : 0
      }
  let cost = Float64Array.from(ev[0])
  const back: Int32Array[] = []
  for (let i = 1; i < n; i++) {
    const nx = new Float64Array(S).fill(-Infinity)
    const bk = new Int32Array(S)
    for (let a = 0; a < wx; a++)
      for (let b = 0; b < wy; b++) {
        const s = a * wy + b
        for (let da = -1; da <= 1; da++)
          for (let db = -4; db <= 4; db++) {
            const pa = a + da,
              pb = b + db
            if (pa < 0 || pb < 0 || pa >= wx || pb >= wy) continue
            const v = cost[pa * wy + pb] - 0.01 * Math.abs(da) - 0.004 * Math.abs(db)
            if (v > nx[s]) {
              nx[s] = v
              bk[s] = pa * wy + pb
            }
          }
        nx[s] += ev[i][s]
      }
    back.push(bk)
    cost = nx
  }
  let st = 0
  for (let s = 1; s < S; s++) if (cost[s] > cost[st]) st = s
  const path = new Array<number>(n)
  for (let i = n - 1; i >= 0; i--) {
    path[i] = st
    if (i) st = back[i - 1][st]
  }
  const evs = path.map((s, i) => ev[i][s])
  const mean = evs.reduce((t, v) => t + v, 0) / n
  const poor = evs.filter((v) => v < 0.03).length
  if (mean < 0.1) return null
  let v = 0
  path.forEach((s, i) => {
    if (sol[i][s]) v |= 1 << i
  })
  // có ô không rõ (bị che, loá, vết bẩn): chỉ tin khi ra đúng mã của đợt chấm
  if (v !== expected && (poor > 0 || !codeParityOk(v, n))) return null
  const at = path.map((s, i) => ({ x: bits[i].x + (Math.floor(s / wy) - NX) * SX, y: bits[i].y + ((s % wy) - NY) * SY }))
  return { v, at }
}

/**
 * Đọc dãy bit: ô vuông nhỏ đặc = 1, rỗng = 0 (so độ sáng lòng ô với nền quanh).
 *  1. Đọc đúng vị trí dự kiến: ra đúng mã của đợt chấm -> xong (giấy phẳng, đa số trường hợp).
 *  2. Lần theo dãy ô vuông thật (giấy cong, xem trackCode).
 *  3. Dò lệch thẳng ±3,5 mm — ảnh mờ không thấy rõ viền ô; chỉ tin khi ra ĐÚNG mã của đợt chấm.
 * Trả về v = 0 khi không đọc được; at = vị trí thật từng ô mã (toạ độ mẫu) khi có.
 */
function readCode(g: Gray, H: number[], bits: Pt[], size: number, expected: number): { v: number; at?: Pt[] } {
  const lum = (x: number, y: number) => {
    const p = applyH(H, { x, y })
    return sampleGray(g, p.x, p.y)
  }
  const sample = (b: Pt, ox: number, oy: number): { inside: number; out: number } => {
    let inside = 0,
      n = 0
    for (let dy = -size * 0.22; dy <= size * 0.22 + 1e-9; dy += size * 0.11)
      for (let dx = -size * 0.22; dx <= size * 0.22 + 1e-9; dx += size * 0.11) {
        inside += lum(b.x + ox + dx, b.y + oy + dy)
        n++
      }
    inside /= n
    const out = (lum(b.x + ox, b.y + oy - size * 1.1) + lum(b.x + ox, b.y + oy + size * 1.1)) / 2
    return { inside, out }
  }
  const v0 = bits.reduce((v, b, i) => {
    const s = sample(b, 0, 0)
    return s.inside < s.out * 0.6 ? v | (1 << i) : v
  }, 0)
  if (v0 === expected) return { v: v0, at: bits }

  const tr = trackCode(g, H, bits, size, expected)
  if (tr) return tr

  const STEP = 0.25,
    RANGE = 3.5
  const DYS: number[] = []
  for (let d = -RANGE; d <= RANGE + 1e-9; d += STEP) DYS.push(+d.toFixed(2))
  const DXS = [-1, -0.5, 0, 0.5, 1]
  const tab = bits.map((b) =>
    DXS.map((ox) =>
      DYS.map((oy) => {
        const s = sample(b, ox, oy)
        return s.inside < s.out * 0.6 ? 1 : 0
      }),
    ),
  )
  const last = Math.max(1, bits.length - 1)
  for (let xi = 0; xi < DXS.length; xi++)
    for (let a = 0; a < DYS.length; a++)
      for (let z = 0; z < DYS.length; z++) {
        let v = 0
        for (let i = 0; i < bits.length; i++) if (tab[i][xi][Math.round(a + ((z - a) * i) / last)]) v |= 1 << i
        if (v === expected) return { v, at: bits.map((b, i) => ({ x: b.x + DXS[xi], y: b.y + DYS[a] + ((DYS[z] - DYS[a]) * i) / last })) }
      }
  // đọc tại chỗ ra mã hợp lệ khác -> có thể là phiếu của đợt khác, nhưng không thấy rõ dãy ô vuông nên không khẳng định
  return { v: 0 }
}

/** Có ô vuông đen tại toạ độ mẫu m? (lòng đậm, xung quanh sáng; cho phép lệch nửa cạnh) */
function markerAt(g: Gray, H: number[], m: Pt, side: number): boolean {
  const avg = (cx: number, cy: number, half: number) => {
    let s = 0,
      n = 0
    for (let dy = -half; dy <= half + 1e-9; dy += half / 3)
      for (let dx = -half; dx <= half + 1e-9; dx += half / 3) {
        const p = applyH(H, { x: cx + dx, y: cy + dy })
        s += sampleGray(g, p.x, p.y)
        n++
      }
    return s / n
  }
  let best = 255
  for (let dy = -side * 0.5; dy <= side * 0.5 + 1e-9; dy += side / 4)
    for (let dx = -side * 0.5; dx <= side * 0.5 + 1e-9; dx += side / 4) best = Math.min(best, avg(m.x + dx, m.y + dy, side * 0.3))
  // nền: trung vị vòng ngoài
  const ring: number[] = []
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2
    const p = applyH(H, { x: m.x + Math.cos(a) * side * 1.6, y: m.y + Math.sin(a) * side * 1.6 })
    ring.push(sampleGray(g, p.x, p.y))
  }
  ring.sort((a, b) => a - b)
  const bg = ring[8]
  return bg - best > 60 && best < bg * 0.6
}

/** Tỉ lệ ô (trong các hàng thử) có viền tròn/đậm rõ ở đúng chỗ, cho phép lệch nhỏ */
function ringEvidence(g: Gray, H: number[], t: SheetTemplate, rows: BubbleRow[]): number {
  let ok = 0,
    tot = 0
  for (const row of rows) {
    const R = row.r ?? t.bubbleR
    for (const o of row.opts) {
      tot++
      // chỉ cần biết CÓ vị trí nào rõ vòng tròn hay không -> thấy là dừng
      let hit = false
      for (let dy = -R * 0.6; dy <= R * 0.6 && !hit; dy += R * 0.3)
        for (let dx = -R * 0.6; dx <= R * 0.6 && !hit; dx += R * 0.3) hit = ringContrast(g, H, o.x + dx, o.y + dy, R) > 18
      if (hit) ok++
    }
  }
  return tot ? ok / tot : 0
}

const RING_N = 16
const RING_COS = Array.from({ length: RING_N }, (_, k) => Math.cos((k / RING_N) * Math.PI * 2))
const RING_SIN = Array.from({ length: RING_N }, (_, k) => Math.sin((k / RING_N) * Math.PI * 2))

/** Độ tối trên vòng bán kính R trừ độ tối ở vòng ngoài 1.55R (đơn vị mức xám). Hàm gọi nhiều nhất -> không tạo đối tượng tạm */
function ringContrast(g: Gray, H: number[], cx: number, cy: number, R: number): number {
  let on = 0,
    off = 0
  const at = (x: number, y: number) => {
    const w = H[6] * x + H[7] * y + H[8]
    return sampleGray(g, (H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w)
  }
  for (let k = 0; k < RING_N; k++) {
    const c = RING_COS[k],
      s = RING_SIN[k]
    on += at(cx + c * R, cy + s * R)
    off += at(cx + c * R * 1.55, cy + s * R * 1.55)
  }
  return (off - on) / RING_N
}

// ---------------- ĐO ĐỘ ĐẬM TỪNG Ô ----------------

/** Ảnh nắn phẳng của một khối + hàm đổi toạ độ */
interface Patch {
  img: Gray
  x0: number
  y0: number
  scale: number
}

function patchFor(g: Gray, H: number[], rows: BubbleRow[], R: number, scale: number, m = R * 3.2): Patch {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const r of rows)
    for (const o of r.opts) {
      x0 = Math.min(x0, o.x)
      y0 = Math.min(y0, o.y)
      x1 = Math.max(x1, o.x)
      y1 = Math.max(y1, o.y)
    }
  x0 -= m
  y0 -= m
  x1 += m
  y1 += m
  return { img: warp(g, H, x0, y0, x1 - x0, y1 - y0, scale), x0, y0, scale }
}

function pv(p: Patch, x: number, y: number): number {
  return sampleGray(p.img, (x - p.x0) * p.scale - 0.5, (y - p.y0) * p.scale - 0.5)
}

/** Độ tương phản "vòng tròn" tại tâm (cx,cy) trên patch */
function ringOnPatch(p: Patch, cx: number, cy: number, R: number): number {
  let on = 0,
    off = 0,
    inside = 0
  const N = 20
  for (let k = 0; k < N; k++) {
    const a = (k / N) * Math.PI * 2
    const c = Math.cos(a),
      s = Math.sin(a)
    on += pv(p, cx + c * R, cy + s * R)
    off += pv(p, cx + c * R * 1.5, cy + s * R * 1.5)
    inside += pv(p, cx + c * R * 0.45, cy + s * R * 0.45)
  }
  // ô trống: viền tối hơn ngoài; ô tô: lòng + viền tối hơn ngoài -> cả hai đều cho giá trị dương
  return (off - on) / N + Math.max(0, (off - inside) / N) * 0.5
}

/**
 * Độ rõ của vòng tròn ở phía MỜ NHẤT trong 4 phía. Vòng tròn thật (trống hay đã tô) rõ cả 4 phía;
 * đường kẻ khung, chữ "A B C D", "Đúng Sai" chỉ trúng một vài phía nên được ~0.
 */
function fullRing(p: Patch, cx: number, cy: number, R: number): number {
  const q = [0, 0, 0, 0]
  let off = 0
  for (let k = 0; k < RING_N; k++) {
    const c = RING_COS[k],
      s = RING_SIN[k]
    q[k >> 2] += pv(p, cx + c * R, cy + s * R)
    off += pv(p, cx + c * R * 1.5, cy + s * R * 1.5)
  }
  return Math.max(0, off / RING_N - Math.max(q[0], q[1], q[2], q[3]) / 4)
}

/** Bước hàng của khối (khoảng cách dọc nhỏ nhất giữa hai hàng ô) */
function rowPitch(rows: BubbleRow[]): number {
  const ys = rows.flatMap((r) => r.opts.map((o) => o.y)).sort((a, b) => a - b)
  let best = Infinity
  for (let i = 1; i < ys.length; i++) if (ys[i] - ys[i - 1] > 0.5 && ys[i] - ys[i - 1] < best) best = ys[i] - ys[i - 1]
  return Number.isFinite(best) ? best : spacingOf(rows)
}

/** Độ lệch (dx, dy) = hàm bậc nhất của vị trí trong khối, khớp bình phương tối thiểu; ít điểm thì chỉ tịnh tiến */
function fitOffsets(use: { x: number; y: number; dx: number; dy: number }[], mdx: number, mdy: number): (m: Pt) => Pt {
  if (use.length < 6) return () => ({ x: mdx, y: mdy })
  const cx = use.reduce((s, u) => s + u.x, 0) / use.length
  const cy = use.reduce((s, u) => s + u.y, 0) / use.length
  const fit = (key: 'dx' | 'dy') => {
    let sxx = 0,
      sxy = 0,
      syy = 0,
      sxv = 0,
      syv = 0,
      sv = 0
    for (const u of use) {
      const X = u.x - cx,
        Y = u.y - cy,
        V = u[key]
      sxx += X * X
      sxy += X * Y
      syy += Y * Y
      sxv += X * V
      syv += Y * V
      sv += V
    }
    const det = sxx * syy - sxy * sxy
    const a0 = sv / use.length
    if (Math.abs(det) < 1e-6) return [a0, 0, 0]
    return [a0, (sxv * syy - syv * sxy) / det, (syv * sxx - sxv * sxy) / det]
  }
  const a = fit('dx'),
    b = fit('dy')
  return (m) => ({ x: a[0] + a[1] * (m.x - cx) + a[2] * (m.y - cy), y: b[0] + b[1] * (m.x - cx) + b[2] * (m.y - cy) })
}

/**
 * Tìm vị trí ô thật của cả khối (giấy cong / in lệch), chống bám nhầm sang hàng bên cạnh.
 *
 * Giấy cong có thể đẩy cả khối lệch quá nửa hàng; nếu chỉ dò riêng từng ô thì ô nào cũng "trúng" vòng tròn của hàng kề
 * và cả cột câu bị đọc sai một hàng. Vì vậy:
 *  1. Tính sẵn độ rõ vòng tròn của từng ô ở mọi độ lệch trong khoảng ± hơn 1 hàng.
 *  2. Từ nhiều độ lệch xuất phát, căn khối bằng phép affine (bền với ngoại lai).
 *  3. Mỗi cách căn được đếm số ô trúng vòng tròn rõ ĐỦ 4 PHÍA: đúng hàng thì trúng hết, lệch một hàng thì
 *     hụt trọn hàng đầu hoặc hàng cuối (rơi vào chữ A B C D, đường kẻ khung, giấy trắng).
 *  4. Lấy cách trúng nhiều nhất; ngang nhau thì lấy cách gần vị trí dự kiến hơn.
 */
function alignBlock(p: Patch, rows: BubbleRow[], R: number, spacing: number, pitch: number): (m: Pt) => Pt {
  const pts = rows.flatMap((r) => r.opts)
  const n = pts.length
  const st = R / 8
  const nx = Math.ceil(Math.min(spacing * 0.45, R * 1.4) / st),
    ny = Math.ceil((pitch * 1.6) / st)
  const W = 2 * nx + 1,
    Hn = 2 * ny + 1
  const maps = pts.map((o) => {
    const a = new Float32Array(W * Hn)
    for (let j = 0; j < Hn; j++) for (let i = 0; i < W; i++) a[j * W + i] = ringOnPatch(p, o.x + (i - nx) * st, o.y + (j - ny) * st, R)
    return a
  })
  const med = (a: number[]) => {
    const s = [...a].sort((x, y) => x - y)
    return s.length ? s[Math.floor(s.length / 2)] : 0
  }
  /** mỗi ô: chỗ rõ vòng tròn nhất trong cửa sổ quanh độ lệch dự kiến của ô đó */
  const peaks = (at: (m: Pt) => Pt, wx: number, wy: number) =>
    pts.map((o, k) => {
      const c = at(o)
      const ci = Math.round(c.x / st) + nx,
        cj = Math.round(c.y / st) + ny
      const rx = Math.round(wx / st),
        ry = Math.round(wy / st)
      let bv = -Infinity,
        bi = ci,
        bj = cj
      for (let j = Math.max(0, cj - ry); j <= Math.min(Hn - 1, cj + ry); j++)
        for (let i = Math.max(0, ci - rx); i <= Math.min(W - 1, ci + rx); i++) {
          const v = maps[k][j * W + i]
          if (v > bv) {
            bv = v
            bi = i
            bj = j
          }
        }
      return { x: o.x, y: o.y, dx: (bi - nx) * st, dy: (bj - ny) * st, v: bv }
    })
  const strongOf = <T extends { v: number }>(a: T[]) => {
    const s = a.filter((u) => u.v > 12)
    return s.length >= 3 ? s : a
  }
  const cands: { at: (m: Pt) => Pt; hit: number[]; shift: number }[] = []
  const seen = new Set<string>()
  for (let k = -5; k <= 5; k++) {
    const s0 = (k * pitch) / 4
    // lượt 1: cửa sổ rộng gần nửa hàng, lấy trung vị rồi khớp affine
    const u0 = strongOf(peaks(() => ({ x: 0, y: s0 }), nx * st, pitch * 0.45))
    const mx = med(u0.map((u) => u.dx)),
      my = med(u0.map((u) => u.dy))
    let at = fitOffsets(u0.filter((u) => Math.hypot(u.dx - mx, u.dy - my) < R * 0.7), mx, my)
    // lượt 2, 3: cửa sổ hẹp quanh vị trí vừa khớp -> bám đúng cả khi khối bị nghiêng / cong
    for (let it = 0; it < 2; it++) {
      const prev = at
      const u = strongOf(peaks(prev, R * 0.6, R * 0.6))
      const d = u.map((q) => {
        const c = prev(q)
        return { x: q.dx - c.x, y: q.dy - c.y }
      })
      const ex = med(d.map((q) => q.x)),
        ey = med(d.map((q) => q.y))
      const keep = u.filter((_, i) => Math.hypot(d[i].x - ex, d[i].y - ey) < R * 0.45)
      if (keep.length < 3) break
      at = fitOffsets(keep, med(keep.map((q) => q.dx)), med(keep.map((q) => q.dy)))
    }
    const key = pts.map((o) => Math.round(at(o).y / (R * 0.5))).join()
    if (seen.has(key)) continue
    seen.add(key)
    const hit = pts.map((o) => {
      const c = at(o)
      let b = 0
      for (const ey of [-0.15, 0, 0.15]) for (const ex of [-0.15, 0, 0.15]) b = Math.max(b, fullRing(p, o.x + c.x + ex * R, o.y + c.y + ey * R, R))
      return b
    })
    cands.push({ at, hit, shift: Math.abs(at({ x: med(pts.map((o) => o.x)), y: med(pts.map((o) => o.y)) }).y) })
  }
  // mức vòng tròn rõ của khối này, lấy từ cách căn tốt nhất
  const ref = Math.max(...cands.map((c) => med(c.hit)))
  let best = cands[0],
    bs = -Infinity
  for (const c of cands) {
    const s = c.hit.reduce((t, v) => t + Math.min(1, v / Math.max(3, ref * 0.6)), 0) / n - (0.02 * c.shift) / pitch
    if (s > bs) {
      bs = s
      best = c
    }
  }
  return best.at
}

/**
 * Độ đậm lòng ô: trung bình (1 - sáng/nền) trong hình tròn bán kính 0.62R.
 * Nền giấy = phân vị 90% độ sáng trong vùng quanh ô (tự thích nghi bóng đổ, ánh sáng lệch).
 */
function fillScore(p: Patch, c: Pt, R: number): number {
  const ring: number[] = []
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2
    ring.push(pv(p, c.x + Math.cos(a) * R * 1.9, c.y + Math.sin(a) * R * 1.9))
  }
  ring.sort((a, b) => a - b)
  const paper = Math.max(60, ring[Math.floor(ring.length * 0.85)])
  let sum = 0,
    n = 0
  const rr = R * 0.62
  const st = rr / 4
  for (let dy = -rr; dy <= rr + 1e-9; dy += st)
    for (let dx = -rr; dx <= rr + 1e-9; dx += st) {
      if (dx * dx + dy * dy > rr * rr) continue
      const v = pv(p, c.x + dx, c.y + dy)
      sum += Math.max(0, Math.min(1, 1 - v / paper))
      n++
    }
  return n ? sum / n : 0
}

/**
 * Lượng mực giáo viên đánh dấu trong một ô điểm (part 5): tỉ lệ điểm ảnh SẪM trong hình tròn bán kính 1,7R
 * (dấu ✓ / ✗ thường vượt ra ngoài viền ô), BỎ dải viền in sẵn quanh bán kính R. Ô trống (không có chữ in bên trong) ≈ 0;
 * một dấu tick bút bi ≈ 0,05–0,2; tô kín ≈ 0,4+. Điểm ảnh sẫm = tối hơn 62% nền giấy (bút chì đậm, bút bi, bút đỏ trên ảnh giữ mực đỏ).
 */
function markCoverage(p: Patch, c: Pt, R: number): number {
  const ring: number[] = []
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2
    ring.push(pv(p, c.x + Math.cos(a) * R * 2.1, c.y + Math.sin(a) * R * 2.1))
  }
  ring.sort((a, b) => a - b)
  const paper = Math.max(60, ring[Math.floor(ring.length * 0.85)])
  const out = R * 1.7
  const st = R / 9
  let dark = 0,
    n = 0
  for (let dy = -out; dy <= out + 1e-9; dy += st)
    for (let dx = -out; dx <= out + 1e-9; dx += st) {
      const r = Math.hypot(dx, dy)
      if (r > out || Math.abs(r - R) < R * 0.3) continue
      n++
      if (pv(p, c.x + dx, c.y + dy) < paper * 0.62) dark++
    }
  return n ? dark / n : 0
}

// ---------------- ĐỌC CẢ PHIẾU ----------------

export interface ReadBubblesOptions {
  n1: number
  n2: number
  /** số câu Phần III lưới tô cần đọc (0 / không có = không đọc Phần III) */
  n3?: number
  /** đọc vùng tô Số báo danh + Mã đề (part 4) nếu mẫu phiếu có */
  ids?: boolean
  /** số câu tự luận có ô điểm giáo viên cần đọc (part 5, phiếu Tiếng Anh) — 0 / không có = không đọc */
  gv?: number
  /** ảnh xám GIỮ mực đỏ (cùng kích thước với ảnh chính) — để đọc dấu ✓ / tô bút đỏ ở ô điểm giáo viên */
  redGray?: Gray
  /** thời gian tối đa cho bước dò khung phiếu (ms); hết giờ thì dùng kết quả tốt nhất đã có, hoặc báo lỗi để chụp lại */
  budgetMs?: number
  /** chỉ thử cách dò nhanh (khi đoán xem ảnh thuộc mẫu phiếu nào) */
  fastOnly?: boolean
}

/** Đáp số hợp lệ ghép từ lưới tô: số nguyên hoặc thập phân dấu phẩy, có thể có dấu trừ */
export const P3_VALID = /^-?\d+(,\d+)?$/

export function readBubbles(g: Gray, t: SheetTemplate, opt: ReadBubblesOptions): BubbleRead {
  const { H, quality, code } = locateMulti(g, t, opt.budgetMs ? now() + opt.budgetMs : Infinity, opt.fastOnly)
  if (t.code) {
    const v = code?.v ?? 0
    if (!v)
      throw new OmrError(
        'Đã thấy khung phiếu nhưng không đọc được dãy ô vuông nhỏ (mã phiếu) ở mép trên tờ giấy — thường do mép giấy cong / gấp, bị che, loá sáng hoặc ảnh mờ. Hãy vuốt phẳng tờ giấy, chụp từ trên xuống, thấy rõ cả mép trên rồi bấm Đọc lại. Nếu đã phẳng mà vẫn báo lỗi: kiểm tra phiếu có đúng là in từ đợt chấm này không.',
      )
    if (v !== t.code.value)
      throw new OmrError(
        `Phiếu này in cho ${t.code.describe(v)}, không khớp đợt chấm (${t.code.describe(t.code.value)}). Hãy dùng đúng mẫu phiếu tải từ đợt chấm này.`,
      )
  }
  const R0 = t.bubbleR
  // tỉ lệ nắn: ~12 px cho mỗi bán kính ô, nhưng không vượt độ phân giải ảnh gốc quá 1.5 lần
  const [TL, TR] = t.corners
  const q0 = applyH(H, TL),
    q1 = applyH(H, TR)
  const pxPerUnit = Math.hypot(q1.x - q0.x, q1.y - q0.y) / Math.hypot(TR.x - TL.x, TR.y - TL.y)
  const scale = Math.min(12 / Math.min(R0, ...t.rows.map((r) => r.r ?? R0)), pxPerUnit * 1.5)

  const n3 = opt.n3 ?? 0
  const nGv = opt.gv ?? 0
  const used = t.rows.filter((r) =>
    r.part === 1 ? r.q <= opt.n1 : r.part === 2 ? r.q <= opt.n2 : r.part === 4 ? !!opt.ids : r.part === 5 ? r.q <= nGv : r.q <= n3,
  )
  const blocks = new Map<string, BubbleRow[]>()
  for (const r of t.rows) {
    if (!blocks.has(r.block)) blocks.set(r.block, [])
    blocks.get(r.block)!.push(r)
  }

  /** vị trí từng khối sau khi căn: để kiểm các khối kề nhau có khớp nhau không */
  const placed: { cx: number; cy: number; hw: number; hh: number; pitch: number; off: (m: Pt) => Pt }[] = []
  type Det = BubbleRead['detail'][number]
  const detail: Det[] = []
  // ô điểm giáo viên (part 5) quyết định riêng — không trộn vào thống kê mức tô của học sinh
  const gvDetail: Det[] = []
  for (const [, rows] of blocks) {
    const mine = rows.filter((r) => used.includes(r))
    if (!mine.length) continue
    const R = rows[0].r ?? R0
    // ô điểm giáo viên tô bằng MỰC ĐỎ -> đọc trên ảnh xám GIỮ mực đỏ (ảnh chính đã xoá mực đỏ để không lẫn vết chấm bài)
    const src = rows[0].part === 5 && opt.redGray ? opt.redGray : g
    const sp = spacingOf(rows)
    const pitch = rowPitch(rows)
    const patch = patchFor(src, H, rows, R, scale, Math.max(R * 3.2, pitch * 2.4 + R * 2))
    // căn chỉnh dùng cả khối (kể cả câu không dùng) để có nhiều điểm tựa
    const off = alignBlock(patch, rows, R, sp, pitch)
    const bx = rows.flatMap((r) => r.opts.map((o) => o.x)),
      by = rows.flatMap((r) => r.opts.map((o) => o.y))
    const x0 = Math.min(...bx),
      x1 = Math.max(...bx),
      y0 = Math.min(...by),
      y1 = Math.max(...by)
    placed.push({ cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2, pitch, off })
    for (const row of mine) {
      const centers = row.opts.map((o) => {
        const d = off(o)
        return { x: o.x + d.x, y: o.y + d.y }
      })
      const gvRow = row.part === 5
      const scores = centers.map((c) => (gvRow ? markCoverage(patch, c, R) : fillScore(patch, c, R)))
      const rings = centers.map((c) => ringOnPatch(patch, c.x, c.y, R))
      ;(gvRow ? gvDetail : detail).push({ row, centers, scores, rings, chosen: null, flagged: false })
    }
  }

  // Giấy cong trơn -> hai khối kề nhau phải lệch gần như nhau. Chênh cỡ nửa hàng trở lên nghĩa là có khối đã bám nhầm hàng.
  for (const a of placed) {
    let nb: (typeof placed)[number] | null = null,
      nd = Infinity
    for (const b of placed) {
      if (b === a) continue
      const d = Math.max(0, Math.abs(a.cx - b.cx) - a.hw - b.hw) + Math.max(0, Math.abs(a.cy - b.cy) - a.hh - b.hh)
      if (d < nd) {
        nd = d
        nb = b
      }
    }
    if (!nb) continue
    // so độ lệch của hai khối tại điểm giữa chỗ giáp nhau
    const m = { x: (a.cx + nb.cx) / 2, y: Math.max(a.cy - a.hh, nb.cy - nb.hh) <= Math.min(a.cy + a.hh, nb.cy + nb.hh) ? (Math.max(a.cy - a.hh, nb.cy - nb.hh) + Math.min(a.cy + a.hh, nb.cy + nb.hh)) / 2 : (a.cy + nb.cy) / 2 }
    const da = a.off(m),
      db = nb.off(m)
    if (Math.abs(da.y - db.y) > 0.55 * Math.min(a.pitch, nb.pitch))
      throw new OmrError('Tờ giấy cong / nhăn nên máy không chắc hàng nào là câu nào. Hãy vuốt phẳng tờ giấy rồi chụp lại từ trên xuống.')
  }

  // Khung chỉ được nhận nhờ mã phiếu (giấy cong nhiều): sau khi căn từng khối, gần như mọi ô phải trúng vòng tròn.
  // Không đạt thì báo chụp lại, tuyệt đối không đọc đoán.
  if (quality < 0.8) {
    const rs = detail.flatMap((d) => d.rings)
    if (rs.filter((v) => v > 12).length < rs.length * 0.95)
      throw new OmrError('Tờ giấy cong / nhăn quá nhiều nên máy không bám chắc được các ô tô. Hãy vuốt phẳng tờ giấy rồi chụp lại từ trên xuống.')
  }

  // Bù mức mực in sẵn trong từng loại ô: ô có chữ in bên trong (Ⓐ Ⓑ Ⓒ Ⓓ) — chữ B nhiều nét hơn A, C, D nên ô B trống
  // vẫn hơi sẫm. Mức nền của từng phương án = phân vị 25% điểm của phương án đó qua các câu Phần I (đa số là ô trống).
  const p1d = detail.filter((d) => d.row.part === 1)
  if (p1d.length >= 8) {
    const nOpt = Math.max(...p1d.map((d) => d.scores.length))
    const optBase: number[] = []
    for (let i = 0; i < nOpt; i++) {
      const v = p1d
        .map((d) => d.scores[i])
        .filter((x) => x !== undefined)
        .sort((a, b) => a - b)
      optBase.push(v[Math.floor(v.length * 0.25)])
    }
    const common = Math.min(...optBase)
    for (const d of p1d) d.scores = d.scores.map((v, i) => Math.max(0, v - (optBase[i] - common)))
  }

  // Phần III lưới tô: chữ số / dấu in XÁM bên trong ô -> ô trống của số "8" sẫm hơn ô trống của số "1".
  // Mức nền riêng của từng ký tự = giá trị thấp (phân vị 25%, ít mẫu thì lấy nhỏ nhất) của ký tự đó qua mọi cột,
  // rồi trừ phần chênh so với ký tự có nền thấp nhất. Ký tự quá ít mẫu (dấu −, dấu phẩy khi đề 1–2 câu) dùng nền chung.
  const p3d = detail.filter((d) => d.row.part === 3)
  if (p3d.length) {
    const byChar = new Map<string, number[]>()
    for (const d of p3d)
      d.scores.forEach((v, i) => {
        const ch = d.row.chars?.[i] ?? String(i)
        if (!byChar.has(ch)) byChar.set(ch, [])
        byChar.get(ch)!.push(v)
      })
    const charBase = new Map<string, number>()
    for (const [ch, vs] of byChar) {
      if (vs.length < 3) continue
      const v = [...vs].sort((a, b) => a - b)
      charBase.set(ch, v[v.length >= 8 ? Math.floor(v.length * 0.25) : 0])
    }
    if (charBase.size) {
      const common = Math.min(...charBase.values())
      for (const d of p3d)
        d.scores = d.scores.map((v, i) => {
          const b = charBase.get(d.row.chars?.[i] ?? String(i))
          return b === undefined ? v : Math.max(0, v - (b - common))
        })
    }
  }

  // Ngưỡng thích nghi theo cả phiếu: mức mực = trung vị các ô tô rõ
  const all = detail.flatMap((d) => d.scores)
  const marked = all.filter((v) => v >= 0.3).sort((a, b) => a - b)
  const inkLevel = marked.length ? marked[Math.floor(marked.length / 2)] : 0.6
  const hiGlobal = Math.max(0.24, Math.min(0.42, inkLevel * 0.5))

  // Mức "ô trống" theo VÙNG: ảnh chụp dưới đèn, bóng tay, góc tối, nhoè làm ô trống ở vùng đó hơi sẫm.
  // Lấy các ô không phải ô đậm nhất của mỗi hàng (gần như chắc là ô trống) ở ~12 hàng gần nhất -> trung vị + độ phân tán.
  const rowPos = detail.map((d) => {
    const n = d.row.opts.length
    return { x: d.row.opts.reduce((t, o) => t + o.x, 0) / n, y: d.row.opts.reduce((t, o) => t + o.y, 0) / n }
  })
  const rowEmpties = detail.map((d) => {
    const mx = Math.max(...d.scores)
    let skipped = false
    return d.scores.filter((v) => (!skipped && v === mx ? ((skipped = true), false) : true))
  })
  const med = (a: number[]) => {
    const t = [...a].sort((x, y) => x - y)
    return t.length ? t[Math.floor(t.length / 2)] : 0
  }
  const baseOf = detail.map((_, k) => {
    const near = detail
      .map((__, j) => ({ j, dist: Math.hypot(rowPos[j].x - rowPos[k].x, rowPos[j].y - rowPos[k].y) }))
      .sort((p, q) => p.dist - q.dist)
      .slice(0, 12)
    const vals = near.flatMap((n) => rowEmpties[n.j])
    const b = med(vals)
    const spread = Math.max(0.015, med(vals.map((v) => Math.abs(v - b))) * 1.4826)
    return { b, spread }
  })
  const lo0 = 0.13
  const emptyMed = med(rowEmpties.flat())

  // Mức tô CỦA CHÍNH PHIẾU NÀY: học sinh tô bút chì nhạt thì ô tô chỉ sẫm ~0,12–0,25 (bút mực ~0,6–0,9).
  // Lấy trung vị độ chênh (ô đậm nhất − mức ô trống) của các hàng có ô tô rõ hơn hẳn nhiễu
  // -> ngưỡng "tô rõ" tỉ lệ theo mức tô của học sinh, không dùng một ngưỡng cố định cho mọi phiếu.
  const rowRise = detail.map((d, k) => {
    const mx = Math.max(...d.scores)
    const mn = Math.min(...d.scores)
    return mx - Math.min(baseOf[k].b, mn)
  })
  // tính riêng Phần I và Phần II (ô Phần II nhỏ hơn, học sinh thường tô nhạt hơn); phân vị 25%: phiếu vừa tô
  // bút mực vừa tô bút chì thì lấy theo mức bút chì
  const riseOfPart = (part: number) => {
    const c = rowRise
      .filter((r, k) => detail[k].row.part === part && r >= Math.max(0.07, 6 * Math.min(0.05, baseOf[k].spread)))
      .sort((a, b) => a - b)
    return c.length >= 3 ? c[Math.floor(c.length * 0.25)] : null
  }
  const r1 = riseOfPart(1),
    r2 = riseOfPart(2),
    r3 = riseOfPart(3),
    r4 = riseOfPart(4)
  const sheetRiseOf = (part: number) =>
    (part === 1 ? r1 ?? r2 ?? r3 : part === 2 ? r2 ?? r1 ?? r3 : part === 4 ? r4 ?? r1 ?? r2 : r3 ?? r1 ?? r2) ?? 0.5

  // Độ rõ viền ô trống ở vị trí đã dò (căn đúng: viền rõ; lệch hàng/cột: gần như mất viền)
  const emptyRings = detail
    .flatMap((d, k) => d.scores.map((v, i) => (v < Math.max(lo0, baseOf[k].b + 0.07) ? d.rings[i] : NaN)))
    .filter((v) => Number.isFinite(v))
    .sort((a, b) => a - b)
  const ringRef = emptyRings.length ? emptyRings[Math.floor(emptyRings.length / 2)] : 0

  // độ rõ viền (trung vị) của các ô trống trong hàng k
  const ringMedOf = (k: number) => {
    const d = detail[k]
    const base = Math.min(baseOf[k].b, Math.min(...d.scores))
    const er = d.scores.map((v, i) => (v < Math.max(lo0, base + 0.07) ? d.rings[i] : NaN)).filter((v) => Number.isFinite(v)).sort((a, b) => a - b)
    return er.length ? er[Math.floor((er.length - 1) / 2)] : Infinity
  }

  const p1: (string | null)[] = Array.from({ length: opt.n1 }, () => null)
  const p2: (boolean | null)[][] = Array.from({ length: opt.n2 }, () => [null, null, null, null])
  const gv: NonNullable<BubbleRead['gv']> | undefined = nGv
    ? { value: Array.from({ length: nGv }, () => null), notes: Array.from({ length: nGv }, () => ''), blank: Array.from({ length: nGv }, () => false) }
    : undefined
  const flags: Record<string, string> = {}
  const LET = ['A', 'B', 'C', 'D']
  detail.forEach((d, k) => {
    if (d.row.part === 3 || d.row.part === 4) return // Phần III, SBD/Mã đề quyết định riêng bên dưới
    const { row, scores } = d
    const name = (i: number) => (row.part === 1 ? LET[i] : i === 0 ? 'Đúng' : 'Sai')
    const order = scores.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v)
    const top = order[0],
      second = order[1]
    const rowMin = order[order.length - 1].v
    // mức ô trống: lấy thấp hơn giữa mức vùng và ô nhạt nhất của chính hàng (vùng có thể lẫn chỗ tối/sáng khác nhau)
    const base = Math.min(baseOf[k].b, rowMin)
    const spread = Math.min(0.05, baseOf[k].spread)
    // Quyết định dựa trên ĐỘ CHÊNH: ô được chọn phải sẫm hẳn so với mức ô trống của vùng (base)
    // và sẫm hẳn so với ô đứng thứ hai trong hàng. Ngưỡng tự giãn khi ảnh nhiễu (spread lớn).
    const rise = top.v - base
    // tô rõ: (a) mức bút mực/bút chì đậm như trước, hoặc (b) mức tô nhạt nhưng vẫn ≥ 45% mức tô của chính phiếu này
    // và cao hơn hẳn nhiễu ô trống (≥ 5 lần độ phân tán, ≥ 0,08)
    const strongInk = rise >= Math.max(0.15, 4 * spread) && top.v >= hiGlobal * 0.75
    const strongLight = rise >= Math.max(0.08, 5 * spread, 0.45 * sheetRiseOf(row.part))
    const strong = strongInk || strongLight
    const minGap = strongInk ? Math.max(0.12, 0.35 * rise) : Math.max(0.06, 0.5 * rise)
    const gap = top.v - second.v
    const secondRise = second.v - base
    let chosen: number | null = null
    let why = ''
    if (strong && gap >= minGap) {
      chosen = top.i
      if (secondRise >= Math.max(0.1, 4 * spread) && second.v > top.v * 0.45)
        why = `Ô ${name(top.i)} tô đậm nhưng ô ${name(second.i)} có vết mờ (tẩy chưa sạch?)`
    } else if (strong) {
      const many = order.filter((o) => o.v - base >= Math.min(Math.max(0.15, 4 * spread), Math.max(0.08, 5 * spread, 0.45 * sheetRiseOf(row.part))) && top.v - o.v < minGap)
      why =
        many.length >= 2
          ? `Tô ${many.length} ô (${many.map((o) => name(o.i)).join(', ')})`
          : `Ô ${name(top.i)} và ô ${name(second.i)} đậm gần như nhau — kiểm tra lại`
    } else if (rise >= Math.max(0.06, 2.5 * spread)) {
      why = `Ô ${name(top.i)} tô mờ / có vết tẩy — chưa chắc học sinh chọn`
    } else if (rowMin - baseOf[k].b >= 0.15 && rowMin >= hiGlobal * 0.75) {
      why = 'Tất cả các ô của hàng đều sẫm (tô hết?) — kiểm tra lại'
    } else if (top.v >= Math.max(0.11, emptyMed + 0.07)) {
      // không chọn được ô nào nhưng hàng sẫm hơn hẳn ô trống thông thường của phiếu (vùng tối / nhoè / tô nhạt cả hai ô)
      // -> không bao giờ để trống mà không báo
      why = 'Hàng này sẫm bất thường (bóng tối / nhoè / tô nhạt) — máy không chắc ô nào được tô, kiểm tra lại'
    } else if (chosen === null) {
      // câu bỏ trống hiếm gặp; ô tô quá nhạt trên ảnh tối có thể lẫn vào nhiễu -> luôn để giáo viên xác nhận
      why = 'Không thấy ô nào được tô — kiểm tra lại (học sinh bỏ trống?)'
    }
    // Vị trí ô không khớp chắc (giấy cong / nhoè / che khuất) -> không đoán, để giáo viên xem
    if (!why && ringRef > 20) {
      const rm = ringMedOf(k)
      // Lệch vị trí thật (giấy cong, ảnh nhoè) làm yếu viền ở cả các hàng kề nhau. Một hàng đơn lẻ yếu viền
      // trong khi đã chọn được ô rõ ràng thường chỉ do vết mực đỏ chấm bài đè lên viền ô -> không cần rà.
      const near = rowPos
        .map((p, j) => ({ j, dd: j === k ? Infinity : Math.hypot(p.x - rowPos[k].x, p.y - rowPos[k].y) }))
        .sort((a, b) => a.dd - b.dd)
        .slice(0, 2)
      const weak = rm < ringRef * 0.3 && (chosen === null || near.some((n) => ringMedOf(n.j) < ringRef * 0.5))
      if (weak) why = chosen === null ? 'Không thấy rõ các ô của hàng này (ảnh mờ / giấy cong / bị che) — kiểm tra lại' : 'Vị trí ô hàng này chưa khớp chắc — kiểm tra lại'
    }
    d.chosen = chosen
    const id = row.part === 1 ? `1.${row.q}` : `2.${row.q}${'abcd'[row.sub ?? 0]}`
    if (why) {
      d.flagged = true
      flags[id] = why
    }
    if (row.part === 1) p1[row.q - 1] = chosen === null ? null : LET[chosen]
    else p2[row.q - 1][row.sub ?? 0] = chosen === null ? null : chosen === 0
  })

  // ---------- Ô ĐIỂM GIÁO VIÊN (phiếu Tiếng Anh): dấu ✓ / ✗ hoặc tô kín vào ô Đ hoặc S ----------
  // Ô không có chữ in bên trong nên ô trống ≈ 0 mực. Mức nhiễu = phân vị 25% của mọi ô điểm (mỗi câu tối đa 1 ô được đánh dấu
  // -> ít nhất một nửa số ô là trống). Không gắn cờ ở đây — omr.ts quyết định theo chế độ chấm (chấm máy: bỏ trống là bình thường).
  if (gv && gvDetail.length) {
    const allGv = gvDetail.flatMap((d) => d.scores).sort((a, b) => a - b)
    const noise = allGv[Math.floor(allGv.length * 0.25)] ?? 0
    const thr = Math.max(0.035, noise + 0.03)
    for (const d of gvDetail) {
      const k = d.row.q - 1
      if (k >= gv.value.length) continue
      const [vd, vs] = d.scores
      const onD = vd >= thr,
        onS = vs >= thr
      let chosen: number | null = null
      let why = ''
      if (onD && !onS) chosen = 0
      else if (onS && !onD) chosen = 1
      else if (onD && onS) {
        // cả hai ô có mực: chỉ nhận khi một ô rõ hơn hẳn (VD tick Đ, vô tình quệt sang ô S)
        const hi = Math.max(vd, vs),
          lo = Math.min(vd, vs)
        if (hi >= 2.5 * lo && hi - lo >= 0.05) chosen = vd > vs ? 0 : 1
        else why = 'cả ô Đ và ô S đều có dấu (sửa điểm?) — cô chấm lại trên màn hình'
      } else if (Math.max(vd, vs) >= Math.max(0.02, noise + 0.015)) {
        why = `có vết mờ ở ô ${vd > vs ? 'Đ' : 'S'} — chưa chắc giáo viên đã chấm`
      }
      d.chosen = chosen
      d.flagged = !!why
      gv.value[k] = chosen === null ? null : chosen === 0
      gv.blank[k] = chosen === null && !why
      gv.notes[k] = why
    }
  }
  detail.push(...gvDetail)

  // ---------- PHẦN III: LƯỚI TÔ ----------
  // Từng cột: cùng tiêu chí "tô rõ" như Phần I, II (độ chênh so với mức ô trống của vùng + mức tô của chính phiếu).
  // Cột bỏ trống là bình thường (đáp số ngắn) -> không gắn cờ. Tô ≥ 2 ô trong một cột -> INVALID (tính sai).
  const p3: (string | null)[] = Array.from({ length: n3 }, () => null)
  const showCh = (ch: string) => (ch === '-' ? '−' : ch)
  type ColRes = { d: Det; col: number; chosen: number | null; multi: number[]; faint: number | null; smudge: number | null }
  const cols = new Map<number, ColRes[]>()
  detail.forEach((d, k) => {
    if (d.row.part !== 3) return
    const { scores } = d
    const order = scores.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v)
    const top = order[0],
      second = order[1]
    const rowMin = order[order.length - 1].v
    const base = Math.min(baseOf[k].b, rowMin)
    const spread = Math.min(0.05, baseOf[k].spread)
    const rise = top.v - base
    const sr = sheetRiseOf(3)
    const strongInk = rise >= Math.max(0.15, 4 * spread) && top.v >= hiGlobal * 0.75
    const strongLight = rise >= Math.max(0.08, 5 * spread, 0.45 * sr)
    const strong = strongInk || strongLight
    const minGap = strongInk ? Math.max(0.12, 0.35 * rise) : Math.max(0.06, 0.5 * rise)
    const thr = Math.min(Math.max(0.15, 4 * spread), Math.max(0.08, 5 * spread, 0.45 * sr))
    const res: ColRes = { d, col: d.row.col ?? 0, chosen: null, multi: [], faint: null, smudge: null }
    if (strong && top.v - second.v >= minGap) {
      res.chosen = top.i
      if (second.v - base >= Math.max(0.1, 4 * spread) && second.v > top.v * 0.45) res.smudge = second.i
    } else if (strong) {
      const many = order.filter((o) => o.v - base >= thr && top.v - o.v < minGap).map((o) => o.i)
      res.multi = many.length >= 2 ? many : [top.i, second.i]
    } else if (rowMin - baseOf[k].b >= 0.15 && rowMin >= hiGlobal * 0.75) {
      res.multi = order.map((o) => o.i) // cả cột sẫm (tô hết / bóng tối đè)
    } else if (rise >= Math.max(0.06, 2.5 * spread)) {
      res.faint = top.i
    }
    d.chosen = res.chosen
    d.marks = res.chosen !== null ? [res.chosen] : res.multi
    if (!cols.has(d.row.q)) cols.set(d.row.q, [])
    cols.get(d.row.q)!.push(res)
  })
  for (const [q, list] of cols) {
    list.sort((a, b) => a.col - b.col)
    const ch = (r: ColRes, i: number) => r.d.row.chars?.[i] ?? '?'
    const notes: string[] = []
    let invalid = false
    for (const r of list)
      if (r.multi.length >= 2) {
        invalid = true
        notes.push(`Tô ${r.multi.length} ô ở cột ${r.col + 1} (${r.multi.map((i) => showCh(ch(r, i))).join(', ')})`)
      }
    for (const r of list) {
      if (r.faint !== null) notes.push(`Cột ${r.col + 1}: ô ${showCh(ch(r, r.faint))} tô mờ / có vết tẩy — chưa chắc học sinh chọn`)
      if (r.smudge !== null && r.chosen !== null)
        notes.push(`Cột ${r.col + 1}: ô ${showCh(ch(r, r.chosen))} tô đậm nhưng ô ${showCh(ch(r, r.smudge))} có vết mờ (tẩy chưa sạch?)`)
    }
    const filled = list.filter((r) => r.chosen !== null)
    const str = filled.map((r) => ch(r, r.chosen!)).join('')
    let value: string | null
    if (invalid) {
      value = 'INVALID'
      notes[0] += ' — tô không hợp lệ, tính sai'
    } else if (!str) {
      value = null
      if (!notes.length) notes.push('Không thấy ô nào được tô — kiểm tra lại (học sinh bỏ trống?)')
    } else if (!P3_VALID.test(str)) {
      value = 'INVALID'
      notes.unshift(`Đọc được "${str.replace(/-/g, '−')}" — không phải số hợp lệ, tính sai`)
    } else {
      value = str
      // cột để không xen giữa các ký tự đã tô (VD tô cột 1 và cột 3): vẫn ghép, nhưng để giáo viên liếc lại
      const idx = filled.map((r) => r.col)
      if (idx.some((c, i) => i > 0 && c !== idx[i - 1] + 1))
        notes.push(`Các ký tự tô không liền cột (cột ${idx.map((c) => c + 1).join(', ')}), máy ghép thành "${str}" — kiểm tra lại`)
    }
    if (q <= n3) p3[q - 1] = value
    if (notes.length) {
      flags[`3.${q}`] = notes.join('; ')
      for (const r of list) r.d.flagged = true
    }
  }

  // ---------- SỐ BÁO DANH / MÃ ĐỀ (vùng tô chữ số, mỗi cột 1 chữ số) ----------
  // Cùng tiêu chí "tô rõ" như Phần III. Kết quả ghép các cột đã tô từ trái sang; tô đúp / cột không liền -> không tự điền.
  let ids: BubbleRead['ids']
  if (opt.ids && detail.some((d) => d.row.part === 4)) {
    ids = { sbd: null, made: null, notes: {} }
    const groups = new Map<number, { d: Det; chosen: number | null; multi: number[]; faint: number | null }[]>()
    detail.forEach((d, k) => {
      if (d.row.part !== 4) return
      const order = d.scores.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v)
      const top = order[0],
        second = order[1]
      const rowMin = order[order.length - 1].v
      const base = Math.min(baseOf[k].b, rowMin)
      const spread = Math.min(0.05, baseOf[k].spread)
      const rise = top.v - base
      const sr = sheetRiseOf(4)
      const strongInk = rise >= Math.max(0.15, 4 * spread) && top.v >= hiGlobal * 0.75
      const strongLight = rise >= Math.max(0.08, 5 * spread, 0.45 * sr)
      const strong = strongInk || strongLight
      const minGap = strongInk ? Math.max(0.12, 0.35 * rise) : Math.max(0.06, 0.5 * rise)
      const thr = Math.min(Math.max(0.15, 4 * spread), Math.max(0.08, 5 * spread, 0.45 * sr))
      const res = { d, chosen: null as number | null, multi: [] as number[], faint: null as number | null }
      if (strong && top.v - second.v >= minGap) res.chosen = top.i
      else if (strong) {
        const many = order.filter((o) => o.v - base >= thr && top.v - o.v < minGap).map((o) => o.i)
        res.multi = many.length >= 2 ? many : [top.i, second.i]
      } else if (rowMin - baseOf[k].b >= 0.15 && rowMin >= hiGlobal * 0.75) res.multi = order.map((o) => o.i)
      else if (rise >= Math.max(0.06, 2.5 * spread)) res.faint = top.i
      d.chosen = res.chosen
      d.marks = res.chosen !== null ? [res.chosen] : res.multi
      if (!groups.has(d.row.q)) groups.set(d.row.q, [])
      groups.get(d.row.q)!.push(res)
    })
    for (const [q, list] of groups) {
      list.sort((a, b) => (a.d.row.col ?? 0) - (b.d.row.col ?? 0))
      const what = q === 1 ? 'SBD' : 'Mã đề'
      const ch = (r: (typeof list)[number], i: number) => r.d.row.chars?.[i] ?? String(i)
      const notes: string[] = []
      for (const r of list) {
        const c = (r.d.row.col ?? 0) + 1
        if (r.multi.length >= 2) notes.push(`${what}: cột ${c} tô ${r.multi.length} ô (${r.multi.map((i) => ch(r, i)).join(', ')})`)
        else if (r.faint !== null) notes.push(`${what}: cột ${c} ô ${ch(r, r.faint)} tô mờ — chưa chắc`)
      }
      const filled = list.filter((r) => r.chosen !== null)
      const idx = filled.map((r) => r.d.row.col ?? 0)
      if (!filled.length && !notes.length) notes.push(`Không thấy tô ${what}`)
      if (!list.some((r) => r.multi.length) && idx.some((c, i) => i > 0 && c !== idx[i - 1] + 1)) notes.push(`${what}: các cột tô không liền nhau — kiểm tra lại`)
      const value = filled.map((r) => ch(r, r.chosen!)).join('')
      const ok = !notes.length && !!value
      if (q === 1) {
        ids.sbd = ok ? value : null
        if (notes.length) ids.notes.sbd = notes.join('; ')
      } else {
        ids.made = ok ? value : null
        if (notes.length) ids.notes.made = notes.join('; ')
      }
      if (notes.length) for (const r of list) if (r.multi.length || r.faint !== null) r.d.flagged = true
    }
  }
  return { p1, p2, p3, ids, gv, flags, detail, H, Hhead: headH(H, t, code?.at, detail), quality, inkLevel }
}

/**
 * Mép trên giấy cong -> khung Họ tên / STT / Lớp / Mã đề lệch khỏi vị trí dự kiến, cắt ảnh gửi AI sẽ mất chữ.
 * Tính lại phép nắn cho riêng vùng này từ dãy ô mã (ngay trên khung) và các hàng ô đầu của Phần I (ngay dưới khung).
 */
function headH(H: number[], t: SheetTemplate, codeAt: Pt[] | undefined, detail: BubbleRead['detail']): number[] | undefined {
  if (!t.code || !codeAt || t.kind !== 'class') return undefined
  const bits = t.code.bits
  const src: Pt[] = []
  const dst: Pt[] = []
  const add = (m: Pt, real: Pt) => {
    src.push(m)
    dst.push(applyH(H, real))
  }
  bits.forEach((b, i) => add(b, codeAt[i]))
  const p1 = detail.filter((d) => d.row.part === 1)
  if (!p1.length) return undefined
  const yTop = Math.min(...p1.map((d) => d.row.opts[0].y))
  for (const d of p1) if (d.row.opts[0].y < yTop + 16) d.row.opts.forEach((o, i) => add(o, d.centers[i]))
  // giấy phẳng: giữ nguyên phép nắn chung
  if (!src.some((m, i) => { const q = applyH(H, m); const u = applyH(H, { x: m.x + 1, y: m.y }); return Math.hypot(q.x - dst[i].x, q.y - dst[i].y) > 1.5 * Math.hypot(u.x - q.x, u.y - q.y) })) return undefined
  // mép phải tờ giấy: dãy mã không tới đó -> dùng thêm mốc góc trên-phải
  add(t.corners[1], t.corners[1])
  return homographyLS(src, dst) ?? undefined
}

function spacingOf(rows: BubbleRow[]): number {
  let best = Infinity
  const pts = rows.flatMap((r) => r.opts)
  for (let i = 0; i < pts.length; i++)
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y)
      if (d > 1e-6 && d < best) best = d
    }
  return Number.isFinite(best) ? best : 30
}

/** Ảnh nắn phẳng một vùng (để cắt phần viết tay gửi AI, hoặc vẽ ảnh đối chiếu) */
export function warpRegion(g: Gray, H: number[], r: { x: number; y: number; w: number; h: number }, scale: number): Gray {
  return warp(g, H, r.x, r.y, r.w, r.h, scale)
}

