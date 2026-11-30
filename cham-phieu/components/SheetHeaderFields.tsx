import { useEffect, useState } from 'react'
import { DEFAULT_HEADER } from '../utils/schoolForm'
import type { SheetHeader } from '../utils/schoolForm'

/**
 * Tiêu đề của "Phiếu chuẩn dạng trường" (Sở, Trường, Kỳ thi, Môn, Thời gian) — dùng khi xem trước / in / tải PDF / tải Word.
 * Sở, Trường, Môn, Thời gian nhớ chung trên máy này; Kỳ thi nhớ riêng theo từng đợt chấm (mặc định = tên đợt chấm).
 * Bộ nhớ trình duyệt có thể không dùng được (chế độ ẩn danh…) -> mọi lần đọc / ghi đều bọc try/catch.
 */
const KEY = 'chamPhieu.sheetHeader'
const kyKey = (scope: string) => `chamPhieu.kyThi.${scope}`

function load(scope: string, title: string): SheetHeader {
  let h: SheetHeader = { ...DEFAULT_HEADER, kyThi: title || DEFAULT_HEADER.kyThi }
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (s && typeof s === 'object') h = { ...h, ...pick(s) }
    const k = localStorage.getItem(kyKey(scope))
    if (k) h.kyThi = k
  } catch {
    /* bỏ qua */
  }
  return h
}

function pick(s: Record<string, unknown>): Partial<SheetHeader> {
  const out: Partial<SheetHeader> = {}
  for (const k of ['soGD', 'truong', 'mon', 'thoiGian'] as const) if (typeof s[k] === 'string') out[k] = s[k] as string
  return out
}

/** scope: mã đợt chấm ('new' = đang tạo đợt mới); title: tên đợt chấm (mặc định cho ô Kỳ thi) */
export function useSheetHeader(scope: string, title: string): [SheetHeader, (h: SheetHeader) => void] {
  const [h, setH] = useState<SheetHeader>(() => load(scope, title))
  const [kyTouched, setKyTouched] = useState(() => {
    try {
      return !!localStorage.getItem(kyKey(scope))
    } catch {
      return false
    }
  })
  // chưa sửa ô Kỳ thi thì đi theo tên đợt chấm
  useEffect(() => {
    if (!kyTouched) setH((x) => ({ ...x, kyThi: title || DEFAULT_HEADER.kyThi }))
  }, [title, kyTouched])
  const update = (n: SheetHeader) => {
    if (n.kyThi !== h.kyThi) setKyTouched(true)
    setH(n)
    try {
      localStorage.setItem(KEY, JSON.stringify(pick(n as unknown as Record<string, unknown>)))
      if (n.kyThi !== h.kyThi && scope !== 'new') localStorage.setItem(kyKey(scope), n.kyThi)
    } catch {
      /* bỏ qua */
    }
  }
  return [h, update]
}

export default function SheetHeaderFields({ value, onChange }: { value: SheetHeader; onChange: (h: SheetHeader) => void }) {
  const f = (k: keyof SheetHeader, label: string, ph: string, flex = 1) => (
    <div style={{ flex, minWidth: 150 }}>
      <label>{label}</label>
      <input value={value[k]} placeholder={ph} onChange={(e) => onChange({ ...value, [k]: e.target.value })} />
    </div>
  )
  return (
    <div className="sheet-header-fields">
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {f('soGD', 'Đơn vị chủ quản', DEFAULT_HEADER.soGD, 1)}
        {f('truong', 'Tên trường', DEFAULT_HEADER.truong, 1.3)}
      </div>
      <div className="row" style={{ flexWrap: 'wrap' }}>
        {f('kyThi', 'Kỳ thi / bài kiểm tra', 'VD: Kiểm tra giữa kì I', 1.6)}
        {f('mon', 'Môn', 'TOÁN', 0.6)}
        {f('thoiGian', 'Thời gian làm bài', '90 phút', 0.7)}
      </div>
      <p className="small muted" style={{ margin: '0 0 8px' }}>
        Tiêu đề chỉ để in, không ảnh hưởng việc chấm. File Word cho phép sửa tiếp tiêu đề; khung chấm trong Word là một ảnh khoá tỉ lệ —
        phóng to / thu nhỏ thoải mái (kéo góc ảnh), không cắt xén hay kéo méo.
      </p>
    </div>
  )
}
