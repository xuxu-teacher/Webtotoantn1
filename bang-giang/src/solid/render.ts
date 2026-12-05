// Vẽ cảnh 3D: phép chiếu kiểu SGK (xiên) hoặc chiếu vuông góc xoay tự do; nét khuất tự động vẽ đứt.
import { type Scene, type V3, dot, cross, unit, lerp, add, mul, circlePts } from './model';

export interface View {
  /** 'sgk': phép chiếu song song xiên như hình vẽ sách giáo khoa; 'free': chiếu vuông góc, xoay tự do */
  mode: 'sgk' | 'free';
  /** xoay vật quanh trục đứng (độ) */
  yaw: number;
  /** góc nhìn từ trên xuống (độ, chế độ free) */
  elev: number;
  /** góc xiên của trục Ox trên hình (độ, chế độ sgk) */
  angle: number;
  /** hệ số rút gọn theo trục Ox (chế độ sgk) */
  k: number;
}
export const DEFAULT_VIEW: View = { mode: 'sgk', yaw: 0, elev: 18, angle: 40, k: 0.55 };

export interface Projector { P: (p: V3) => [number, number]; v: V3 }

export function projector(view: View, orthoOnly = false): Projector {
  const y = (view.yaw * Math.PI) / 180;
  const c = Math.cos(y), s = Math.sin(y);
  // Rz(yaw)ᵀ áp lên vectơ hàng
  const rot = (r: V3): V3 => [r[0] * c + r[1] * s, -r[0] * s + r[1] * c, r[2]];
  let r1: V3, r2: V3, v: V3;
  if (view.mode === 'sgk' && !orthoOnly) {
    const a = (view.angle * Math.PI) / 180, k = view.k;
    r1 = [-k * Math.cos(a), 1, 0]; r2 = [-k * Math.sin(a), 0, 1]; v = unit([1, k * Math.cos(a), k * Math.sin(a)]);
  } else {
    const e = (view.elev * Math.PI) / 180;
    r1 = [0, 1, 0]; r2 = [-Math.sin(e), 0, Math.cos(e)]; v = [Math.cos(e), 0, Math.sin(e)];
  }
  const R1 = rot(r1), R2 = rot(r2), V = rot(v);
  return { P: (p) => [dot(R1, p), dot(R2, p)], v: V };
}

interface Face2D { poly: [number, number][]; minX: number; maxX: number; minY: number; maxY: number; n: V3; d: number; nv: number }

/** Bộ kiểm tra khuất: điểm bị che nếu tia từ điểm về phía người xem cắt một mặt nằm phía trước */
export function occlusion(scene: Scene, pj: Projector) {
  let size = 1;
  const faces: Face2D[] = [];
  for (const f of scene.faces) {
    if (f.length < 3) continue;
    let n: V3 = [0, 0, 0];
    for (let i = 0; i < f.length; i++) n = add(n, cross(f[i], f[(i + 1) % f.length]));
    if (Math.hypot(...n) < 1e-12) continue;
    n = unit(n);
    const nv = dot(n, pj.v);
    if (Math.abs(nv) < 1e-9) continue;
    const poly = f.map(pj.P);
    const xs = poly.map((p) => p[0]), ys = poly.map((p) => p[1]);
    faces.push({ poly, n, d: dot(n, f[0]), nv, minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys) });
    size = Math.max(size, ...f.map((p) => Math.abs(p[0]) + Math.abs(p[1]) + Math.abs(p[2])));
  }
  const epsT = 1e-6 * size, epsIn = 1e-5 * size;
  return (p: V3): boolean => {
    const [x, y] = pj.P(p);
    for (const f of faces) {
      if (x < f.minX || x > f.maxX || y < f.minY || y > f.maxY) continue;
      const t = (f.d - dot(f.n, p)) / f.nv;
      if (t <= epsT) continue;
      if (insideStrict(f.poly, x, y, epsIn)) return true;
    }
    return false;
  };
}

