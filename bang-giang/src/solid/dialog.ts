// Hộp thoại dựng hình không gian: khối cơ bản + lệnh dựng thêm (điểm, thiết diện, kí hiệu, đường tròn, mặt cầu…),
// đủ góc nhìn (SGK, chính diện, từ trên, bên, đẳng cự, xoay tự do), kéo tên điểm, bấm điểm để chèn tên.
// Hình đã chèn giữ lại mô tả (meta) để mở ra sửa tiếp.
import { h, modal, toast } from '../dom';
import { copyPngToSystem, canvasToPng } from '../clip';
import { buildScene, BASE_NAMES, BASE_SIZE, SOLID_NAMES, type SolidSpec, type SolidKind, type BaseKind } from './model';
import { renderSceneEx, DEFAULT_VIEW, type View, type Layout } from './render';

export interface SolidStyle { lineWidth: number; labelSize: number; hidden: 'dash' | 'hide'; dotAll: boolean; size: number }
export interface SolidDoc { v: 1; spec: SolidSpec; view: View; style: SolidStyle; offsets: Record<string, [number, number]> }

const DEFAULT_STYLE: SolidStyle = { lineWidth: 1.5, labelSize: 19, hidden: 'dash', dotAll: false, size: 460 };
const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

let LAST: SolidDoc = {
  v: 1,
  spec: { kind: 'pyramid', names: 'S.ABCD', base: 'square', foot: 'A', a: 2, b: 3, h: 3, extra: '' },
  view: { ...DEFAULT_VIEW }, style: { ...DEFAULT_STYLE }, offsets: {},
};

/** Kiểm tra meta của ảnh có phải hình không gian sửa được không */
export function isSolidDoc(x: unknown): x is SolidDoc {
  const d = x as SolidDoc | null;
  return !!d && d.v === 1 && !!d.spec && !!d.view && typeof d.spec.kind === 'string';
}

const DEF_NAMES: Partial<Record<SolidKind, (n: number) => string>> = {
  pyramid: (n) => 'S.' + 'ABCDEF'.slice(0, n),
  prism: (n) => { const b = 'ABCDEF'.slice(0, n); return `${b}.${b.split('').map((x) => x + "'").join('')}`; },
  pfrustum: (n) => { const b = 'ABCDEF'.slice(0, n); return `${b}.${b.split('').map((x) => x + "'").join('')}`; },
  box: () => "ABCD.A'B'C'D'",
  tetra: () => 'ABCD',
};

/** Mẫu lệnh dựng thêm */
const TEMPLATES: [string, string][] = [
  ['Trung điểm', 'M = trung điểm SC'],
  ['Điểm chia đoạn (SN = ⅓SB)', 'N = SB(1/3)'],
  ['Trọng tâm', 'G = trọng tâm SAB'],
  ['Tâm của đáy (giao hai đường chéo)', 'O = tâm ABCD'],
  ['Giao hai đường thẳng', 'I = giao AC BD'],
  ['Giao đường thẳng với mặt phẳng', 'K = giao SO (AMN)'],
  ['Hình chiếu lên đường thẳng', 'H = hình chiếu A lên SB'],
  ['Hình chiếu lên mặt phẳng', 'H = hình chiếu A lên (SBC)'],
  ['Đối xứng qua điểm / đường / mặt', "A' = đối xứng A qua O"],
  ['Tâm đường tròn ngoại tiếp', 'I = tâm ngoại tiếp SAB'],
  ['Trực tâm / tâm nội tiếp', 'H = trực tâm ABC'],
  ['Điểm theo vectơ', 'E = A + C - B'],
  ['Điểm theo toạ độ (x; y; z)', 'P(1;2;3)'],
  ['Nối đoạn thẳng', 'nối AM, SO'],
  ['Kéo dài đường thẳng', 'kéo dài AB, CD'],
  ['Luôn nét đứt / mũi tên', '~AB, SH>'],
  ['Thiết diện qua 3 điểm', 'thiết diện (MNP)'],
  ['Thiết diện qua điểm, song song mặt phẳng', 'thiết diện qua M song song (SBC)'],
  ['Thiết diện chứa đường, song song đường', 'thiết diện qua MN song song SC'],
  ['Tô màu một mặt', 'tô SAC màu đỏ'],
  ['Kí hiệu góc vuông (đỉnh ở giữa)', 'vuông SAB'],
  ['Kí hiệu góc (1–3 cung)', 'góc SBA 2'],
  ['Đoạn bằng nhau (gạch)', 'bằng SA, SB'],
  ['Đường tròn ngoại tiếp', 'đường tròn ngoại tiếp ABC'],
  ['Đường tròn tâm, bán kính, trong mặt phẳng', 'đường tròn tâm O bán kính 1 (ABC)'],
  ['Mặt cầu ngoại tiếp (có xích đạo)', 'mặt cầu ngoại tiếp, xích đạo'],
  ['Mặt cầu tâm I qua điểm', 'mặt cầu tâm I qua S'],
  ['Ghi chữ cạnh đoạn / điểm', 'chữ "a" AB'],
  ['Ẩn tên điểm', 'ẩn O'],
  ['Ẩn cạnh', 'ẩn cạnh AC'],
];

