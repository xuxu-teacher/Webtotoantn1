/**
 * Hình minh hoạ kawaii (inline SVG, không tải ảnh ngoài) cho các thẻ trên Bảng điều khiển.
 * Nét đậm màu #1e293b, tô màu pastel, mắt cười + má hồng.
 */
import type { ReactElement, ReactNode } from 'react'

const INK = '#1e293b'
const BLUSH = '#fda4af'

/** Khuôn mặt cười: mắt cong (^ ^) hoặc mắt tròn, má hồng, miệng cười */
export function Face({ x, y, s = 1, eyes = 'happy' }: { x: number; y: number; s?: number; eyes?: 'happy' | 'dot' }) {
  const ex = 7 * s
  return (
    <g>
      {eyes === 'happy' ? (
        <>
          <path d={`M${x - ex - 3 * s} ${y} q${3 * s} ${-4 * s} ${6 * s} 0`} fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
          <path d={`M${x + ex - 3 * s} ${y} q${3 * s} ${-4 * s} ${6 * s} 0`} fill="none" stroke={INK} strokeWidth={2.4} strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx={x - ex} cy={y - 1 * s} r={2.3 * s} fill={INK} />
          <circle cx={x + ex} cy={y - 1 * s} r={2.3 * s} fill={INK} />
          <circle cx={x - ex + 0.8 * s} cy={y - 1.8 * s} r={0.7 * s} fill="#fff" />
          <circle cx={x + ex + 0.8 * s} cy={y - 1.8 * s} r={0.7 * s} fill="#fff" />
        </>
      )}
      <ellipse cx={x - ex - 3 * s} cy={y + 5 * s} rx={3 * s} ry={1.8 * s} fill={BLUSH} opacity={0.85} />
      <ellipse cx={x + ex + 3 * s} cy={y + 5 * s} rx={3 * s} ry={1.8 * s} fill={BLUSH} opacity={0.85} />
      <path d={`M${x - 3 * s} ${y + 4 * s} q${3 * s} ${3.5 * s} ${6 * s} 0`} fill="none" stroke={INK} strokeWidth={2.2} strokeLinecap="round" />
    </g>
  )
}

function Svg({ children, label }: { children: ReactNode; label: string }) {
  return (
    <svg viewBox="0 0 120 100" role="img" aria-label={label} strokeLinejoin="round" strokeLinecap="round">
      {children}
    </svg>
  )
}

const st = { stroke: INK, strokeWidth: 3 }

/** Sổ tay + robot nhỏ */
function NotebookRobot() {
  return (
    <Svg label="Sổ tay và robot">
      <g transform="rotate(-8 40 55)">
        <rect x="14" y="22" width="48" height="62" rx="6" fill="#fff" {...st} />
        <rect x="14" y="22" width="10" height="62" rx="4" fill="#93c5fd" {...st} />
        {[34, 46, 58, 70].map((y) => (
          <line key={y} x1="30" y1={y} x2="54" y2={y} stroke="#94a3b8" strokeWidth={2.2} />
        ))}
      </g>
      <line x1="90" y1="30" x2="90" y2="20" {...st} />
      <circle cx="90" cy="17" r="4" fill="#fcd34d" {...st} />
      <rect x="70" y="30" width="40" height="32" rx="10" fill="#bae6fd" {...st} />
      <Face x={90} y={45} s={0.9} eyes="dot" />
      <rect x="76" y="64" width="28" height="24" rx="7" fill="#7dd3fc" {...st} />
      <circle cx="90" cy="76" r="4" fill="#fcd34d" stroke={INK} strokeWidth={2} />
      <path d="M76 72 l-8 6" {...st} fill="none" />
      <path d="M104 72 l8 -6" {...st} fill="none" />
    </Svg>
  )
}

