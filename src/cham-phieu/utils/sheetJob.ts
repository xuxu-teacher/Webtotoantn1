/**
 * Gửi ảnh phiếu sang luồng phụ (sheetWorker.ts) và chờ kết quả.
 * Trình duyệt quá cũ không tạo được luồng phụ -> đọc ngay trên luồng chính (chậm hơn nhưng vẫn chạy).
 */
import { SheetPixels, readSheetPixels } from './sheetReader'
import type { PaperConfig } from './omr'

/** Quá thời gian này coi như luồng phụ bị treo -> huỷ, báo lỗi phiếu đó, các phiếu sau vẫn đọc tiếp */
const TIMEOUT_MS = 45_000

interface Reply {
  id: number
  out?: SheetPixels
  error?: string
}

let worker: Worker | null = null
let workerOk = typeof Worker !== 'undefined'
let seq = 0
const waiting = new Map<number, { done: (r: Reply) => void; crash: () => void }>()

function stopWorker() {
  worker?.terminate()
  worker = null
}

function getWorker(): Worker | null {
  if (!workerOk) return null
  if (worker) return worker
  try {
    const w = new Worker(new URL('./sheetWorker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (e: MessageEvent<Reply>) => waiting.get(e.data.id)?.done(e.data)
    w.onerror = () => {
      // không tải được tệp luồng phụ (mạng yếu, web vừa cập nhật) hoặc trình duyệt không hỗ trợ
      workerOk = false
      stopWorker()
      for (const x of [...waiting.values()]) x.crash()
    }
    worker = w
  } catch {
    workerOk = false
  }
  return worker
}

export async function readPixels(rgba: Uint8ClampedArray, w: number, h: number, cfg: PaperConfig, withP3: boolean): Promise<SheetPixels> {
  const wk = getWorker()
  if (wk) {
    const id = ++seq
    const reply = await new Promise<Reply | null>((resolve) => {
      const end = (r: Reply | null) => {
        clearTimeout(timer)
        waiting.delete(id)
        resolve(r)
      }
      const timer = setTimeout(() => {
        stopWorker()
        end({ id, error: 'Đọc ảnh này quá lâu nên đã dừng. Chụp lại phiếu thẳng, rõ, đủ sáng.' })
        // các phiếu khác đang chờ cùng luồng phụ này cũng phải được trả lời
        for (const x of [...waiting.values()]) x.crash()
      }, TIMEOUT_MS)
      waiting.set(id, { done: end, crash: () => end(null) })
      // gửi bản sao: nếu luồng phụ hỏng vẫn còn ảnh để đọc trên luồng chính
      const copy = rgba.slice()
      wk.postMessage({ id, buf: copy.buffer, w, h, cfg: JSON.parse(JSON.stringify(cfg)), withP3 }, [copy.buffer as ArrayBuffer])
    })
    if (reply?.out) return reply.out
    if (reply) throw new Error(reply.error || 'Không đọc được ảnh phiếu.')
  }
  return readSheetPixels(rgba, w, h, cfg, withP3)
}
