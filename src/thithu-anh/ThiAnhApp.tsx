/**
 * Phân hệ Thi thử Tiếng Anh — phía giáo viên: /thi-anh/...
 * (đăng nhập + duyệt đã kiểm tra ở RequireTeacher). Học sinh vào /de/<slug> — xem EngStudent.tsx.
 */
import { Navigate, Route, Routes } from 'react-router-dom'
import EngList from './EngList'
import EngEditor from './EngEditor'
import EngResults from './EngResults'

export default function ThiAnhApp() {
  return (
    <Routes>
      <Route index element={<EngList />} />
      <Route path=":id" element={<EngEditor />} />
      <Route path=":id/ket-qua" element={<EngResults />} />
      <Route path="*" element={<Navigate to="/thi-anh" replace />} />
    </Routes>
  )
}