/** Sách mở + trái tim mọc mầm */
function BookHeart() {
  return (
    <Svg label="Sách mở và trái tim mọc mầm">
      <path d="M60 30 c0 -10 10 -14 10 -22" fill="none" stroke="#16a34a" strokeWidth={3} />
      <path d="M70 12 c8 -6 16 -2 16 -2 c-4 8 -12 8 -16 2z" fill="#86efac" {...st} />
      <path d="M66 20 c-8 -6 -15 -1 -15 -1 c4 7 11 7 15 1z" fill="#bbf7d0" {...st} />
      <path d="M60 64 c-24 -14 -26 -34 -12 -36 c6 -1 10 3 12 7 c2 -4 6 -8 12 -7 c14 2 12 22 -12 36z" fill="#fda4af" {...st} />
      <Face x={60} y={44} s={0.8} />
      <path d="M8 66 q26 -8 52 6 q26 -14 52 -6 v22 q-26 -8 -52 6 q-26 -14 -52 -6z" fill="#fff" {...st} />
      <path d="M60 72 v22" {...st} />
      <path d="M18 74 q16 -4 32 3 M70 77 q16 -7 32 -3" stroke="#94a3b8" strokeWidth={2} fill="none" />
    </Svg>
  )
}

/** Máy ảnh mặt cười */
function Camera() {
  return (
    <Svg label="Máy ảnh">
      <rect x="40" y="20" width="22" height="12" rx="4" fill="#fde68a" {...st} />
      <rect x="14" y="28" width="92" height="62" rx="14" fill="#fcd34d" {...st} />
      <rect x="86" y="36" width="12" height="8" rx="3" fill="#fff" {...st} />
      <circle cx="60" cy="59" r="24" fill="#fff" {...st} />
      <circle cx="60" cy="59" r="17" fill="#bae6fd" stroke={INK} strokeWidth={2.4} />
      <Face x={60} y={57} s={0.85} eyes="dot" />
      <circle cx="26" cy="40" r="3.5" fill="#f87171" stroke={INK} strokeWidth={2} />
    </Svg>
  )
}

/** Phiếu tô + bút chì cười */
function SheetPencil() {
  return (
    <Svg label="Phiếu tô và bút chì">
      <rect x="10" y="10" width="62" height="80" rx="7" fill="#fff" {...st} />
      {[0, 1, 2, 3].map((r) =>
        [0, 1, 2, 3].map((c) => (
          <circle key={`${r}${c}`} cx={24 + c * 12} cy={28 + r * 15} r="4.2" fill={(r + c * 3) % 4 === 1 ? INK : '#fff'} stroke={INK} strokeWidth={2} />
        )),
      )}
      <g transform="rotate(32 92 52)">
        <rect x="80" y="14" width="24" height="62" rx="5" fill="#fcd34d" {...st} />
        <rect x="80" y="14" width="24" height="10" rx="4" fill="#f9a8d4" {...st} />
        <path d="M80 76 l12 18 l12 -18z" fill="#fde7c2" {...st} />
        <path d="M89 89 l3 5 l3 -5z" fill={INK} />
        <Face x={92} y={46} s={0.75} />
      </g>
    </Svg>
  )
}

/** Nhóm học sinh chibi */
function Students() {
  const kid = (x: number, y: number, hair: string, shirt: string, s: number, girl = false) => (
    <g>
      <path d={`M${x - 15 * s} ${y + 40 * s} q0 -18 ${15 * s} -18 q${15 * s} 0 ${15 * s} 18z`} fill={shirt} {...st} />
      <circle cx={x} cy={y} r={15 * s} fill="#fde7d6" {...st} />
      <path d={`M${x - 15 * s} ${y - 2 * s} q${2 * s} -${16 * s} ${15 * s} -${15 * s} q${13 * s} -${1 * s} ${15 * s} ${15 * s} q-${10 * s} -${6 * s} -${15 * s} -${11 * s} q-${5 * s} ${7 * s} -${15 * s} ${11 * s}z`} fill={hair} {...st} />
      {girl && <circle cx={x + 14 * s} cy={y - 10 * s} r={4 * s} fill="#f9a8d4" stroke={INK} strokeWidth={2} />}
      <Face x={x} y={y + 3 * s} s={0.62 * s} eyes="dot" />
    </g>
  )
  return (
    <Svg label="Nhóm học sinh">
      {kid(30, 52, '#78350f', '#93c5fd', 0.85, true)}
      {kid(90, 52, '#1e293b', '#fcd34d', 0.85)}
      {kid(60, 44, '#451a03', '#86efac', 1)}
    </Svg>
  )
}

