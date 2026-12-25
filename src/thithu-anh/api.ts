// Gọi Supabase cho phân hệ Thi thử Tiếng Anh
import { supabase } from '../cham-phieu/lib/supabase'
import { seededShuffle } from '../thithu/api'
import type { EngAttempt, EngExam, EngPaper, EngQuestion, EngSettings, ParsedEngExam, QDetail, QOverride, ShowResult } from './types'
import { NET_MSG, isNetworkError } from '../shell/net'
import { DEFAULT_SETTINGS, SHUFFLEABLE_KINDS } from './types'

export { seededShuffle }

const SLUG_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789' // bỏ i, l, o, 0, 1 cho khỏi gõ nhầm
export function newSlug(n = 7): string {
  const a = new Uint32Array(n)
  crypto.getRandomValues(a)
  return [...a].map((x) => SLUG_CHARS[x % SLUG_CHARS.length]).join('')
}

function friendly(e: { message: string } | null): Error {
  const m = e?.message || 'Lỗi không xác định'
  if (/levenshtein/i.test(m)) return new Error('Máy chủ chấm Phần B đang lỗi (thiếu fuzzystrmatch) — báo quản trị viên chạy lại file supabase/schema_thi_anh.sql. Bài làm vẫn được giữ.')
  if (/could not find the function|eng_collect|eng_reopen|eng_resume_code/i.test(m))
    return new Error('Máy chủ chưa có bản cập nhật mới của Thi thử Tiếng Anh — quản trị viên cần chạy lại file supabase/schema_thi_anh.sql trong Supabase (SQL Editor).')
  if (/eng_exams|eng_attempts|eng_start|eng_room|eng_override|schema cache|does not exist/i.test(m))
    return new Error('Máy chủ chưa có bảng Thi thử Tiếng Anh — quản trị viên cần chạy file supabase/schema_thi_anh.sql trong Supabase (SQL Editor).')
  return new Error(isNetworkError(m) ? NET_MSG : m)
}

export const examLink = (slug: string) => `${window.location.origin}/de/${slug}`
export const fmt = (x: number | null | undefined, d = 2) => (x === null || x === undefined ? '—' : (Math.round(x * 10 ** d) / 10 ** d).toString().replace('.', ','))

// ---------------- GIÁO VIÊN ----------------
export async function listExams(): Promise<EngExam[]> {
  const { data, error } = await supabase.from('eng_exams').select('*').order('created_at', { ascending: false })
  if (error) throw friendly(error)
  return (data || []) as EngExam[]
}

export async function getExam(id: string): Promise<EngExam> {
  const { data, error } = await supabase.from('eng_exams').select('*').eq('id', id).single()
  if (error) throw friendly(error)
  return data as EngExam
}

export function settingsOf(e: Pick<EngExam, 'settings'>): EngSettings {
  return { ...DEFAULT_SETTINGS, ...(e.settings || {}) }
}

/** Tạo đề từ kết quả đọc file Word — tạo sẵn link ngắn (slug), phòng thi đóng cho đến khi giáo viên xuất bản */
export async function createExamFromParsed(p: ParsedEngExam, fileName: string): Promise<EngExam> {
  const h = p.header
  const title = [h.exam_name, h.school_year, h.code ? `Mã đề ${h.code}` : ''].filter(Boolean).join(' — ') || fileName.replace(/\.docx$/i, '')
  for (let i = 0; i < 5; i++) {
    const { data, error } = await supabase
      .from('eng_exams')
      .insert({
        slug: newSlug(),
        title,
        header: { dept: '', school: '', exam_name: '', school_year: '', subject: 'TIẾNG ANH', code: '', ...h },
        duration_min: p.duration_min && p.duration_min >= 5 ? p.duration_min : 60,
        settings: DEFAULT_SETTINGS,
        groups: p.groups,
        questions: p.questions,
      })
      .select('*')
      .single()
    if (!error) return data as EngExam
    if (!/duplicate key|slug/i.test(error.message)) throw friendly(error)
  }
  throw new Error('Không tạo được link ngắn — thử lại.')
}

export async function saveExam(e: EngExam): Promise<EngExam> {
  const { id, teacher_id: _t, created_at: _c, updated_at: _u, ...rest } = e
  const { data, error } = await supabase.from('eng_exams').update(rest).eq('id', id).select('*').single()
  if (error) {
    if (/duplicate key|slug/i.test(error.message)) throw new Error('Link này đã có đề khác dùng — đổi đuôi link khác.')
    throw friendly(error)
  }
  return data as EngExam
}

export async function deleteExam(id: string): Promise<void> {
  const { error } = await supabase.from('eng_exams').delete().eq('id', id)
  if (error) throw friendly(error)
}

export async function duplicateExam(e: EngExam): Promise<EngExam> {
  const { id: _i, teacher_id: _t, created_at: _c, updated_at: _u, ...rest } = e
  for (let i = 0; i < 5; i++) {
    const { data, error } = await supabase
      .from('eng_exams')
      .insert({ ...rest, title: `${e.title} (bản sao)`, slug: newSlug(), is_open: false })
      .select('*')
      .single()
    if (!error) return data as EngExam
    if (!/duplicate key|slug/i.test(error.message)) throw friendly(error)
  }
  throw new Error('Không tạo được link ngắn — thử lại.')
}

export async function listAttempts(examId: string): Promise<EngAttempt[]> {
  const { data, error } = await supabase.from('eng_attempts').select('*').eq('exam_id', examId).order('submitted_at', { ascending: false, nullsFirst: true })
  if (error) throw friendly(error)
  return (data || []) as EngAttempt[]
}

