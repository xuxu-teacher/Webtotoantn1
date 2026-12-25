/**
 * Tự cập nhật bản mới cho app (kể cả khi đã "Thêm vào Màn hình chính").
 * Mỗi bản build có một mã (__BUILD_ID__) và file /version.json không bị cache. Khi mở lại app, quay lại từ nền,
 * có mạng trở lại hoặc mỗi 5 phút, app hỏi /version.json; nếu khác mã đang chạy:
 *  - đang ở trang an toàn  → tự làm mới trang ngay;
 *  - đang làm bài thi (/de/, /thi/), đang gõ dở hoặc có đề chưa lưu → hiện thanh "Có bản mới" để người dùng bấm cập nhật sau khi xong.
 * Ngoài ra, nếu một tệp mã cũ không còn trên máy chủ (lỗi tải chunk sau khi deploy) thì tự tải lại một lần.
 */
import { useEffect, useState } from 'react'
import { hasUnsaved } from './useUnsaved'

const BUSY_PATHS = [/^\/de\//, /^\/thi\//]
const isBusy = () => {
  if (hasUnsaved()) return true
  if (BUSY_PATHS.some((r) => r.test(location.pathname))) return true
  const el = document.activeElement as HTMLInputElement | null
  return !!el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && !!el.value
}

async function remoteId(): Promise<string | null> {
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return null
    const j = await r.json()
    return typeof j?.id === 'string' ? j.id : null
  } catch {
    return null
  }
}

export async function hardReload() {
  try {
    // xoá cache của service worker (nếu có) trước khi tải lại
    if ('caches' in window) await Promise.all((await caches.keys()).map((k) => caches.delete(k)))
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || []
    await Promise.all(regs.map((r) => r.update().catch(() => undefined)))
  } catch {
    /* bỏ qua */
  }
  location.reload()
}

export default function UpdateBanner() {
  const [stale, setStale] = useState(false)

  useEffect(() => {
    if (typeof __BUILD_ID__ === 'undefined' || __BUILD_ID__.startsWith('dev-')) return
    let alive = true
    const check = async () => {
      const id = await remoteId()
      if (!alive || !id || id === __BUILD_ID__) return
      if (isBusy()) setStale(true)
      else hardReload()
    }
    const onVis = () => document.visibilityState === 'visible' && check()
    check()
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('online', check)
    window.addEventListener('pageshow', check)
    const t = setInterval(check, 5 * 60 * 1000)

    // tệp chunk cũ đã bị xoá sau khi deploy → tải lại đúng một lần
    const onPreload = (e: Event) => {
      e.preventDefault()
      if (sessionStorage.getItem('reloaded-for-chunk') !== __BUILD_ID__) {
        sessionStorage.setItem('reloaded-for-chunk', __BUILD_ID__)
        hardReload()
      } else setStale(true)
    }
    window.addEventListener('vite:preloadError', onPreload)
    return () => {
      alive = false
      clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('online', check)
      window.removeEventListener('pageshow', check)
      window.removeEventListener('vite:preloadError', onPreload)
    }
  }, [])

  if (!stale) return null
  const busyExam = BUSY_PATHS.some((r) => r.test(location.pathname))
  return (
    <div
      role="status"
      style={{
        position: 'fixed', left: 12, right: 12, bottom: 'max(12px, env(safe-area-inset-bottom))', zIndex: 9999,
        maxWidth: 460, margin: '0 auto', display: 'flex', gap: 10, alignItems: 'center',
        background: '#0b3d2e', color: '#fff', padding: '10px 14px', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,.25)', font: '600 14px system-ui',
      }}
    >
      <span style={{ flex: 1 }}>{busyExam ? 'Đã có bản mới — cứ làm bài bình thường, cập nhật sau khi nộp.' : 'Đã có bản mới của ứng dụng.'}</span>
      <button onClick={hardReload} style={{ background: '#fff', color: '#0b3d2e', border: 0, borderRadius: 8, padding: '6px 12px', font: '700 13px system-ui', cursor: 'pointer' }}>
        Cập nhật
      </button>
      <button onClick={() => setStale(false)} aria-label="Để sau" style={{ background: 'transparent', color: '#fff', border: 0, fontSize: 18, cursor: 'pointer' }}>
        ×
      </button>
    </div>
  )
}
