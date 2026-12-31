/**
 * ĐỌC Ô TÔ TRÊN MỘT ẢNH PHIẾU — phần tính toán nặng, KHÔNG dùng DOM, KHÔNG dùng Supabase
 * để chạy được trong luồng phụ (sheetWorker.ts): giao diện và camera không bị đơ trong lúc đọc phiếu.
 */
import { BubbleRead, Gray, OmrError, ReadBubblesOptions, SheetTemplate, applyH, readBubbles, rgbaToGray, warpRegion } from './bubbleOmr'
import { ClassCounts, ClassStyle, PaperSize, buildClassLayoutFor, classLayout, resolveClassPaper, schoolTemplate } from './sheetTemplates'
import { schoolFormTemplate } from './schoolForm'
import { englishTemplate } from './englishSheet'
import type { PaperConfig } from './omr'

/** Đợt chấm dùng mẫu "Phiếu chuẩn dạng trường" do web tạo */
export function isSchoolForm(cfg: PaperConfig): boolean {
  return cfg.sheet === 'class' && cfg.form === 'school'
}

/** Đợt chấm dùng phiếu Tiếng Anh (35 trắc nghiệm + 12 tự luận) */
export function isEnglish(cfg: PaperConfig): boolean {
  return cfg.sheet === 'english'
}

/** Phiếu lớp có Phần III dạng lưới tô ô (đọc bằng máy, không gửi AI) */
export function p3Bubble(cfg: PaperConfig): boolean {
  return cfg.sheet === 'class' && !isSchoolForm(cfg) && cfg.p3Mode === 'bubble' && cfg.n3 > 0
}

/** Số câu + kiểu Phần III để dựng bố cục phiếu lớp */
export function classCounts(cfg: PaperConfig): ClassCounts {
  return { n1: cfg.n1, n2: cfg.n2, n3: cfg.n3, p3Mode: cfg.p3Mode, p1Frame: cfg.p1Frame }
}

export function templateFor(cfg: PaperConfig): SheetTemplate {
  if (cfg.sheet === 'school') return schoolTemplate()
  if (cfg.sheet === 'english') return englishTemplate()
  if (isSchoolForm(cfg)) return schoolFormTemplate()
  return classLayout(classCounts(cfg), cfg.paper, cfg.bigBubbles).template
}

/** Số điểm ảnh gốc ứng với 1 đơn vị mẫu (ước lượng theo cạnh trên) */
export function pxPerUnit(H: number[], t: SheetTemplate): number {
  const [a, b] = t.corners
  const p = applyH(H, a),
    q = applyH(H, b)
  return Math.hypot(q.x - p.x, q.y - p.y) / Math.hypot(b.x - a.x, b.y - a.y)
}

/**
 * Đọc thất bại: thử xem ảnh có phải LOẠI PHIẾU KIA không (phiếu trường <-> phiếu lớp do web in),
 * để báo đúng lỗi thay vì "không khớp mẫu".
 */
export function mismatchHint(g: Gray, cfg: PaperConfig): string {
  // Chỉ là GỢI Ý loại phiếu: cách dò nhanh cho mọi mẫu trước, chưa ra mới dò kĩ — tổng thời gian có hạn
  return hintPass(g, cfg, { fastOnly: true }) || hintPass(g, cfg, { budgetMs: 700 }, 5000)
}

