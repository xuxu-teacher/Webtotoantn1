/** Hình vẽ inline SVG cho trang đăng nhập: logo "Xu", hoạ tiết nền, icon 4 thẻ, chú gấu đọc sách */
import { ART, Face } from './DashboardIcons'

const INK = '#1e293b'
const st = { stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

/** Logo tròn chữ "Xu" + ngôi sao, trái tim, mầm lá */
export function XuLogo({ size = 64 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 80 80" role="img" aria-label="Xu">
      <circle cx="40" cy="42" r="28" fill="#C7F2E3" stroke="#0F3D3E" strokeWidth="2" />
      <circle cx="40" cy="42" r="23.5" fill="none" stroke="#0F3D3E" strokeOpacity=".35" strokeWidth="1" strokeDasharray="3 3" />
      <text x="40" y="52" textAnchor="middle" fontFamily="Pacifico, 'Nunito', cursive" fontSize="27" fill="#0F3D3E">
        Xu
      </text>
      {/* ngôi sao */}
      <path d="M66 12 l2 5 l5 2 l-5 2 l-2 5 l-2 -5 l-5 -2 l5 -2z" fill="#FDE68A" stroke="#0F3D3E" strokeWidth="1.4" strokeLinejoin="round" />
      {/* trái tim */}
      <path d="M13 66 c-5 -3 -6 -8 -3 -9 c1.5 -.4 2.6 .6 3 1.6 c.5 -1 1.6 -2 3 -1.6 c3 1 2 6 -3 9z" fill="#FDA4AF" stroke="#0F3D3E" strokeWidth="1.3" strokeLinejoin="round" />
      {/* mầm lá */}
      <path d="M40 14 v-5" stroke="#0F3D3E" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M40 10 c3 -5 8 -4 8 -4 c-1 4 -5 6 -8 4z" fill="#86EFAC" stroke="#0F3D3E" strokeWidth="1.3" strokeLinejoin="round" />
      <path d="M40 11 c-3 -4 -7 -3 -7 -3 c1 4 4 5 7 3z" fill="#BBF7D0" stroke="#0F3D3E" strokeWidth="1.3" strokeLinejoin="round" />
      <circle cx="11" cy="22" r="1.8" fill="#0F3D3E" opacity=".5" />
      <circle cx="72" cy="58" r="1.5" fill="#0F3D3E" opacity=".5" />
    </svg>
  )
}

/** Hoạ tiết doodle mờ trên nền: sao, mầm cây, chấm tròn */
export function Doodles() {
  const star = (x: number, y: number, s: number) => <path d={`M${x} ${y - 9 * s} l${2.4 * s} ${6.6 * s} l${6.6 * s} ${2.4 * s} l-${6.6 * s} ${2.4 * s} l-${2.4 * s} ${6.6 * s} l-${2.4 * s} -${6.6 * s} l-${6.6 * s} -${2.4 * s} l${6.6 * s} -${2.4 * s}z`} />
  const sprout = (x: number, y: number, s: number) => (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0 v-14" />
      <path d="M0 -10 c4 -7 12 -6 12 -6 c-1 6 -8 8 -12 6z" />
      <path d="M0 -6 c-4 -6 -10 -4 -10 -4 c1 5 6 6 10 4z" />
    </g>
  )
  return (
    <svg className="lx-doodles" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <g fill="none" stroke="#0F3D3E" strokeWidth="1.6" strokeLinejoin="round" strokeLinecap="round" opacity=".16">
        {star(90, 120, 1)}
        {star(560, 70, 0.7)}
        {star(1110, 180, 1.2)}
        {star(80, 640, 0.8)}
        {star(640, 740, 1)}
        {star(1060, 690, 0.7)}
        {sprout(230, 760, 1.6)}
        {sprout(1150, 470, 1.4)}
        {sprout(420, 210, 1)}
        <path d="M300 60 q20 -18 40 0 t40 0" />
        <path d="M900 760 q20 -18 40 0 t40 0" />
        <path d="M20 380 c20 -10 30 10 50 0" />
      </g>
      <g fill="#0F3D3E" opacity=".12">
        {[
          [180, 300, 4],
          [760, 140, 3],
          [980, 90, 5],
          [470, 620, 4],
          [1180, 320, 3],
          [40, 520, 3],
          [820, 560, 3],
          [360, 470, 2.5],
        ].map(([x, y, r]) => (
          <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />
        ))}
      </g>
    </svg>
  )
}

/** Quyển sổ có mặt cười */
function NotebookFace() {
  return (
    <svg viewBox="0 0 120 100" aria-hidden="true">
      <rect x="30" y="10" width="62" height="82" rx="9" fill="#fff" {...st} />
      <rect x="30" y="10" width="14" height="82" rx="6" fill="#6EE7B7" {...st} />
      {[24, 42, 60, 78].map((y) => (
        <path key={y} d={`M26 ${y} h10`} {...st} />
      ))}
      <Face x={68} y={46} s={1.2} />
      <path d="M56 72 h24" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

/** Màn hình nhỏ có mặt cười */
function Monitor() {
  return (
    <svg viewBox="0 0 120 100" aria-hidden="true">
      <path d="M50 74 l-4 14 h28 l-4 -14" fill="#bfdbfe" {...st} />
      <rect x="14" y="12" width="92" height="62" rx="10" fill="#93c5fd" {...st} />
      <rect x="22" y="20" width="76" height="46" rx="6" fill="#fff" stroke={INK} strokeWidth="2.4" />
      <Face x={60} y={42} s={1.1} eyes="dot" />
      <path d="M34 88 h52" {...st} />
    </svg>
  )
}

export const FEATURE_ART = {
  notebook: NotebookFace,
  camera: ART['cham-phieu'],
  board: ART['bang-giang'],
  monitor: Monitor,
}

/** Gấu chibi đọc sách, có bóng bay — ngồi trên mép phải khung đăng nhập */
export function BearReading() {
  return (
    <svg className="lx-bear" viewBox="0 0 170 150" aria-hidden="true">
      {/* bóng bay */}
      <path d="M128 66 q-6 -14 2 -26 M140 64 q8 -16 4 -30" fill="none" stroke={INK} strokeWidth="1.6" />
      <ellipse cx="128" cy="26" rx="13" ry="16" fill="#FBCFE8" {...st} strokeWidth={2.4} />
      <ellipse cx="148" cy="20" rx="12" ry="15" fill="#BFDBFE" {...st} strokeWidth={2.4} />
      <path d="M124 18 q2 -6 7 -7" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M144 12 q2 -5 6 -6" stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M126 42 l2 3 l2 -3z M146 35 l2 3 l2 -3z" fill={INK} />
      {/* thân */}
      <ellipse cx="80" cy="118" rx="40" ry="28" fill="#D6B08C" {...st} />
      {/* tai */}
      <circle cx="52" cy="40" r="12" fill="#D6B08C" {...st} />
      <circle cx="52" cy="40" r="5.5" fill="#F5C9A8" />
      <circle cx="108" cy="40" r="12" fill="#D6B08C" {...st} />
      <circle cx="108" cy="40" r="5.5" fill="#F5C9A8" />
      {/* đầu */}
      <ellipse cx="80" cy="68" rx="36" ry="31" fill="#D6B08C" {...st} />
      <ellipse cx="80" cy="80" rx="13" ry="9.5" fill="#F5E1CC" stroke={INK} strokeWidth="2" />
      <ellipse cx="80" cy="75.5" rx="4" ry="3" fill={INK} />
      <path d="M76 82 q4 4 8 0" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" />
      <path d="M62 64 q4 -5 8 0 M90 64 q4 -5 8 0" fill="none" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
      <ellipse cx="58" cy="76" rx="5" ry="3" fill="#FDA4AF" opacity=".9" />
      <ellipse cx="102" cy="76" rx="5" ry="3" fill="#FDA4AF" opacity=".9" />
      {/* quyển sách đang đọc */}
      <path d="M44 112 q18 -8 36 2 q18 -10 36 -2 v28 q-18 -8 -36 2 q-18 -10 -36 -2z" fill="#fff" {...st} />
      <path d="M80 114 v28" {...st} />
      <path d="M52 120 q10 -4 20 1 M88 121 q10 -5 20 -1 M52 128 q10 -4 20 1 M88 129 q10 -5 20 -1" stroke="#94a3b8" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      {/* tay ôm sách */}
      <ellipse cx="44" cy="124" rx="8" ry="10" fill="#D6B08C" {...st} />
      <ellipse cx="116" cy="124" rx="8" ry="10" fill="#D6B08C" {...st} />
    </svg>
  )
}
