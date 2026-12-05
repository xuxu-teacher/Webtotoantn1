// Hộp thoại vẽ đồ thị / bảng biến thiên / miền nghiệm rồi chèn vào trang như một ảnh.
import { copyPngToSystem, canvasToPng } from '../clip';
import { h, modal, toast } from '../dom';
import { drawFigure, type FigureSpec } from './plot';
import type { Settings } from '../settings';
import { saveSettings } from '../settings';

type Kind = 'graph' | 'bbt' | 'region';
const LAST: { kind: Kind; graph: string; bbt: string; region: string; win: string; grid: boolean; mode: 'hatch' | 'shade'; coords: boolean; names: boolean } = {
  kind: 'graph', graph: 'x^3 - 3x + 2', bbt: 'x^3 - 3x + 2', region: 'x+y<=6\n2x+y<=8\nx>=0\ny>=0', win: '', grid: false, mode: 'hatch', coords: false, names: true,
};

const num = (s: string) => { const v = parseFloat(s.replace(',', '.')); return Number.isFinite(v) ? v : undefined; };

/** Đọc "xmin; xmax; ymin; ymax" (để trống = tự động) */
function parseWin(s: string) {
  const p = s.split(/[;\s]+/).filter(Boolean).map(num);
  return { xmin: p[0], xmax: p[1], ymin: p[2], ymax: p[3] };
}

export function buildSpec(kind: Kind, text: string, win: string, grid: boolean, ropt: { mode?: 'hatch' | 'shade'; coords?: boolean; names?: boolean } = {}): FigureSpec {
  const lines = text.split(/\n/).map((s) => s.trim()).filter(Boolean);
  if (!lines.length) throw new Error('Chưa nhập biểu thức');
  const w = parseWin(win);
  if (kind === 'bbt') return { kind: 'bbt', expr: lines[0].replace(/^y\s*=\s*|^f\(x\)\s*=\s*/i, '') };
  if (kind === 'region') return { kind: 'region', ineqs: lines, ...w, mode: ropt.mode, showVertices: ropt.coords ? true : undefined, lineNames: ropt.names };
  const colors = ['#000', '#1f4fd6', '#d62828', '#138a3c'];
  return { kind: 'graph', fns: lines.slice(0, 4).map((e, i) => ({ expr: e.replace(/^y\s*=\s*|^f\(x\)\s*=\s*/i, ''), color: colors[i] })), grid, ...w };
}