/** Đồng hồ + laptop nhỏ */
function ClockLaptop() {
  return (
    <Svg label="Đồng hồ và laptop">
      <rect x="34" y="34" width="70" height="44" rx="7" fill="#fbcfe8" {...st} />
      <rect x="41" y="41" width="56" height="30" rx="4" fill="#fff" stroke={INK} strokeWidth={2.4} />
      <Face x={69} y={55} s={0.85} />
      <path d="M26 78 h86 l-6 10 h-74z" fill="#f9a8d4" {...st} />
      <circle cx="24" cy="40" r="18" fill="#fef3c7" {...st} />
      <path d="M12 24 l-4 -4 M36 24 l4 -4" {...st} />
      <path d="M24 30 v10 l7 5" {...st} fill="none" />
      <circle cx="24" cy="40" r="2" fill={INK} />
    </Svg>
  )
}

/** Bảng xanh có tay chân */
function Board() {
  return (
    <Svg label="Bảng viết">
      <path d="M38 80 l-6 14 M82 80 l6 14" {...st} />
      <path d="M26 94 h12 M82 94 h12" {...st} />
      <path d="M18 48 q-10 4 -12 -8" {...st} fill="none" />
      <path d="M102 48 q12 -2 12 -14" {...st} fill="none" />
      <rect x="14" y="14" width="92" height="66" rx="8" fill="#fde68a" {...st} />
      <rect x="21" y="21" width="78" height="52" rx="4" fill="#4ade80" stroke={INK} strokeWidth={2.4} />
      <path d="M28 32 q4 -6 8 0 t8 0 M70 30 h16 M70 36 h12" stroke="#fff" strokeWidth={2.2} fill="none" />
      <Face x={60} y={52} s={1} />
      <rect x="72" y="73" width="14" height="5" rx="2" fill="#fff" stroke={INK} strokeWidth={2} />
    </Svg>
  )
}

/** Huy chương mặt cười */
function Medal() {
  return (
    <Svg label="Huy chương">
      <path d="M44 8 l10 32 h12 l10 -32z" fill="#93c5fd" {...st} />
      <path d="M60 8 v30" stroke={INK} strokeWidth={2} />
      <circle cx="60" cy="62" r="28" fill="#fcd34d" {...st} />
      <circle cx="60" cy="62" r="20" fill="#fde68a" stroke={INK} strokeWidth={2.2} strokeDasharray="4 3" />
      <Face x={60} y={62} s={1} />
      <path d="M96 22 l3 -7 l3 7 l7 3 l-7 3 l-3 7 l-3 -7 l-7 -3z" fill="#fff" stroke={INK} strokeWidth={2} />
    </Svg>
  )
}

export const ART: Record<string, () => ReactElement> = {
  khbd: NotebookRobot,
  'khbd-hoa-nhap': BookHeart,
  'cham-phieu': Camera,
  'tao-phieu': SheetPencil,
  lop: Students,
  'thi-thu': ClockLaptop,
  'bang-giang': Board,
  'quan-tri': Medal,
}

/** Màu nền pastel từng thẻ */
export const CARD_BG: Record<string, string> = {
  khbd: '#E0F2FE',
  'khbd-hoa-nhap': '#D1FAE5',
  'cham-phieu': '#FEF3C7',
  'tao-phieu': '#D1FAE5',
  lop: '#E0F2FE',
  'thi-thu': '#FCE7F3',
  'bang-giang': '#FEF3C7',
  'quan-tri': '#E2E8F0',
}
