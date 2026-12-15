/**
 * Hiển thị đề Tiếng Anh — dùng chung cho màn hình học sinh làm bài, màn hình xem trước của giáo viên và xem lại bài đã nộp.
 * Cloze / Reading: bố cục split-view (đoạn văn cố định bên trái, câu hỏi cuộn bên phải; điện thoại xếp dọc).
 */
import type { ReactNode } from 'react'
import type { EngGroup, EngPaper, EngQuestion, QDetail, QOverride } from './types'
import { placeGroup } from './api'
import type { PlacedQ } from './api'

export type PaperQ = EngPaper['questions'][number]

const ALLOWED = new Set(['u', 'b', 'i', 'sup', 'sub', 'br', 'p', 'strong', 'em'])
/** Chỉ cho phép thẻ định dạng cơ bản — loại mọi thuộc tính / thẻ khác (đề do giáo viên soạn nhưng vẫn lọc cho an toàn) */
export function safeHtml(h: string | undefined | null): string {
  return (h || '').replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^>]*>/g, (m, tag: string) => {
    const t = tag.toLowerCase()
    if (!ALLOWED.has(t)) return ''
    return m.startsWith('</') ? `</${t}>` : `<${t}>`
  })
}
const passageHtml = (h: string | undefined) =>
  safeHtml(h).replace(/\((\d{1,3})\)\s*_{2,}/g, '<span class="ea-blank">($1) ______</span>')

export function Html({ html, className, as = 'span' }: { html?: string; className?: string; as?: 'span' | 'div' }) {
  const Tag = as
  return <Tag className={className} dangerouslySetInnerHTML={{ __html: safeHtml(html) }} />
}

export const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F']

export interface LayoutGroup<Q extends PaperQ> {
  group: EngGroup
  items: PlacedQ<Q>[]
}

/** Dựng thứ tự hiển thị: nhóm theo đúng thứ tự đề; câu/phương án trộn theo hạt giống (id lượt thi) */
export function buildLayout<Q extends PaperQ>(groups: EngGroup[], questions: Q[], seed: string, shuffleQ: boolean, shuffleOpt: boolean): LayoutGroup<Q>[] {
  return groups
    .map((g) => {
      const qs = questions.filter((q) => q.group === g.id).sort((a, b) => a.no - b.no)
      return { group: g, items: qs.length ? placeGroup(qs, seed, shuffleQ, shuffleOpt) : [] }
    })
    .filter((g) => g.items.length > 0)
}

export interface ReviewInfo {
  key: Record<string, EngQuestion>
  detail: Record<string, QDetail> | null | undefined
  overrides: Record<string, QOverride> | null | undefined
}

interface Props<Q extends PaperQ> {
  layout: LayoutGroup<Q>[]
  mode: 'exam' | 'preview' | 'review'
  answers: Record<string, string>
  onAnswer?: (qid: string, v: string) => void
  flags?: string[]
  onFlag?: (qid: string) => void
  review?: ReviewInfo
  /** Chèn thêm giao diện (ví dụ khung chỉnh sửa của giáo viên) sau mỗi câu / đầu mỗi nhóm */
  extraQ?: (q: Q, g: EngGroup) => ReactNode
  extraGroup?: (g: EngGroup) => ReactNode
  partTotals?: { A?: number; B?: number }
}

const PART_TITLE = { A: 'PART A: MULTIPLE CHOICE QUESTIONS', B: 'PART B: WRITTEN TASK' }

