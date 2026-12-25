/**
 * Chặn mất thay đổi chưa lưu: hỏi lại khi đóng tab, tải lại trang HOẶC bấm link sang trang khác trong web.
 * Bộ tự cập nhật (useAppUpdate) cũng đọc cờ này để không tự tải lại trang lúc đang soạn dở.
 */
import { useEffect } from 'react'

let unsaved = false
export const hasUnsaved = () => unsaved

export function useUnsaved(dirty: boolean) {
  useEffect(() => {
    unsaved = dirty
    if (!dirty) return
    const onLeave = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!a || a.target === '_blank' || a.hasAttribute('download') || e.ctrlKey || e.metaKey) return
      if (a.origin !== location.origin || a.pathname === location.pathname) return
      if (!confirm('Đề có thay đổi chưa lưu. Rời trang sẽ mất các thay đổi này.\n\nOK = rời trang · Huỷ = ở lại để lưu')) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onLeave)
    document.addEventListener('click', onClick, true)
    return () => {
      unsaved = false
      window.removeEventListener('beforeunload', onLeave)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])
}
