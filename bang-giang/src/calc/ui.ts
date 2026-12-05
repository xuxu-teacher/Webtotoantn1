// Máy tính khoa học dạng máy cầm tay (bố cục phím fx-580VN X / fx-880BTG; giao diện tự thiết kế), các chế độ tính tương đương.
import katex from 'katex';
import { h, icon, iconBtn, toast } from '../dom';
import { db } from '../db';
import { run, show, toTex, newState, numOf, fnOfX, showReal, C, type Value, type CalcState, type Shown } from './engine';
import { solveLinear, polyRoots, polyDeriv, polyEval, stat1, regression, REG_NAMES, type RegKind, normPdf, normCdf, invNorm, binomPd, binomCd, poissonPd, poissonCd, solve } from './num';
import { baseEval, baseFormat, solveIneq, ratio, verify, simulate, type Base, type Rel } from './modes';

type Mode = 'calc' | 'cplx' | 'base' | 'mat' | 'vct' | 'stat' | 'dist' | 'table' | 'eqn' | 'ineq' | 'ratio' | 'box' | 'verify';
type Model = '580' | '880';
const MODE_NAMES: Record<Mode, string> = {
  calc: 'Tính toán', cplx: 'Số phức', base: 'Cơ số N', mat: 'Ma trận', vct: 'Vectơ', stat: 'Thống kê', dist: 'Phân phối',
  table: 'Bảng giá trị', eqn: 'Phương trình / Hệ', ineq: 'Bất phương trình', ratio: 'Tỉ lệ', box: 'Hộp toán (xúc xắc, đồng xu)', verify: 'Kiểm tra đúng/sai',
};
const MODELS: Record<Model, { name: string; short: string; modes: Mode[] }> = {
  '580': { name: 'Bố cục fx-580VN X', short: 'MÁY TÍNH KHOA HỌC · BỐ CỤC 580', modes: ['calc', 'cplx', 'base', 'mat', 'vct', 'stat', 'dist', 'table', 'eqn', 'ineq', 'ratio'] },
  '880': { name: 'Bố cục fx-880BTG', short: 'MÁY TÍNH KHOA HỌC · BỐ CỤC 880', modes: ['calc', 'cplx', 'base', 'mat', 'vct', 'stat', 'dist', 'table', 'eqn', 'ineq', 'ratio', 'box', 'verify'] },
};

interface Hist { input: string; out: Shown; dec: Shown }
interface Persist { model: Model; mode: Mode; angle: CalcState['angle']; exact: boolean; comma: boolean; hist: Hist[]; vars: Record<string, Value>; x: number; y: number; keys: boolean; zoom?: number; collapsed?: boolean }
const KV = 'calc:state';

const st: CalcState = newState();
const P: Persist = { model: '580', mode: 'calc', angle: 'deg', exact: true, comma: true, hist: [], vars: {}, x: -1, y: 80, keys: true };
let win: HTMLElement | null = null;
let loaded = false;
let resizeHooked = false;
let insertText: (s: string) => void = () => {};

const tex = (s: string, display = false) => { const el = h('span', { class: 'cl-tex' }); try { el.innerHTML = katex.renderToString(s, { output: 'mathml', throwOnError: false, displayMode: display, strict: 'ignore' }); } catch { el.textContent = s; } return el; };
const save = () => { P.vars = st.vars; P.angle = st.angle; void db.setKV(KV, JSON.parse(JSON.stringify({ ...P, hist: P.hist.slice(-40) }))).catch(() => {}); };

export function toggleCalculator(onInsert: (s: string) => void) {
  insertText = onInsert;
  if (win) { win.remove(); win = null; return; }
  const open = () => {
    win = h('div', { class: 'cl-win', role: 'dialog', 'aria-label': 'Máy tính' });
    document.body.append(win);
    // không để phím gõ trong máy tính kích hoạt phím tắt của sổ
    win.addEventListener('keydown', (e) => e.stopPropagation());
    if (!resizeHooked) { resizeHooked = true; window.addEventListener('resize', place); }
    draw();
    place();
  };
  if (!loaded) {
    loaded = true;
    void db.getKV<Persist>(KV).then((s) => { if (s) { Object.assign(P, s); st.vars = s.vars ?? {}; st.angle = s.angle ?? 'deg'; } }).catch(() => {}).finally(open);
  } else open();
}

const zoomOf = () => Math.max(0.7, Math.min(1.8, P.zoom ?? 1));
function place() {
  if (!win) return;
  const z = zoomOf();
  const w = 372;
  win.style.width = w + 'px';
  win.style.transform = z === 1 ? '' : `scale(${z})`;
  win.style.transformOrigin = '0 0';
  const W = w * z;
  const x = P.x < 0 ? window.innerWidth - W - 16 : Math.min(P.x, window.innerWidth - W - 8);
  win.style.left = Math.max(8, x) + 'px';
  win.style.top = Math.max(8, Math.min(P.y, window.innerHeight - 80)) + 'px';
  win.style.maxHeight = `calc((100vh - 16px) / ${z})`;
}

// ======================= Khung máy cầm tay =======================
/** Hành động của phím: 'i:…' chèn chữ; '#…' lệnh */
type Act = string;
interface KeySpec { l: string; a: Act; s?: [string, Act]; al?: [string, Act]; c?: string }
const K = (l: string, a: Act, s?: [string, Act], al?: [string, Act], c?: string): KeySpec => ({ l, a, s, al, c });
const I = (t: string) => 'i:' + t;

/** Bố cục phím theo máy (vị trí các phím chính như máy thật; màu sắc, hình dáng là thiết kế riêng) */
interface Layout { left: KeySpec[][]; right: KeySpec[][]; fn: KeySpec[][]; num: KeySpec[][]; okCenter: boolean; alphaKey: boolean }
const LAYOUTS: Record<Model, Layout> = {
  '580': {
    okCenter: false, alphaKey: true,
    left: [[K('SHIFT', '#shift', undefined, undefined, 'shift'), K('ALPHA', '#alpha', undefined, undefined, 'alpha')], [K('OPTN', '#optn'), K('CALC', '#calc', ['SOLVE', '#solve'], ['=', I('=')])]],
    right: [[K('MENU', '#menu', ['SETUP', '#setup']), K('ON', '#on')], [K('∫□', I('∫('), ['d/dx', I('d/dx(')]), K('x', I('x'), ['Σ', I('Σ(')])]],
    fn: [
      [K('□/□', I('/'), ['Π', I('Π(')]), K('√□', I('√('), ['∛', I('∛(')]), K('x²', I('^2'), ['x³', I('^3')]), K('x^□', I('^('), ['ⁿ√', I('root(')]), K('log□□', I('log('), ['10^□', I('10^(')]), K('ln', I('ln('), ['eˣ', I('e^(')])],
      [K('(−)', I('-'), ['Abs', I('abs(')], ['A', I('A')]), K('Pol', I('Pol('), ['Rec', I('Rec(')], ['B', I('B')]), K('x⁻¹', I('⁻¹'), ['x!', I('!')], ['C', I('C')]), K('sin', I('sin('), ['sin⁻¹', I('asin(')], ['D', I('D')]), K('cos', I('cos('), ['cos⁻¹', I('acos(')], ['E', I('E')]), K('tan', I('tan('), ['tan⁻¹', I('atan(')], ['F', I('F')])],
      [K('STO', I('→'), ['RECALL', '#recall']), K('ENG', '#eng', ['GCD', I('GCD(')]), K('(', I('('), ['%', I('%')]), K(')', I(')'), [',', I(',')], ['X', I('X')]), K('S⇔D', '#sd', ['LCM', I('LCM(')], ['Y', I('Y')]), K('M+', '#mplus', ['M−', '#mminus'], ['M', I('M')])],
    ],
    num: [
      [K('7', I('7'), ['Int', I('Int(')]), K('8', I('8'), ['Intg', I('Intg(')]), K('9', I('9'), ['RanInt', I('RanInt(')]), K('DEL', '#del', ['INS', '#nop'], undefined, 'red'), K('AC', '#ac', ['OFF', '#off'], undefined, 'red')],
      [K('4', I('4'), ['MATRIX', '#mat']), K('5', I('5'), ['VECTOR', '#vct']), K('6', I('6'), ['STAT', '#stat']), K('×', I('×'), ['nPr', I('nPr')]), K('÷', I('÷'), ['nCr', I('nCr')])],
      [K('1', I('1'), ['TABLE', '#table']), K('2', I('2'), ['CMPLX', '#cplx']), K('3', I('3'), ['BASE', '#base']), K('+', I('+'), ['Pol', I('Pol(')]), K('−', I('−'), ['Rec', I('Rec(')])],
      [K('0', I('0'), ['Rnd', I('Rnd(')]), K('.', I('.'), ['Ran#', I('Ran#')]), K('×10ˣ', I('×10^('), ['π', I('π')], ['e', I('e')]), K('Ans', I('Ans'), ['PreAns', I('PreAns')]), K('=', '#eq', ['≈', '#approx'], undefined, 'eq')],
    ],
  },
  '880': {
    okCenter: true, alphaKey: false,
    left: [[K('HOME', '#menu'), K('SETTINGS', '#setup')], [K('SHIFT', '#shift', undefined, undefined, 'shift'), K('VARIABLE', '#var', ['RECALL', '#recall'])], [K('CATALOG', '#catalog'), K('TOOLS', '#tools')]],
    right: [[K('BACK', '#back'), K('ON', '#on')], [K('FORMAT', '#sd', ['ENG', '#eng']), K('x', I('x'), ['y', I('y')])], [K('∫□', I('∫('), ['d/dx', I('d/dx(')]), K('□/□', I('/'), ['Σ', I('Σ(')])]],
    fn: [
      [K('√□', I('√('), ['∛', I('∛(')]), K('x²', I('^2'), ['x³', I('^3')]), K('x^□', I('^('), ['ⁿ√', I('root(')]), K('log□□', I('log('), ['10^□', I('10^(')]), K('ln', I('ln('), ['eˣ', I('e^(')]), K('x⁻¹', I('⁻¹'), ['x!', I('!')])],
      [K('(−)', I('-'), ['Abs', I('abs(')]), K('sin', I('sin('), ['sin⁻¹', I('asin(')]), K('cos', I('cos('), ['cos⁻¹', I('acos(')]), K('tan', I('tan('), ['tan⁻¹', I('atan(')]), K('(', I('('), ['%', I('%')]), K(')', I(')'), [',', I(',')])],
    ],
    num: [
      [K('7', I('7')), K('8', I('8')), K('9', I('9')), K('DEL', '#del', ['INS', '#nop'], undefined, 'red'), K('AC', '#ac', ['OFF', '#off'], undefined, 'red')],
      [K('4', I('4')), K('5', I('5')), K('6', I('6')), K('×', I('×'), ['nPr', I('nPr')]), K('÷', I('÷'), ['nCr', I('nCr')])],
      [K('1', I('1')), K('2', I('2')), K('3', I('3')), K('+', I('+'), ['Pol', I('Pol(')]), K('−', I('−'), ['Rec', I('Rec(')])],
      [K('0', I('0'), ['Rnd', I('Rnd(')]), K('.', I('.'), ['Ran#', I('Ran#')]), K('×10ˣ', I('×10^('), ['π', I('π')]), K('Ans', I('Ans'), ['PreAns', I('PreAns')]), K('EXE', '#eq', ['≈', '#approx'], undefined, 'eq')],
    ],
  },
};