export function plotDialog(onInsert: (png: Blob) => void | Promise<void>, settings?: Settings) {
  const tabs = h('div', { class: 'seg' });
  const ta = h('textarea', { class: 'plot-input', rows: 4, spellcheck: 'false' }) as HTMLTextAreaElement;
  const win = h('input', { class: 'inp small', type: 'text', placeholder: 'tự động', value: LAST.win }) as HTMLInputElement;
  const grid = h('input', { type: 'checkbox' }) as HTMLInputElement;
  grid.checked = LAST.grid;
  const help = h('p', { class: 'small-note' });
  const err = h('p', { class: 'small-note plot-err' });
  const prev = h('div', { class: 'plot-prev' });
  const winRow = h('label', null, h('span', { class: 'lbl' }, 'Khung nhìn: xmin; xmax; ymin; ymax'), win);
  const gridRow = h('label', { class: 'row' }, grid, 'Hiện lưới ô vuông');
  // tuỳ chọn miền nghiệm
  const mode = h('select', { class: 'inp small' }, h('option', { value: 'hatch', selected: LAST.mode === 'hatch' }, 'Gạch bỏ phần không thoả (như SGK)'), h('option', { value: 'shade', selected: LAST.mode === 'shade' }, 'Tô màu miền nghiệm')) as HTMLSelectElement;
  const coords = h('input', { type: 'checkbox' }) as HTMLInputElement; coords.checked = LAST.coords;
  const names = h('input', { type: 'checkbox' }) as HTMLInputElement; names.checked = LAST.names;
  const regionRow = h('div', { class: 'wt-row' }, mode, h('label', { class: 'row' }, names, 'Tên đường d₁, d₂…'), h('label', { class: 'row' }, coords, 'Ghi toạ độ các đỉnh'));
  const ropt = () => ({ mode: mode.value as 'hatch' | 'shade', coords: coords.checked, names: names.checked });
  // đọc đề từ ảnh (dán / chọn ảnh) bằng Gemini
  const imgStatus = h('span', { class: 'small-note' });
  const thumb = h('img', { class: 'plot-thumb', alt: '', hidden: true }) as HTMLImageElement;
  const fileIn = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: () => { const f = fileIn.files?.[0]; if (f) void readImage(f); fileIn.value = ''; } }) as HTMLInputElement;
  const imgRow = h('div', { class: 'wt-row plot-img' },
    h('button', { class: 'btn small', type: 'button', onclick: () => fileIn.click() }, 'Chọn ảnh đề…'), fileIn,
    h('span', { class: 'small-note' }, 'hoặc dán ảnh (Ctrl+V) — AI đọc hệ bất phương trình / hàm số trong ảnh'), thumb, imgStatus);
  const readImage = async (file: Blob) => {
    if (!settings?.geminiKey) { toast('Cần khoá Gemini: vào Cài đặt (bánh răng) › Khoá Gemini', 7000); return; }
    if (!navigator.onLine) { toast('Cần có mạng để AI đọc ảnh'); return; }
    thumb.src = URL.createObjectURL(file); thumb.hidden = false;
    imgStatus.textContent = 'AI đang đọc ảnh…';
    try {
      const r = await readMathFromImage(file, LAST.kind, settings);
      ta.value = r; LAST[LAST.kind] = r; redraw();
      imgStatus.textContent = 'Đã đọc xong — kiểm tra lại các dòng ở trên.';
    } catch (e) { imgStatus.textContent = ''; toast((e as Error).message, 7000); }
  };
  const onPaste = (e: ClipboardEvent) => {
    const f = [...(e.clipboardData?.files ?? [])].find((x) => x.type.startsWith('image/'));
    if (f && body.isConnected) { e.preventDefault(); void readImage(f); }
  };
  document.addEventListener('paste', onPaste);
  let canvas: HTMLCanvasElement | null = null;
  const HELP: Record<Kind, string> = {
    graph: 'Mỗi dòng một hàm số (tối đa 4), ví dụ: x^3 - 3x + 2, (2x - 1)/(x + 1), sqrt(x), ln(x), 2^x, sin(x). Đồ thị tự đánh dấu tiệm cận.',
    bbt: 'Nhập một hàm số, ví dụ: x^3 - 3x^2 + 1 hoặc (x^2 + x + 1)/(x - 1). Bảng được tính tự động (cực trị, giới hạn, tiệm cận đứng).',
    region: 'Mỗi dòng một (hoặc nhiều, ngăn bằng ;) bất phương trình bậc nhất hai ẩn, không cần dấu cách: x+y<=6, 2x-y>1, 0<=x<=3, y≥x/2+1, cả dạng LaTeX \\le \\geq. Bờ nét đứt khi không lấy dấu bằng.',
  };
  let started = false;
  const setKind = (k: Kind) => {
    if (started) LAST[LAST.kind] = ta.value;
    started = true;
    LAST.kind = k;
    ta.value = LAST[k];
    help.textContent = HELP[k];
    tabs.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === k));
    winRow.style.display = k === 'bbt' ? 'none' : '';
    gridRow.style.display = k === 'graph' ? '' : 'none';
    regionRow.style.display = k === 'region' ? '' : 'none';
    redraw();
  };
  let timer = 0;
  const redraw = () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      try {
        canvas = drawFigure(buildSpec(LAST.kind, ta.value, win.value, grid.checked, ropt()), 2);
        canvas.style.maxWidth = '100%'; canvas.style.height = 'auto'; canvas.style.width = Math.min(canvas.width / 2, 460) + 'px';
        prev.replaceChildren(canvas);
        err.textContent = '';
      } catch (e) {
        canvas = null; prev.replaceChildren();
        err.textContent = (e as Error).message;
      }
    }, 200);
  };
  for (const [k, l] of [['graph', 'Đồ thị'], ['bbt', 'Bảng biến thiên'], ['region', 'Miền nghiệm']] as const) {
    tabs.append(h('button', { type: 'button', class: 'seg-b', 'data-k': k, onclick: () => setKind(k) }, l));
  }
  ta.addEventListener('input', redraw);
  win.addEventListener('input', redraw);
  grid.addEventListener('change', redraw);
  for (const el of [mode, coords, names]) el.addEventListener('change', redraw);
  const body = h('div', { class: 'sd-body' },
    h('div', { class: 'form' }, tabs, imgRow, h('label', null, h('span', { class: 'lbl' }, 'Biểu thức'), ta), help, regionRow, winRow, gridRow),
    h('div', { class: 'sd-right' }, err, prev));
  modal('Đồ thị – Bảng biến thiên – Miền nghiệm', body, [
    { label: 'Huỷ' },
    {
      label: 'Sao chép ảnh (dán vào Word)', run: () => {
        let c: HTMLCanvasElement;
        try { c = drawFigure(buildSpec(LAST.kind, ta.value, win.value, grid.checked, ropt()), 2); }
        catch (e) { err.textContent = (e as Error).message; return false; }
        void copyPngToSystem(canvasToPng(c, 192), { w: c.width, h: c.height }).then((ok) => toast(ok ? 'Đã chép ảnh — mở Word và bấm Ctrl+V' : 'Trình duyệt không cho chép ảnh', 1800));
        return false;
      },
    },
    {
      label: 'Chèn vào trang', primary: true, run: async () => {
        LAST[LAST.kind] = ta.value; LAST.win = win.value; LAST.grid = grid.checked; Object.assign(LAST, { mode: mode.value, coords: coords.checked, names: names.checked });
        // vẽ lại ngay (không chờ hẹn giờ)
        try { canvas = drawFigure(buildSpec(LAST.kind, ta.value, win.value, grid.checked, ropt()), 2); }
        catch (e) { err.textContent = (e as Error).message; return false; }
        const blob = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/png'));
        if (!blob) { toast('Không tạo được ảnh'); return false; }
        await onInsert(blob);
      },
    },
  ], { wide: true });
  (body.closest('.modal') as HTMLElement | null)?.classList.add('xwide');
  // gỡ bộ nghe dán ảnh khi đóng hộp thoại
  const obs = new MutationObserver(() => { if (!body.isConnected) { document.removeEventListener('paste', onPaste); obs.disconnect(); } });
  obs.observe(document.body, { childList: true });
  ta.addEventListener('keydown', (e) => e.stopPropagation());
  setKind(LAST.kind);
}

