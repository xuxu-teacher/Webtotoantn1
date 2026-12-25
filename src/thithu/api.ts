// Gọi Supabase cho phân hệ Thi thử
import { supabase } from '../cham-phieu/lib/supabase'
import type { Answer, Attempt, Exam, Paper, Question } from './types'
import { subjectOf } from './subjects'
import { gradeAll } from './grade'
import { NET_MSG, isNetworkError } from '../shell/net'

const ROOM_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789' // bỏ I, O, 0, 1 cho học sinh khỏi gõ nhầm
export function newRoomCode(): string {
  const a = new Uint32Array(6)
  crypto.getRandomValues(a)
  return [...a].map((x) => ROOM_CHARS[x % ROOM_CHARS.length]).join('')
}

export function uid(): string {
  return 'q' + crypto.getRandomValues(new Uint32Array(2)).reduce((s, x) => s + x.toString(36), '')
}

const missingTable = (msg: string) => /thi_exams|thi_attempts|thi_start|thi_room|schema cache|does not exist/i.test(msg)
function friendly(e: { message: string } | null): Error {
  const m = e?.message || 'Lỗi không xác định'
  if (missingTable(m)) return new Error('Máy chủ chưa có bảng Thi thử — quản trị viên cần chạy file supabase/schema_thi_thu.sql trong Supabase (SQL Editor).')
  return new Error(isNetworkError(m) ? NET_MSG : m)
}

// ---------------- GIÁO VIÊN ----------------
export type ExamRow = Omit<Exam, 'questions' | 'passages'>
const ROW_COLS = 'id, teacher_id, title, subject, grade, duration_min, shuffle_questions, shuffle_options, show_result, scoring, room_code, is_open, open_at, close_at, created_at, updated_at'
/** Danh sách đề: không tải nội dung câu hỏi (có ảnh nhúng, rất nặng) để trang mở nhanh */
export async function listExams(): Promise<ExamRow[]> {
  const { data, error } = await supabase.from('thi_exams').select(ROW_COLS).order('created_at', { ascending: false })
  if (error) throw friendly(error)
  return (data || []) as unknown as ExamRow[]
}

export async function setExamOpen(id: string, is_open: boolean): Promise<void> {
  const { error } = await supabase.from('thi_exams').update({ is_open }).eq('id', id).select('id').single()
  if (error) throw friendly(error)
}

/** Lỗi khiến học sinh không làm được bài — chặn mở phòng; cảnh báo — hỏi lại giáo viên */
export function examProblems(e: Pick<Exam, 'questions' | 'close_at' | 'open_at'>): { block: string[]; warn: string[] } {
  const block: string[] = []
  const warn: string[] = []
  if (!e.questions.length) block.push('đề chưa có câu hỏi nào')
  const blank = e.questions.filter((q) => !q.content_html.trim()).length
  if (blank) block.push(`còn ${blank} câu chưa có nội dung (soạn tiếp hoặc xoá các câu trống)`)
  if (e.close_at && +new Date(e.close_at) < Date.now()) block.push('giờ đóng phòng đã qua — sửa lại hoặc để trống ô "Đóng lúc"')
  if (e.open_at && e.close_at && +new Date(e.open_at) >= +new Date(e.close_at)) block.push('giờ mở phòng phải trước giờ đóng')
  const noOpt = e.questions.filter((q) => (q.part === 'mcq' || q.part === 'true_false') && q.content_html.trim() && q.options.some((o) => !o.html.trim())).length
  if (noOpt) warn.push(`${noOpt} câu còn phương án/ý bỏ trống`)
  const noKey = e.questions.filter((q) => q.part === 'short_answer' && !(q.correct_answer || '').trim()).length
  if (noKey) warn.push(`${noKey} câu trả lời ngắn chưa có đáp số (học sinh sẽ bị 0 điểm)`)
  const rv = e.questions.filter((q) => q.review).length
  if (rv) warn.push(`${rv} câu đánh dấu "Cần rà" chưa rà xong`)
  if (e.open_at && +new Date(e.open_at) > Date.now()) warn.push(`học sinh chỉ vào được từ ${new Date(e.open_at).toLocaleString('vi-VN')}`)
  return { block, warn }
}

export async function getExam(id: string): Promise<Exam> {
  const { data, error } = await supabase.from('thi_exams').select('*').eq('id', id).single()
  if (error) throw friendly(error)
  return data as Exam
}

/** Tạo đề mới theo cấu trúc mặc định của môn (câu trống để giáo viên điền hoặc nhập Word thay thế) */
export async function createExam(subject: string, grade: number, title: string): Promise<Exam> {
  const p = subjectOf(subject)
  const questions: Question[] = []
  for (const [part, cfg] of Object.entries(p.parts)) {
    for (let i = 0; i < (cfg?.n || 0); i++) questions.push(blankQuestion(part as Question['part'], cfg!.pts))
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    const { data, error } = await supabase
      .from('thi_exams')
      .insert({ subject, grade, title, duration_min: p.duration, room_code: newRoomCode(), questions, passages: [] })
      .select('*')
      .single()
    if (!error) return data as Exam
    if (!/duplicate key|room_code/i.test(error.message)) throw friendly(error)
  }
  throw new Error('Không tạo được mã phòng thi — thử lại.')
}