/** Bộ xử lý phím theo màn hình hiện tại */
interface Ctx {
  ins(s: string): void; del(): void; ac(): void; eq(): void; move(d: -1 | 1): void; up(): void; down(): void;
  approx?(): void; solve?(): void; calcVars?(): void; sd?(): void; mem?(sign: 1 | -1): void; eng?(dir: 1 | -1): void;
}
let ctx: Ctx | null = null;
let shift = false, alpha = false;
let scr: HTMLElement | null = null;
let indEl: HTMLElement | null = null;
let popEl: HTMLElement | null = null;
let histEl: HTMLElement | null = null;

function draw() {
  if (!win) return;
  win.textContent = '';
  shift = alpha = false; popEl = null;
  const model = h('select', { class: 'inp small cl-model', title: 'Bố cục phím', onchange: (e: Event) => { P.model = (e.target as HTMLSelectElement).value as Model; if (!MODELS[P.model].modes.includes(P.mode)) P.mode = 'calc'; save(); draw(); } },
    (Object.keys(MODELS) as Model[]).map((m) => h('option', { value: m, selected: P.model === m }, MODELS[m].name)));
  const zoomBy = (k: number) => { P.zoom = Math.round(Math.max(0.7, Math.min(1.8, zoomOf() * k)) * 100) / 100; save(); place(); };
  const head = h('div', { class: 'cl-head' },
    icon('calc'), h('span', { class: 'grow' }), model,
    h('button', { class: 'cl-z', type: 'button', title: P.collapsed ? 'Mở rộng máy tính (hiện bàn phím)' : 'Thu gọn máy tính (chỉ giữ màn hình)', onclick: () => { P.collapsed = !P.collapsed; save(); draw(); place(); } }, P.collapsed ? '▣' : '▁'),
    h('button', { class: 'cl-z', type: 'button', title: 'Thu nhỏ', onclick: () => zoomBy(1 / 1.15) }, 'A−'),
    h('button', { class: 'cl-z', type: 'button', title: 'Phóng to (trình chiếu)', onclick: () => zoomBy(1.15) }, 'A+'),
    iconBtn('close', 'Đóng máy tính', () => { win?.remove(); win = null; }));
  // kéo cửa sổ
  head.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('button, select')) return;
    const r = win!.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    head.setPointerCapture(e.pointerId);
    const mv = (ev: PointerEvent) => { P.x = ev.clientX - ox; P.y = ev.clientY - oy; place(); };
    const up = () => { head.removeEventListener('pointermove', mv); head.removeEventListener('pointerup', up); save(); };
    head.addEventListener('pointermove', mv); head.addEventListener('pointerup', up);
  });
  indEl = h('div', { class: 'cl-ind' });
  scr = h('div', { class: 'cl-body cl-scr' });
  const lcd = h('div', { class: 'cl-lcd' }, indEl, scr);
  const cas = h('div', { class: 'cl-case m' + P.model }, h('div', { class: 'cl-brand' }, MODELS[P.model].short), lcd, keypad(LAYOUTS[P.model]));
  histEl = h('div', { class: 'cl-histlist' });
  const histW = h('details', { class: 'cl-histw' }, h('summary', null, 'Lịch sử tính — chèn kết quả vào trang'), histEl);
  win.append(head, cas, histW);
  win.classList.toggle('collapsed', !!P.collapsed);
  st.complex = P.mode === 'cplx';
  ctx = null;
  ({ calc: calcPanel, cplx: calcPanel, mat: calcPanel, vct: calcPanel, base: basePanel, stat: statPanel, dist: distPanel, table: tablePanel, eqn: eqnPanel, ineq: ineqPanel, ratio: ratioPanel, box: boxPanel, verify: verifyPanel } as Record<Mode, (b: HTMLElement) => void>)[P.mode](scr);
  if (!ctx) ctx = formCtx(scr);
  drawHistList();
  updInd();
}

function updInd() {
  if (!indEl) return;
  const m = st.vars.M;
  const items: [string, boolean][] = [
    ['S', shift], ['A', alpha], ['M', !!m && m.t === 'c' && (m.re !== 0 || m.im !== 0)],
    [{ deg: 'D', rad: 'R', grad: 'G' }[st.angle], true], ['Math', true], [P.exact ? '' : 'Dec', !P.exact],
  ];
  indEl.textContent = '';
  for (const [t, on] of items) if (t) indEl.append(h('span', { class: on ? 'on' : '' }, t));
  indEl.append(h('span', { class: 'grow' }), h('span', { class: 'cl-modename' }, MODE_NAMES[P.mode]));
}

