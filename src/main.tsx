import React, { lazy, Suspense } from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import './index.css';
import './shell/theme.css';
import { AuthProvider } from './cham-phieu/auth';
import { FullPage, Loading, RequireTeacher, RootGate } from './shell/AppShell';
import Dashboard from './shell/Dashboard';
import UpdateBanner from './shell/useAppUpdate';

// Phần Chấm phiếu chỉ tải khi mở /cham-phieu — các trang khác không nặng thêm
const App = lazy(() => import('./App'));
const PaperApp = lazy(() => import('./cham-phieu/PaperApp'));
const KhbdStudio = lazy(() => import('./khbd/KhbdStudio'));
const ThiThuApp = lazy(() => import('./thithu/ThiThuApp'));
const StudentApp = lazy(() => import('./thithu/StudentApp'));
const ThiAnhApp = lazy(() => import('./thithu-anh/ThiAnhApp'));
const EngStudent = lazy(() => import('./thithu-anh/EngStudent'));

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <UpdateBanner />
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
            <Route path="/khbd/cu" element={<Suspense fallback={<Loading />}><App /></Suspense>} />
            <Route
              path="/cham-phieu/*"
              element={
                <Suspense fallback={<Loading />}>
                  <PaperApp />
                </Suspense>
              }
            />
            {/* Bảng viết đa năng là ứng dụng riêng (viết tay, chạy được không cần mạng) ở /bang-giang/ — mở cả trang */}
            <Route path="/bang-giang" element={<FullPage to="/bang-giang/" />} />
            <Route
              path="/thi-thu/*"
              element={
                <Suspense fallback={<Loading />}>
                  <ThiThuApp />
                </Suspense>
              }
            />
            <Route
              path="/thi-anh/*"
              element={
                <Suspense fallback={<Loading />}>
                  <ThiAnhApp />
                </Suspense>
              }
            />
          </Route>
          {/* Học sinh vào phòng thi bằng mã — KHÔNG cần đăng nhập */}
          {['/thi', '/thi/:code'].map((p) => (
            <Route
              key={p}
              path={p}
              element={
                <Suspense fallback={<Loading />}>
                  <StudentApp />
                </Suspense>
              }
            />
          ))}
          {/* Học sinh làm đề Tiếng Anh bằng link ngắn /de/<slug> — KHÔNG cần đăng nhập */}
          <Route
            path="/de/:slug"
            element={
              <Suspense fallback={<Loading />}>
                <EngStudent />
              </Suspense>
            }
          />
          <Route path="/noterenderer" element={<FullPage to="/bang-giang/" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);
