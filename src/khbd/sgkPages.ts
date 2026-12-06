/**
 * Trang SGK do giáo viên tự cung cấp (môn khác Toán / sách chưa có trong thư viện):
 * ảnh .png .jpg .jpeg .webp, file PDF, hoặc ảnh dán từ clipboard (Ctrl + V).
 * Mỗi trang được thu về JPEG ≤ 1600 px để gửi AI đọc (Vision) mà không vượt giới hạn 4,5 MB của Vercel.
 */

export interface SgkPage {
  id: string
  name: string
  /** ảnh JPEG (data URL) — dùng để xem trước và gửi AI đọc */
  img: string
  /** chữ có sẵn trong PDF (PDF xuất từ Word / sách điện tử); PDF scan, ảnh chụp: rỗng */
  text: string
}

const MAX_SIDE = 1600
const QUALITY = 0.82
const MAX_PAGES = 30
export const SGK_ACCEPT = '.png,.jpg,.jpeg,.webp,.pdf,image/png,image/jpeg,image/webp,application/pdf'

let seq = 0
const uid = () => `p${Date.now().toString(36)}${(seq++).toString(36)}`

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image()
    el.onload = () => resolve(el)
    el.onerror = () => reject(new Error('Không mở được ảnh (ảnh HEIC của iPhone? — hãy chuyển sang JPG/PNG).'))
    el.src = src
  })
}

/** Thu ảnh về JPEG cạnh dài ≤ 1600 px */
async function shrink(src: string): Promise<string> {
  const img = await loadImage(src)
  const k = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k))
  c.height = Math.max(1, Math.round(img.naturalHeight * k))
  const ctx = c.getContext('2d')
  if (!ctx) throw new Error('Trình duyệt không hỗ trợ xử lý ảnh.')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, c.width, c.height)
  ctx.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', QUALITY)
}

const isPdf = (f: File) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
const isImage = (f: File) => /^image\/(png|jpe?g|webp)$/.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name)

/** Chuyển danh sách file (ảnh / PDF) thành các trang SGK, giữ đúng thứ tự */
export async function filesToSgkPages(files: File[], already: number, onProgress?: (m: string) => void): Promise<SgkPage[]> {
  const out: SgkPage[] = []
  for (const f of files) {
    if (already + out.length >= MAX_PAGES) throw new Error(`Tối đa ${MAX_PAGES} trang SGK cho một bài.`)
    if (isPdf(f)) {
      onProgress?.(`Đang đọc PDF "${f.name}"…`)
      const { pdfFileToPages } = await import('../cham-phieu/utils/omr')
      const want = Array.from({ length: MAX_PAGES - already - out.length }, (_, i) => i + 1)
      const r = await pdfFileToPages(f, MAX_SIDE, want)
      for (let i = 0; i < r.pages.length; i++) {
        out.push({ id: uid(), name: r.pages.length > 1 ? `${f.name} – tr. ${i + 1}` : f.name, img: await shrink(r.pages[i].img), text: r.pages[i].text || '' })
      }
      if (r.total > r.pages.length) onProgress?.(`PDF có ${r.total} trang — chỉ lấy ${r.pages.length} trang đầu.`)
    } else if (isImage(f)) {
      const url = URL.createObjectURL(f)
      try {
        out.push({ id: uid(), name: f.name || 'Ảnh dán', img: await shrink(url), text: '' })
      } finally {
        URL.revokeObjectURL(url)
      }
    } else {
      throw new Error(`"${f.name}" không phải ảnh (.png, .jpg, .jpeg, .webp) hoặc PDF.`)
    }
  }
  return out
}

/** Lấy ảnh từ sự kiện dán (Ctrl + V) */
export function filesFromClipboard(data: DataTransfer | null): File[] {
  if (!data) return []
  const files: File[] = []
  for (const it of Array.from(data.items || [])) {
    if (it.kind === 'file') {
      const f = it.getAsFile()
      if (f && (isImage(f) || isPdf(f) || f.type.startsWith('image/'))) files.push(f)
    }
  }
  if (!files.length) for (const f of Array.from(data.files || [])) if (isImage(f) || isPdf(f)) files.push(f)
  // ảnh chụp màn hình dán vào thường tên "image.png" — đặt tên dễ nhận
  return files.map((f, i) => (f.name && f.name !== 'image.png' ? f : new File([f], `Ảnh dán ${new Date().toLocaleTimeString('vi-VN')}${files.length > 1 ? ` (${i + 1})` : ''}.png`, { type: f.type || 'image/png' })))
}

/** Đọc ảnh từ clipboard bằng nút bấm (khi không tiện nhấn Ctrl + V) */
export async function readClipboardImages(): Promise<File[]> {
  if (!navigator.clipboard?.read) throw new Error('Trình duyệt không cho đọc clipboard — bấm vào khung tải lên rồi nhấn Ctrl + V.')
  const items = await navigator.clipboard.read()
  const out: File[] = []
  for (const it of items) {
    const type = it.types.find((t) => t.startsWith('image/'))
    if (type) out.push(new File([await it.getType(type)], `Ảnh dán ${new Date().toLocaleTimeString('vi-VN')}.png`, { type }))
  }
  if (!out.length) throw new Error('Clipboard chưa có ảnh — hãy chụp / sao chép ảnh trang sách trước.')
  return out
}