function keypad(L: Layout): HTMLElement {
  const btn = (k: KeySpec) => h('button', { type: 'button', class: 'cl-k' + (k.c ? ' ' + k.c : '') + (/^[\d.]$/.test(k.l) ? ' num' : ''), 'data-k': k.l, title: [k.s ? 'SHIFT: ' + k.s[0] : '', k.al ? (L.alphaKey ? 'ALPHA: ' : '') + k.al[0] : ''].filter(Boolean).join(' · '), onclick: () => press(k) },
    h('span', { class: 'cl-kt' }, h('i', { class: 'sl' }, k.s?.[0] ?? ''), h('i', { class: 'al' }, k.al?.[0] ?? '')), h('span', { class: 'cl-kl' }, k.l));
  const rows = L.left.length;
  const top = h('div', { class: 'cl-top', style: `grid-template-rows: repeat(${rows}, auto)` });
  L.left.forEach((r, i) => r.forEach((k, j) => { const b = btn(k); b.style.gridRow = String(i + 1); b.style.gridColumn = String(j + 1); top.append(b); }));
  L.right.forEach((r, i) => r.forEach((k, j) => { const b = btn(k); b.style.gridRow = String(i + 1); b.style.gridColumn = String(j + 4); top.append(b); }));
  const pad = h('div', { class: 'cl-dpad', style: `grid-row: 1 / span ${rows}; grid-column: 3` },
    h('button', { type: 'button', class: 'up', title: '▲ (xem lại phép tính trước)', onclick: () => press(K('▲', '#up')) }, '▲'),
    h('button', { type: 'button', class: 'lt', title: '◀', onclick: () => press(K('◀', '#left')) }, '◀'),
    h('button', { type: 'button', class: 'rt', title: '▶', onclick: () => press(K('▶', '#right')) }, '▶'),
    h('button', { type: 'button', class: 'dn', title: '▼', onclick: () => press(K('▼', '#down')) }, '▼'),
    L.okCenter ? h('button', { type: 'button', class: 'ok', title: 'OK', onclick: () => press(K('OK', '#ok')) }, 'OK') : h('span', { class: 'ok blank' }, 'REPLAY'));
  top.append(pad);
  const fn = h('div', { class: 'cl-fn' }, L.fn.flat().map(btn));
  const num = h('div', { class: 'cl-pad' }, L.num.flat().map(btn));
  return h('div', { class: 'cl-keys' }, top, fn, num);
}

function press(k: KeySpec) {
  if (!ctx) return;
  let act = k.a;
  if (act === '#shift') { shift = !shift; alpha = false; updInd(); markMods(); return; }
  if (act === '#alpha') { alpha = !alpha; shift = false; updInd(); markMods(); return; }
  if (shift && k.s) act = k.s[1];
  else if (alpha && k.al) act = k.al[1];
  const wasShift = shift;
  shift = alpha = false; markMods(); updInd();
  if (popEl && !['#up', '#down', '#left', '#right'].includes(act)) {
    if (act === '#ac' || act === '#back' || act === '#on') { closePop(); return; }
    closePop();
  }
  if (act.startsWith('i:')) { ctx.ins(act.slice(2)); return; }
  const go = (m: Mode) => { P.mode = m; save(); draw(); };
  switch (act) {
    case '#del': ctx.del(); return;
    case '#ac': case '#on': ctx.ac(); return;
    case '#off': win?.remove(); win = null; return;
    case '#eq': case '#ok': ctx.eq(); return;
    case '#approx': ctx.approx ? ctx.approx() : ctx.eq(); return;
    case '#left': ctx.move(-1); return;
    case '#right': ctx.move(1); return;
    case '#up': ctx.up(); return;
    case '#down': ctx.down(); return;
    case '#menu': menu(); return;
    case '#back': if (scr?.querySelector('.cl-menu')) draw(); return;
    case '#setup': setupPop(); return;
    case '#optn': case '#tools': toolsPop(); return;
    case '#catalog': catalogPop(); return;
    case '#var': case '#recall': varPop(act === '#var' && !wasShift); return;
    case '#calc': ctx.calcVars ? ctx.calcVars() : ctx.eq(); return;
    case '#solve': ctx.solve?.(); return;
    case '#sd': ctx.sd?.(); return;
    case '#eng': ctx.eng?.(wasShift ? -1 : 1); return;
    case '#mplus': ctx.mem?.(1); return;
    case '#mminus': ctx.mem?.(-1); return;
    case '#mat': go('mat'); return;
    case '#vct': go('vct'); return;
    case '#stat': go('stat'); return;
    case '#table': go('table'); return;
    case '#cplx': go('cplx'); return;
    case '#base': go('base'); return;
    default: return;
  }
}
function markMods() {
  win?.querySelectorAll('.cl-k.shift').forEach((b) => b.classList.toggle('on', shift));
  win?.querySelectorAll('.cl-k.alpha').forEach((b) => b.classList.toggle('on', alpha));
  win?.querySelector('.cl-keys')?.classList.toggle('shifted', shift);
  win?.querySelector('.cl-keys')?.classList.toggle('alphaed', alpha);
}

// ----- hộp chọn trên màn hình (OPTN, TOOLS, CATALOG, VARIABLE, SETUP) -----
function closePop() { popEl?.remove(); popEl = null; }
function pop(title: string, items: [string, () => void][], cols = 2) {
  closePop();
  const lcd = win?.querySelector('.cl-lcd');
  if (!lcd) return;
  popEl = h('div', { class: 'cl-pop' }, h('div', { class: 'cl-pop-h' }, h('b', null, title), h('button', { type: 'button', class: 'cl-pop-x', onclick: closePop, title: 'Đóng (AC)' }, '×')),
    h('div', { class: 'cl-pop-g', style: `grid-template-columns: repeat(${cols}, 1fr)` }, items.map(([l, run], i) => h('button', { type: 'button', onclick: () => { closePop(); run(); } }, h('small', null, String(i + 1)), l))));
  lcd.append(popEl);
}
const insItems = (list: [string, string][]): [string, () => void][] => list.map(([l, v]) => [l, () => ctx?.ins(v)]);
function toolsPop() {
  const common: [string, string][] = [['Σ( tổng', 'Σ('], ['Π( tích', 'Π('], ['d/dx đạo hàm', 'd/dx('], ['∫ tích phân', '∫('], ['GCD( ƯCLN', 'GCD('], ['LCM( BCNN', 'LCM('], ['Int( phần nguyên', 'Int('], ['Intg( làm tròn xuống', 'Intg('], ['RanInt#(', 'RanInt('], ['Ran#', 'Ran#'], ['Rnd(', 'Rnd('], ['Abs(', 'abs('], ['Pol(', 'Pol('], ['Rec(', 'Rec('], ['nCr', 'nCr'], ['nPr', 'nPr'], ['x!', '!'], ['%', '%']];
  const mode = (MODE_KEYS[P.mode] ?? []) as [string, string][];
  pop(P.model === '880' ? 'TOOLS' : 'OPTN', insItems([...mode, ...common]));
}
function catalogPop() {
  const all: [string, string][] = [['sin', 'sin('], ['cos', 'cos('], ['tan', 'tan('], ['sin⁻¹', 'asin('], ['cos⁻¹', 'acos('], ['tan⁻¹', 'atan('], ['sinh', 'sinh('], ['cosh', 'cosh('], ['tanh', 'tanh('], ['sinh⁻¹', 'asinh('], ['cosh⁻¹', 'acosh('], ['tanh⁻¹', 'atanh('],
    ['log', 'log('], ['ln', 'ln('], ['eˣ', 'e^('], ['10ˣ', '10^('], ['√', '√('], ['∛', '∛('], ['ⁿ√', 'root('], ['Abs', 'abs('], ['Σ', 'Σ('], ['Π', 'Π('], ['d/dx', 'd/dx('], ['∫', '∫('],
    ['nCr', 'nCr'], ['nPr', 'nPr'], ['x!', '!'], ['GCD', 'GCD('], ['LCM', 'LCM('], ['Int', 'Int('], ['Intg', 'Intg('], ['Rnd', 'Rnd('], ['Ran#', 'Ran#'], ['RanInt', 'RanInt('], ['Pol', 'Pol('], ['Rec', 'Rec('], ['max', 'max('], ['min', 'min('], ['π', 'π'], ['e', 'e'],
    ...((MODE_KEYS[P.mode] ?? []) as [string, string][])];
  pop('CATALOG', insItems(all), 3);
}
function varPop(insertMode: boolean) {
  const names = ['A', 'B', 'C', 'D', 'E', 'F', 'M', 'X', 'Y'];
  const val = (n: string) => { const v = st.vars[n]; try { return v ? show(v, P.exact, P.comma).text : '0'; } catch { return '…'; } };
  const items: [string, () => void][] = names.map((n) => [`${n} = ${val(n)}`, () => ctx?.ins(n)]);
  items.push(['→ Lưu kết quả vào biến (STO)', () => ctx?.ins('→')]);
  pop(insertMode ? 'VARIABLE' : 'RECALL', items);
}
function setupPop() {
  const set = (f: () => void) => () => { f(); save(); updInd(); ctx?.sd?.(); ctx?.sd?.(); };
  pop(P.model === '880' ? 'SETTINGS' : 'SETUP', [
    ['Đơn vị góc: Độ (D)' + (st.angle === 'deg' ? ' ✓' : ''), set(() => { st.angle = 'deg'; })],
    ['Đơn vị góc: Radian (R)' + (st.angle === 'rad' ? ' ✓' : ''), set(() => { st.angle = 'rad'; })],
    ['Đơn vị góc: Grad (G)' + (st.angle === 'grad' ? ' ✓' : ''), set(() => { st.angle = 'grad'; })],
    ['Kết quả: dạng đúng (phân số, căn)' + (P.exact ? ' ✓' : ''), set(() => { P.exact = true; })],
    ['Kết quả: dạng thập phân' + (!P.exact ? ' ✓' : ''), set(() => { P.exact = false; })],
    ['Dấu thập phân: phẩy (0,5)' + (P.comma ? ' ✓' : ''), set(() => { P.comma = true; })],
    ['Dấu thập phân: chấm (0.5)' + (!P.comma ? ' ✓' : ''), set(() => { P.comma = false; })],
  ], 1);
}