export default function ExamPaperView<Q extends PaperQ>(p: Props<Q>) {
  const shown = new Set<string>()
  return (
    <div className="ea-paper">
      {p.layout.map(({ group, items }) => {
        const head = !shown.has(group.part)
        shown.add(group.part)
        const split = (group.kind === 'cloze' || group.kind === 'reading') && !!group.passage_html
        const list = (
          <div className="ea-qs">
            {items.map((it) => (
              <QuestionView key={it.q.id} it={it} group={group} {...p} />
            ))}
          </div>
        )
        return (
          <section key={group.id} className="ea-group" id={`g-${group.id}`}>
            {head && (
              <h2 className="ea-part">
                {PART_TITLE[group.part]}
                {p.partTotals?.[group.part] !== undefined && <small> ({String(Math.round((p.partTotals[group.part] || 0) * 100) / 100).replace('.', ',')} pts)</small>}
              </h2>
            )}
            <Html as="div" className="ea-instr" html={group.instruction_html} />
            {p.extraGroup?.(group)}
            {split ? (
              <div className="ea-split">
                <aside className="ea-pass card">
                  {group.title && <h3 className="ea-ptitle">{group.title}</h3>}
                  <div className="ea-ptext" dangerouslySetInnerHTML={{ __html: passageHtml(group.passage_html) }} />
                  {group.source_html && <Html as="div" className="ea-src" html={group.source_html} />}
                </aside>
                {list}
              </div>
            ) : (
              list
            )}
          </section>
        )
      })}
    </div>
  )
}

const BLANK_RE = /(?:_{3,})/

