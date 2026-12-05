// Danh sách môn + cấu trúc đề mặc định theo định dạng đề thi tốt nghiệp THPT từ 2025 (giáo viên sửa được)
import type { QuestionPart } from './types'

export interface SubjectPreset {
  id: string
  name: string
  short: string
  color: string
  /** số câu mặc định mỗi phần và điểm mỗi câu */
  parts: Partial<Record<QuestionPart, { n: number; pts: number }>>
  duration: number
  /** môn hay có đoạn đọc hiểu / tư liệu dùng chung */
  passages?: boolean
}

export const SUBJECTS: SubjectPreset[] = [
  { id: 'toan', name: 'Toán', short: 'Toán', color: '#047857', duration: 90, parts: { mcq: { n: 12, pts: 0.25 }, true_false: { n: 4, pts: 1 }, short_answer: { n: 6, pts: 0.5 } } },
  { id: 'ly', name: 'Vật lí', short: 'Lí', color: '#2563eb', duration: 50, parts: { mcq: { n: 18, pts: 0.25 }, true_false: { n: 4, pts: 1 }, short_answer: { n: 6, pts: 0.25 } } },
  { id: 'hoa', name: 'Hoá học', short: 'Hoá', color: '#9333ea', duration: 50, parts: { mcq: { n: 18, pts: 0.25 }, true_false: { n: 4, pts: 1 }, short_answer: { n: 6, pts: 0.25 } } },
  { id: 'sinh', name: 'Sinh học', short: 'Sinh', color: '#16a34a', duration: 50, parts: { mcq: { n: 18, pts: 0.25 }, true_false: { n: 4, pts: 1 }, short_answer: { n: 6, pts: 0.25 } } },
  { id: 'van', name: 'Ngữ văn', short: 'Văn', color: '#b45309', duration: 120, passages: true, parts: { essay: { n: 2, pts: 5 } } },
  { id: 'anh', name: 'Tiếng Anh', short: 'Anh', color: '#dc2626', duration: 50, passages: true, parts: { mcq: { n: 40, pts: 0.25 } } },
  { id: 'su', name: 'Lịch sử', short: 'Sử', color: '#a16207', duration: 50, passages: true, parts: { mcq: { n: 24, pts: 0.25 }, true_false: { n: 4, pts: 1 } } },
  { id: 'dia', name: 'Địa lí', short: 'Địa', color: '#0891b2', duration: 50, passages: true, parts: { mcq: { n: 18, pts: 0.25 }, true_false: { n: 4, pts: 1 }, short_answer: { n: 6, pts: 0.25 } } },
  { id: 'tin', name: 'Tin học', short: 'Tin', color: '#4f46e5', duration: 50, parts: { mcq: { n: 24, pts: 0.25 }, true_false: { n: 4, pts: 1 } } },
  { id: 'gdktpl', name: 'Giáo dục kinh tế và pháp luật', short: 'GDKT&PL', color: '#be185d', duration: 50, passages: true, parts: { mcq: { n: 24, pts: 0.25 }, true_false: { n: 4, pts: 1 } } },
  { id: 'cn', name: 'Công nghệ', short: 'CN', color: '#65a30d', duration: 50, parts: { mcq: { n: 24, pts: 0.25 }, true_false: { n: 4, pts: 1 } } },
  { id: 'khac', name: 'Môn khác', short: 'Khác', color: '#475569', duration: 45, parts: { mcq: { n: 10, pts: 1 } } },
]

export const subjectOf = (id: string) => SUBJECTS.find((s) => s.id === id) || SUBJECTS[SUBJECTS.length - 1]