function menu() {
  if (!win || !scr) return;
  closePop();
  scr.textContent = '';
  ctx = formCtx(scr);
  scr.append(h('div', { class: 'cl-menu' }, MODELS[P.model].modes.map((m, i) => h('button', { type: 'button', class: 'cl-tile' + (m === P.mode ? ' on' : ''), onclick: () => { P.mode = m; save(); draw(); } },
    h('b', null, (i + 1).toString(16).toUpperCase()), MODE_NAMES[m]))));
}

/** Màn hình dạng biểu mẫu (thống kê, phương trình…): phím số chèn vào ô đang chọn, = bấm nút tính */
function formCtx(root: HTMLElement): Ctx {
  type F = HTMLInputElement | HTMLTextAreaElement;
  let last: F | null = null;
  const isField = (t: EventTarget | null): t is F => (t instanceof HTMLInputElement && t.type !== 'checkbox') || t instanceof HTMLTextAreaElement;
  root.addEventListener('focusin', (e) => { if (isField(e.target)) last = e.target; });
  const fields = () => Array.from(root.querySelectorAll('input:not([type=checkbox]), textarea')) as F[];
  const tgt = (): F | null => (last && root.contains(last) ? last : fields()[0] ?? null);
  const fire = (f: F) => f.dispatchEvent(new Event('input', { bubbles: true }));
  const map = (s: string) => s.replace(/×/g, '*').replace(/÷/g, '/');
  return {
    ins: (s) => { const f = tgt(); if (!f) return; const a = f.selectionStart ?? f.value.length, b = f.selectionEnd ?? a; const t = f.tagName === 'TEXTAREA' || f.classList.contains('cl-in') ? s : map(s); f.value = f.value.slice(0, a) + t + f.value.slice(b); f.focus(); f.setSelectionRange(a + t.length, a + t.length); fire(f); },
    del: () => { const f = tgt(); if (!f) return; const a = f.selectionStart ?? f.value.length; if (a > 0) { f.value = f.value.slice(0, a - 1) + f.value.slice(a); f.setSelectionRange(a - 1, a - 1); fire(f); } f.focus(); },
    ac: () => { const f = tgt(); if (!f) return; f.value = ''; fire(f); f.focus(); },
    eq: () => {
      const b = root.querySelector('.btn.primary') as HTMLButtonElement | null;
      if (b) b.click(); else { const f = tgt(); f?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }
    },
    move: (d) => { const f = tgt(); if (!f) return; const p = Math.max(0, Math.min(f.value.length, (f.selectionStart ?? 0) + d)); f.focus(); f.setSelectionRange(p, p); },
    up: () => { const fs = fields(); const i = fs.indexOf(tgt()!); fs[Math.max(0, i - 1)]?.focus(); },
    down: () => { const fs = fields(); const i = fs.indexOf(tgt()!); fs[Math.min(fs.length - 1, i + 1)]?.focus(); },
  };
}

const statusBar = (extra?: HTMLElement) => h('div', { class: 'cl-status' },
  h('button', { type: 'button', class: 'cl-chip', title: 'Đơn vị góc', onclick: () => { st.angle = st.angle === 'deg' ? 'rad' : st.angle === 'rad' ? 'grad' : 'deg'; save(); draw(); } }, { deg: 'Độ (D)', rad: 'Radian (R)', grad: 'Grad (G)' }[st.angle]),
  h('button', { type: 'button', class: 'cl-chip', title: 'Dạng kết quả (S⇔D)', onclick: () => { P.exact = !P.exact; save(); draw(); } }, P.exact ? 'Dạng đúng' : 'Thập phân'),
  extra ?? null);

const errBox = () => h('div', { class: 'cl-err' });
const field = (label: string, value = '', ph = '') => {
  const i = h('input', { class: 'inp small cl-f', value, placeholder: ph, spellcheck: 'false' }) as HTMLInputElement;
  return { el: h('label', { class: 'cl-lab' }, h('span', null, label), i), i };
};
const resultRow = (label: Shown | string, val: Shown, plain?: string) => h('div', { class: 'cl-res' },
  typeof label === 'string' ? h('span', { class: 'cl-rl' }, label) : tex(label.tex), tex(val.tex),
  h('button', { class: 'cl-ins', type: 'button', title: 'Chèn vào trang', onclick: () => insertText(plain ?? `${typeof label === 'string' ? label : label.text} ${val.text}`) }, '⤓'));

function drawHistList() {
  if (!histEl) return;
  histEl.textContent = '';
  if (!P.hist.length) { histEl.append(h('div', { class: 'small-note' }, 'Chưa có phép tính. Bấm ▲ ▼ trên máy để xem lại; bấm ⤓ để chèn vào trang.')); return; }
  P.hist.slice(-30).reverse().forEach((e) => {
    let t: HTMLElement; try { t = tex(toTex(e.input)); } catch { t = h('span', null, e.input); }
    histEl!.append(h('div', { class: 'cl-h' },
      h('div', { class: 'cl-hin' }, t),
      h('div', { class: 'cl-hout' }, tex((P.exact ? e.out : e.dec).tex), h('button', { class: 'cl-ins', type: 'button', title: 'Chèn vào trang', onclick: () => insertText(`${e.input} = ${(P.exact ? e.out : e.dec).text}`) }, '⤓'))));
  });
}

// ======================= Tính toán / Số phức / Ma trận / Vectơ =======================
const MODE_KEYS: Partial<Record<Mode, [string, string][]>> = {
  cplx: [['i', 'i'], ['arg', 'arg('], ['Liên hợp', 'conj('], ['|z|', 'abs('], ['Re', 'Re('], ['Im', 'Im(']],
  mat: [['MatA', 'MatA'], ['MatB', 'MatB'], ['MatC', 'MatC'], ['MatD', 'MatD'], ['MatAns', 'MatAns'], ['det', 'det('], ['Trn', 'Trn('], ['⁻¹', '⁻¹'], ['Identity', 'Identity('], ['Rref', 'Rref(']],
  vct: [['VctA', 'VctA'], ['VctB', 'VctB'], ['VctC', 'VctC'], ['VctD', 'VctD'], ['VctAns', 'VctAns'], ['Tích vô hướng', 'DotP('], ['Tích có hướng ×', '×'], ['|v|', 'abs('], ['Góc', 'Angle('], ['Đơn vị', 'UnitV(']],
};

