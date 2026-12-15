import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Mã phiên bản của mỗi lần build — app so với /version.json để biết đã có bản mới (xem src/shell/useAppUpdate.ts)
const BUILD_ID = `${(process.env.VERCEL_GIT_COMMIT_SHA || 'dev').slice(0, 7)}-${Date.now().toString(36)}`;

const versionFile = (): Plugin => ({
  name: 'emit-version-json',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: BUILD_ID }) });
  },
});

export default defineConfig({
  plugins: [react(), versionFile()],
  define: { __BUILD_ID__: JSON.stringify(BUILD_ID) },
  server: {
    proxy: {
      // Trong dev, npx vercel dev sẽ phục vụ /api. Nếu chạy `vite` đơn thuần,
      // trỏ tạm sang một server local khác nếu bạn tách backend riêng.
    },
  },
});
