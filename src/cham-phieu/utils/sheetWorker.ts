/** Luồng phụ: đọc ô tô trên ảnh phiếu, để giao diện (nút Chụp, cuộn trang…) không bị khoá */
import { OmrError } from './bubbleOmr'
import { readSheetPixels } from './sheetReader'
import type { PaperConfig } from './omr'

export interface SheetJobIn {
  id: number
  buf: ArrayBuffer
  w: number
  h: number
  cfg: PaperConfig
  withP3: boolean
}

const port = self as unknown as {
  onmessage: ((e: MessageEvent<SheetJobIn>) => void) | null
  postMessage: (m: unknown, transfer?: Transferable[]) => void
}

port.onmessage = (e) => {
  const { id, buf, w, h, cfg, withP3 } = e.data
  try {
    const out = readSheetPixels(new Uint8ClampedArray(buf), w, h, cfg, withP3)
    port.postMessage({ id, out }, [out.frame, ...out.crops].map((g) => g.d.buffer as ArrayBuffer))
  } catch (err) {
    port.postMessage({ id, error: (err as Error).message, omr: err instanceof OmrError })
  }
}