function calcPanel(body: HTMLElement) {
  const input = h('input', { class: 'cl-in', spellcheck: 'false', autocomplete: 'off', placeholder: '' }) as HTMLInputElement;
  const pretty = h('div', { class: 'cl-prev' });
  const out = h('div', { class: 'cl-outl' });
  const err = errBox();
  let hi = -1;
  let cur: Hist | null = null;
  let exact = P.exact;
  let done = false;
  let engExp: number | null = null;
  let lastNum: number | null = null;
  let ask: { names: string[]; i: number; expr: string } | null = null;
  const showOut = () => {
    out.textContent = '';
    if (!cur) return;
    let s: Shown = exact ? cur.out : cur.dec;
    if (engExp !== null && lastNum !== null) {
      const m = lastNum / 10 ** engExp;
      const t = showReal(Number(m.toPrecision(10)), false, P.comma);
      s = { tex: `${t.tex}\\times10^{${engExp}}`, text: `${t.text}×10^${engExp}` };
    }
    out.append(tex(s.tex), h('button', { class: 'cl-ins', type: 'button', title: 'Chèn phép tính và kết quả vào trang', onclick: () => insertText(`${cur!.input} = ${s.text}`) }, '⤓'));
  };
  const upd = () => {
    err.textContent = '';
    const s = input.value.trim();
    pretty.textContent = '';
    if (!s) return;
    try { pretty.append(tex(toTex(s.replace(/(→|->)\s*\w+$/, '')), true)); } catch { /* đang gõ dở */ }
  };
  const setInput = (s: string, pos = s.length) => { input.value = s; input.setSelectionRange(pos, pos); input.focus(); upd(); };
  const ins = (s: string) => {
    if (ask) { input.value += s; upd(); return; }
    if (done) {
      // như máy thật: gõ phép toán ngay sau "=" thì nối tiếp Ans, gõ số thì bắt đầu phép tính mới
      done = false;
      const startOp = /^[+×÷^⁻!%→−]/.test(s);
      setInput(startOp ? 'Ans' : '');
      cur = null; showOut();
    }
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a;
    setInput(input.value.slice(0, a) + s + input.value.slice(b), a + s.length);
  };
  const record = (s: string, v: ReturnType<typeof run>) => {
    const e: Hist = { input: s, out: show(v, true, P.comma), dec: show(v, false, P.comma) };
    P.hist.push(e);
    if (P.hist.length > 60) P.hist.splice(0, P.hist.length - 60);
    cur = e; exact = P.exact; engExp = null; lastNum = v.t === 'c' && v.im === 0 ? v.re : null;
    done = true; hi = -1; save(); drawHistList(); showOut();
  };
  const calc = () => {
    if (ask) { answerAsk(); return; }
    const s = input.value.trim();
    if (!s) return;
    try { record(s, run(s, st)); } catch (e) { err.textContent = (e as Error).message; }
    updInd();
  };
  // CALC: hỏi giá trị từng biến rồi tính
  const answerAsk = () => {
    if (!ask) return;
    const v = input.value.replace(/^.*?\?\s*/, '').trim();
    const name = ask.names[ask.i];
    try { if (v) st.vars[name] = C(numOf(v, st)); } catch (e) { err.textContent = (e as Error).message; return; }
    ask.i++;
    if (ask.i < ask.names.length) { promptVar(); return; }
    const expr = ask.expr; ask = null; input.classList.remove('ask');
    setInput(expr);
    try { record(expr, run(expr, st)); } catch (e) { err.textContent = (e as Error).message; }
  };
  const promptVar = () => {
    const n = ask!.names[ask!.i];
    const v = st.vars[n];
    input.classList.add('ask');
    input.value = `${n}? ${v && v.t === 'c' ? show(v, false, P.comma).text.replace(',', '.') : '0'}`;
    input.focus(); input.select(); input.setSelectionRange(n.length + 2, input.value.length);
    pretty.textContent = ''; pretty.append(h('span', { class: 'cl-ask' }, `Nhập ${n} rồi bấm =`));
  };
  const calcVars = () => {
    const s = input.value.trim();
    if (!s) return;
    const names = [...new Set((s.replace(/Ans|PreAns|Mat[A-D]|Vct[A-D]|Ran#|RanInt|Rnd|Rec|Re|Int|Intg|Identity|Im|Abs|abs|Angle|UnitV|DotP|GCD|LCM|Pol/g, ' ').match(/[A-FMXYxy]/g) ?? []).map((c) => c.toUpperCase()))];
    if (!names.length) { calc(); return; }
    ask = { names, i: 0, expr: s };
    done = false;
    promptVar();
  };
  const solveNow = () => {
    const s = input.value.trim();
    if (!s) { err.textContent = 'Nhập phương trình ẩn x, vd: x^3 - 2x = 5 rồi bấm SHIFT CALC'; return; }
    const [l, r = '0'] = s.split('=');
    try {
      const f = fnOfX(`(${l})-(${r})`, st);
      const x0 = st.vars.X?.t === 'c' ? st.vars.X.re : 0;
      const x = solve(f, x0);
      st.vars.X = C(Math.abs(x - Math.round(x)) < 1e-12 ? Math.round(x) : x);
      const e: Hist = { input: s, out: { tex: `x=${showReal(x, true, P.comma).tex}\\quad (L-R=${showReal(f(x), false, P.comma).tex})`, text: `x = ${showReal(x, true, P.comma).text}` }, dec: { tex: `x=${showReal(x, false, P.comma).tex}`, text: `x = ${showReal(x, false, P.comma).text}` } };
      P.hist.push(e); cur = e; exact = P.exact; engExp = null; lastNum = null; done = true; save(); drawHistList(); showOut();
    } catch (e) { err.textContent = (e as Error).message + ' — thử đổi giá trị đầu: nhập số rồi STO X'; }
  };
  ctx = {
    ins, calcVars, solve: solveNow,
    del: () => { if (done) { done = false; } const a = input.selectionStart ?? input.value.length; if (a > 0) setInput(input.value.slice(0, a - 1) + input.value.slice(a), a - 1); },
    ac: () => { ask = null; input.classList.remove('ask'); done = false; cur = null; setInput(''); showOut(); err.textContent = ''; },
    eq: calc,
    approx: () => { calc(); if (cur) { exact = false; showOut(); } },
    move: (d) => { done = false; const p = Math.max(0, Math.min(input.value.length, (input.selectionStart ?? 0) + d)); input.focus(); input.setSelectionRange(p, p); },
    up: () => { if (!P.hist.length) return; hi = hi < 0 ? P.hist.length - 1 : Math.max(0, hi - 1); const e = P.hist[hi]; cur = e; exact = P.exact; engExp = null; done = false; setInput(e.input); showOut(); },
    down: () => { if (hi < 0) return; hi = hi + 1 >= P.hist.length ? -1 : hi + 1; if (hi < 0) { ctx!.ac(); return; } const e = P.hist[hi]; cur = e; exact = P.exact; done = false; setInput(e.input); showOut(); },
    sd: () => { if (cur) { exact = !exact; engExp = null; showOut(); } },
    eng: (dir) => {
      if (lastNum === null || !cur || lastNum === 0) return;
      if (engExp === null) engExp = Math.floor(Math.log10(Math.abs(lastNum)) / 3) * 3;
      else engExp += dir > 0 ? -3 : 3;
      showOut();
    },
    mem: (sign) => {
      const s = input.value.trim() || 'Ans';
      if (!st.vars.M) st.vars.M = C(0);
      try {
        const v = run(s, st);
        if (v.t !== 'c') throw new Error('M chỉ nhận số');
        const m = st.vars.M as { t: 'c'; re: number; im: number };
        st.vars.M = C(m.re + sign * v.re, m.im + sign * v.im);
        record(s + (sign > 0 ? ' M+' : ' M−'), v);
        updInd();
      } catch (e) { err.textContent = (e as Error).message; }
    },
  };
  input.addEventListener('input', () => { if (done) { done = false; } upd(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); calc(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); ctx!.up(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); ctx!.down(); }
    else if (e.key === 'Escape') { e.preventDefault(); ctx!.ac(); }
  });
  const editors = P.mode === 'mat' ? matEditor() : P.mode === 'vct' ? vctEditor() : null;
  body.append(editors ?? '', h('div', { class: 'cl-line' }, input), pretty, out, err);
  upd();
  setTimeout(() => input.focus(), 30);
}

function gridEditor(kind: 'Mat' | 'Vct'): HTMLElement {
  const names = ['A', 'B', 'C', 'D'];
  let cur = 'A';
  const box = h('div', { class: 'cl-ed' });
  const draw = () => {
    box.textContent = '';
    const key = kind + cur;
    const v = st.vars[key];
    let rows = kind === 'Mat' ? (v?.t === 'm' ? v.a.length : 2) : 1;
    let cols = kind === 'Mat' ? (v?.t === 'm' ? v.a[0].length : 2) : (v?.t === 'v' ? v.a.length : 3);
    const vals = kind === 'Mat' ? (v?.t === 'm' ? v.a : []) : (v?.t === 'v' ? [v.a] : []);
    const tabs = h('div', { class: 'seg' }, names.map((n) => h('button', { type: 'button', class: 'seg-b' + (n === cur ? ' on' : ''), onclick: () => { cur = n; draw(); } }, kind + n + (st.vars[kind + n] ? '' : ' ·'))));
    const dimSel = (val: number, max: number, set: (n: number) => void, min = 1) => h('select', { class: 'inp small', onchange: (e: Event) => { set(+(e.target as HTMLSelectElement).value); grid(); } }, Array.from({ length: max - min + 1 }, (_, i) => h('option', { value: String(i + min), selected: i + min === val }, String(i + min))));
    const g = h('div', { class: 'cl-grid' });
    const inputs: HTMLInputElement[][] = [];
    const grid = () => {
      g.textContent = ''; inputs.length = 0;
      g.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
      for (let i = 0; i < rows; i++) { inputs.push([]); for (let j = 0; j < cols; j++) { const inp = h('input', { class: 'inp small', value: vals[i]?.[j] !== undefined ? String(vals[i][j]).replace('.', ',') : '0' }) as HTMLInputElement; inputs[i].push(inp); g.append(inp); } }
    };
    grid();
    const err = errBox();
    const saveBtn = h('button', { class: 'btn small primary', type: 'button', onclick: () => {
      try {
        const a = inputs.map((r) => r.map((x) => numOf(x.value, st)));
        st.vars[key] = kind === 'Mat' ? { t: 'm', a } : { t: 'v', a: a[0] };
        save(); toast(`Đã lưu ${key}`); draw();
      } catch (e) { err.textContent = 'Ô chưa đúng: ' + (e as Error).message; }
    } }, 'Lưu ' + key);
    box.append(tabs, h('div', { class: 'cl-row' },
      kind === 'Mat' ? h('span', null, 'Cỡ') : h('span', null, 'Số chiều'),
      kind === 'Mat' ? dimSel(rows, 4, (n) => { rows = n; }) : null, kind === 'Mat' ? h('span', null, '×') : null,
      kind === 'Mat' ? dimSel(cols, 4, (n) => { cols = n; }) : dimSel(cols, 3, (n) => { cols = n; }, 2), saveBtn), g, err);
  };
  draw();
  return h('details', { class: 'cl-edw', open: true }, h('summary', null, kind === 'Mat' ? 'Nhập ma trận MatA–MatD' : 'Nhập vectơ VctA–VctD'), box);
}
const matEditor = () => gridEditor('Mat');
const vctEditor = () => gridEditor('Vct');

// ======================= Cơ số N =======================
function basePanel(body: HTMLElement) {
  let base: Base = 10;
  const sel = h('div', { class: 'seg' });
  const input = h('input', { class: 'cl-in', spellcheck: 'false', placeholder: 'vd: FF + 1A, 1010 and 0110, Not(5)' }) as HTMLInputElement;
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const calc = () => {
    err.textContent = ''; res.textContent = '';
    if (!input.value.trim()) return;
    try {
      const v = baseEval(input.value, base);
      for (const [b, n] of [[10, 'DEC'], [16, 'HEX'], [2, 'BIN'], [8, 'OCT']] as [Base, string][]) res.append(h('div', { class: 'cl-res' }, h('span', { class: 'cl-rl' }, n), h('code', null, baseFormat(v, b)), h('button', { class: 'cl-ins', type: 'button', onclick: () => insertText(`${input.value} = ${baseFormat(v, b)} (${n})`) }, '⤓')));
    } catch (e) { err.textContent = (e as Error).message; }
  };
  for (const [b, n] of [[10, 'DEC'], [16, 'HEX'], [2, 'BIN'], [8, 'OCT']] as [Base, string][]) sel.append(h('button', { type: 'button', class: 'seg-b' + (b === base ? ' on' : ''), onclick: (e: Event) => { base = b; sel.querySelectorAll('button').forEach((x) => x.classList.remove('on')); (e.target as HTMLElement).classList.add('on'); calc(); } }, n));
  input.addEventListener('input', calc);
  body.append(sel, input, err, res, h('p', { class: 'small-note' }, 'Số nguyên 32 bit có dấu. Phép toán: + − × ÷ (chia lấy phần nguyên), and, or, xor, xnor, Not( ), Neg( ). Tiền tố đổi cơ số cho một số: d\'12, h\'FF, b\'101, o\'17.'));
  setTimeout(() => input.focus(), 30);
}

// ======================= Phương trình & hệ =======================
function eqnPanel(body: HTMLElement) {
  const kinds: [string, string][] = [['s2', 'Hệ 2 ẩn'], ['s3', 'Hệ 3 ẩn'], ['s4', 'Hệ 4 ẩn'], ['p2', 'Bậc 2'], ['p3', 'Bậc 3'], ['p4', 'Bậc 4']];
  let kind = 'p2';
  const sel = h('div', { class: 'seg cl-seg' });
  const area = h('div');
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const draw = () => {
    area.textContent = ''; res.textContent = ''; err.textContent = '';
    sel.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.k === kind));
    const n = +kind[1];
    const vars = ['x', 'y', 'z', 't'];
    const inputs: HTMLInputElement[][] = [];
    const g = h('div', { class: 'cl-grid' });
    if (kind[0] === 's') {
      g.style.gridTemplateColumns = `repeat(${n + 1}, 1fr)`;
      for (let j = 0; j <= n; j++) g.append(h('div', { class: 'cl-gh' }, j < n ? `hệ số ${vars[j]}` : 'vế phải'));
      for (let i = 0; i < n; i++) { inputs.push([]); for (let j = 0; j <= n; j++) { const inp = h('input', { class: 'inp small', value: '0' }) as HTMLInputElement; inputs[i].push(inp); g.append(inp); } }
      area.append(h('p', { class: 'small-note' }, `${n} phương trình dạng a₁x + a₂y${n > 2 ? ' + a₃z' : ''}${n > 3 ? ' + a₄t' : ''} = b. Ô nhận cả biểu thức (2/3, √2, −1,5).`), g);
    } else {
      g.style.gridTemplateColumns = `repeat(${n + 1}, 1fr)`;
      const lab = (k: number) => (k === n ? 'hệ số tự do' : `x${n - k > 1 ? '^' + (n - k) : ''}`);
      for (let k = 0; k <= n; k++) g.append(h('div', { class: 'cl-gh' }, lab(k)));
      inputs.push([]);
      for (let k = 0; k <= n; k++) { const inp = h('input', { class: 'inp small', value: k === 0 ? '1' : '0' }) as HTMLInputElement; inputs[0].push(inp); g.append(inp); }
      area.append(h('p', { class: 'small-note' }, `a·x${n === 2 ? '²' : n === 3 ? '³' : '⁴'} + … = 0. Nghiệm phức hiện dạng a + bi.`), g);
    }
    const go = h('button', { class: 'btn primary', type: 'button', onclick: () => {
      res.textContent = ''; err.textContent = '';
      try {
        const vals = inputs.map((r) => r.map((x) => numOf(x.value, st)));
        if (kind[0] === 's') {
          const r = solveLinear(vals);
          if (r.kind === 'none') res.append(h('div', { class: 'cl-big' }, 'Hệ vô nghiệm'));
          else if (r.kind === 'infinite') res.append(h('div', { class: 'cl-big' }, 'Hệ có vô số nghiệm'));
          else r.x.forEach((x, i) => res.append(resultRow({ tex: vars[i] + '=', text: vars[i] + ' =' }, r.exact[i] && r.exact[i]!.d <= 9999n ? fracShown(r.exact[i]!.n, r.exact[i]!.d) : showReal(x, P.exact, P.comma))));
        } else {
          const c = vals[0];
          if (c[0] === 0) throw new Error('Hệ số bậc cao nhất phải khác 0');
          const roots = polyRoots(c);
          roots.forEach((z, i) => res.append(resultRow({ tex: `x_{${i + 1}}=`, text: `x${i + 1} =` }, show(C(z.re, z.im), P.exact, P.comma))));
          // cực trị (bậc 2, 3): nghiệm thực của đạo hàm
          const d = polyDeriv(c);
          const crit = polyRoots(d).filter((z) => z.im === 0).map((z) => z.re);
          const d2 = polyDeriv(d);
          const uniq = [...new Set(crit)];
          if (n <= 3) for (const x of uniq) {
            const s2 = polyEval(d2, x);
            if (Math.abs(s2) < 1e-12) continue;
            const kindT = s2 > 0 ? 'cực tiểu' : 'cực đại';
            res.append(resultRow(n === 2 ? (s2 > 0 ? 'GTNN tại' : 'GTLN tại') : `Điểm ${kindT}`, { tex: `x=${showReal(x, P.exact, P.comma).tex},\\ y=${showReal(polyEval(c, x), P.exact, P.comma).tex}`, text: `x = ${showReal(x, P.exact, P.comma).text}; y = ${showReal(polyEval(c, x), P.exact, P.comma).text}` }));
          }
        }
      } catch (e) { err.textContent = (e as Error).message; }
    } }, 'Giải');
    area.append(h('div', { class: 'cl-row' }, go));
  };
  for (const [k, l] of kinds) sel.append(h('button', { type: 'button', class: 'seg-b', 'data-k': k, onclick: () => { kind = k; draw(); } }, l));
  body.append(statusBar(), sel, area, err, res);
  draw();
}
function fracShown(n: bigint, d: bigint): Shown {
  if (d === 1n) return { tex: String(n), text: String(n) };
  const neg = n < 0n, a = neg ? -n : n;
  return { tex: `${neg ? '-' : ''}\\frac{${a}}{${d}}`, text: `${neg ? '-' : ''}${a}/${d}` };
}

// ======================= Bất phương trình =======================
function ineqPanel(body: HTMLElement) {
  let deg = 2; let rel: Rel = '>';
  const area = h('div');
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const draw = () => {
    area.textContent = ''; res.textContent = '';
    const g = h('div', { class: 'cl-grid' });
    g.style.gridTemplateColumns = `repeat(${deg + 1}, 1fr)`;
    const inputs: HTMLInputElement[] = [];
    for (let k = 0; k <= deg; k++) g.append(h('div', { class: 'cl-gh' }, k === deg ? 'tự do' : `x${deg - k > 1 ? '^' + (deg - k) : ''}`));
    for (let k = 0; k <= deg; k++) { const i = h('input', { class: 'inp small', value: k === 0 ? '1' : '0' }) as HTMLInputElement; inputs.push(i); g.append(i); }
    const degSel = h('select', { class: 'inp small', onchange: (e: Event) => { deg = +(e.target as HTMLSelectElement).value; draw(); } }, [2, 3, 4].map((d) => h('option', { value: String(d), selected: d === deg }, `Bậc ${d}`)));
    const relSel = h('select', { class: 'inp small', onchange: (e: Event) => { rel = (e.target as HTMLSelectElement).value as Rel; } }, (['>', '<', '>=', '<='] as Rel[]).map((r) => h('option', { value: r, selected: r === rel }, `… ${{ '>': '>', '<': '<', '>=': '≥', '<=': '≤' }[r]} 0`)));
    const go = h('button', { class: 'btn primary', type: 'button', onclick: () => {
      res.textContent = ''; err.textContent = '';
      try {
        const c = inputs.map((i) => numOf(i.value, st));
        if (c[0] === 0) throw new Error('Hệ số bậc cao nhất phải khác 0');
        const r = solveIneq(c, rel, P.exact);
        res.append(resultRow('Nghiệm', { tex: r.tex, text: r.text }, `Nghiệm: ${r.text}`));
      } catch (e) { err.textContent = (e as Error).message; }
    } }, 'Giải');
    area.append(h('div', { class: 'cl-row' }, degSel, relSel), g, h('div', { class: 'cl-row' }, go));
  };
  body.append(statusBar(), area, err, res);
  draw();
}

// ======================= Bảng giá trị =======================
function tablePanel(body: HTMLElement) {
  const f = field('f(x) =', 'x^2 - 2x', 'x^2 - 2x');
  const g = field('g(x) =', '', '(để trống nếu không dùng)');
  const a = field('Bắt đầu', '-2'), b = field('Kết thúc', '4'), s = field('Bước', '1');
  const res = h('div', { class: 'cl-tablewrap' });
  const err = errBox();
  const go = h('button', { class: 'btn primary', type: 'button', onclick: () => {
    res.textContent = ''; err.textContent = '';
    try {
      const F = fnOfX(f.i.value, st), G = g.i.value.trim() ? fnOfX(g.i.value, st) : null;
      const x0 = numOf(a.i.value, st), x1 = numOf(b.i.value, st), dx = numOf(s.i.value, st);
      if (!(dx > 0) || x1 < x0) throw new Error('Kiểm tra lại bắt đầu / kết thúc / bước');
      const n = Math.floor((x1 - x0) / dx + 1e-9) + 1;
      if (n > 200) throw new Error(`Quá nhiều dòng (${n}); tối đa 200`);
      const fmt = (v: number) => (Number.isFinite(v) ? showReal(v, false, P.comma).text : 'ERROR');
      res.append(h('table', { class: 'cl-table' }, h('thead', null, h('tr', null, h('th', null, 'x'), h('th', null, 'f(x)'), G ? h('th', null, 'g(x)') : null)),
        h('tbody', null, Array.from({ length: n }, (_, i) => { const x = Number((x0 + i * dx).toPrecision(12)); return h('tr', null, h('td', null, fmt(x)), h('td', null, fmt(F(x))), G ? h('td', null, fmt(G(x))) : null); }))));
    } catch (e) { err.textContent = (e as Error).message; }
  } }, 'Lập bảng');
  body.append(statusBar(), f.el, g.el, h('div', { class: 'cl-row3' }, a.el, b.el, s.el), h('div', { class: 'cl-row' }, go), err, res);
}

// ======================= Thống kê =======================
function statPanel(body: HTMLElement) {
  let kind: 'one' | RegKind = 'one';
  const sel = h('select', { class: 'inp small', onchange: (e: Event) => { kind = (e.target as HTMLSelectElement).value as typeof kind; hint(); } },
    h('option', { value: 'one' }, 'Một biến (x hoặc x; tần số)'), (Object.keys(REG_NAMES) as RegKind[]).map((k) => h('option', { value: k }, `Hai biến: ${REG_NAMES[k]}`)));
  const ta = h('textarea', { class: 'inp cl-data', rows: 6, spellcheck: 'false' }) as HTMLTextAreaElement;
  const help = h('p', { class: 'small-note' });
  const hint = () => { help.textContent = kind === 'one' ? 'Mỗi dòng một giá trị x, hoặc "x; tần số". Có thể dán từ Excel (cột cách nhau bằng tab).' : 'Mỗi dòng một cặp "x; y" (hoặc dán hai cột từ Excel).'; ta.placeholder = kind === 'one' ? '5; 2\n6; 3\n7; 4\n8; 1' : '1; 3\n2; 5\n3; 7\n4; 9'; };
  hint();
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const est = field('Ước lượng: x =', '', 'nhập x → ŷ');
  const estOut = h('div');
  let lastReg: ReturnType<typeof regression> | null = null;
  est.i.addEventListener('input', () => {
    estOut.textContent = '';
    if (!lastReg || !est.i.value.trim()) return;
    try { const x = numOf(est.i.value, st); estOut.append(resultRow('ŷ =', showReal(lastReg.f(x), P.exact, P.comma))); } catch { /* bỏ qua */ }
  });
  const go = h('button', { class: 'btn primary', type: 'button', onclick: () => {
    res.textContent = ''; err.textContent = ''; lastReg = null; est.el.hidden = true;
    try {
      const rows = ta.value.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/\s*[;\t]\s*|\s+/).filter(Boolean).map((x) => numOf(x, st)));
      if (!rows.length) throw new Error('Chưa có dữ liệu');
      const N = (v: number) => showReal(v, P.exact, P.comma);
      if (kind === 'one') {
        const s = stat1(rows.map((r) => r[0]), rows.some((r) => r.length > 1) ? rows.map((r) => r[1] ?? 1) : undefined);
        const items: [string, number][] = [['n', s.n], ['x̄ (trung bình)', s.mean], ['Σx', s.sum], ['Σx²', s.sum2], ['σx (độ lệch chuẩn)', s.popSd], ['sx (độ lệch chuẩn mẫu)', s.sampSd], ['σ² (phương sai)', s.popSd ** 2], ['min', s.min], ['Q₁', s.q1], ['Trung vị Me', s.med], ['Q₃', s.q3], ['max', s.max], ['Khoảng tứ phân vị ΔQ', s.q3 - s.q1], ['Khoảng biến thiên R', s.max - s.min]];
        for (const [l, v] of items) if (Number.isFinite(v)) res.append(resultRow(l, N(v), `${l} = ${N(v).text}`));
        res.append(resultRow('Mốt', { tex: s.mode.length ? s.mode.map((x) => N(x).tex).join(';\\ ') : '\\text{không có}', text: s.mode.map((x) => N(x).text).join('; ') || 'không có' }));
      } else {
        if (rows.some((r) => r.length < 2)) throw new Error('Mỗi dòng cần hai số x; y');
        const r = regression(rows.map((x) => x[0]), rows.map((x) => x[1]), kind);
        lastReg = r;
        res.append(resultRow('Mô hình', { tex: `\\text{${REG_NAMES[kind]}}`, text: REG_NAMES[kind] }));
        res.append(resultRow('a =', N(r.a)), resultRow('b =', N(r.b)));
        if (r.c !== undefined) res.append(resultRow('c =', N(r.c)));
        if (r.r !== undefined) res.append(resultRow('r (hệ số tương quan) =', N(r.r)));
        est.el.hidden = false;
      }
    } catch (e) { err.textContent = (e as Error).message; }
  } }, 'Tính');
  est.el.hidden = true;
  body.append(statusBar(), sel, ta, help, h('div', { class: 'cl-row' }, go), err, res, est.el, estOut);
}

