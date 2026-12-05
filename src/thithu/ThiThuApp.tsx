/**
 * Phân hệ Thi thử trực tuyến đa môn — phía giáo viên: /thi-thu/...
 * (đăng nhập + duyệt đã kiểm tra ở RequireTeacher). Học sinh vào /thi/<mã phòng> — xem StudentApp.tsx.
 */
import { Navigate, Route, Routes } from 'react-router-dom'
import './thithu.css'
import ExamList from './ExamList'
import ExamEditor from './ExamEditor'
import ExamResults from './ExamResults'

export default function ThiThuApp() {
  return (
    <Routes>
      <Route index element={<ExamList />} />
      <Route path=":id" element={<ExamEditor />} />
      <Route path=":id/ket-qua" element={<ExamResults />} />
      <Route path="*" element={<Navigate to="/thi-thu" replace />} />
    </Routes>
  )
}
