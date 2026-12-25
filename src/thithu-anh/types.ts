// Kiểu dữ liệu phân hệ Thi thử Tiếng Anh (đề chuẩn THPT: Phần A trắc nghiệm + Phần B tự luận)

/** 8 dạng bài đặc thù */
export type EngKind = 'pron' | 'stress' | 'gv' | 'arrange' | 'cloze' | 'reading' | 'wordform' | 'rewrite'
export type EngPart = 'A' | 'B'

export const KIND_NAMES: Record<EngKind, string> = {
  pron: 'Pronunciation (Phát âm)',
  stress: 'Stress (Trọng âm)',
  gv: 'Grammar & Vocabulary',
  arrange: 'Arrangement (Sắp xếp)',
  cloze: 'Cloze Test (Đọc điền)',
  reading: 'Reading Comprehension (Đọc hiểu)',
  wordform: 'Word Form (Chia dạng từ)',
  rewrite: 'Sentence Rewriting (Viết lại câu)',
}
export const KIND_PART: Record<EngKind, EngPart> = {
  pron: 'A', stress: 'A', gv: 'A', arrange: 'A', cloze: 'A', reading: 'A', wordform: 'B', rewrite: 'B',
}
/** Dạng bài có thể trộn thứ tự câu (các câu độc lập). Cloze/Reading/Arrange giữ nguyên để khớp số chỗ trống & đoạn văn. */
export const SHUFFLEABLE_KINDS: EngKind[] = ['pron', 'stress', 'gv', 'wordform', 'rewrite']

export interface EngOption {
  key: string // 'A' | 'B' | 'C' | 'D'
  html: string
}

export interface EngGroup {
  id: string
  kind: EngKind
  part: EngPart
  /** Lời dẫn "Mark the letter A, B, C or D…" */
  instruction_html: string
  /** Tiêu đề đoạn văn (Cloze/Reading), nếu có */
  title?: string
  /** Đoạn văn (có thể chứa chỗ trống (18) ______) */
  passage_html?: string
  /** Nguồn trích dẫn: "Adapted from…" */
  source_html?: string
}

export interface EngQuestion {
  id: string
  /** Số câu gốc trong đề (Question N) */
  no: number
  group: string
  kind: EngKind
  part: EngPart
  stem_html: string
  /** Arrangement: các dòng a. b. c. … (html, đã bỏ nhãn) cùng nhãn gốc */
  lines?: { label: string; html: string }[]
  opening?: string
  closing?: string
  options: EngOption[]
  /** Phần A: 'A'..'D' */
  correct?: string
  /** Phần B: các đáp án chấp nhận được */
  answers?: string[]
  /** Rewrite: phần gợi ý mở đầu sau mũi tên → (html) */
  lead_html?: string
  /** Rewrite: dấu câu cuối giữ sẵn ('.' | '?' | '!' | '') */
  tail?: string
  /** Rewrite: yêu cầu trong ngoặc, VD "Change into the passive voice" */
  requirement_html?: string
  /** Word form: từ gợi ý in hoa */
  cue?: string
  points: number
  explanation_html?: string
  /** Máy chưa chắc chắn (thiếu đáp án, thiếu phương án…) → giáo viên rà lại */
  review?: boolean
  review_note?: string
}

export type ShowResult = 'none' | 'score' | 'full'

export interface EngHeader {
  dept: string
  school: string
  exam_name: string
  school_year: string
  subject: string
  code: string
}

export interface EngSettings {
  shuffle_questions: boolean
  shuffle_options: boolean
  tab_warning: boolean
  show_result: ShowResult
  /** 0 = không giới hạn */
  max_attempts: number
  open_at: string
  close_at: string
  /** chỉ cho xem đáp án sau khi đề đã đóng */
  key_after_close?: boolean
}

export const DEFAULT_SETTINGS: EngSettings = {
  shuffle_questions: false,
  shuffle_options: false,
  tab_warning: true,
  show_result: 'full',
  max_attempts: 0,
  open_at: '',
  close_at: '',
}

export interface EngExam {
  id: string
  teacher_id: string
  slug: string | null
  title: string
  header: EngHeader
  duration_min: number
  settings: EngSettings
  is_open: boolean
  groups: EngGroup[]
  questions: EngQuestion[]
  created_at: string
  updated_at: string
}

/** Đề gửi cho học sinh (đã bỏ đáp án) */
export interface EngPaper {
  id: string
  title: string
  header: EngHeader
  duration_min: number
  settings: Partial<EngSettings>
  groups: EngGroup[]
  questions: Omit<EngQuestion, 'correct' | 'answers' | 'explanation_html'>[]
}

export type QStatus = 'ok' | 'no' | 'blank' | 'review'
export interface QDetail {
  s: number
  st: QStatus
}
export interface QOverride {
  s: number
  note?: string
}

export interface EngAttempt {
  id: string
  exam_id: string
  token: string
  student_name: string
  class_name: string
  student_no: string
  started_at: string
  deadline: string
  submitted_at: string | null
  answers: Record<string, string>
  detail: Record<string, QDetail> | null
  overrides: Record<string, QOverride>
  score_a: number | null
  score_b: number | null
  score: number | null
  max_score: number | null
  tab_switches: number
}

export interface ParseWarning {
  no?: number
  msg: string
}

export interface ParsedEngExam {
  header: Partial<EngHeader>
  duration_min?: number
  part_a_points?: number
  part_b_points?: number
  groups: EngGroup[]
  questions: EngQuestion[]
  warnings: ParseWarning[]
}