// ======================= Phân phối =======================
function distPanel(body: HTMLElement) {
  const kinds = { npd: 'Mật độ chuẩn (Normal PD)', ncd: 'Phân phối chuẩn tích luỹ (Normal CD)', inv: 'Nghịch đảo chuẩn (Inverse Normal)', bpd: 'Nhị thức P(X = x)', bcd: 'Nhị thức tích luỹ P(X ≤ x)', ppd: 'Poisson P(X = x)', pcd: 'Poisson tích luỹ P(X ≤ x)' } as const;
  type K = keyof typeof kinds;
  let kind: K = 'bpd';
  const sel = h('select', { class: 'inp small', onchange: (e: Event) => { kind = (e.target as HTMLSelectElement).value as K; draw(); } }, (Object.keys(kinds) as K[]).map((k) => h('option', { value: k, selected: k === kind }, kinds[k])));
  const area = h('div', { class: 'cl-fields' });
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const draw = () => {
    area.textContent = ''; res.textContent = ''; err.textContent = '';
    const F: Record<string, ReturnType<typeof field>> = {};
    const add = (k: string, l: string, v: string, ph = '') => { F[k] = field(l, v, ph); area.append(F[k].el); };
    if (kind === 'npd') { add('x', 'x', '0'); add('s', 'σ', '1'); add('m', 'μ', '0'); }
    if (kind === 'ncd') { add('lo', 'Cận dưới', '-1', 'để trống = −∞'); add('hi', 'Cận trên', '1', 'để trống = +∞'); add('s', 'σ', '1'); add('m', 'μ', '0'); }
    if (kind === 'inv') { add('p', 'Diện tích bên trái', '0.975'); add('s', 'σ', '1'); add('m', 'μ', '0'); }
    if (kind === 'bpd' || kind === 'bcd') { add('x', 'x (có thể nhiều giá trị: 0,1,2 → dùng dấu ;)', '3'); add('n', 'N (số phép thử)', '10'); add('p', 'p (xác suất)', '0.5'); }
    if (kind === 'ppd' || kind === 'pcd') { add('x', 'x (nhiều giá trị: dùng dấu ;)', '2'); add('l', 'λ', '3'); }
    area.append(h('div', { class: 'cl-row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => {
      res.textContent = ''; err.textContent = '';
      try {
        const V = (k: string, def?: number) => { const s = F[k].i.value.trim(); if (!s && def !== undefined) return def; return numOf(s, st); };
        const D = (v: number) => showReal(v, false, P.comma);
        if (kind === 'npd') res.append(resultRow('p =', D(normPdf(V('x'), V('m'), V('s')))));
        else if (kind === 'ncd') res.append(resultRow('P =', D(normCdf(V('lo', -Infinity), V('hi', Infinity), V('m'), V('s')))));
        else if (kind === 'inv') res.append(resultRow('x =', D(invNorm(V('p'), V('m'), V('s')))));
        else {
          const xs = F.x.i.value.split(/\s*;\s*/).filter(Boolean).map((x) => numOf(x, st));
          for (const x of xs) {
            const v = kind === 'bpd' ? binomPd(x, V('n'), V('p')) : kind === 'bcd' ? binomCd(x, V('n'), V('p')) : kind === 'ppd' ? poissonPd(x, V('l')) : poissonCd(x, V('l'));
            res.append(resultRow(`x = ${x}:`, D(v)));
          }
        }
      } catch (e) { err.textContent = (e as Error).message; }
    } }, 'Tính')));
  };
  body.append(statusBar(), sel, area, err, res);
  draw();
}

