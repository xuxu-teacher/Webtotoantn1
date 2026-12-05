/**
 * Trang đầu: giới thiệu ngắn + đăng nhập (kính mờ trên nền xanh rừng).
 * Đăng nhập Email/Mật khẩu, Đăng ký, Quên mật khẩu, Đăng nhập Google (Supabase Auth).
 * Tài khoản mới vẫn phải chờ quản trị viên duyệt (bảng teachers.approved) như trước.
 */
import { FormEvent, useState } from 'react'
import { supabase, supabaseConfigured } from '../cham-phieu/lib/supabase'
import { vnAuthError } from '../cham-phieu/pages/LoginPage'
import Icon from './icons'

type Mode = 'login' | 'signup' | 'forgot'

const FEATURES: [string, string, string][] = [
  ['doc', 'Soạn KHBD', 'Giữ nguyên giáo án gốc, tích hợp Năng lực số – An toàn mạng – AI, giáo dục hòa nhập.'],
  ['scan', 'Chấm phiếu OMR', 'Quét ảnh / PDF / camera, phiếu Phần I khung 40 câu, xuất phiếu Word.'],
  ['pen', 'Bảng viết đa năng', 'Sổ tay viết tay và máy tính mô phỏng CASIO fx-580VN X.'],
  ['clock', 'Thi thử trực tuyến', 'Đề đa môn theo cấu trúc mới, phòng thi cho học sinh.'],
]

export default function Landing() {
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ok, setOk] = useState('')

  const home = `${window.location.origin}/`

  async function submit(e: FormEvent) {
    e.preventDefault()
    setErr('')
    setOk('')
    const em = email.trim().toLowerCase()
    if (mode === 'signup' && fullName.trim().length < 3) return setErr('Nhập họ và tên.')
    setBusy(true)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email: em, password })
        if (error) setErr(vnAuthError(error.message))
      } else if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: em,
          password,
          options: { data: { full_name: fullName.trim() }, emailRedirectTo: home },
        })
        if (error) setErr(vnAuthError(error.message))
        else if (!data.session) setOk('Đã đăng ký. Mở email, bấm link xác nhận, rồi chờ quản trị viên duyệt tài khoản.')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(em, { redirectTo: home })
        if (error) setErr(vnAuthError(error.message))
        else setOk('Đã gửi email đặt lại mật khẩu. Mở email, bấm link rồi nhập mật khẩu mới.')
      }
    } finally {
      setBusy(false)
    }
  }

  async function google() {
    setErr('')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: home } })
    if (error)
      setErr(
        /provider is not enabled|unsupported provider/i.test(error.message)
          ? 'Đăng nhập Google chưa được bật trên máy chủ (Supabase → Authentication → Providers → Google).'
          : vnAuthError(error.message),
      )
  }

  const go = (m: Mode) => (e: { preventDefault: () => void }) => {
    e.preventDefault()
    setErr('')
    setOk('')
    setMode(m)
  }

  return (
    <div className="ld">
      <div className="ld-bg" aria-hidden="true">
        <span className="ld-orb o1" />
        <span className="ld-orb o2" />
        <span className="ld-orb o3" />
        <svg className="ld-grid" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice">
          <defs>
            <pattern id="ldg" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M40 0H0V40" fill="none" stroke="rgba(255,255,255,.06)" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="400" height="400" fill="url(#ldg)" />
        </svg>
      </div>

      <main className="ld-wrap">
        <section className="ld-intro">
          <div className="ld-brand">
            <span className="ld-mark">
              <Icon name="leaf" size={22} stroke={2} />
            </span>
            <span>
              <b>Trợ lý Giáo viên Toán</b>
              <small>Tổ Toán · THPT Số 1 Tư Nghĩa</small>
            </span>
          </div>
          <h1>
            Một nơi cho mọi việc
            <br />
            <em>soạn giảng, chấm bài, luyện thi.</em>
          </h1>
          <p className="ld-lead">Bám chương trình GDPT 2018. Dữ liệu của mỗi giáo viên chỉ mình giáo viên đó xem được.</p>
          <ul className="ld-feats">
            {FEATURES.map(([ic, t, d]) => (
              <li key={t}>
                <span className="ic">
                  <Icon name={ic} size={20} />
                </span>
                <span>
                  <b>{t}</b>
                  <small>{d}</small>
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="ld-glass" aria-label="Đăng nhập">
          <h2>{mode === 'login' ? 'Đăng nhập' : mode === 'signup' ? 'Đăng ký tài khoản' : 'Quên mật khẩu'}</h2>
          <p className="ld-sub">
            {mode === 'signup'
              ? 'Sau khi đăng ký, quản trị viên của tổ duyệt thì cô/thầy mới vào được.'
              : mode === 'forgot'
                ? 'Nhập email đã đăng ký, hệ thống gửi link đặt lại mật khẩu.'
                : 'Dành cho giáo viên đã được quản trị viên duyệt.'}
          </p>

          {!supabaseConfigured && (
            <p className="ld-msg err">
              Chưa cấu hình máy chủ đăng nhập: cần khai báo VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY trên Vercel rồi Redeploy.
            </p>
          )}

          {mode !== 'forgot' && (
            <>
              <button type="button" className="ld-google" onClick={google} disabled={!supabaseConfigured}>
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.2-.1-2.3-.4-3.5z" />
                  <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
                  <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
                  <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.2-.1-2.3-.4-3.5z" />
                </svg>
                Tiếp tục với Google
              </button>
              <div className="ld-or">
                <span>hoặc dùng email</span>
              </div>
            </>
          )}

          <form onSubmit={submit}>
            {mode === 'signup' && (
              <label className="ld-field">
                <span>Họ và tên</span>
                <input value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="VD: Nguyễn Thị A" autoComplete="name" required />
              </label>
            )}
            <label className="ld-field">
              <span>Email</span>
              <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@gmail.com" autoComplete="email" required />
            </label>
            {mode !== 'forgot' && (
              <label className="ld-field">
                <span>
                  Mật khẩu
                  {mode === 'login' && (
                    <a href="#" onClick={go('forgot')}>
                      Quên mật khẩu?
                    </a>
                  )}
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  minLength={6}
                  required
                />
              </label>
            )}
            <button className="ld-submit" type="submit" disabled={busy || !supabaseConfigured}>
              {busy ? 'Đang xử lý…' : mode === 'login' ? 'Đăng nhập' : mode === 'signup' ? 'Đăng ký' : 'Gửi email đặt lại'}
            </button>
          </form>

          {err && <p className="ld-msg err">{err}</p>}
          {ok && <p className="ld-msg ok">{ok}</p>}

          <p className="ld-switch">
            {mode === 'login' ? (
              <>
                Chưa có tài khoản?{' '}
                <a href="#" onClick={go('signup')}>
                  Đăng ký
                </a>
              </>
            ) : (
              <a href="#" onClick={go('login')}>
                ← Quay lại đăng nhập
              </a>
            )}
          </p>
          <p className="ld-switch">
            Học sinh thi thử? <a href="/thi">Vào phòng thi bằng mã →</a>
          </p>
        </section>
      </main>
      <footer className="ld-foot">© {new Date().getFullYear()} Tổ Toán – THPT Số 1 Tư Nghĩa</footer>
    </div>
  )
}