function insideStrict(poly: [number, number][], x: number, y: number, eps: number): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i], [xj, yj] = poly[j];
    // sát cạnh → coi như trong (điểm nằm trên chính mặt đó đã bị loại nhờ điều kiện t > 0)
    const dx = xj - xi, dy = yj - yi, L2 = dx * dx + dy * dy;
    if (L2 > 0) {
      const t = Math.max(0, Math.min(1, ((x - xi) * dx + (y - yi) * dy) / L2));
      if (Math.hypot(x - xi - t * dx, y - yi - t * dy) < eps) return true;
    }
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Chia đoạn thẳng thành các khúc thấy / khuất */
export function splitVisibility(a: V3, b: V3, hidden: (p: V3) => boolean, samples: number): { t0: number; t1: number; hidden: boolean }[] {
  const runs: { t0: number; t1: number; hidden: boolean }[] = [];
  const at = (t: number) => hidden(lerp(a, b, t));
  let prevT = 0, prevH = at(0.5 / samples);
  let start = 0;
  for (let i = 1; i < samples; i++) {
    const t = (i + 0.5) / samples, hh = at(t);
    if (hh !== prevH) {
      // tìm ranh giới bằng chia đôi
      let lo = prevT + 0.5 / samples, hi = t;
      for (let k = 0; k < 12; k++) { const m = (lo + hi) / 2; if (at(m) === prevH) lo = m; else hi = m; }
      runs.push({ t0: start, t1: (lo + hi) / 2, hidden: prevH });
      start = (lo + hi) / 2; prevH = hh;
    }
    prevT = t - 0.5 / samples;
  }
  runs.push({ t0: start, t1: 1, hidden: prevH });
  return runs;
}

export interface RenderOpts {
  width?: number; height?: number; scale?: number; lineWidth?: number; color?: string; showLabels?: boolean;
  /** cỡ chữ tên điểm (px) */
  labelSize?: number;
  /** nét khuất: vẽ đứt (mặc định) hoặc bỏ hẳn */
  hiddenMode?: 'dash' | 'hide';
  /** chấm mọi điểm có tên */
  dotAll?: boolean;
  /** độ dời tên điểm do người dùng kéo (px) */
  labelOffsets?: Record<string, [number, number]>;
}

/** Vị trí trên ảnh (đơn vị px trước khi nhân scale) để bấm chọn điểm / kéo tên */
export interface Layout { W: number; H: number; points: { name: string; x: number; y: number }[]; labels: { name: string; x: number; y: number; w: number; h: number }[] }

const FONT = '"Times New Roman", "Noto Serif", serif';

/** Vẽ cảnh lên canvas mới (kích thước tự khớp hình) */
export function renderScene(scene: Scene, view: View, o: RenderOpts = {}): HTMLCanvasElement {
  return renderSceneEx(scene, view, o).canvas;
}

