/**
 * Chấm lại phía giáo viên sau khi sửa đáp án — cùng quy tắc với hàm thi_score_q trong supabase/schema_thi_thu.sql.
 * Sửa quy tắc chấm thì phải sửa cả hai nơi.
 */
import type { Answer, Exam, Question, TrueFalseOption } from './types'

const norm = (s: string) => s.replace(/\s+/g, '').replace(/,/g, '.').toLowerCase()
function num(s: string): number | null {
  const t = norm(s)
  if (/^[-+]?(\d+(\.\d*)?|\.\d+)$/.test(t)) return +t
  const m = t.match(/^([-+]?\d+(?:\.\d+)?)\/([-+]?\d+(?:\.\d+)?)$/)
  return m && +m[2] !== 0 ? +m[1] / +m[2] : null
}

export function scoreQuestion(q: Question, a: Answer | undefined, scoring: Exam['scoring']): number {
  const pts = +q.points || 0
  if (a === undefined || a === null) return 0
  if (q.part === 'mcq') return a === q.correct_answer ? pts : 0
  if (q.part === 'true_false') {
    if (typeof a !== 'object') return 0
    const opts = q.options as TrueFalseOption[]
    const ok = opts.filter((o) => typeof a[o.key] === 'boolean' && a[o.key] === !!o.correct).length
    if (!opts.length) return 0
    if (scoring === 'equal') return Math.round(((pts * ok) / opts.length) * 10000) / 10000
    return pts * [0, 0.1, 0.25, 0.5, 1][Math.min(ok, 4)]
  }
  if (q.part === 'short_answer') {
    const given = String(a)
    const x = num(given)
    const hit = (q.correct_answer || '').split(';').some((k) => {
      if (!k.trim()) return false
      if (norm(k) === norm(given)) return true
      const y = num(k)
      return x !== null && y !== null && Math.abs(x - y) < 1e-9
    })
    return hit ? pts : 0
  }
  return 0
}

export function gradeAll(exam: Exam, answers: Record<string, Answer>) {
  const detail: Record<string, number> = {}
  let score = 0
  let max_score = 0
  for (const q of exam.questions) {
    max_score += +q.points || 0
    if (q.part === 'essay') continue
    detail[q.id] = scoreQuestion(q, answers?.[q.id], exam.scoring)
    score += detail[q.id]
  }
  return { detail, score: Math.round(score * 100 + 1e-7) / 100, max_score }
}
