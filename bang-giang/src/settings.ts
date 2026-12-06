// Thiết lập người dùng và trạng thái công cụ (lưu cục bộ)
import type { ToolId, EraserMode, NibKind } from './types';
import { PEN_SIZES, HIGHLIGHTER_SIZES } from './stroke';
import type { Lang } from './i18n';
import { db } from './db';

/** màu cuối là TRẮNG — viết trên nền bảng xanh / nền tối */
export const PRESET_COLORS = ['#1b1b1f', '#1f4fd6', '#d62828', '#138a3c', '#7b2fbf', '#ffffff'];
export const HIGHLIGHT_COLORS = ['#ffe14d', '#7dea6b', '#5ec8ff', '#ff8fd0', '#ffae4d'];

export interface Settings {
  lang: Lang;
  /** auto: thấy bút thì ngón tay chỉ để cuộn; pen: luôn vậy; touch: ngón tay cũng viết */
  input: 'auto' | 'pen' | 'touch';
  holdShape: boolean;
  holdMs: number;
  draftSeconds: number;
  /** khoá Gemini API (chỉ lưu trên máy) */
  geminiKey: string;
  geminiModel: string;
  /** số lượt gọi/phút cho phép (gói miễn phí ~10) */
  geminiRpm?: number;
  /** độ mượt nét viết tay 0..1 (0 = bám sát tay, 1 = rất mượt) */
  smoothing: number;
}

export interface ToolState {
  tool: ToolId;
  /** màu theo từng công cụ */
  colors: { pen: string[]; highlighter: string[]; dashed: string[]; draft: string[] };
  colorIdx: { pen: number; highlighter: number; dashed: number; draft: number };
  sizeIdx: { pen: number; highlighter: number; dashed: number; draft: number; eraser: number };
  /** độ dày từng công cụ (đơn vị trang) */
  width: { pen: number; highlighter: number; dashed: number; draft: number };
  /** ngòi bút (bút viết và bút nháp) */
  nib: { pen: NibKind; draft: NibKind };
  eraserMode: EraserMode;
  font: string;
  fontSize: number;
  bold: boolean;
  italic: boolean;
}

export const DEFAULT_SETTINGS: Settings = { lang: 'vi', input: 'auto', holdShape: true, holdMs: 550, draftSeconds: 6, geminiKey: '', geminiModel: '', smoothing: 0.5 };

export const DEFAULT_TOOLS: ToolState = {
  tool: 'pen',
  colors: { pen: [...PRESET_COLORS], highlighter: [...HIGHLIGHT_COLORS], dashed: [...PRESET_COLORS], draft: ['#d62828', '#1f4fd6', '#138a3c', '#1b1b1f', '#e07b00', '#ffffff'] },
  colorIdx: { pen: 0, highlighter: 0, dashed: 1, draft: 0 },
  sizeIdx: { pen: 1, highlighter: 1, dashed: 1, draft: 1, eraser: 1 },
  width: { pen: 2.5, highlighter: 15, dashed: 2.5, draft: 2.5 },
  nib: { pen: 'fountain', draft: 'ball' },
  eraserMode: 'partial',
  font: 'Patrick Hand',
  fontSize: 24,
  bold: false,
  italic: false,
};

export async function loadSettings(): Promise<{ settings: Settings; tools: ToolState }> {
  let s: Partial<Settings> | undefined, tl: Partial<ToolState> | undefined;
  try { s = await db.getKV<Settings>('settings'); tl = await db.getKV<ToolState>('tools'); } catch { /* dùng mặc định */ }
  const tools: ToolState = { ...DEFAULT_TOOLS, ...(tl ?? {}) };
  // đảm bảo đủ trường khi nâng cấp phiên bản
  tools.colors = { ...DEFAULT_TOOLS.colors, ...(tl?.colors ?? {}) };
  // nâng cấp: bộ màu đã lưu từ bản cũ (5 màu) được thêm màu trắng
  for (const k of ['pen', 'dashed', 'draft'] as const) {
    const arr = [...(tools.colors[k] ?? [])];
    if (arr.length < 6 && !arr.some((c) => c.toLowerCase() === '#ffffff')) arr.push('#ffffff');
    tools.colors[k] = arr;
  }
  tools.colorIdx = { ...DEFAULT_TOOLS.colorIdx, ...(tl?.colorIdx ?? {}) };
  tools.sizeIdx = { ...DEFAULT_TOOLS.sizeIdx, ...(tl?.sizeIdx ?? {}) };
  // nâng cấp: độ dày theo nấc cũ → độ dày liên tục
  const fromIdx = (k: 'pen' | 'highlighter' | 'dashed' | 'draft') => (k === 'highlighter' ? HIGHLIGHTER_SIZES : PEN_SIZES)[tools.sizeIdx[k]] ?? DEFAULT_TOOLS.width[k];
  tools.width = { pen: fromIdx('pen'), highlighter: fromIdx('highlighter'), dashed: fromIdx('dashed'), draft: fromIdx('draft'), ...(tl?.width ?? {}) };
  tools.nib = { ...DEFAULT_TOOLS.nib, ...(tl?.nib ?? {}) };
  if (tools.tool === 'laser' || tools.tool === 'hand') tools.tool = 'pen';
  return { settings: { ...DEFAULT_SETTINGS, ...(s ?? {}) }, tools };
}

export function saveSettings(s: Settings) { return db.setKV('settings', s).catch(() => {}); }
export function saveTools(t: ToolState) { return db.setKV('tools', t).catch(() => {}); }
