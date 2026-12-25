// Kiểu dữ liệu phân hệ Thi thử trực tuyến đa môn

/** mcq: trắc nghiệm nhiều lựa chọn · true_false: Đúng/Sai 4 ý · short_answer: trả lời ngắn · essay: tự luận */
export type QuestionPart = 'mcq' | 'true_false' | 'short_answer' | 'essay'

export interface MCQOption {
  key: string // 'A' | 'B' | 'C' | 'D'
  html: string
}

export interface TrueFalseOption {
  key: string // 'a' | 'b' | 'c' | 'd'
  html: string
  correct: boolean
}

/** Ảnh trích xuất từ file Word (base64) */
export interface ParsedImage {
  id: string
  filename: string
  base64: string
  contentType: string
  rId?: string
}

export interface Passage {
  id: string
  title: string
  html: string
}

export interface Question {
  id: string
  part: QuestionPart
  /** id đoạn đọc hiểu dùng chung (Văn, Anh, Sử, Địa…) */
  passage?: string | null
  content_html: string
  options: (MCQOption | TrueFalseOption)[]
  /** mcq: "B" · short_answer: "0,5" (nhiều đáp án ngăn bằng ;) */
  correct_answer?: string
  explanation_html?: string
  points: number
  /** câu nhập từ Word chưa chắc đáp án / công thức — giáo viên cần rà */
  review?: boolean
  /** lí do cần rà */
  review_note?: string
}

export type ShowResult = 'none' | 'score' | 'full'

export interface Exam {
  id: string
  teacher_id: string
  title: string
  subject: string
  grade: number
  duration_min: number
  shuffle_questions: boolean
  shuffle_options: boolean
  show_result: ShowResult
  scoring: 'ministry' | 'equal'
  room_code: string | null
  is_open: boolean
  open_at: string | null
  close_at: string | null
  passages: Passage[]
  questions: Question[]
  created_at: string
  updated_at: string
}

/** mcq: "A" · true_false: {a: true, b: false…} · short_answer / essay: chuỗi */
export type Answer = string | Record<string, boolean>

export interface Attempt {
  id: string
  exam_id: string
  student_name: string
  class_name: string
  started_at: string
  deadline: string
  submitted_at: string | null
  answers: Record<string, Answer>
  detail: Record<string, number> | null
  score: number | null
  essay_scores: Record<string, number>
  max_score: number | null
  tab_switches: number
}

/** Đề học sinh nhận (đã bỏ đáp án) */
export interface Paper {
  id: string
  title: string
  subject: string
  grade: number
  duration_min: number
  shuffle_questions: boolean
  shuffle_options: boolean
  passages: Passage[]
  questions: Question[]
}

export const PART_NAMES: Record<QuestionPart, string> = {
  mcq: 'Trắc nghiệm nhiều lựa chọn',
  true_false: 'Trắc nghiệm Đúng/Sai',
  short_answer: 'Trả lời ngắn',
  essay: 'Tự luận',
}
export const PART_ORDER: QuestionPart[] = ['mcq', 'true_false', 'short_answer', 'essay']
export const ROMAN = ['I', 'II', 'III', 'IV']
