import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import App from './App';
import './index.css';
import './shell/theme.css';
import { AuthProvider } from './cham-phieu/auth';
import { ComingSoon, Loading, RequireTeacher, RootGate } from './shell/AppShell';
import Dashboard from './shell/Dashboard';

// Phần Chấm phiếu chỉ tải khi mở /cham-phieu — các trang khác không nặng thêm
const PaperApp = lazy(() => import('./cham-phieu/PaperApp'));
const KhbdStudio = lazy(() => import('./khbd/KhbdStudio'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route
            path="/"
            element={
              <RootGate>
                <Dashboard />
              </RootGate>
            }
          />
          {/* Mọi phân hệ của giáo viên: bắt buộc đăng nhập + đã được duyệt */}
          <Route element={<RequireTeacher />}>
            <Route
              path="/khbd"
              element={
                <Suspense fallback={<Loading />}>
                  <KhbdStudio />
                </Suspense>
              }
            />
            {/* Chế độ soạn cũ (AI viết lại toàn bộ) — giữ để tra cứu, không hiện trên bảng điều khiển */}
            <Route path="/khbd/cu" element={<App />} />
            <Route
              path="/cham-phieu/*"
              element={
                <Suspense fallback={<Loading />}>
                  <PaperApp />
                </Suspense>
              }
            />
            <Route
              path="/bang-giang"
              element={
                <ComingSoon
                  title="Bảng giảng Toán"
                  phase="Đợt 3"
                  desc="Sổ tay viết tay (trước đây là NoteRenderer) với nét bút mượt, chỉnh độ to – nhỏ – mảnh của nét, kèm máy tính mô phỏng CASIO fx-580VN X. Đang được tích hợp ở đợt 3."
                />
              }
            />
            <Route
              path="/thi-thu"
              element={
                <ComingSoon
                  title="Thi thử trực tuyến đa môn"
                  phase="Đợt 4"
                  desc="Tạo đề theo môn và khối lớp (Phần I, II, III, tự luận), cấp mã phòng thi cho học sinh, thống kê tỉ lệ đúng từng câu. Đang được xây dựng ở đợt 4."
                />
              }
            />
          </Route>
          <Route path="/noterenderer" element={<Navigate to="/bang-giang" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
