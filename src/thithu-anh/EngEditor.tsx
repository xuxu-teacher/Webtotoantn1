/**
 * Giáo viên: xem trước (giống màn hình học sinh) + sửa nhanh lỗi nhận diện + cài đặt phòng thi + xuất bản (link ngắn, QR).
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import '../thithu/thithu.css'
import './thithu-anh.css'
import ExamPaperView, { buildLayout } from './ExamPaper'
import { examLink, fmt, getExam, newSlug, regradeExam, saveExam, settingsOf } from './api'
import type { EngExam, EngGroup, EngKind, EngPart, EngQuestion, EngSettings, ParseWarning } from './types'
import { KIND_NAMES, KIND_PART } from './types'
import { useUnsaved } from '../shell/useUnsaved'
import { copyText } from '../shell/net'

const round4 = (x: number) => Math.round(x * 10000) / 10000
const toLocalInput = (iso: string) => {
  if (!iso) return ''
  const d = new Date(iso)
  if (isNaN(+d)) return ''
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : '')

export default function EngEditor() {
  const { id = '' } = useParams()
  const [exam, setExam] = useState<EngExam | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [warns, setWarns] = useState<ParseWarning[]>([])

  useEffect(() => {
    getExam(id)
      .then(setExam)
      .catch((e) => setErr(e.message))
    try {
      const w = sessionStorage.getItem(`eng-warn:${id}`)
      if (w) setWarns(JSON.parse(w))
    } catch {
      /* bỏ qua */
    }
  }, [id])

  useUnsaved(dirty)

  const layout = useMemo(() => (exam ? buildLayout<EngQuestion>(exam.groups, exam.questions, 'preview', false, false) : []), [exam])
  if (!exam) return <div className="tt">{err ? <div className="err">{err}</div> : <p className="muted">Đang tải…</p>}</div>

  const st = settingsOf(exam)
  const upd = (fn: (e: EngExam) => EngExam) => {
    setExam((e) => (e ? fn(e) : e))
    setDirty(true)
    setMsg('')
  }
  const setSt = (patch: Partial<EngSettings>) => upd((e) => ({ ...e, settings: { ...settingsOf(e), ...patch } }))
  const patchQ = (qid: string, patch: Partial<EngQuestion>) => upd((e) => ({ ...e, questions: e.questions.map((q) => (q.id === qid ? { ...q, ...patch } : q)) }))
  const patchG = (gid: string, patch: Partial<EngGroup>) =>
    upd((e) => ({
      ...e,
      groups: e.groups.map((g) => (g.id === gid ? { ...g, ...patch } : g)),
      // đổi dạng bài → đổi luôn phần (A/B) của các câu thuộc nhóm
      questions: patch.kind ? e.questions.map((q) => (q.group === gid ? { ...q, kind: patch.kind as EngKind, part: KIND_PART[patch.kind as EngKind] } : q)) : e.questions,
    }))
  const delQ = (qid: string) => {
    if (!confirm('Xoá câu này khỏi đề?')) return
    upd((e) => ({ ...e, questions: e.questions.filter((q) => q.id !== qid) }))
  }
  const sumPart = (p: EngPart) => round4(exam.questions.filter((q) => q.part === p).reduce((a, q) => a + (+q.points || 0), 0))
  const nPart = (p: EngPart) => exam.questions.filter((q) => q.part === p).length
  const setPartTotal = (p: EngPart, total: number) => {
    const n = nPart(p)
    if (!n || !(total >= 0)) return
    upd((e) => ({ ...e, questions: e.questions.map((q) => (q.part === p ? { ...q, points: round4(total / n) } : q)) }))
  }
  const missing = exam.questions.filter((q) => (q.part === 'A' ? !q.correct : !(q.answers && q.answers.length))).length

  async function save(change?: Partial<EngExam>, note = 'Đã lưu.') {
    if (!exam) return
    setErr('')
    setSaving(true)
    try {
      // đề đã sửa → bỏ cờ "cần rà" của câu đã có đáp án
      const clean: EngExam = {
        ...exam,
        ...change,
        questions: exam.questions.map((q) => {
          const ok = q.part === 'A' ? !!q.correct && q.options.length >= 2 : !!(q.answers && q.answers.length)
          return ok && q.review ? { ...q, review: false, review_note: '' } : q
        }),
      }
      const saved = await saveExam(clean)
      setExam(saved)
      setDirty(false)
      setMsg(note)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setSaving(false)
    }
  }

  async function regrade() {
    if (dirty) await save()
    if (!confirm('Chấm lại toàn bộ bài ĐÃ NỘP theo đáp án hiện tại? (Điểm phúc khảo giáo viên đã cho được giữ nguyên.)')) return
    try {
      const n = await regradeExam(exam!.id)
      setMsg(`Đã chấm lại ${n} bài.`)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const link = exam.slug ? examLink(exam.slug) : ''
  const h = exam.header

  const extraGroup = (g: EngGroup) => (
    <details className="ea-edit">
      <summary>✎ Sửa nhóm bài này ({KIND_NAMES[g.kind]})</summary>
      <div className="stack">
        <label className="f">
          Dạng bài
          <select value={g.kind} onChange={(e) => patchG(g.id, { kind: e.target.value as EngKind, part: KIND_PART[e.target.value as EngKind] })}>
            {(Object.keys(KIND_NAMES) as EngKind[]).map((k) => (
              <option key={k} value={k}>
                {KIND_NAMES[k]}
              </option>
            ))}
          </select>
        </label>
        <label className="f">
          Lời dẫn (HTML: &lt;b&gt; &lt;i&gt; &lt;u&gt;)
          <textarea rows={2} value={g.instruction_html} onChange={(e) => patchG(g.id, { instruction_html: e.target.value })} />
        </label>
        {(g.kind === 'cloze' || g.kind === 'reading') && (
          <>
            <label className="f">
              Tiêu đề đoạn văn (nếu có)
              <input type="text" value={g.title || ''} onChange={(e) => patchG(g.id, { title: e.target.value })} />
            </label>
            <label className="f">
              Đoạn văn (HTML — chỗ trống viết dạng (18) ______)
              <textarea rows={8} value={g.passage_html || ''} onChange={(e) => patchG(g.id, { passage_html: e.target.value })} />
            </label>
            <label className="f">
              Nguồn trích dẫn
              <input type="text" value={g.source_html || ''} onChange={(e) => patchG(g.id, { source_html: e.target.value })} />
            </label>
          </>
        )}
      </div>
    </details>
  )

  const extraQ = (q: EngQuestion, g: EngGroup) => (
    <details className={`ea-edit ${q.review ? 'warn' : ''}`}>
      <summary>
        ✎ Sửa câu {q.no}
        {q.part === 'A' ? ` · đáp án: ${q.correct || 'CHƯA CÓ'}` : ` · ${(q.answers || []).length} đáp án chấp nhận`}
        {q.review && <span className="ea-badge review"> {q.review_note || 'Cần rà lại'}</span>}
        <span className="muted"> · {fmt(q.points, 4)} điểm</span>
      </summary>
      <div className="stack">
        {q.kind !== 'arrange' && (
          <label className="f">
            Nội dung câu (HTML — dùng &lt;u&gt;…&lt;/u&gt; để gạch chân)
            <textarea rows={2} value={q.stem_html} onChange={(e) => patchQ(q.id, { stem_html: e.target.value })} />
          </label>
        )}
        {q.kind === 'arrange' && (
          <>
            <label className="f">
              Lời mở đầu (VD: Dear Editor,)
              <input type="text" value={q.opening || ''} onChange={(e) => patchQ(q.id, { opening: e.target.value })} />
            </label>
            {(q.lines || []).map((l, i) => (
              <label className="f" key={l.label}>
                Dòng {l.label}.
                <input
                  type="text"
                  value={l.html}
                  onChange={(e) => patchQ(q.id, { lines: (q.lines || []).map((x, j) => (j === i ? { ...x, html: e.target.value } : x)) })}
                />
              </label>
            ))}
            <label className="f">
              Lời kết (VD: Yours faithfully.)
              <input type="text" value={q.closing || ''} onChange={(e) => patchQ(q.id, { closing: e.target.value })} />
            </label>
          </>
        )}
        {q.part === 'A' && (
          <div className="ea-optedit">
            <div className="muted">Chọn vòng tròn để đặt đáp án đúng:</div>
            {q.options.map((o, i) => (
              <div className="row" key={o.key}>
                <label className="ck">
                  <input type="radio" name={`c-${q.id}`} checked={q.correct === o.key} onChange={() => patchQ(q.id, { correct: o.key })} />
                  <b>{o.key}.</b>
                </label>
                <input
                  type="text"
                  className="grow"
                  value={o.html}
                  onChange={(e) => patchQ(q.id, { options: q.options.map((x, j) => (j === i ? { ...x, html: e.target.value } : x)) })}
                />
              </div>
            ))}
          </div>
        )}
        {q.kind === 'wordform' && (
          <label className="f">
            Từ gợi ý (in hoa)
            <input type="text" value={q.cue || ''} onChange={(e) => patchQ(q.id, { cue: e.target.value.toUpperCase() })} />
          </label>
        )}
        {q.kind === 'rewrite' && (
          <>
            <label className="f">
              Yêu cầu trong ngoặc (nếu có)
              <input type="text" value={q.requirement_html || ''} onChange={(e) => patchQ(q.id, { requirement_html: e.target.value })} />
            </label>
            <div className="two">
              <label className="f">
                Gợi ý mở đầu sau mũi tên →
                <input type="text" value={q.lead_html || ''} onChange={(e) => patchQ(q.id, { lead_html: e.target.value })} />
              </label>
              <label className="f">
                Dấu câu cuối giữ sẵn
                <input type="text" value={q.tail || ''} onChange={(e) => patchQ(q.id, { tail: e.target.value })} placeholder=". hoặc ?" />
              </label>
            </div>
          </>
        )}
        {q.part === 'B' && (
          <label className="f">
            Các đáp án được chấp nhận — mỗi dòng một cách viết (chỉ phần học sinh điền, không gồm phần gợi ý mở đầu)
            <textarea rows={3} value={(q.answers || []).join('\n')} onChange={(e) => patchQ(q.id, { answers: e.target.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
          </label>
        )}
        <div className="two">
          <label className="f">
            Điểm câu này
            <input type="number" step="0.025" min="0" value={q.points} onChange={(e) => patchQ(q.id, { points: Math.max(0, +e.target.value || 0) })} />
          </label>
          <label className="f">
            Lời giải thích (không bắt buộc)
            <input type="text" value={q.explanation_html || ''} onChange={(e) => patchQ(q.id, { explanation_html: e.target.value })} />
          </label>
        </div>
        <div className="row">
          <span className="muted">Nhóm: {KIND_NAMES[g.kind]}</span>
          <span className="grow" />
          <button className="b d sm" onClick={() => delQ(q.id)}>
            Xoá câu
          </button>
        </div>
      </div>
    </details>
  )

  return (
    <div className="tt ea">
      <div className="row" style={{ marginBottom: 6 }}>
        <Link to="/thi-anh" className="b g sm">
          ← Danh sách đề
        </Link>
        <span className="grow" />
        <Link to={`/thi-anh/${exam.id}/ket-qua`} className="b s">
          Kết quả & phúc khảo
        </Link>
        <button className="b s" onClick={regrade} title="Sau khi sửa đáp án: chấm lại các bài đã nộp">
          Chấm lại bài đã nộp
        </button>
        <button className="b" onClick={() => save()} disabled={saving || !dirty}>
          {saving ? 'Đang lưu…' : dirty ? 'Lưu đề' : 'Đã lưu'}
        </button>
      </div>
      {err && <div className="err">{err}</div>}
      {msg && <div className="ok">{msg}</div>}
      {warns.length > 0 && (
        <div className="warn">
          <b>Hệ thống đọc file Word và cần thầy/cô lưu ý:</b>
          <ul style={{ margin: '6px 0 0 18px' }}>
            {warns.slice(0, 8).map((w, i) => (
              <li key={i}>{w.msg}</li>
            ))}
          </ul>
          <button
            className="b s sm"
            style={{ marginTop: 6 }}
            onClick={() => {
              setWarns([])
              try {
                sessionStorage.removeItem(`eng-warn:${id}`)
              } catch {
                /* bỏ qua */
              }
            }}
          >
            Ẩn
          </button>
        </div>
      )}
      {missing > 0 && <div className="warn">Còn {missing} câu chưa có đáp án — bấm “✎ Sửa câu” ở câu có nhãn vàng để bổ sung trước khi mở phòng thi.</div>}

      <div className="ea-ed">
        <aside className="ea-side">
          <div className="card stack">
            <h2>Xuất bản & chia sẻ</h2>
            <label className="ck">
              <input type="checkbox" checked={exam.is_open} disabled={saving}
                onChange={(e) => {
                  const v = e.target.checked
                  if (v && !exam.questions.length) return setErr('Đề chưa có câu hỏi nào — chưa mở phòng được.')
                  if (v && st.close_at && +new Date(st.close_at) < Date.now()) return setErr('Giờ đóng đề đã qua — sửa lại "Hẹn giờ đóng đề" rồi mở phòng.')
                  if (v && missing > 0 && !confirm(`Còn ${missing} câu chưa có đáp án (học sinh sẽ bị 0 điểm các câu này). Vẫn mở phòng?`)) return
                  save({ is_open: v }, v ? 'Đã lưu đề và MỞ phòng — học sinh vào thi được ngay.' : 'Đã đóng phòng thi.')
                }}
              />
              <b>Mở phòng thi</b> (học sinh vào được)
            </label>
            {dirty && <div className="muted">Bấm “Lưu đề” để áp dụng.</div>}
            <label className="f">
              Đuôi link ngắn
              <input
                type="text"
                value={exam.slug || ''}
                maxLength={20}
                onChange={(e) => upd((x) => ({ ...x, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '') }))}
              />
            </label>
            <div className="row">
              <button className="b g sm" onClick={() => upd((x) => ({ ...x, slug: newSlug() }))}>
                Đổi link khác
              </button>
            </div>
            {link && !dirty && <ShareBox link={link} open={exam.is_open} />}
          </div>

          <div className="card stack">
            <h2>Thông tin đầu đề</h2>
            {(
              [
                ['dept', 'Sở GD&ĐT'],
                ['school', 'Tên trường'],
                ['exam_name', 'Tên kỳ thi'],
                ['school_year', 'Năm học'],
                ['subject', 'Môn học'],
                ['code', 'Mã đề'],
              ] as const
            ).map(([k, label]) => (
              <label className="f" key={k}>
                {label}
                <input type="text" value={h[k] || ''} onChange={(e) => upd((x) => ({ ...x, header: { ...x.header, [k]: e.target.value } }))} />
              </label>
            ))}
            <label className="f">
              Tên đề (hiện trong danh sách)
              <input type="text" value={exam.title} onChange={(e) => upd((x) => ({ ...x, title: e.target.value }))} />
            </label>
            <label className="f">
              Thời gian làm bài (phút)
              <input type="number" min={5} max={300} value={exam.duration_min} onChange={(e) => upd((x) => ({ ...x, duration_min: Math.min(300, Math.max(5, +e.target.value || 60)) }))} />
            </label>
          </div>

          <div className="card stack">
            <h2>Thang điểm</h2>
            {(['A', 'B'] as const).map((p) => (
              <div className="row" key={p}>
                <span style={{ width: 80 }}>
                  <b>Phần {p}</b> <span className="muted">({nPart(p)} câu)</span>
                </span>
                <input
                  type="number"
                  step="0.25"
                  min="0"
                  style={{ width: 90 }}
                  defaultValue={sumPart(p)}
                  key={`${p}-${sumPart(p)}`}
                  onBlur={(e) => +e.target.value !== sumPart(p) && setPartTotal(p, +e.target.value)}
                />
                <span className="muted">điểm → {nPart(p) ? fmt(sumPart(p) / nPart(p), 4) : 0}/câu</span>
              </div>
            ))}
            <div className="muted">
              Tổng: <b>{fmt(sumPart('A') + sumPart('B'))}</b> điểm. Nhập tổng điểm của phần rồi bấm ra ngoài: hệ thống chia đều cho các câu; chỉnh riêng từng câu trong “✎ Sửa câu”.
            </div>
          </div>

          <div className="card stack">
            <h2>Tuỳ chọn phòng thi</h2>
            <label className="ck">
              <input type="checkbox" checked={st.shuffle_questions} onChange={(e) => setSt({ shuffle_questions: e.target.checked })} />
              Trộn thứ tự câu trong cùng nhóm
            </label>
            <label className="ck">
              <input type="checkbox" checked={st.shuffle_options} onChange={(e) => setSt({ shuffle_options: e.target.checked })} />
              Trộn thứ tự đáp án A–D
            </label>
            <div className="muted" style={{ marginTop: -4 }}>
              Đọc điền, Đọc hiểu, Sắp xếp luôn giữ thứ tự câu để khớp đoạn văn.
            </div>
            <label className="ck">
              <input type="checkbox" checked={st.tab_warning} onChange={(e) => setSt({ tab_warning: e.target.checked })} />
              Cảnh báo & ghi nhận số lần chuyển tab
            </label>
            <label className="f">
              Sau khi nộp, học sinh được xem
              <select value={st.show_result} onChange={(e) => setSt({ show_result: e.target.value as EngSettings['show_result'] })}>
                <option value="full">Điểm + đáp án từng câu</option>
                <option value="score">Chỉ điểm</option>
                <option value="none">Không xem gì (giáo viên công bố sau)</option>
              </select>
            </label>
            {st.show_result === 'full' && (
              <>
                <label className="ck">
                  <input type="checkbox" checked={!!st.key_after_close} onChange={(e) => setSt({ key_after_close: e.target.checked })} />
                  Chỉ hiện đáp án sau khi đề đã đóng
                </label>
                {!st.key_after_close && st.max_attempts !== 1 && (
                  <div className="warn">Học sinh có thể nộp để xem đáp án rồi vào làm lại. Nếu lấy điểm: bật mục trên hoặc đặt tối đa 1 lần.</div>
                )}
              </>
            )}
            <label className="f">
              Số lần làm bài tối đa mỗi học sinh (0 = không giới hạn)
              <input type="number" min={0} max={20} value={st.max_attempts} onChange={(e) => setSt({ max_attempts: Math.max(0, +e.target.value || 0) })} />
            </label>
            <label className="f">
              Hẹn giờ mở đề
              <input type="datetime-local" value={toLocalInput(st.open_at)} onChange={(e) => setSt({ open_at: fromLocalInput(e.target.value) })} />
            </label>
            <label className="f">
              Hẹn giờ đóng đề
              <input type="datetime-local" value={toLocalInput(st.close_at)} onChange={(e) => setSt({ close_at: fromLocalInput(e.target.value) })} />
            </label>
            <div className="muted">Chỉ hoạt động khi đã bật “Mở phòng thi”. Học sinh vào sau giờ đóng sẽ không làm được; bài đang làm tự nộp khi đến giờ đóng.</div>
          </div>
        </aside>

        <main>
          <div className="ea-sheet card">
            <div className="ea-head">
              <div className="ea-head2">
                <div>
                  {h.dept && <div>{h.dept}</div>}
                  {h.school && <b>{h.school}</b>}
                </div>
                <div style={{ textAlign: 'center' }}>
                  <b>{h.exam_name}</b>
                  <div>{[h.school_year && `Năm học ${h.school_year}`, h.subject && `Môn: ${h.subject}`].filter(Boolean).join(' · ')}</div>
                  <i>Thời gian làm bài: {exam.duration_min} phút</i>
                </div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <b>Mã đề {h.code}</b>
              </div>
            </div>
            <ExamPaperView<EngQuestion>
              layout={layout}
              mode="preview"
              answers={{}}
              extraQ={(q, g) => extraQ(q, g)}
              extraGroup={extraGroup}
              partTotals={{ A: sumPart('A'), B: sumPart('B') }}
            />
          </div>
        </main>
      </div>
    </div>
  )
}

function ShareBox({ link, open }: { link: string; open: boolean }) {
  const [copied, setCopied] = useState(false)
  const [qr, setQr] = useState('')
  useEffect(() => {
    let live = true
    ;(async () => {
      try {
        // @ts-ignore — gói qrcode (khai báo ở package.json) tải khi cần để không làm nặng trang
        const QR: any = await import('qrcode')
        const url: string = await (QR.default || QR).toDataURL(link, { width: 240, margin: 1 })
        if (live) setQr(url)
      } catch {
        if (live) setQr('')
      }
    })()
    return () => {
      live = false
    }
  }, [link])
  return (
    <div className="ea-share">
      <input type="text" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
      <div className="row">
        <button
          className="b sm"
          onClick={() =>
            copyText(link).then(() => {
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            })
          }
        >
          {copied ? 'Đã sao chép ✓' : 'Sao chép link'}
        </button>
        <a className="b s sm" href={link} target="_blank" rel="noreferrer">
          Mở thử
        </a>
      </div>
      {qr ? (
        <div style={{ textAlign: 'center' }}>
          <img src={qr} alt="Mã QR làm bài" width={200} height={200} />
          <div className="row" style={{ justifyContent: 'center' }}>
            <a className="b g sm" href={qr} download="QR-lam-bai.png">
              Tải mã QR
            </a>
          </div>
        </div>
      ) : (
        <div className="muted">Không tạo được mã QR — vẫn dùng link ở trên để gửi Zalo.</div>
      )}
      {!open && <div className="warn">Phòng thi đang ĐÓNG — bật “Mở phòng thi” để học sinh vào được.</div>}
    </div>
  )
}

