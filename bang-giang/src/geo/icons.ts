// Biểu tượng cho các công cụ hình học
import type { GeoToolId, QuickShape } from './tools';

const s = (d: string) => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const dot = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="1.9" fill="currentColor" stroke="none"/>`;

export const GEO_ICONS: Record<GeoToolId, string> = {
  move: s('<path d="M5 3l12 8-5 1.5 3.5 6-2.5 1.5-3.5-6L6 17z" fill="currentColor" fill-opacity=".15"/>'),
  point: s(dot(12, 12) + '<path d="M14 9l3-3" opacity=".5"/><text x="15" y="9" font-size="7" fill="currentColor" stroke="none" font-style="italic">A</text>'),
  seg: s('<path d="M5 18L19 6"/>' + dot(5, 18) + dot(19, 6)),
  line: s('<path d="M2 20L22 4"/>' + dot(8, 15) + dot(16, 9)),
  ray: s('<path d="M5 18L22 4"/>' + dot(5, 18) + dot(13, 11.4)),
  vec: s('<path d="M5 18L18 7"/><path d="M13 6.5L18.5 6.5 18 12" />' + dot(5, 18)),
  poly: s('<path d="M4 18l4-12 10 2 2 8-7 4z" fill="currentColor" fill-opacity=".12"/>'),
  regpoly: s('<path d="M12 3l8 6-3 10H7L4 9z" fill="currentColor" fill-opacity=".12"/>'),
  circ: s('<circle cx="12" cy="12" r="8"/>' + dot(12, 12) + dot(20, 12)),
  circ3: s('<circle cx="12" cy="12" r="8"/>' + dot(5, 8) + dot(17, 6) + dot(14, 19.7)),
  compass: s('<path d="M12 3l-6 18M12 3l6 18M8 13h8"/>' + dot(12, 3)),
  mid: s('<path d="M4 18L20 6"/>' + dot(4, 18) + dot(20, 6) + '<circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>'),
  perp: s('<path d="M3 18h18M12 18V4"/><path d="M12 14h4v4"/>'),
  par: s('<path d="M3 16L19 8M5 20L21 12"/>'),
  alt: s('<path d="M3 19h18L11 5z"/><path d="M11 5v14" stroke-dasharray="2 2"/><path d="M11 16h3v3"/>'),
  pbis: s('<path d="M4 16h16"/><path d="M12 4v16" stroke-dasharray="3 2"/>' + dot(4, 16) + dot(20, 16) + '<path d="M7 15v2M17 15v2"/>'),
  bis: s('<path d="M3 19L21 19M3 19L15 5"/><path d="M3 19L21 11" stroke-dasharray="3 2"/>'),
  tan: s('<circle cx="10" cy="13" r="6"/><path d="M2 5.5L22 5.5"/>' + dot(10, 7)),
  inter: s('<path d="M4 18L20 6M4 6l16 12"/><circle cx="12" cy="12" r="2.6" fill="currentColor" stroke="none"/>'),
  refl: s('<path d="M12 3v18" stroke-dasharray="3 2"/><path d="M4 16l4-8 2 8zM20 16l-4-8-2 8z" fill="currentColor" fill-opacity=".15"/>'),
  trans: s('<path d="M3 17l3-6 3 6z M14 11l3-6 3 6z" fill="currentColor" fill-opacity=".15"/><path d="M8 19l9-6" /><path d="M14 13h3v3"/>'),
  rot: s('<path d="M18 8a7 7 0 1 0 1 6"/><path d="M19 3v5h-5"/>' + dot(12, 12)),
  right: s('<path d="M4 4v16h16"/><path d="M4 14h6v6"/>'),
  angle: s('<path d="M4 19h16M4 19L16 6"/><path d="M11 19a7 7 0 0 0-2-5"/>'),
  ticks: s('<path d="M3 18L21 6"/><path d="M10 10l3 4M12.5 8.5l3 4"/>'),
  len: s('<path d="M3 16h18M3 13v6M21 13v6"/><text x="7" y="10" font-size="7.5" fill="currentColor" stroke="none">cm</text>'),
  name: s('<text x="5" y="17" font-size="13" font-style="italic" font-family="Times New Roman, serif" fill="currentColor" stroke="none">A</text>' + dot(17, 15)),
  del: s('<path d="M4 7h16M10 11v6M14 11v6"/><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>'),
  quick: s('<path d="M4 19h16L12 5z" fill="currentColor" fill-opacity=".12"/><path d="M18 3l3 3-3 3" />'),
};

export const QUICK_LIST: { id: QuickShape; vi: string; en: string; icon: string }[] = [
  { id: 'tri', vi: 'Tam giác', en: 'Triangle', icon: s('<path d="M3 19h18L9 5z"/>') },
  { id: 'triRight', vi: 'Tam giác vuông', en: 'Right triangle', icon: s('<path d="M4 19h16L4 5z"/><path d="M4 15h4v4"/>') },
  { id: 'triIso', vi: 'Tam giác cân', en: 'Isosceles', icon: s('<path d="M3 19h18L12 4z"/><path d="M6.5 11l2 1.2M17.5 11l-2 1.2"/>') },
  { id: 'triEq', vi: 'Tam giác đều', en: 'Equilateral', icon: s('<path d="M3 19h18L12 3.4z"/>') },
  { id: 'square', vi: 'Hình vuông', en: 'Square', icon: s('<rect x="4" y="4" width="16" height="16"/>') },
  { id: 'rect', vi: 'Hình chữ nhật', en: 'Rectangle', icon: s('<rect x="2" y="6" width="20" height="12"/>') },
  { id: 'rhombus', vi: 'Hình thoi', en: 'Rhombus', icon: s('<path d="M12 2l8 10-8 10-8-10z"/>') },
  { id: 'para', vi: 'Hình bình hành', en: 'Parallelogram', icon: s('<path d="M7 5h15l-5 14H2z"/>') },
  { id: 'trap', vi: 'Hình thang', en: 'Trapezoid', icon: s('<path d="M7 5h10l5 14H2z"/>') },
  { id: 'regpoly', vi: 'Đa giác đều (n cạnh)', en: 'Regular n-gon', icon: s('<path d="M12 2l9 6.5-3.4 10.5H6.4L3 8.5z"/>') },
  { id: 'circle', vi: 'Đường tròn', en: 'Circle', icon: s('<circle cx="12" cy="12" r="9"/>' + dot(12, 12)) },
];

export const GEO_GROUPS: { tools: GeoToolId[] }[] = [
  { tools: ['move', 'quick'] },
  { tools: ['point', 'seg', 'line', 'ray', 'vec', 'poly', 'regpoly', 'circ', 'circ3', 'compass'] },
  { tools: ['mid', 'perp', 'par', 'alt', 'pbis', 'bis', 'tan', 'inter'] },
  { tools: ['refl', 'trans', 'rot'] },
  { tools: ['right', 'angle', 'ticks', 'len', 'name', 'del'] },
];

export const GEO_NAMES: Record<GeoToolId, [string, string]> = {
  move: ['Di chuyển / chọn', 'Move / select'], quick: ['Vẽ nhanh hình', 'Quick shapes'], point: ['Điểm', 'Point'],
  seg: ['Đoạn thẳng', 'Segment'], line: ['Đường thẳng', 'Line'], ray: ['Tia', 'Ray'], vec: ['Vectơ', 'Vector'],
  poly: ['Đa giác', 'Polygon'], regpoly: ['Đa giác đều', 'Regular polygon'], circ: ['Đường tròn (tâm, điểm)', 'Circle'],
  circ3: ['Đường tròn qua 3 điểm', 'Circle through 3 points'], compass: ['Compa (bán kính bằng đoạn)', 'Compass'],
  mid: ['Trung điểm', 'Midpoint'], perp: ['Đường vuông góc', 'Perpendicular'], par: ['Đường song song', 'Parallel'],
  alt: ['Đường cao (chân đường cao)', 'Altitude'], pbis: ['Đường trung trực', 'Perpendicular bisector'],
  bis: ['Phân giác', 'Angle bisector'], tan: ['Tiếp tuyến', 'Tangent'], inter: ['Giao điểm', 'Intersection'],
  refl: ['Phép đối xứng (tâm / trục)', 'Reflect'], trans: ['Phép tịnh tiến', 'Translate'], rot: ['Phép quay', 'Rotate'],
  right: ['Kí hiệu góc vuông', 'Right-angle mark'], angle: ['Góc (hiện số đo)', 'Angle'], ticks: ['Kí hiệu đoạn bằng nhau', 'Equal marks'],
  len: ['Hiện độ dài', 'Show length'], name: ['Đặt tên điểm', 'Rename point'], del: ['Xoá đối tượng', 'Delete'],
};