export function renderSceneEx(scene: Scene, view: View, o: RenderOpts = {}): { canvas: HTMLCanvasElement; layout: Layout } {
  const pj = projector(view, scene.orthoOnly);
  const hidden = occlusion(scene, pj);
  const offs = o.labelOffsets ?? {};
  const outlines = scene.spheres.map((sp) => circlePts(sp.c, sp.r, pj.v, 180));
  // khung bao
  const all: [number, number][] = [];
  const push = (p: V3) => all.push(pj.P(p));
  scene.lines.forEach((l) => { push(l.a); push(l.b); });
  scene.curves.forEach((c) => c.pts.forEach(push));
  scene.labels.forEach((l) => push(l.p));
  scene.faces.forEach((f) => f.forEach(push));
  scene.texts.forEach((t) => push(t.p));
  outlines.forEach((c) => c.forEach(push));
  if (!all.length) all.push([0, 0], [1, 1]);
  const minX = Math.min(...all.map((p) => p[0])), maxX = Math.max(...all.map((p) => p[0]));
  const minY = Math.min(...all.map((p) => p[1])), maxY = Math.max(...all.map((p) => p[1]));
  const target = o.width ?? 420;
  const maxOff = Math.max(0, ...Object.values(offs).map(([x, y]) => Math.max(Math.abs(x), Math.abs(y))));
  const fs = o.labelSize ?? 19;
  const pad = Math.round(16 + fs + Math.min(80, maxOff));
  const s = Math.min((target - 2 * pad) / Math.max(1e-6, maxX - minX), ((o.height ?? target * 0.95) - 2 * pad) / Math.max(1e-6, maxY - minY));
  const W = Math.ceil((maxX - minX) * s + 2 * pad), H = Math.ceil((maxY - minY) * s + 2 * pad);
  const sc = o.scale ?? 2;
  const c = document.createElement('canvas');
  c.width = Math.round(W * sc); c.height = Math.round(H * sc);
  const ctx = c.getContext('2d')!;
  ctx.scale(sc, sc);
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
  const X = (p: V3): [number, number] => { const [x, y] = pj.P(p); return [pad + (x - minX) * s, pad + (maxY - y) * s]; };
  const col = o.color ?? '#000';
  ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const lw = o.lineWidth ?? 1.5;
  const hideHidden = o.hiddenMode === 'hide';
  const DASH = [4 + 2 * lw, 2.5 + 1.2 * lw];
  const strokeRun = (pts: [number, number][], dashed: boolean, w = lw, color = col) => {
    if (pts.length < 2 || (dashed && hideHidden)) return;
    ctx.strokeStyle = color;
    ctx.setLineDash(dashed ? DASH : []); ctx.lineWidth = dashed ? w * 0.85 : w;
    ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); ctx.stroke();
  };
  // miền tô (dưới cùng)
  for (const f of scene.fills) {
    if (f.pts.length < 3) continue;
    ctx.save(); ctx.globalAlpha = 0.2; ctx.fillStyle = f.color;
    ctx.beginPath(); f.pts.forEach((p, i) => { const [x, y] = X(p); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); }); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  // đoạn thẳng
  for (const l of scene.lines) {
    const [x1, y1] = X(l.a), [x2, y2] = X(l.b);
    const len = Math.hypot(x2 - x1, y2 - y1);
    const w = l.width ?? lw, color = l.color ?? col;
    if (l.style === 'solid' || l.style === 'dashed') strokeRun([[x1, y1], [x2, y2]], l.style === 'dashed', w, color);
    else for (const r of splitVisibility(l.a, l.b, hidden, Math.max(12, Math.min(300, Math.round(len / 3))))) strokeRun([X(lerp(l.a, l.b, r.t0)), X(lerp(l.a, l.b, r.t1))], r.hidden, w, color);
    if (l.arrow) {
      const a = Math.atan2(y2 - y1, x2 - x1);
      ctx.fillStyle = color;
      ctx.setLineDash([]); ctx.beginPath(); ctx.moveTo(x2, y2); ctx.lineTo(x2 - 10 * Math.cos(a - 0.33), y2 - 10 * Math.sin(a - 0.33)); ctx.lineTo(x2 - 10 * Math.cos(a + 0.33), y2 - 10 * Math.sin(a + 0.33)); ctx.closePath(); ctx.fill();
      ctx.fillStyle = col;
    }
  }
  // đường cong (đáy tròn, đường tròn, cung góc, xích đạo…)
  for (const cv of scene.curves) {
    if (cv.pts.length < 2) continue;
    const pts = cv.closed ? [...cv.pts, cv.pts[0]] : cv.pts;
    const back = cv.back;
    const hid = (p: V3) => cv.style === 'dashed' || (back ? dot(sub3(p, back), pj.v) < -1e-9 : false) || (cv.style !== 'solid' && hidden(p));
    let run: [number, number][] = [X(pts[0])];
    let runH = hid(lerp(pts[0], pts[1], 0.5));
    for (let i = 1; i < pts.length; i++) {
      const hh = hid(lerp(pts[i - 1], pts[i], 0.5));
      if (hh !== runH) { strokeRun(run, runH, cv.width ?? lw, cv.color ?? col); run = [X(pts[i - 1])]; runH = hh; }
      run.push(X(pts[i]));
    }
    strokeRun(run, runH, cv.width ?? lw, cv.color ?? col);
  }
  // đường viền mặt cong
  ctx.setLineDash([]);
  for (const e of scene.meshEdges) {
    const f1 = dot(e.n1, pj.v), f2 = dot(e.n2, pj.v);
    if ((f1 > 0) === (f2 > 0)) continue;
    const mid = lerp(e.a, e.b, 0.5);
    strokeRun([X(e.a), X(e.b)], hidden(add(mid, mul(unit(add(e.n1, e.n2)), 1e-4))));
  }
  // mặt cầu: viền = ảnh của đường tròn lớn vuông góc với phương chiếu
  scene.spheres.forEach((sp, i) => { const pts = outlines[i].map(X); pts.push(pts[0]); strokeRun(pts, false, lw, sp.color ?? col); });
  // kí hiệu đoạn bằng nhau
  for (const t of scene.ticks) {
    const [x1, y1] = X(t.a), [x2, y2] = X(t.b);
    const L = Math.hypot(x2 - x1, y2 - y1) || 1, ux = (x2 - x1) / L, uy = (y2 - y1) / L;
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    for (let k = 0; k < t.n; k++) {
      const d = (k - (t.n - 1) / 2) * 4;
      const cx = mx + ux * d, cy = my + uy * d;
      strokeRun([[cx - uy * 6 - ux * 1.5, cy + ux * 6 - uy * 1.5], [cx + uy * 6 + ux * 1.5, cy - ux * 6 + uy * 1.5]], false, Math.max(1, lw * 0.8), t.color ?? col);
    }
  }
  // chấm điểm
  ctx.setLineDash([]); ctx.fillStyle = col;
  const dots = o.dotAll ? [...scene.dots, ...scene.labels.map((l) => l.p)] : scene.dots;
  for (const d of dots) { const [x, y] = X(d); ctx.beginPath(); ctx.arc(x, y, 1.6 + lw * 0.5, 0, Math.PI * 2); ctx.fill(); }
  // nhãn
  const layout: Layout = { W, H, points: [], labels: [] };
  const lp = scene.labels.map((l) => X(l.p));
  scene.labels.forEach((l, i) => layout.points.push({ name: l.name, x: lp[i][0], y: lp[i][1] }));
  if (o.showLabels ?? true) {
    const cx = lp.reduce((a, p) => a + p[0], 0) / Math.max(1, lp.length), cy = lp.reduce((a, p) => a + p[1], 0) / Math.max(1, lp.length);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = col;
    const placed: { x: number; y: number; w: number; h: number }[] = [];
    const clash = (x: number, y: number, w: number, hh: number) => placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 - 1 && Math.abs(q.y - y) < (q.h + hh) / 2 - 1);
    scene.labels.forEach((l, i) => {
      const [px, py] = lp[i];
      let dx = px - cx, dy = py - cy;
      const d = Math.hypot(dx, dy);
      if (d < 4) { dx = -0.7; dy = 0.7; } else { dx /= d; dy /= d; }
      const R = fs * 0.8;
      ctx.font = `italic ${fs}px ${FONT}`;
      const w0 = ctx.measureText(l.name).width + 4, h0 = fs;
      let x = px + dx * R, y = py + dy * R;
      const off = offs[l.name];
      if (off) { x += off[0]; y += off[1]; }
      else if (clash(x, y, w0, h0)) {
        // thử các hướng khác quanh điểm (tránh tên chồng lên nhau)
        const a0 = Math.atan2(dy, dx);
        for (const da of [0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
          for (const rr of [R, R * 1.6]) {
            const tx = px + Math.cos(a0 + da) * rr, ty = py + Math.sin(a0 + da) * rr;
            if (!clash(tx, ty, w0, h0)) { x = tx; y = ty; break; }
          }
          if (x !== px + dx * R || y !== py + dy * R) break;
        }
      }
      const w = drawName(ctx, l.name, x, y, fs);
      placed.push({ x, y, w: w + 2, h: h0 });
      layout.labels.push({ name: l.name, x, y, w: w + 6, h: fs + 4 });
    });
    for (const t of scene.texts) {
      const [x0, y0] = X(t.p); const off = offs['"' + t.text] ?? [0, 0];
      ctx.font = `italic ${fs}px ${FONT}`; ctx.fillStyle = t.color ?? col;
      const x = x0 + 12 + off[0], y = y0 - 12 + off[1];
      ctx.fillText(t.text, x, y);
      layout.labels.push({ name: '"' + t.text, x, y, w: ctx.measureText(t.text).width + 6, h: fs + 4 });
      ctx.fillStyle = col;
    }
    for (const a of scene.axisLabels ?? []) { const [x, y] = X(a.p); ctx.font = `italic ${fs - 1}px ${FONT}`; ctx.fillText(a.name, x + 10, y - 10); }
  }
  return { canvas: c, layout };
}

const sub3 = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

/** Tên điểm: chữ in nghiêng, dấu phẩy trên (A'), chỉ số dưới (A1 → A₁) */
function drawName(ctx: CanvasRenderingContext2D, name: string, x: number, y: number, fs = 19): number {
  const m = /^([A-Z])_?(\d*)('*)$/.exec(name) ?? [name, name, '', ''];
  ctx.font = `italic ${fs}px ${FONT}`;
  const w = ctx.measureText(m[1]).width;
  const sub = m[2], pr = m[3];
  const k = fs / 19;
  const total = w + (sub ? 8 * k * sub.length : 0) + (pr ? 4 * k * pr.length : 0);
  const x0 = x - total / 2 + w / 2;
  ctx.fillText(m[1], x0, y);
  if (pr) { ctx.font = `${fs}px ${FONT}`; ctx.fillText(pr.replace(/'/g, '′'), x0 + w / 2 + 3 * k, y - 2 * k); }
  if (sub) { ctx.font = `italic ${Math.round(fs * 0.63)}px ${FONT}`; ctx.textAlign = 'left'; ctx.fillText(sub, x0 + w / 2 + 0.5, y + 6 * k); ctx.textAlign = 'center'; }
  return total;
}