// ======================= Tỉ lệ =======================
function ratioPanel(body: HTMLElement) {
  let which: 'c' | 'd' = 'd';
  const a = field('a', '2'), b = field('b', '3'), k = field('', '8');
  const lbl = h('span', { class: 'small-note' });
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const sel = h('select', { class: 'inp small', onchange: (e: Event) => { which = (e.target as HTMLSelectElement).value as 'c' | 'd'; upd(); } }, h('option', { value: 'd' }, 'a : b = c : X'), h('option', { value: 'c' }, 'a : b = X : d'));
  const upd = () => { (k.el.firstChild as HTMLElement).textContent = which === 'd' ? 'c' : 'd'; lbl.textContent = which === 'd' ? 'Tìm X sao cho a : b = c : X' : 'Tìm X sao cho a : b = X : d'; };
  upd();
  const go = h('button', { class: 'btn primary', type: 'button', onclick: () => {
    res.textContent = ''; err.textContent = '';
    try { res.append(resultRow('X =', showReal(ratio(numOf(a.i.value, st), numOf(b.i.value, st), numOf(k.i.value, st), which), P.exact, P.comma))); } catch (e) { err.textContent = (e as Error).message; }
  } }, 'Tính');
  body.append(statusBar(), sel, lbl, h('div', { class: 'cl-row3' }, a.el, b.el, k.el), h('div', { class: 'cl-row' }, go), err, res);
}

