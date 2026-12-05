// Gọi Supabase cho phân hệ Thi thử
import { supabase } from '../cham-phieu/lib/supabase'
import type { Answer, Attempt, Exam, Paper, Question } from './types'
import { subjectOf } from './subjects'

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
  return new Error(m)
}

// ---------------- GIÁO VIÊN ----------------
export async function listExams(): Promise<Exam[]> {
  const { data, error } = await supabase.from('thi_exams').select('*').order('created_at', { ascending: false })
  if (error) throw friendly(error)
  return (data || []) as Exam[]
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