export function blankQuestion(part: Question['part'], points: number): Question {
  if (part === 'mcq') return { id: uid(), part, content_html: '', options: ['A', 'B', 'C', 'D'].map((key) => ({ key, html: '' })), correct_answer: 'A', explanation_html: '', points }
  if (part === 'true_false') return { id: uid(), part, content_html: '', options: ['a', 'b', 'c', 'd'].map((key) => ({ key, html: '', correct: false })), explanation_html: '', points }
  return { id: uid(), part, content_html: '', options: [], correct_answer: '', explanation_html: '', points }
}

export async function saveExam(e: Exam): Promise<Exam> {
  const { id, teacher_id: _t, created_at: _c, updated_at: _u, ...rest } = e
  const { data, error } = await supabase.from('thi_exams').update(rest).eq('id', id).select('*').single()
  if (error) {
    if (/duplicate key|room_code/i.test(error.message)) throw new Error('Mã phòng này đã có đề khác dùng — đổi mã khác.')
    throw friendly(error)
  }
  return data as Exam
}

export async function deleteExam(id: string): Promise<void> {
  const { error } = await supabase.from('thi_exams').delete().eq('id', id)
  if (error) throw friendly(error)
}

export async function duplicateExam(e: Exam): Promise<Exam> {
  const { id: _i, teacher_id: _t, created_at: _c, updated_at: _u, ...rest } = e
  const { data, error } = await supabase
    .from('thi_exams')
    .insert({ ...rest, title: `${e.title} (bản sao)`, room_code: newRoomCode(), is_open: false })
    .select('*')
    .single()
  if (error) throw friendly(error)
  return data as Exam
}

export async function listAttempts(examId: string): Promise<Attempt[]> {
  const { data, error } = await supabase.from('thi_attempts').select('*').eq('exam_id', examId).order('submitted_at', { ascending: false, nullsFirst: true })
  if (error) throw friendly(error)
  return (data || []) as Attempt[]
}

export async function setEssayScores(a: Attempt, essay: Record<string, number>): Promise<void> {
  const { error } = await supabase.from('thi_attempts').update({ essay_scores: essay }).eq('id', a.id)
  if (error) throw friendly(error)
}

/** Quá hạn mà chưa nộp (học sinh đóng máy, mất mạng) */
export const isOverdue = (a: Attempt) => !a.submitted_at && Date.now() > +new Date(a.deadline) + 2 * 60 * 1000

/** Chấm lại theo đáp án hiện tại; bài quá hạn chưa nộp thì thu theo câu trả lời đã lưu lần cuối */
export async function regrade(exam: Exam, atts: Attempt[]): Promise<number> {
  let n = 0
  for (const a of atts) {
    const over = isOverdue(a)
    if (!a.submitted_at && !over) continue
    const g = gradeAll(exam, a.answers || {})
    const { error } = await supabase
      .from('thi_attempts')
      .update({ ...g, ...(over ? { submitted_at: a.deadline } : {}) })
      .eq('id', a.id)
      .select('id')
      .single()
    if (error) throw friendly(error)
    n++
  }
  return n
}

export async function deleteAttempt(id: string): Promise<void> {
  const { error } = await supabase.from('thi_attempts').delete().eq('id', id)
  if (error) throw friendly(error)
}

// ---------------- HỌC SINH (không cần đăng nhập) ----------------
export interface RoomInfo {
  title: string
  subject: string
  grade: number
  duration_min: number
  open: boolean
  open_at: string | null
  close_at: string | null
  counts: Record<string, number> | null
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw friendly(error)
  return data as T
}

export const roomInfo = (code: string) => rpc<RoomInfo>('thi_room', { p_code: code })

export interface StartRes {
  attempt: string
  token: string
  deadline: string
  now: string
  paper: Paper
  submitted?: boolean
  answers?: Record<string, Answer>
}
export const startAttempt = (code: string, name: string, cls: string) => rpc<StartRes>('thi_start', { p_code: code, p_name: name, p_class: cls })
export const resumeAttempt = (attempt: string, token: string) => rpc<StartRes>('thi_resume', { p_attempt: attempt, p_token: token })
export const saveAnswers = (attempt: string, token: string, answers: Record<string, Answer>, tabs: number) =>
  rpc<boolean>('thi_save', { p_attempt: attempt, p_token: token, p_answers: answers, p_tabs: tabs })

export interface SubmitRes {
  submitted: boolean
  show: 'none' | 'score' | 'full'
  score?: number
  max?: number
  has_essay?: boolean
  detail?: Record<string, number>
  answers?: Record<string, Answer>
  key?: Question[] | null
}
export const submitAttempt = (attempt: string, token: string, answers: Record<string, Answer>, tabs: number) =>
  rpc<SubmitRes>('thi_submit', { p_attempt: attempt, p_token: token, p_answers: answers, p_tabs: tabs })

// ---------------- Tiện ích ----------------
/** Trộn ổn định theo hạt giống (mỗi học sinh một thứ tự, tải lại trang vẫn giữ nguyên) */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619)
  const rnd = () => {
    h += 0x6d2b79f5
    let t = h
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const a = arr.slice()
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export const roomLink = (code: string) => `${window.location.origin}/thi/${code}`
export const fmtScore = (x: number | null | undefined) => (x === null || x === undefined ? '—' : (Math.round(x * 100) / 100).toString().replace('.', ','))