const HELP = `<b>Mỗi dòng một lệnh.</b> Tên điểm là chữ in hoa, có thể kèm số hoặc phẩy trên (A1, A'). Nét khuất tự xác định và vẽ đứt.
<ul>
<li><b>Điểm:</b> <code>M = trung điểm SC</code> · <code>N = SB(1/3)</code> (SN = ⅓SB) · <code>G = trọng tâm SAB</code> · <code>O = tâm ABCD</code> · <code>I = giao AC BD</code> · <code>K = giao SO (AMN)</code> · <code>H = hình chiếu A lên SB</code> / <code>lên (SBC)</code> · <code>A' = đối xứng A qua O</code> / <code>qua BD</code> / <code>qua (SBD)</code> · <code>I = tâm ngoại tiếp SAB</code> · <code>H = trực tâm ABC</code> · <code>J = tâm nội tiếp ABC</code> · <code>E = A + C - B</code>, <code>T = A + 2(B - A)</code> · <code>P(1;2;3)</code> (Ox hướng về người xem, Oy sang phải, Oz lên trên).</li>
<li><b>Đoạn:</b> <code>nối AM, SO</code> hoặc chỉ <code>AM, SO</code> · <code>SAB</code> (khép kín) · <code>~AB</code> luôn đứt · <code>=AB</code> luôn liền · <code>SH&gt;</code> mũi tên · <code>kéo dài AB</code>.</li>
<li><b>Thiết diện:</b> <code>thiết diện (MNP)</code> · <code>thiết diện qua M song song (SBC)</code> · <code>thiết diện qua MN song song SC</code> · <code>thiết diện qua M vuông góc SC</code>. Đỉnh mới tự đặt tên; muốn đặt tên: <code>thiết diện (MNP): E, F</code>.</li>
<li><b>Kí hiệu:</b> <code>vuông SAB</code> (góc vuông tại A) · <code>góc SBA 2</code> (2 cung) · <code>bằng SA, SB</code>, <code>bằng 2: AB, CD</code>.</li>
<li><b>Đường tròn, mặt cầu:</b> <code>đường tròn ngoại tiếp ABC</code> · <code>đường tròn tâm O bán kính 2 (ABC)</code> · <code>đường tròn tâm O qua A</code> · <code>đường tròn đường kính AB</code> · <code>mặt cầu ngoại tiếp, xích đạo</code> · <code>mặt cầu tâm I bán kính √3</code> · <code>mặt cầu đường kính SC</code>.</li>
<li><b>Khác:</b> <code>tô SAC</code> · <code>chữ "a" AB</code> · <code>ẩn O</code> · <code>ẩn cạnh AC</code>. Thêm <code>màu đỏ</code> (xanh, lục, cam, tím, xám…) cuối dòng để tô màu.</li>
</ul>`;