export async function deleteAttempt(id: string): Promise<void> {
  const { error } = await supabase.from('eng_attempts').delete().eq('id', id)
  if (error) throw friendly(error)
}

export interface OverrideRes {
  overrides: Record<string, QOverride>
  score_a: number
  score_b: number
  score: number
  max: number
}
/** Phúc khảo: ghi đè điểm một câu (null = bỏ ghi đè). Máy chủ tự tính lại tổng điểm. */
export async function overrideScore(attempt: string, qid: string, score: number | null, note: string): Promise<OverrideRes> {
  const { data, error } = await supabase.rpc('eng_override', { p_attempt: attempt, p_qid: qid, p_score: score, p_note: note })
  if (error) throw friendly(error)
  return data as OverrideRes
}

/** Sau khi sửa đáp án trong đề: chấm lại mọi bài đã nộp (giữ phúc khảo) */
export async function regradeExam(examId: string): Promise<number> {
  const { data, error } = await supabase.rpc('eng_regrade_exam', { p_exam: examId })
  if (error) throw friendly(error)
  return data as number
}

/** Thu các bài quá giờ chưa nộp, trả số bài đã thu */
export async function collectOverdue(examId: string): Promise<number> {
  const { data, error } = await supabase.rpc('eng_collect', { p_exam: examId })
  if (error) throw friendly(error)
  return data as number
}
/** Mở lại / cộng giờ cho một bài */
export async function reopenAttempt(id: string, minutes: number): Promise<void> {
  const { error } = await supabase.rpc('eng_reopen', { p_attempt: id, p_minutes: minutes })
  if (error) throw friendly(error)
}

// ---------------- HỌC SINH (không cần đăng nhập) ----------------
export interface RoomInfo {
  title: string
  header: EngExam['header']
  duration_min: number
  open: boolean
  open_at: string | null
  close_at: string | null
  count_a: number
  count_b: number
  max_attempts: number
  tab_warning: boolean
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw friendly(error)
  return data as T
}

export const roomInfo = (slug: string) => rpc<RoomInfo>('eng_room', { p_slug: slug })

export interface StartRes {
  attempt: string
  token: string
  deadline: string
  now: string
  paper: EngPaper
  submitted?: boolean
  answers?: Record<string, string>
  tabs?: number
}
/** client = mã lần bấm "Bắt đầu": gửi lại do rớt mạng vẫn nhận đúng lượt cũ */
export async function startAttempt(slug: string, name: string, cls: string, sbd: string, client: string): Promise<StartRes> {
  const args = { p_slug: slug, p_name: name, p_class: cls, p_sbd: sbd }
  const { data, error } = await supabase.rpc('eng_start', { ...args, p_client: client })
  if (!error) return data as StartRes
  // máy chủ chưa chạy bản SQL mới: gọi theo cách cũ để học sinh vẫn vào thi được
  if (/could not find the function|schema cache/i.test(error.message)) return rpc<StartRes>('eng_start', args)
  throw friendly(error)
}
export const resumeByCode = (slug: string, code: string) => rpc<StartRes>('eng_resume_code', { p_slug: slug, p_code: code })
/** Mã làm tiếp của một bài: 6 kí tự đầu của token */
export const codeOf = (token: string) => token.slice(0, 6).toUpperCase()
export const resumeAttempt = (attempt: string, token: string) => rpc<StartRes>('eng_resume', { p_attempt: attempt, p_token: token })
export const saveAnswers = (attempt: string, token: string, answers: Record<string, string>, tabs: number) =>
  rpc<boolean>('eng_save', { p_attempt: attempt, p_token: token, p_answers: answers, p_tabs: tabs })

export interface SubmitRes {
  submitted: boolean
  show: ShowResult
  score?: number
  max?: number
  score_a?: number
  score_b?: number
  started_at?: string
  submitted_at?: string
  detail?: Record<string, QDetail>
  overrides?: Record<string, QOverride>
  answers?: Record<string, string>
  key?: EngQuestion[] | null
}
export const submitAttempt = (attempt: string, token: string, answers: Record<string, string>, tabs: number) =>
  rpc<SubmitRes>('eng_submit', { p_attempt: attempt, p_token: token, p_answers: answers, p_tabs: tabs })

// ---------------- Sắp xếp đề cho từng học sinh ----------------
export interface PlacedQ<Q extends { id: string; no: number; kind: string; options: { key: string }[] }> {
  q: Q
  /** số câu hiển thị (giữ nguyên dải số của nhóm để khớp chỗ trống (18) trong đoạn văn) */
  no: number
  /** thứ tự hiển thị các phương án (key gốc) */
  optKeys: string[]
}

/** Trộn câu CHỈ trong cùng nhóm và chỉ với các dạng câu độc lập; trộn phương án nếu bật. Cùng seed → cùng thứ tự. */
export function placeGroup<Q extends { id: string; no: number; kind: string; options: { key: string }[] }>(
  qs: Q[],
  seed: string,
  shuffleQ: boolean,
  shuffleOpt: boolean,
): PlacedQ<Q>[] {
  const nos = qs.map((q) => q.no).sort((a, b) => a - b)
  const canShuffle = shuffleQ && qs.length > 1 && (SHUFFLEABLE_KINDS as string[]).includes(qs[0].kind)
  const ordered = canShuffle ? seededShuffle(qs, `${seed}:${qs[0].kind}:${nos[0]}`) : qs
  return ordered.map((q, i) => ({
    q,
    no: canShuffle ? nos[i] : q.no,
    optKeys: shuffleOpt && q.options.length > 1 ? seededShuffle(q.options.map((o) => o.key), `${seed}:${q.id}`) : q.options.map((o) => o.key),
  }))
}
