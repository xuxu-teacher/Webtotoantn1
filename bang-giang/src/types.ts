// Mô hình dữ liệu của NoteRenderer. Toàn bộ đối tượng là bất biến (immutable):
// mọi thay đổi tạo đối tượng mới, nhờ đó hoàn tác/làm lại chỉ cần giữ tham chiếu cũ.

export type Pt = { x: number; y: number };
/** Điểm bút: [x, y, lực nhấn 0..1] */
export type InkPoint = [number, number, number];

export type PaperKind = 'blank' | 'lined' | 'oly' | 'grid' | 'dot';
export interface PaperSpec {
  kind: PaperKind;
  /** màu nền giấy */
  bg: string;
  /** khoảng cách dòng/ô (đơn vị trang) */
  spacing: number;
  /** lề trái kẻ đỏ (giấy kẻ ngang) */
  margin: boolean;
}

/** Nền trang lấy từ PDF hoặc ảnh (giấy riêng, đề thi) */
export interface PageBackground {
  kind: 'pdf' | 'image';
  blobId: string;
  /** chỉ số trang PDF (bắt đầu từ 1) */
  pageNum?: number;
}

export type InkTool = 'pen' | 'highlighter' | 'dashed';
/** Ngòi bút: bút bi, bút chì, bút máy, bút lông (calligraphy), bút dạ */
export type NibKind = 'ball' | 'fine' | 'pencil' | 'fountain' | 'brush' | 'felt';

export interface Stroke {
  type: 'stroke';
  id: string;
  tool: InkTool;
  color: string;
  /** độ dày danh nghĩa (đơn vị trang) */
  size: number;
  /** kiểu ngòi (bút thường); không có = bút máy (kiểu cũ) */
  nib?: NibKind;
  /** true: nét hình học (đường thẳng, hình đã nhận dạng) – vẽ đều nét, không lực nhấn */
  geom?: boolean;
  /** true: hình khép kín */
  closed?: boolean;
  points: InkPoint[];
}

export interface Crop { l: number; t: number; r: number; b: number }

export interface TextItem {
  type: 'text';
  id: string;
  x: number; y: number;
  /** bề rộng khung chữ (xuống dòng tự động) */
  w: number;
  text: string;
  font: string;
  fontSize: number;
  color: string;
  bold?: boolean;
  italic?: boolean;
  crop?: Crop;
}

export interface ImageItem {
  type: 'image';
  id: string;
  blobId: string;
  x: number; y: number; w: number; h: number;
  /** góc xoay (độ), quay quanh tâm khung */
  rotation: number;
  /** cắt xén theo tỉ lệ 0..1 của ảnh gốc */
  crop?: Crop;
  /** dữ liệu để mở lại và sửa (hình không gian…) */
  meta?: { solid?: unknown };
}

import type { GeoItem } from './geo/model';
export type { GeoItem };
export type Item = Stroke | TextItem | ImageItem | GeoItem;

export interface Page {
  id: string;
  width: number;
  height: number;
  paper: PaperSpec;
  background?: PageBackground;
  items: Item[];
}

export interface NotebookMeta {
  id: string;
  title: string;
  projectId: string | null;
  createdAt: number;
  updatedAt: number;
  pageIds: string[];
  /** giấy mặc định khi thêm trang */
  paper: PaperSpec;
  /** giấy riêng (ảnh/PDF) làm mẫu cho trang mới */
  template?: PageBackground;
  thumbnail?: string;
  /** chỉ số trang đang xem gần nhất */
  lastPage?: number;
}

export interface Project {
  id: string;
  name: string;
  createdAt: number;
  color: string;
}

export type ToolId =
  | 'pen' | 'highlighter' | 'dashed' | 'draft' | 'laser'
  | 'eraser' | 'lasso' | 'text' | 'space' | 'hand' | 'geo';

export type EraserMode = 'stroke' | 'partial';
