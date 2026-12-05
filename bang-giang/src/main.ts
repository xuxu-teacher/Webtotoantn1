import './styles.css';
import { App } from './app';
import { toast } from './dom';
import { t } from './i18n';
import { asset } from './base';

async function boot() {
  const root = document.getElementById('app')!;
  if (!('indexedDB' in window)) {
    root.textContent = 'Trình duyệt này không hỗ trợ lưu trữ cục bộ (IndexedDB). Hãy dùng Chrome, Edge hoặc Safari bản mới.';
    return;
  }
  const app = new App(root);
  (window as unknown as { __nr: App }).__nr = app;
  try {
    await app.start();
  } catch (e) {
    console.error(e);
    root.textContent = 'Lỗi khởi động: ' + ((e as Error)?.message || e);
    return;
  }
  registerSW();
  preloadFonts();
}

/** Tải sẵn các phông (cả bộ ký tự tiếng Việt) để service worker lưu lại, dùng được khi mất mạng */
function preloadFonts() {
  if (!navigator.onLine || !document.fonts?.load) return;
  const sample = 'Aa Ăă Ââ Đđ Êê Ôô Ơơ Ưư ạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ';
  const fams = ['Patrick Hand', 'Itim', 'Dancing Script', 'Be Vietnam Pro', 'Noto Serif'];
  setTimeout(() => {
    for (const f of fams) for (const st of ['400', '700', 'italic 400']) void document.fonts.load(`${st} 20px "${f}"`, sample).catch(() => {});
  }, 1500);
}

function registerSW() {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
  const hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.register(asset('sw.js')).then((reg) => {
    reg.addEventListener('updatefound', () => {
      const w = reg.installing;
      w?.addEventListener('statechange', () => {
        if (w.state === 'installed') {
          if (hadController) toast(t('updateReady'), 12000, { label: t('reload'), run: () => location.reload() });
          else toast(t('offlineReady'), 3500);
        }
      });
    });
  }).catch((e) => console.warn('SW', e));
}

void boot();