/** Gemini đọc ảnh đề: trả về các dòng biểu thức đúng cú pháp của hộp thoại */
async function readMathFromImage(file: Blob, kind: Kind, settings: Settings): Promise<string> {
  const g = await import('../ai/gemini');
  if (!settings.geminiModel) { settings.geminiModel = g.pickDefaultModel(await g.listModels(settings.geminiKey)); void saveSettings(settings); }
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const ctx = c.getContext('2d')!; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const b64 = c.toDataURL('image/jpeg', 0.88).split(',')[1];
  const ask = kind === 'region'
    ? 'Ảnh chứa một hệ bất phương trình bậc nhất hai ẩn (có thể nằm trong một bài toán). Liệt kê từng bất phương trình của hệ, mỗi phần tử một bất phương trình, viết ASCII không dấu cách: dùng <=, >=, <, >, *, /, phân số viết (a)/(b); bất phương trình kép giữ nguyên dạng 0<=x<=3. Nếu ẩn không phải x, y thì đổi ẩn thứ nhất thành x, ẩn thứ hai thành y và ghi chú trong "note".'
    : kind === 'bbt'
      ? 'Ảnh chứa đề bài có một hàm số y = f(x). Trả về đúng biểu thức của f(x) (một phần tử), viết ASCII: x^3-3*x+2, (2*x-1)/(x+1), sqrt(x), ln(x), exp(x).'
      : 'Ảnh chứa đề bài có (các) hàm số y = f(x). Trả về biểu thức của từng hàm (tối đa 4), viết ASCII: x^3-3*x+2, (2*x-1)/(x+1), sqrt(x), ln(x), exp(x).';
  const r = await g.callJSON<{ items: string[]; note?: string }>(settings.geminiKey, settings.geminiModel, [{ text: ask }, { inline_data: { mime_type: 'image/jpeg', data: b64 } }],
    { type: 'OBJECT', properties: { items: { type: 'ARRAY', items: { type: 'STRING' } }, note: { type: 'STRING' } }, required: ['items'] }, undefined, 0, 'low', 4096);
  const items = (r.items ?? []).map((x) => x.trim()).filter(Boolean);
  if (!items.length) throw new Error('AI không tìm thấy ' + (kind === 'region' ? 'hệ bất phương trình' : 'hàm số') + ' trong ảnh');
  if (r.note) toast(r.note, 7000);
  return items.join('\n');
}
