/**
 * Khung chung sau đăng nhập: thanh điều hướng (tên giáo viên + Đăng xuất) và chốt chặn đăng nhập.
 *  - RequireTeacher: chưa đăng nhập -> về trang đầu; đã đăng nhập nhưng chưa được duyệt -> màn chờ duyệt.
 *    Mọi phân hệ của giáo viên đều đi qua chốt này, kể cả khi gõ thẳng URL.
 */
import { useEffect } from 'react'
import type { ReactNode } from 'react'
import { Link, NavLink, Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../cham-phieu/auth'
import { supabaseConfigured } from '../cham-phieu/lib/supabase'
import { NewPasswordPage } from '../cham-phieu/pages/LoginPage'
import Icon from './icons'
import Landing from './Landing'

export function Loading() {
  return (
    <div className="sh-center">
      <span className="sh-spin" aria-hidden="true" />
      <p>Đang tải…</p>
    </div>
  )
}

function TopNav() {
  const { teacher, session, signOut } = useAuth()
  const inEng = useLocation().pathname.startsWith('/thi-anh')
  const name = teacher?.full_name || session?.user.email || ''
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(-2)
      .map((w) => w[0])
      .join('')
      .toUpperCase() || 'GV'
  return (
    <header className="sh-top">
      <Link to="/" className="sh-brand" title="Bảng điều khiển">
        <span className="sh-mark">
          <Icon name="leaf" size={18} stroke={2} />
        </span>
        <span className="sh-brand-t">
          Trợ lý Giáo viên<small>THPT Số 1 Tư Nghĩa</small>
        </span>
      </Link>
      {teacher?.approved && (
        <nav className="sh-nav">
          <NavLink to="/" end>
            Bảng điều khiển
          </NavLink>
          <NavLink to="/khbd">Soạn KHBD</NavLink>
          <NavLink to="/cham-phieu">Chấm phiếu</NavLink>
          <NavLink to="/thi-thu" className={({ isActive }) => (isActive || inEng ? 'active' : '')}>
            Thi thử
          </NavLink>
          <a href="/bang-giang/">Bảng viết</a>
        </nav>
      )}
      <div className="sh-user">
        <span className="sh-avatar" aria-hidden="true">
          {initials}
        </span>
        <span className="sh-name" title={session?.user.email || ''}>
          {name}
        </span>
        <button type="button" className="sh-out" onClick={signOut} title="Đăng xuất">
          <Icon name="logout" size={18} />
          <span>Đăng xuất</span>
        </button>
      </div>
    </header>
  )
}

function Waiting() {
  const { teacher, session, reloadTeacher, loadError } = useAuth()
  if (!teacher && loadError)
    return (
      <div className="sh-page">
        <div className="sh-card narrow">
          <h2>Chưa tải được hồ sơ giáo viên</h2>
          <p>{loadError}</p>
          <button className="sh-btn" onClick={reloadTeacher}>
            Thử lại
          </button>
        </div>
      </div>
    )
  return (
    <div className="sh-page">
      <div className="sh-card narrow">
        <h2>Tài khoản đang chờ duyệt</h2>
        <p>
          Tài khoản <b>{teacher?.email || session?.user.email}</b> đã đăng ký. Quản trị viên của tổ cần bấm <b>Duyệt</b> thì cô/thầy mới
          dùng được các tiện ích.
        </p>
        {!teacher && <p className="sh-err">Chưa thấy hồ sơ giáo viên trên máy chủ — quản trị viên cần chạy file supabase/schema_cham_phieu.sql.</p>}
        <button className="sh-btn" onClick={reloadTeacher}>
          Kiểm tra lại
        </button>
      </div>
    </div>
  )
}

/** Trang gốc "/": chưa đăng nhập -> Landing; đăng nhập rồi -> khung + Bảng điều khiển */
export function RootGate({ children }: { children: ReactNode }) {
  const { session, teacher, loading, recovery } = useAuth()
  const from = (useLocation().state as { from?: string } | null)?.from
  if (!supabaseConfigured) return <Landing />
  if (loading) return <Loading />
  if (recovery && session)
    return (
      <div className="sh">
        <TopNav />
        <NewPasswordPage />
      </div>
    )
  if (!session) return <Landing />
  // vừa đăng nhập sau khi mở thẳng một phân hệ → quay lại đúng trang đó
  if (from && from !== '/' && teacher?.approved) return <Navigate to={from} replace />
  return (
    <div className="sh">
      <TopNav />
      {!teacher || !teacher.approved ? <Waiting /> : children}
    </div>
  )
}

/** Bọc các phân hệ: bắt buộc đăng nhập + được duyệt */
export function RequireTeacher() {
  const { session, teacher, loading, recovery } = useAuth()
  const loc = useLocation()
  if (!supabaseConfigured) return <Navigate to="/" replace />
  if (loading) return <Loading />
  if (!session) return <Navigate to="/" replace state={{ from: loc.pathname }} />
  if (recovery) return <Navigate to="/" replace />
  return (
    <div className="sh">
      <TopNav />
      {!teacher || !teacher.approved ? <Waiting /> : <Outlet />}
    </div>
  )
}

/** Phân hệ đang phát triển ở đợt sau */
export function ComingSoon({ title, phase, desc }: { title: string; phase: string; desc: string }) {
  return (
    <div className="sh-page">
      <div className="sh-card narrow soon">
        <span className="db-tag soon">{phase}</span>
        <h2>{title}</h2>
        <p>{desc}</p>
        <Link to="/" className="sh-btn">
          ← Về bảng điều khiển
        </Link>
      </div>
    </div>
  )
}

/** Chuyển hẳn sang một ứng dụng tĩnh khác cùng tên miền (tải lại cả trang) */
export function FullPage({ to }: { to: string }) {
  useEffect(() => {
    window.location.replace(to)
  }, [to])
  return <Loading />
}