/** Góc nhìn có sẵn */
const PRESETS: [string, Partial<View>][] = [
  ['SGK', { mode: 'sgk', angle: 40, k: 0.55, yaw: 0, elev: 18 }],
  ['SGK 30°', { mode: 'sgk', angle: 30, k: 0.6, yaw: 0, elev: 18 }],
  ['Chính diện', { mode: 'free', yaw: 0, elev: 0 }],
  ['Từ trên', { mode: 'free', yaw: 0, elev: 89.9 }],
  ['Bên', { mode: 'free', yaw: -90, elev: 0 }],
  ['Đẳng cự', { mode: 'free', yaw: -45, elev: 35.26 }],
  ['Xoay tự do', { mode: 'free', yaw: -25, elev: 20 }],
];

const ORTHO_KINDS: SolidKind[] = ['cylinder', 'cone', 'frustum', 'sphere', 'revolve'];

export function solidDialog(onInsert: (png: Blob, doc: SolidDoc) => void | Promise<void>, initial?: SolidDoc) {
  const doc: SolidDoc = clone(initial && isSolidDoc(initial) ? initial : LAST);
  doc.style = { ...DEFAULT_STYLE, ...(doc.style ?? {}) };
  doc.offsets = doc.offsets ?? {};
  const { spec, view, style } = doc;

  const num = (key: keyof SolidSpec, label: string, step = '0.5') => {
    const i = h('input', { class: 'inp small num', type: 'number', step, min: '0', value: String(spec[key] ?? '') }) as HTMLInputElement;
    i.addEventListener('input', () => { const v = parseFloat(i.value); (spec as unknown as Record<string, unknown>)[key] = Number.isFinite(v) ? v : undefined; redraw(); });
    return h('label', { class: 'sd-f' }, h('span', { class: 'lbl' }, label), i);
  };
  const kindSel = h('select', { class: 'inp', 'data-k': 'kind' }, (Object.keys(SOLID_NAMES) as SolidKind[]).map((k) => h('option', { value: k, selected: spec.kind === k }, SOLID_NAMES[k]))) as HTMLSelectElement;
  const baseSel = h('select', { class: 'inp' }, (Object.keys(BASE_NAMES) as BaseKind[]).map((k) => h('option', { value: k, selected: spec.base === k }, BASE_NAMES[k]))) as HTMLSelectElement;
  const names = h('input', { class: 'inp', value: spec.names ?? '', placeholder: 'S.ABCD' }) as HTMLInputElement;
  const foot = h('input', { class: 'inp', value: !spec.foot || spec.foot === 'center' ? 'tâm đáy' : spec.foot, placeholder: 'tâm đáy · A · AB' }) as HTMLInputElement;
  const expr = h('input', { class: 'inp', value: spec.expr ?? 'sqrt(x)', placeholder: 'sqrt(x)' }) as HTMLInputElement;
  const extra = h('textarea', { class: 'inp plot-input sd-extra', rows: 8, spellcheck: 'false' }) as HTMLTextAreaElement;
  extra.value = spec.extra ?? '';
  let selS = extra.value.length, selE = selS;
  const chk = (key: 'oblique' | 'regular' | 'showHeight', label: string, def: boolean) => {
    const i = h('input', { type: 'checkbox' }) as HTMLInputElement;
    i.checked = spec[key] ?? def;
    i.addEventListener('change', () => { spec[key] = i.checked; redraw(); });
    return h('label', { class: 'row' }, i, label);
  };
  const fields: Record<string, HTMLElement> = {
    base: h('label', null, h('span', { class: 'lbl' }, 'Đáy'), baseSel),
    names: h('label', null, h('span', { class: 'lbl' }, 'Tên đỉnh'), names),
    foot: h('label', null, h('span', { class: 'lbl' }, 'Chân đường cao (tâm đáy, tên một đỉnh, hoặc trung điểm cạnh vd AB)'), foot),
    a: num('a', 'a'), b: num('b', 'b'), c: num('c', 'Cao c'), h: num('h', 'Chiều cao h'), r: num('r', 'Bán kính r'), r2: num('r2', 'Bán kính trên r₂'),
    k: num('k', 'Tỉ số đáy nhỏ / đáy lớn', '0.1'),
    expr: h('label', null, h('span', { class: 'lbl' }, 'Hàm số y = f(x)'), expr), x1: num('x1', 'x từ', '0.5'), x2: num('x2', 'đến', '0.5'),
    oblique: chk('oblique', 'Hình xiên', false), regular: chk('regular', 'Tứ diện đều', true), showHeight: chk('showHeight', 'Vẽ đường cao / trục / bán kính', true),
  };
  const SHOW: Record<SolidKind, string[]> = {
    pyramid: ['names', 'base', 'a', 'b', 'h', 'foot', 'showHeight'], tetra: ['names', 'regular', 'a', 'h'], prism: ['names', 'base', 'a', 'b', 'h', 'oblique', 'showHeight'],
    pfrustum: ['names', 'base', 'a', 'b', 'h', 'k', 'foot'],
    box: ['names', 'a', 'b', 'c', 'oblique'], cylinder: ['r', 'h', 'showHeight'], cone: ['r', 'h', 'showHeight'], frustum: ['r', 'r2', 'h', 'showHeight'], sphere: ['r', 'showHeight'],
    revolve: ['expr', 'x1', 'x2'], oxyz: [], none: [],
  };

  // ----- mẫu lệnh & hướng dẫn -----
  const tplSel = h('select', { class: 'inp', 'aria-label': 'Chèn lệnh mẫu' },
    h('option', { value: '' }, '＋ Chèn lệnh mẫu…'), TEMPLATES.map(([l, c], i) => h('option', { value: String(i), title: c }, `${l} — ${c}`))) as HTMLSelectElement;
  tplSel.addEventListener('change', () => {
    const t = TEMPLATES[+tplSel.value];
    tplSel.value = '';
    if (!t) return;
    const v = extra.value;
    const nl = v && !v.endsWith('\n') ? '\n' : '';
    extra.value = v + nl + t[1];
    extra.focus();
    const end = extra.value.length;
    extra.setSelectionRange(end, end); selS = selE = end;
    spec.extra = extra.value; redraw();
  });
  const help = h('details', { class: 'sd-help' }, h('summary', null, 'Cú pháp lệnh dựng hình'));
  const helpBody = h('div', { class: 'small-note' }); helpBody.innerHTML = HELP; help.append(helpBody);

  // ----- góc nhìn -----
  const presetRow = h('div', { class: 'sd-presets' });
  PRESETS.forEach(([l, v]) => presetRow.append(h('button', { type: 'button', class: 'btn small', onclick: () => { Object.assign(view, v); syncView(); redraw(true); } }, l)));
  const slider = (key: keyof View, label: string, min: number, max: number, step: number, fmt: (v: number) => string) => {
    const r = h('input', { type: 'range', min: String(min), max: String(max), step: String(step), class: 'sd-range' }) as HTMLInputElement;
    const out = h('span', { class: 'sd-val' });
    const set = () => { r.value = String(view[key]); out.textContent = fmt(view[key] as number); };
    r.addEventListener('input', () => { (view as unknown as Record<string, number>)[key] = parseFloat(r.value); out.textContent = fmt(view[key] as number); draw(1); });
    r.addEventListener('change', () => redraw(true));
    const el = h('label', { class: 'sd-slide' }, h('span', { class: 'lbl' }, label), r, out);
    return { el, set };
  };
  const sAngle = slider('angle', 'Góc xiên', 10, 80, 1, (v) => `${Math.round(v)}°`);
  const sK = slider('k', 'Tỉ lệ rút gọn', 0.3, 1, 0.05, (v) => v.toFixed(2));
  const sYaw = slider('yaw', 'Xoay ngang', -180, 180, 1, (v) => `${Math.round(v)}°`);
  const sElev = slider('elev', 'Góc nhìn xuống', -89, 89.9, 0.5, (v) => `${Math.round(v)}°`);
  const modeSeg = h('div', { class: 'seg' });
  for (const [m, l] of [['sgk', 'Chiếu xiên (SGK)'], ['free', 'Chiếu vuông góc']] as const) modeSeg.append(h('button', { type: 'button', class: 'seg-b', 'data-m': m, onclick: () => { view.mode = m; syncView(); redraw(true); } }, l));
  const syncView = () => {
    const ortho = view.mode === 'free' || ORTHO_KINDS.includes(spec.kind);
    modeSeg.querySelectorAll('button').forEach((b) => b.classList.toggle('on', (b as HTMLElement).dataset.m === view.mode));
    sAngle.el.style.display = sK.el.style.display = ortho ? 'none' : '';
    sElev.el.style.display = ortho ? '' : 'none';
    for (const s of [sAngle, sK, sYaw, sElev]) s.set();
  };

  // ----- kiểu vẽ -----
  const lwSel = h('select', { class: 'inp small' }, [1, 1.25, 1.5, 2, 2.5].map((v) => h('option', { value: String(v), selected: style.lineWidth === v }, String(v)))) as HTMLSelectElement;
  lwSel.addEventListener('change', () => { style.lineWidth = parseFloat(lwSel.value); redraw(true); });
  const fsSel = h('select', { class: 'inp small' }, [14, 16, 19, 22, 26].map((v) => h('option', { value: String(v), selected: style.labelSize === v }, String(v)))) as HTMLSelectElement;
  fsSel.addEventListener('change', () => { style.labelSize = parseInt(fsSel.value, 10); redraw(true); });
  const hidSel = h('select', { class: 'inp small' }, h('option', { value: 'dash', selected: style.hidden === 'dash' }, 'Vẽ nét đứt'), h('option', { value: 'hide', selected: style.hidden === 'hide' }, 'Ẩn hẳn')) as HTMLSelectElement;
  hidSel.addEventListener('change', () => { style.hidden = hidSel.value as SolidStyle['hidden']; redraw(true); });
  const dotChk = h('input', { type: 'checkbox' }) as HTMLInputElement;
  dotChk.checked = style.dotAll;
  dotChk.addEventListener('change', () => { style.dotAll = dotChk.checked; redraw(true); });
  const sizeR = h('input', { type: 'range', min: '280', max: '900', step: '20', value: String(style.size), class: 'sd-range' }) as HTMLInputElement;
  sizeR.addEventListener('change', () => { style.size = parseInt(sizeR.value, 10); redraw(true); });
  const styleRow = h('div', { class: 'sd-style' },
    h('label', null, h('span', { class: 'lbl' }, 'Nét'), lwSel), h('label', null, h('span', { class: 'lbl' }, 'Cỡ chữ'), fsSel),
    h('label', null, h('span', { class: 'lbl' }, 'Nét khuất'), hidSel), h('label', { class: 'sd-slide' }, h('span', { class: 'lbl' }, 'Cỡ ảnh'), sizeR),
    h('label', { class: 'row' }, dotChk, 'Chấm mọi điểm'));

  const warn = h('p', { class: 'small-note plot-err' });
  const prev = h('div', { class: 'plot-prev sd-prev', title: 'Kéo để xoay · kéo tên điểm để dời · bấm vào điểm để chèn tên' });
  const resetLabels = h('button', { class: 'btn small', type: 'button', onclick: () => { doc.offsets = {}; redraw(true); } }, 'Đặt lại vị trí tên');

  const sync = () => {
    const k = spec.kind;
    for (const [key, el] of Object.entries(fields)) el.style.display = SHOW[k].includes(key) ? '' : 'none';
    const nb = spec.base ? BASE_SIZE[spec.base] : 4;
    fields.b.style.display = (SHOW[k].includes('b') && spec.base && /rect|para|tri-right|tri-iso|^tri$/.test(spec.base)) || (k === 'box') ? '' : 'none';
    fields.h.style.display = SHOW[k].includes('h') && !(k === 'tetra' && (spec.regular ?? true)) ? '' : 'none';
    extra.placeholder = k === 'oxyz' ? 'A(1;2;3)\nB(2;-1;0)\nnối AB\nchiếu' : k === 'none' ? 'A(0;0;0) B(3;0;0) C(0;3;0) S(0;0;3)\nnối SABC, SA, SB, SC' : 'M = trung điểm SC\nnối AM, AC';
    if (DEF_NAMES[k] && !names.value.trim()) { names.value = DEF_NAMES[k]!(k === 'box' ? 4 : k === 'tetra' ? 3 : nb); spec.names = names.value; }
    syncView();
  };

  let canvas: HTMLCanvasElement | null = null;
  let layout: Layout | null = null;
  let timer = 0;
  const draw = (scale: number) => {
    try {
      const { scene } = buildScene(spec);
      const r = renderSceneEx(scene, view, { scale, width: style.size, lineWidth: style.lineWidth, labelSize: style.labelSize, hiddenMode: style.hidden, dotAll: style.dotAll, labelOffsets: doc.offsets });
      canvas = r.canvas; layout = r.layout;
      canvas.style.width = Math.min(r.layout.W, 470) + 'px'; canvas.style.height = 'auto'; canvas.style.maxWidth = '100%';
      prev.replaceChildren(canvas);
      const notes = [...scene.warnings];
      if (scene.orthoOnly && view.mode === 'sgk') notes.push('Khối tròn xoay luôn vẽ bằng phép chiếu vuông góc.');
      warn.textContent = notes.join(' · ');
    } catch (e) { canvas = null; layout = null; prev.replaceChildren(); warn.textContent = (e as Error).message; }
  };
  const redraw = (now = false) => { clearTimeout(timer); if (now) draw(1.5); else timer = window.setTimeout(() => draw(1.5), 150); };

  kindSel.addEventListener('change', () => {
    spec.kind = kindSel.value as SolidKind;
    names.value = ''; spec.names = '';
    if ((spec.kind === 'pyramid' || spec.kind === 'pfrustum') && !spec.foot) { spec.foot = 'center'; foot.value = 'tâm đáy'; }
    if (spec.kind === 'oxyz' && !extra.value.trim()) { extra.value = 'A(1;2;3)\nB(2;-1;1)\nnối AB\nchiếu'; spec.extra = extra.value; }
    if (spec.kind === 'none' && !extra.value.trim()) { extra.value = 'A(0;0;0) B(3;0;0) C(0;3;0) S(0;0;3)\nnối SABC, SA, SB, SC'; spec.extra = extra.value; }
    if (ORTHO_KINDS.includes(spec.kind) && Math.abs(view.elev) < 5) view.elev = 18;
    if (spec.kind === 'oxyz' && view.mode === 'free' && Math.abs(view.elev) < 5 && Math.abs(view.yaw) < 5) Object.assign(view, { yaw: -30, elev: 20 });
    doc.offsets = {};
    sync(); redraw(true);
  });
  baseSel.addEventListener('change', () => {
    spec.base = baseSel.value as BaseKind;
    if (DEF_NAMES[spec.kind]) { names.value = DEF_NAMES[spec.kind]!(BASE_SIZE[spec.base]); spec.names = names.value; }
    sync(); redraw();
  });
  names.addEventListener('input', () => { spec.names = names.value; redraw(); });
  foot.addEventListener('input', () => { spec.foot = /tâm/i.test(foot.value) || !foot.value.trim() ? 'center' : foot.value.trim(); redraw(); });
  expr.addEventListener('input', () => { spec.expr = expr.value; redraw(); });
  extra.addEventListener('input', () => { spec.extra = extra.value; redraw(); });
  for (const el of [extra, names, foot, expr]) el.addEventListener('keydown', (e) => e.stopPropagation());

  // ----- tương tác trên hình: xoay, kéo tên, bấm chọn điểm -----
  const local = (e: PointerEvent) => {
    if (!canvas || !layout) return null;
    const r = canvas.getBoundingClientRect();
    const k = layout.W / r.width;
    return { x: (e.clientX - r.left) * k, y: (e.clientY - r.top) * k, k };
  };
  type Drag = { x: number; y: number; yaw: number; elev: number; moved: boolean; label?: string; off0?: [number, number]; pick?: string };
  let drag: Drag | null = null;
  let raf = 0;
  const hitLabel = (p: { x: number; y: number }) => layout?.labels.find((l) => Math.abs(p.x - l.x) <= l.w / 2 + 3 && Math.abs(p.y - l.y) <= l.h / 2 + 2);
  const hitPoint = (p: { x: number; y: number; k: number }) => {
    let best: string | undefined, bd = 12 * p.k;
    for (const q of layout?.points ?? []) { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < bd) { bd = d; best = q.name; } }
    return best;
  };
  prev.addEventListener('pointerdown', (e) => {
    const p = local(e);
    const lab = p ? hitLabel(p) : undefined;
    const pt = p ? hitPoint(p) : undefined;
    drag = { x: e.clientX, y: e.clientY, yaw: view.yaw, elev: view.elev, moved: false, label: lab?.name, off0: lab ? [...(doc.offsets[lab.name] ?? [0, 0])] as [number, number] : undefined, pick: lab && !lab.name.startsWith('"') ? lab.name : pt };
    prev.setPointerCapture(e.pointerId);
  });
  prev.addEventListener('pointermove', (e) => {
    if (!drag) {
      const p = local(e);
      prev.style.cursor = p && hitLabel(p) ? 'move' : p && hitPoint(p) ? 'pointer' : '';
      return;
    }
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    drag.moved = true;
    if (drag.label && canvas && layout) {
      const k = layout.W / canvas.getBoundingClientRect().width;
      doc.offsets[drag.label] = [Math.max(-80, Math.min(80, drag.off0![0] + dx * k)), Math.max(-80, Math.min(80, drag.off0![1] + dy * k))];
    } else {
      view.yaw = ((drag.yaw - dx * 0.5 + 540) % 360) - 180;
      if (view.mode === 'free' || ORTHO_KINDS.includes(spec.kind)) view.elev = Math.max(-89, Math.min(89.9, drag.elev + dy * 0.4));
    }
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(() => { draw(1); syncView(); });
  });
  const end = () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (!d.moved && d.pick) insertName(d.pick);
    else if (d.moved) draw(1.5);
  };
  prev.addEventListener('pointerup', end); prev.addEventListener('pointercancel', () => { drag = null; draw(1.5); });

  /** chèn tên điểm vào ô lệnh tại con trỏ */
  extra.addEventListener('blur', () => { selS = extra.selectionStart; selE = extra.selectionEnd; });
  const insertName = (name: string) => {
    const v = extra.value;
    extra.value = v.slice(0, selS) + name + v.slice(selE);
    selS = selE = selS + name.length;
    extra.focus(); extra.setSelectionRange(selS, selE);
    spec.extra = extra.value; redraw();
    toast(`Đã chèn ${name}`, 900);
  };

  const grid = h('div', { class: 'sd-grid' }, ...Object.values(fields));
  const body = h('div', { class: 'sd-body' },
    h('div', { class: 'form' },
      h('label', null, h('span', { class: 'lbl' }, 'Hình cơ bản'), kindSel), grid,
      h('div', { class: 'sd-extra-head' }, h('span', { class: 'lbl' }, 'Dựng thêm (mỗi dòng một lệnh)'), tplSel), extra, help, styleRow),
    h('div', { class: 'sd-right' },
      presetRow, h('div', { class: 'wt-row' }, modeSeg, resetLabels), h('div', { class: 'sd-sliders' }, sAngle.el, sK.el, sYaw.el, sElev.el),
      warn, prev, h('p', { class: 'small-note' }, 'Kéo trên hình để xoay · kéo tên điểm để dời chỗ · bấm vào một điểm để chèn tên vào ô lệnh.')));
  modal(initial ? 'Sửa hình không gian' : 'Hình không gian', body, [
    { label: 'Huỷ' },
    {
      label: 'Sao chép ảnh (dán vào Word)', run: () => {
        draw(2);
        if (!canvas) { toast('Hình chưa dựng được'); return false; }
        const c = canvas;
        void copyPngToSystem(canvasToPng(c, 192), { w: c.width, h: c.height }).then((ok) => toast(ok ? 'Đã chép ảnh — mở Word và bấm Ctrl+V' : 'Trình duyệt không cho chép ảnh', 1800));
        return false;
      },
    },
    {
      label: initial ? 'Cập nhật hình' : 'Chèn vào trang', primary: true, run: async () => {
        draw(2);
        if (!canvas) { toast('Hình chưa dựng được'); return false; }
        const blob = await new Promise<Blob | null>((r) => canvas!.toBlob(r, 'image/png'));
        if (!blob) return false;
        LAST = clone(doc);
        await onInsert(blob, clone(doc));
      },
    },
  ], { wide: true });
  (body.closest('.modal') as HTMLElement | null)?.classList.add('xwide');
  sync();
  draw(1.5);
}