// ======================= Hộp toán =======================
function boxPanel(body: HTMLElement) {
  let kind: 'dice' | 'coin' = 'dice';
  const sel = h('select', { class: 'inp small', onchange: (e: Event) => { kind = (e.target as HTMLSelectElement).value as 'dice' | 'coin'; } }, h('option', { value: 'dice' }, 'Gieo xúc xắc (tổng số chấm)'), h('option', { value: 'coin' }, 'Tung đồng xu (số mặt sấp)'));
  const cnt = field('Số con / số đồng', '1'), trials = field('Số lần thử', '100');
  const res = h('div', { class: 'cl-tablewrap' });
  const err = errBox();
  const go = h('button', { class: 'btn primary', type: 'button', onclick: () => {
    res.textContent = ''; err.textContent = '';
    const c = Math.round(numOf(cnt.i.value, st)), t = Math.round(numOf(trials.i.value, st));
    if (!(c >= 1 && c <= 3) || !(t >= 1 && t <= 100000)) { err.textContent = 'Số con/đồng từ 1 đến 3; số lần thử từ 1 đến 100 000'; return; }
    const r = simulate(kind, c, t);
    const max = Math.max(...r.map((x) => x.rel), 1e-9);
    res.append(h('table', { class: 'cl-table' }, h('thead', null, h('tr', null, h('th', null, 'Kết quả'), h('th', null, 'Tần số'), h('th', null, 'Tần suất'), h('th', null, ''))),
      h('tbody', null, r.map((x) => h('tr', null, h('td', null, x.outcome), h('td', null, String(x.freq)), h('td', null, showReal(x.rel, false, P.comma).text), h('td', { class: 'cl-barc' }, h('div', { class: 'cl-bar', style: `width:${(x.rel / max) * 100}%` })))))));
  } }, 'Thực hiện');
  body.append(sel, h('div', { class: 'cl-row3' }, cnt.el, trials.el), h('div', { class: 'cl-row' }, go), err, res, h('p', { class: 'small-note' }, 'Tần suất tiến gần xác suất lí thuyết khi số lần thử lớn — dùng minh hoạ bài xác suất thực nghiệm.'));
}

// ======================= Kiểm tra =======================
function verifyPanel(body: HTMLElement) {
  const input = h('input', { class: 'cl-in', spellcheck: 'false', placeholder: 'vd: √8 = 2√2   hoặc   2^10 > 1000' }) as HTMLInputElement;
  const res = h('div', { class: 'cl-out' });
  const err = errBox();
  const go = () => {
    res.textContent = ''; err.textContent = '';
    try {
      const r = verify(input.value, st);
      res.append(h('div', { class: 'cl-big ' + (r.ok ? 'ok' : 'no') }, r.ok ? 'ĐÚNG' : 'SAI'), resultRow('Vế trái', r.left), resultRow('Vế phải', r.right));
    } catch (e) { err.textContent = (e as Error).message; }
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(); });
  body.append(statusBar(), input, h('div', { class: 'cl-row' }, h('button', { class: 'btn primary', type: 'button', onclick: go }, 'Kiểm tra')), err, res);
  setTimeout(() => input.focus(), 30);
}

