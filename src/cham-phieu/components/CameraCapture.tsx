import { useCallback, useEffect, useRef, useState } from 'react'
import { canvasToJpeg } from '../utils/omr'

interface Props {
  onCapture: (dataUrl: string) => void
  onClose: () => void
  /** true: chụp xong vẫn để camera mở để chụp phiếu tiếp theo */
  continuous?: boolean
  /** số phiếu đã chụp còn đang đọc nền */
  pending?: number
}

/**
 * Bật camera trực tiếp trên trình duyệt (điện thoại dùng camera sau).
 * Cần chạy trên HTTPS (Vercel đã có sẵn) và cho phép quyền camera.
 */
export default function CameraCapture({ onCapture, onClose, continuous = true, pending = 0 }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const [error, setError] = useState('')
  const [count, setCount] = useState(0)
  const [flash, setFlash] = useState(false)

  const [ready, setReady] = useState(false) // camera đang có hình
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const [note, setNote] = useState('')
  const alive = useRef(true)
  const starting = useRef(false)

  /** Bật (hoặc bật lại) camera */
  const start = useCallback(async () => {
    if (starting.current) return
    if (!navigator.mediaDevices?.getUserMedia) {
      setError('Trình duyệt không hỗ trợ bật camera. Hãy dùng nút "Chọn ảnh / file scan".')
      return
    }
    starting.current = true
    setReady(false)
    try {
      streamRef.current?.getTracks().forEach((t) => t.stop())
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1920 } },
        audio: false,
      })
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play().catch(() => undefined)
      }
    } catch (e) {
      const name = (e as Error).name
      if (alive.current)
        setError(
          name === 'NotAllowedError'
            ? 'Chưa cho phép dùng camera. Bấm biểu tượng ổ khoá cạnh địa chỉ web → cho phép Camera, rồi mở lại.'
            : name === 'NotFoundError'
              ? 'Không tìm thấy camera trên thiết bị này.'
              : `Không bật được camera: ${(e as Error).message}`,
        )
    } finally {
      starting.current = false
    }
  }, [])

  useEffect(() => {
    alive.current = true
    start()
    // khoá màn hình / có cuộc gọi / chuyển ứng dụng: iPhone dừng luồng camera -> quay lại thì tự bật tiếp
    const onShow = () => {
      if (document.visibilityState !== 'visible') return
      const track = streamRef.current?.getVideoTracks()[0]
      if (!track || track.readyState === 'ended' || track.muted) start()
      else videoRef.current?.play().catch(() => undefined)
    }
    document.addEventListener('visibilitychange', onShow)
    return () => {
      alive.current = false
      document.removeEventListener('visibilitychange', onShow)
      streamRef.current?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
  }, [start])

  function capture() {
    if (busyRef.current) return
    const v = videoRef.current
    const track = streamRef.current?.getVideoTracks()[0]
    if (!v || !v.videoWidth || v.readyState < 2 || !track || track.readyState === 'ended' || track.muted) {
      // trước đây bấm vào lúc này không có phản hồi gì
      setNote('Camera vừa bị ngắt — đang bật lại, chờ có hình rồi bấm Chụp.')
      start()
      return
    }
    busyRef.current = true
    setBusy(true)
    setFlash(true)
    // nhường 1 nhịp để nút đổi trạng thái ngay, rồi mới nén ảnh
    setTimeout(() => {
      try {
        if (!alive.current) return
        if (v.paused) v.play().catch(() => undefined)
        onCapture(canvasToJpeg(v, v.videoWidth, v.videoHeight, 2000, 0.88))
        setCount((c) => c + 1)
        setNote('')
        if (!continuous) onClose()
      } catch (e) {
        setNote(`Chưa chụp được: ${(e as Error).message}`)
      } finally {
        busyRef.current = false
        setBusy(false)
        setTimeout(() => setFlash(false), 120)
      }
    }, 0)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.92)',
        zIndex: 1000,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
      }}
    >
      {error ? (
        <div className="card" style={{ maxWidth: 420 }}>
          <p style={{ color: 'var(--danger)' }}>{error}</p>
          <button className="btn secondary" onClick={onClose}>
            Đóng
          </button>
        </div>
      ) : (
        <>
          <div style={{ position: 'relative', maxWidth: '100%', maxHeight: '78vh' }}>
            <video
              ref={videoRef}
              playsInline
              muted
              autoPlay
              onPlaying={() => {
                setReady(true)
                setNote('')
              }}
              style={{ maxWidth: '100%', maxHeight: '78vh', display: 'block', borderRadius: 8, opacity: flash ? 0.3 : 1 }}
            />
            {/* Khung căn phiếu */}
            <div
              style={{
                position: 'absolute',
                inset: '6%',
                border: '2px dashed rgba(255,255,255,0.75)',
                borderRadius: 8,
                pointerEvents: 'none',
              }}
            />
          </div>
          <p style={{ color: 'white', fontSize: 13, margin: '8px 0', textAlign: 'center' }}>
            Đặt phiếu phẳng, đủ sáng, cầm máy song song mặt giấy; thấy đủ các ô vuông đen ■ ở góc phiếu (phiếu viết tay: cả 3 bảng) trong
            khung nét đứt. Đã chụp: <b>{count}</b> phiếu
            {pending > 0 && <> · đang đọc nền: {pending} (cứ chụp tiếp)</>}
          </p>
          {note && (
            <p role="alert" style={{ color: '#fde68a', fontSize: 14, fontWeight: 600, margin: '0 0 8px', textAlign: 'center' }}>
              {note}
            </p>
          )}
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <button className="btn accent" style={{ fontSize: 18, padding: '14px 34px', touchAction: 'manipulation' }} onClick={capture} disabled={busy} aria-label="Chụp phiếu">
              {ready ? '📸 Chụp' : '⏳ Đang mở camera…'}
            </button>
            <button className="btn secondary" onClick={onClose}>
              ✓ Xong
            </button>
          </div>
        </>
      )}
    </div>
  )
}