function hintPass(g: Gray, cfg: PaperConfig, how: Pick<ReadBubblesOptions, 'fastOnly' | 'budgetMs'>, totalMs = Infinity): string {
  const t0 = Date.now()
  const probe = (t: SheetTemplate) => {
    if (Date.now() - t0 > totalMs) throw new OmrError('hết giờ')
    return readBubbles(g, t, { n1: Math.min(1, cfg.n1), n2: 0, ...how })
  }
  const isSchool = () => {
    try {
      probe(schoolTemplate())
      return true
    } catch {
      return false
    }
  }
  const isEnglishImg = () => {
    try {
      return probe(englishTemplate()).quality >= 0.9
    } catch {
      return false
    }
  }
  const SCHOOL = 'PHIẾU CỦA TRƯỜNG (40 – 6 – 8 câu, có 6 ô vuông đen)'
  const ENG = 'PHIẾU TIẾNG ANH (35 trắc nghiệm + 12 tự luận)'
  const go = (name: string) => `Bấm "Đổi loại phiếu" ở đầu trang, chọn ${name}, rồi bấm Đọc lại.`
  const isSchoolFormImg = () => {
    try {
      return probe(schoolFormTemplate()).quality >= 0.9
    } catch {
      return false
    }
  }
  const SFORM = 'PHIẾU CHUẨN DẠNG TRƯỜNG do web tạo (có vùng tô SBD, Mã đề và 10 ô vuông đen)'
  if (isSchoolForm(cfg)) {
    // đợt chấm dùng phiếu chuẩn dạng trường nhưng ảnh là phiếu khác
    if (isSchool())
      return 'Thấy Phần I, II đúng bố cục phiếu trường nhưng KHÔNG thấy đủ 4 ô vuông đen ở 4 góc ngoài của phiếu chuẩn dạng trường. Nếu là phiếu chuẩn dạng trường do web in: chụp lại lọt trọn từ ô Họ tên / SBD đến hết Phần III. Nếu là phiếu in sẵn của trường: bấm "Đổi loại phiếu" ở đầu trang, chọn phiếu của trường rồi bấm Đọc lại.'
    if (isEnglishImg()) return `Ảnh này là ${ENG}, nhưng đợt chấm đang dùng mẫu "Phiếu chuẩn dạng trường". ${go('phiếu Tiếng Anh')}`
    if (how.fastOnly) return ''
    return 'Ảnh không khớp mẫu "Phiếu chuẩn dạng trường": hãy chụp lọt đủ 4 ô vuông đen ở 4 góc khung chấm (trên ô Họ tên và dưới Phần III), thẳng, rõ nét.'
  }
  if (cfg.sheet === 'english') {
    if (isSchool()) return `Ảnh này là ${SCHOOL}, nhưng đợt chấm đang chọn phiếu Tiếng Anh. ${go('phiếu của trường')}`
    if (isSchoolFormImg()) return `Ảnh này là ${SFORM}, nhưng đợt chấm đang chọn phiếu Tiếng Anh. ${go('phiếu tô ô do web tạo')}`
    if (how.fastOnly) return ''
    return 'Ảnh không khớp PHIẾU TIẾNG ANH của đợt chấm này: hãy dùng đúng phiếu tải từ trang đợt chấm, chụp lọt trọn tờ giấy (thấy đủ 4 ô vuông đen ở 4 góc và 2 ô ở hai mép giấy ngang Phần B), thẳng, rõ nét.'
  }
  if (cfg.sheet === 'class') {
    if (isEnglishImg()) return `Ảnh này là ${ENG}, nhưng đợt chấm đang dùng phiếu tô ô theo số câu. ${go('phiếu Tiếng Anh')}`
    if (isSchoolFormImg())
      return `Ảnh này là ${SFORM}, nhưng đợt chấm đang dùng mẫu phiếu web theo số câu. Đổi "Mẫu phiếu" ở đầu trang sang "Phiếu chuẩn dạng trường" rồi bấm Đọc lại.`
    // phiếu web tạo nhưng in theo KHỔ khác (nửa trang / 1 trang / ô lớn) với khổ đợt chấm đang dùng
    const counts = classCounts(cfg)
    const cur = resolveClassPaper(counts, cfg.paper, cfg.bigBubbles)
    // phiếu in Phần III kiểu khác (đợt chấm cũ dùng ô viết tay, đợt mới dùng lưới tô) — mã cấu trúc khác nhau
    if (cfg.n3 > 0) {
      const other: ClassCounts = { ...counts, p3Mode: counts.p3Mode === 'bubble' ? 'write' : 'bubble' }
      for (const st of ['xl', 'big', 'std', 'compact'] as ClassStyle[])
        for (const sz of ['A4', 'A5'] as PaperSize[]) {
          try {
            if (probe(buildClassLayoutFor(other, sz, st).template).quality >= 0.9)
              return other.p3Mode === 'bubble'
                ? 'Phiếu này là mẫu MỚI (Phần III tô ô), nhưng đợt chấm này dùng mẫu cũ (Phần III viết tay). Hãy dùng đúng mẫu phiếu tải từ trang đợt chấm này.'
                : 'Phiếu này là mẫu CŨ (Phần III viết tay), nhưng đợt chấm này dùng mẫu mới (Phần III tô ô). Hãy in lại phiếu từ trang đợt chấm này.'
          } catch {
            /* thử kiểu khác */
          }
        }
    }
    const variants: { size: PaperSize; style: ClassStyle; label: string }[] = [
      { size: 'A5', style: 'std', label: 'Nửa trang A4' },
      { size: 'A4', style: 'xl', label: '1 trang A4 (ô lớn)' },
      { size: 'A4', style: 'big', label: '1 trang A4 (ô lớn)' },
      { size: 'A4', style: 'std', label: '1 trang A4 (ô chuẩn)' },
      { size: 'A4', style: 'compact', label: '1 trang A4 (bố cục gọn)' },
    ]
    for (const v of variants) {
      if (v.size === cur.size && v.style === cur.style) continue
      try {
        if (probe(buildClassLayoutFor(counts, v.size, v.style).template).quality >= 0.9)
          return `Phiếu này in theo khổ "${v.label}", khác khổ của đợt chấm. Bấm "Khổ phiếu" ở đầu trang, chọn đúng khổ đã in rồi bấm Đọc lại.`
      } catch {
        /* thử khổ khác */
      }
    }
    if (isSchool()) return `Ảnh này là ${SCHOOL}, nhưng đợt chấm đang chọn "Phiếu tô ô do web tạo". ${go('phiếu của trường')}`
  } else if (cfg.sheet === 'school') {
    if (isEnglishImg()) return `Ảnh này là ${ENG}, nhưng đợt chấm đang chọn phiếu của trường. ${go('phiếu Tiếng Anh')}`
  }
  return ''
}

