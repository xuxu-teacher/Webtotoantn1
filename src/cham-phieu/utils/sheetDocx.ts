/**
 * Dựng file Word (.docx) cho mẫu "Phiếu chuẩn dạng trường".
 *  - Trang A4 dọc, lề cố định (trên/dưới 8 mm, trái/phải 7,8 mm).
 *  - Bảng tiêu đề KHÔNG viền, chiều cao hàng CỐ ĐỊNH (exact): giáo viên sửa tên trường / kỳ thi / môn / thời gian
 *    thoải mái mà khung chấm phía dưới không bị đẩy xuống trang sau.
 *  - Khung chấm OMR (10 mốc ■, vùng tô SBD, Mã đề, Phần I, II, III) = MỘT ảnh PNG 300 dpi nền trong suốt, nằm cùng dòng (inline),
 *    khoá tỉ lệ (noChangeAspect) -> phóng to / thu nhỏ trong Word luôn giữ nguyên hình học tương đối giữa mốc và ô tô.
 * Tách riêng file này để thư viện docx chỉ tải khi giáo viên bấm "Tải Word".
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeightRule,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from 'docx'
import { SF_BLOCK_MM } from './schoolForm'
import type { SheetHeader } from './schoolForm'

const MM = 56.6929 // twip / mm
const FONT = 'Times New Roman'
const PAGE = { w: 11906, h: 16838 } // A4 (twip)
const MARGIN = { top: Math.round(8 * MM), bottom: Math.round(8 * MM), side: Math.round(((210 - SF_BLOCK_MM.w) / 2) * MM) }
const CONTENT_W = PAGE.w - 2 * MARGIN.side

const NONE = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' }
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE }

function line(text: string, size: number, bold = false): Paragraph {
  return new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 0, after: 0, line: 276 },
    children: [new TextRun({ text, bold, size: size * 2, font: FONT })],
  })
}

/** Document Word của phiếu (png = ảnh khung chấm, tỉ lệ đúng SF_BLOCK_MM) */
export function sheetDocxDocument(png: Uint8Array, h: SheetHeader): Document {
  const half = Math.round(CONTENT_W / 2)
  const cell = (children: Paragraph[], span = 1) =>
    new TableCell({
      children,
      columnSpan: span,
      borders: NO_BORDERS,
      verticalAlign: VerticalAlign.CENTER,
      width: { size: span === 2 ? CONTENT_W : half, type: WidthType.DXA },
      margins: { top: 0, bottom: 0, left: 60, right: 60 },
    })
  const header = new Table({
    width: { size: CONTENT_W, type: WidthType.DXA },
    columnWidths: [half, CONTENT_W - half],
    layout: TableLayoutType.FIXED,
    borders: { ...NO_BORDERS, insideHorizontal: NONE, insideVertical: NONE },
    rows: [
      new TableRow({
        height: { value: Math.round(21 * MM), rule: HeightRule.EXACT },
        cantSplit: true,
        children: [
          cell([line(h.soGD.toUpperCase(), 12), line(h.truong.toUpperCase(), 12, true), line('─────────', 10)]),
          cell([line(h.kyThi.toUpperCase(), 12, true), line(`Môn: ${h.mon}`, 12, true), line(`Thời gian làm bài: ${h.thoiGian}`, 11.5)]),
        ],
      }),
      new TableRow({
        height: { value: Math.round(12 * MM), rule: HeightRule.EXACT },
        cantSplit: true,
        children: [cell([line('PHIẾU TRẢ LỜI TRẮC NGHIỆM', 17, true)], 2)],
      }),
    ],
  })
  // kích thước ảnh tính theo điểm ảnh 96 dpi (thư viện docx đổi sang EMU) = đúng SF_BLOCK_MM khi in
  const px = (mm: number) => (mm / 25.4) * 96
  const image = new Paragraph({
    alignment: AlignmentType.CENTER,
    spacing: { before: 60, after: 0 },
    keepLines: true,
    children: [
      new ImageRun({
        type: 'png',
        data: png,
        transformation: { width: px(SF_BLOCK_MM.w), height: px(SF_BLOCK_MM.h) },
        altText: {
          name: 'Khung cham OMR',
          title: 'Khung chấm OMR – phiếu chuẩn dạng trường',
          description: 'Giữ nguyên tỉ lệ khi phóng to / thu nhỏ. Không cắt xén, không kéo méo ảnh này.',
        },
      }),
    ],
  })
  return new Document({
    creator: 'Chấm phiếu – Trợ lý giáo viên',
    title: 'Phiếu trả lời trắc nghiệm – chuẩn dạng trường',
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.w, height: PAGE.h },
            margin: { top: MARGIN.top, bottom: MARGIN.bottom, left: MARGIN.side, right: MARGIN.side, header: 0, footer: 0, gutter: 0 },
          },
        },
        children: [header, image],
      },
    ],
  })
}

