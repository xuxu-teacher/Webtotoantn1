/**
 * Khu "Chấm phiếu": /cham-phieu/...
 * Đăng nhập + duyệt giáo viên đã được kiểm tra ở khung chung (src/shell/AppShell.tsx — RequireTeacher).
 */
import { NavLink, Navigate, Route, Routes } from 'react-router-dom'
import './paper.css'
import { useAuth } from './auth'
import AdminPage from './pages/AdminPage'
import ClassesPage from './pages/ClassesPage'
import BatchList from './pages/BatchList'
import BatchDetail from './pages/BatchDetail'

export default function PaperApp() {
  const { teacher } = useAuth()
  if (!teacher?.approved) return <Navigate to="/" replace />
  return (
    <div className="pg">
      <nav className="pg-sub" aria-label="Chấm phiếu">
        <NavLink to="/cham-phieu" end>
          Đợt chấm
        </NavLink>
        <NavLink to="/cham-phieu/lop">Lớp &amp; học sinh</NavLink>
        {teacher.is_admin && <NavLink to="/cham-phieu/quan-tri">Duyệt giáo viên</NavLink>}
      </nav>
      <Routes>
        <Route index element={<BatchList />} />
        <Route path="lop" element={<ClassesPage />} />
        <Route path="quan-tri" element={teacher.is_admin ? <AdminPage /> : <Navigate to="/cham-phieu" replace />} />
        <Route path=":batchId" element={<BatchDetail />} />
        <Route path="*" element={<Navigate to="/cham-phieu" replace />} />
      </Routes>
    </div>
  )
}