/** Kết quả đọc ô tô + các vùng ảnh đã nắn thẳng (giao diện chỉ còn việc vẽ ra canvas) */
export interface SheetPixels {
  br: BubbleRead
  /** toàn phiếu đã nắn thẳng, tỉ lệ frameScale (điểm ảnh / đơn vị mẫu) */
  frame: Gray
  frameScale: number
  /** các vùng chữ viết tay gửi AI */
  crops: Gray[]
}

/** Thời gian tối đa dò khung phiếu của một ảnh */
const LOCATE_MS = 12_000

export function readSheetPixels(rgba: Uint8ClampedArray, w: number, h: number, cfg: PaperConfig, withP3: boolean): SheetPixels {
  const t = templateFor(cfg)
  const eng = isEnglish(cfg)
  const g = rgbaToGray(rgba, w, h, 2200)
  // ảnh xám GIỮ mực đỏ: số phách / điểm thường viết mực đỏ; dấu ✓ ở ô điểm GV (phiếu Tiếng Anh) thường bằng bút đỏ
  const gc = rgbaToGray(rgba, w, h, 2200, false)
  let br: BubbleRead
  try {
    br = readBubbles(g, t, {
      n1: cfg.n1,
      n2: cfg.n2,
      n3: p3Bubble(cfg) && t.p3Grid ? cfg.n3 : 0,
      ids: isSchoolForm(cfg) || eng,
      gv: eng ? cfg.n3 : 0,
      redGray: eng ? gc : undefined,
      budgetMs: LOCATE_MS,
    })
  } catch (e) {
    if (e instanceof OmrError) throw new OmrError(mismatchHint(g, cfg) || e.message)
    throw e
  }
  const ppu = pxPerUnit(br.H, t)
  const f = t.frame
  // ảnh đối chiếu đủ nét để phóng to soi lỗi (cạnh dài ~1300 px)
  const frameScale = Math.min(1300 / Math.max(f.w, f.h * 0.75), ppu * 1.2)
  return {
    br,
    frame: warpRegion(gc, br.H, f, frameScale),
    frameScale,
    crops: t.crops.filter((r) => withP3 || r.id !== 'p3').map((r) => (r.id === 'header' && br.Hhead ? { ...r, H: br.Hhead, y: r.y - 3, h: r.h + 5 } : { ...r, H: br.H })).map((r) => warpRegion(gc, r.H, r, Math.min(1500 / r.w, ppu * 1.3))),
  }
}