export async function buildSheetDocx(png: Uint8Array, h: SheetHeader): Promise<Blob> {
  const blob = await Packer.toBlob(sheetDocxDocument(png, h))
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}

// ======================================================================
// PHIẾU WEB THEO SỐ CÂU (mẫu lớp) — file Word
// ======================================================================

/** Lề cố định của file Word phiếu lớp (mm) */
const CL_MARGIN_MM = 6
/** Chiều cao CỐ ĐỊNH của dòng tiêu đề sửa được (mm) */
const CL_HEAD_MM = 11

/**
 * File Word cho phiếu web theo số câu (nửa trang hoặc 1 trang A4).
 *  - Dòng tiêu đề (Trường | Kỳ thi / bài kiểm tra) nằm trong bảng KHÔNG viền, bố cục cố định, chiều cao hàng EXACT:
 *    gõ dài đến đâu chữ cũng chỉ nằm trong ô, không đẩy phiếu xuống trang sau.
 *  - Toàn bộ trang phiếu (mốc ■ góc, dãy mã cấu trúc, mọi ô tô) là MỘT ảnh PNG 300 dpi inline, khoá tỉ lệ.
 *    Máy quét định vị bằng 4 mốc góc nên phiếu thu nhỏ đều (≈ 92%) để vừa dưới dòng tiêu đề vẫn chấm đúng.
 */
export function classSheetDocxDocument(png: Uint8Array, school: string, exam: string): Document {
  const m = Math.round(CL_MARGIN_MM * MM)
  const contentW = PAGE.w - 2 * m
  const half = Math.round(contentW * 0.45)
  const cell = (text: string, w: number, align: (typeof AlignmentType)[keyof typeof AlignmentType], bold: boolean) =>
    new TableCell({
      borders: NO_BORDERS,
      verticalAlign: VerticalAlign.CENTER,
      width: { size: w, type: WidthType.DXA },
      margins: { top: 0, bottom: 0, left: 40, right: 40 },
      children: [
        new Paragraph({
          alignment: align,
          spacing: { before: 0, after: 0, line: 240 },
          children: [new TextRun({ text, bold, size: 24, font: FONT })],
        }),
      ],
    })
  const head = new Table({
    width: { size: contentW, type: WidthType.DXA },
    columnWidths: [half, contentW - half],
    layout: TableLayoutType.FIXED,
    borders: { ...NO_BORDERS, insideHorizontal: NONE, insideVertical: NONE },
    rows: [
      new TableRow({
        height: { value: Math.round(CL_HEAD_MM * MM), rule: HeightRule.EXACT },
        cantSplit: true,
        children: [cell(school, half, AlignmentType.LEFT, true), cell(exam, contentW - half, AlignmentType.RIGHT, true)],
      }),
    ],
  })
  // vùng còn lại cho ảnh (trừ 1,5 mm dự phòng để dấu đoạn văn cuối không bao giờ tràn sang trang 2)
  const availW = 210 - 2 * CL_MARGIN_MM
  const availH = 297 - 2 * CL_MARGIN_MM - CL_HEAD_MM - 1.5
  const k = Math.min(availW / 210, availH / 297)
  const px = (mm: number) => (mm / 25.4) * 96
  const image = new Paragraph({
    alignment: AlignmentType.CENTER,
    // KHÔNG đặt giãn dòng cho đoạn chứa ảnh: giãn dòng cố định sẽ cắt ảnh còn đúng 1 dòng chữ
    spacing: { before: 0, after: 0 },
    keepLines: true,
    children: [
      new ImageRun({
        type: 'png',
        data: png,
        transformation: { width: px(210 * k), height: px(297 * k) },
        altText: {
          name: 'Phieu OMR',
          title: 'Phiếu trả lời trắc nghiệm – khung chấm OMR',
          description: 'Giữ nguyên tỉ lệ khi phóng to / thu nhỏ. Không cắt xén, không kéo méo, không xoá các ô vuông đen.',
        },
      }),
    ],
  })
  return new Document({
    creator: 'Chấm phiếu – Trợ lý giáo viên',
    title: 'Phiếu trả lời trắc nghiệm',
    styles: { default: { document: { run: { font: FONT, size: 24 } } } },
    sections: [
      {
        properties: {
          page: {
            size: { width: PAGE.w, height: PAGE.h },
            margin: { top: m, bottom: m, left: m, right: m, header: 0, footer: 0, gutter: 0 },
          },
        },
        children: [head, image],
      },
    ],
  })
}

export async function buildClassSheetDocx(png: Uint8Array, school: string, exam: string): Promise<Blob> {
  const blob = await Packer.toBlob(classSheetDocxDocument(png, school, exam))
  return new Blob([blob], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' })
}