function QuestionView<Q extends PaperQ>({
  it,
  group,
  mode,
  answers,
  onAnswer,
  flags,
  onFlag,
  review,
  extraQ,
}: { it: PlacedQ<Q>; group: EngGroup } & Props<Q>) {
  const q = it.q
  const a = answers[q.id] || ''
  const locked = mode !== 'exam'
  const set = (v: string) => onAnswer?.(q.id, v)
  const k: EngQuestion | undefined = review?.key[q.id] || (mode === 'preview' ? (q as unknown as EngQuestion) : undefined)
  const det = review?.detail?.[q.id]
  const ov = review?.overrides?.[q.id]
  const flagged = !!flags?.includes(q.id)

  const status = mode === 'review' ? (ov ? (ov.s >= q.points - 1e-9 ? 'ok' : ov.s > 0 ? 'half' : 'no') : det?.st) : undefined
  const score = mode === 'review' ? (ov ? ov.s : det?.s ?? 0) : undefined

  return (
    <div id={`q-${it.no}`} className={`ea-q ${flagged ? 'flag' : ''} ${status ? 'st-' + status : ''}`}>
      <div className="ea-qh">
        <b>Question {it.no}.</b>
        {mode === 'exam' && onFlag && (
          <button type="button" className={`ea-flagb ${flagged ? 'on' : ''}`} onClick={() => onFlag(q.id)} title="Đánh dấu để xem lại">
            {flagged ? '⚑ Đã đánh dấu' : '⚐ Đánh dấu'}
          </button>
        )}
        {mode === 'review' && (
          <span className={`ea-badge ${status}`}>
            {status === 'ok' ? 'Đúng' : status === 'half' ? 'Được một phần' : status === 'review' ? 'Chờ giáo viên xem lại' : status === 'blank' ? 'Bỏ trống' : 'Sai'} · {String(Math.round((score || 0) * 1000) / 1000).replace('.', ',')}/
            {String(q.points).replace('.', ',')}
          </span>
        )}
      </div>

      {/* ---- Phần A ---- */}
      {q.part === 'A' && (
        <>
          {q.kind === 'arrange' ? (
            <div className="ea-arr">
              {q.opening && <Html as="div" className="ea-open" html={q.opening} />}
              {(q.lines || []).map((l) => (
                <div key={l.label} className="ea-line">
                  <b>{l.label}.</b> <Html html={l.html} />
                </div>
              ))}
              {q.closing && <Html as="div" className="ea-open" html={q.closing} />}
            </div>
          ) : (
            q.stem_html && <Html as="div" className="ea-stem" html={q.stem_html} />
          )}
          <div className={`ea-opts ${it.optKeys.every((kk) => (q.options.find((o) => o.key === kk)?.html || '').replace(/<[^>]+>/g, '').length < 24) ? 'short' : ''}`}>
            {it.optKeys.map((kk, j) => {
              const o = q.options.find((x) => x.key === kk)
              if (!o) return null
              const isMine = a === kk
              const isKey = mode !== 'exam' && k?.correct === kk
              return (
                <button
                  key={kk}
                  type="button"
                  disabled={locked}
                  className={`ea-opt ${isMine ? 'on' : ''} ${isKey ? 'key' : ''} ${mode === 'review' && isMine && !isKey && k ? 'bad' : ''}`}
                  onClick={() => set(isMine ? '' : kk)}
                >
                  <span className="L">{LETTERS[j]}</span>
                  <Html html={o.html} />
                </button>
              )
            })}
          </div>
        </>
      )}

      {/* ---- Phần B: Word form ---- */}
      {q.part === 'B' && q.kind === 'wordform' && <WordForm q={q} a={a} set={set} locked={locked} />}

      {/* ---- Phần B: Rewrite ---- */}
      {q.part === 'B' && q.kind === 'rewrite' && (
        <div className="ea-rw">
          <Html as="div" className="ea-stem" html={q.stem_html} />
          {q.requirement_html && (
            <div className="ea-req">
              (<Html html={q.requirement_html} />)
            </div>
          )}
          <div className="ea-rwline">
            <span className="ea-arrow">→</span>
            {q.lead_html && <Html className="ea-lead" html={q.lead_html} />}
            <textarea
              rows={2}
              disabled={locked}
              value={a}
              maxLength={400}
              onChange={(e) => set(e.target.value.replace(/\n/g, ' '))}
              placeholder="Nhập phần còn lại của câu…"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
            />
            {q.tail && <span className="ea-tail">{q.tail}</span>}
          </div>
        </div>
      )}

      {/* ---- Xem lại: đáp án đúng ---- */}
      {(mode === 'review' || mode === 'preview') && k && (
        <div className="ea-key">
          {q.part === 'B' ? (
            <>
              {mode === 'review' && (
                <div>
                  Bài làm: <b className="ea-mine">{a || '(bỏ trống)'}</b>
                </div>
              )}
              <div>
                Đáp án chấp nhận: <b>{(k.answers || []).join('  |  ') || '—'}</b>
              </div>
            </>
          ) : (
            <div>
              {mode === 'review' && (
                <>
                  Bạn chọn: <b>{a ? LETTERS[it.optKeys.indexOf(a)] || a : '(bỏ trống)'}</b> ·{' '}
                </>
              )}
              Đáp án đúng: <b>{k.correct ? LETTERS[it.optKeys.indexOf(k.correct)] || k.correct : '—'}</b>
            </div>
          )}
          {ov?.note && <div className="ea-note">Nhận xét của giáo viên: {ov.note}</div>}
          {k.explanation_html && <Html as="div" className="ea-expl" html={k.explanation_html} />}
        </div>
      )}
      {extraQ?.(q, group)}
    </div>
  )
}

function WordForm({ q, a, set, locked }: { q: PaperQ; a: string; set: (v: string) => void; locked: boolean }) {
  const html = safeHtml(q.stem_html)
  const m = BLANK_RE.exec(html)
  const input = (
    <input
      type="text"
      className="ea-inline"
      disabled={locked}
      value={a}
      maxLength={60}
      onChange={(e) => set(e.target.value)}
      autoComplete="off"
      autoCapitalize="off"
      spellCheck={false}
      aria-label={`Question ${q.no}`}
    />
  )
  return (
    <div className="ea-wf">
      {m ? (
        <div className="ea-stem">
          <span dangerouslySetInnerHTML={{ __html: html.slice(0, m.index) }} /> {input} <span dangerouslySetInnerHTML={{ __html: html.slice(m.index + m[0].length) }} />
          {q.cue && <b className="ea-cue"> ({q.cue})</b>}
        </div>
      ) : (
        <>
          <div className="ea-stem">
            <span dangerouslySetInnerHTML={{ __html: html }} />
            {q.cue && <b className="ea-cue"> ({q.cue})</b>}
          </div>
          <div style={{ marginTop: 6 }}>{input}</div>
        </>
      )}
    </div>
  )
}
