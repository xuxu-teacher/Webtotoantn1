/**
 * Kết quả & thống kê một đề: danh sách bài nộp, phổ điểm, tỉ lệ đúng từng câu, chấm tự luận, xuất Excel.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import MathHtml from './MathHtml'
import { deleteAttempt, fmtScore, getExam, isOverdue, listAttempts, regrade, roomLink, setEssayScores } from './api'
import { subjectOf } from './subjects'
import type { Attempt, Exam, Question, TrueFalseOption } from './types'
import { PART_ORDER, ROMAN } from './types'

const essaySum = (a: Attempt) => Object.values(a.essay_scores || {}).reduce((s, x) => s + (+x || 0), 0)
const totalOf = (a: Attempt) => (a.score === null ? null : +a.score + essaySum(a))
const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' }) : '—')
const mins = (a: Attempt) => (a.submitted_at ? Math.max(1, Math.round((+new Date(a.submitted_at) - +new Date(a.started_at)) / 60000)) : null)

function ansText(q: Question, v: unknown): string {
  if (v === undefined || v === null || v === '') return '—'
  if (q.part === 'true_false' && typeof v === 'object') return (q.options as TrueFalseOption[]).map((o) => `${o.key}${(v as Record<string, boolean>)[o.key] === undefined ? '·' : (v as Record<string, boolean>)[o.key] ? 'Đ' : 'S'}`).join(' ')
  return String(v)
}

export default function ExamResults() {
  const { id = '' } = useParams()
  const [exam, setExam] = useState<Exam | null>(null)
  const [atts, setAtts] = useState<Attempt[] | null>(null)
  const [err, setErr] = useState('')
  const [cls, setCls] = useState('')
  const [grading, setGrading] = useState<Attempt | null>(null)
  const [view, setView] = useState<Attempt | null>(null)
  const [msg, setMsg] = useState('')
  const [regrading, setRegrading] = useState(false)

  const load = () => {
    getExam(id).then(setExam).catch((e) => setErr(e.message))
    listAttempts(id)
      .then(setAtts)
      .catch((e) => {
        setErr(e.message)
        setAtts([])
      })
  }
  useEffect(load, [id])
  // tự làm mới mỗi 20 giây khi phòng đang mở (giáo viên theo dõi trực tiếp)
  useEffect(() => {
    if (!exam?.is_open) return
    const t = setInterval(() => listAttempts(id).then(setAtts).catch(() => {}), 20000)
    return () => clearInterval(t)
  }, [exam?.is_open, id])

  const classes = useMemo(() => [...new Set((atts || []).map((a) => a.class_name).filter(Boolean))].sort(), [atts])
  const rows = useMemo(() => (atts || []).filter((a) => !cls || a.class_name === cls), [atts, cls])
  const done = rows.filter((a) => a.submitted_at)
  const max = exam ? exam.questions.reduce((s, q) => s + (+q.points || 0), 0) : 10
  const hasEssay = !!exam?.questions.some((q) => q.part === 'essay')

  const stats = useMemo(() => {
    const t = done.map(totalOf).filter((x): x is number => x !== null)
    if (!t.length) return null
    const mean = t.reduce((a, b) => a + b, 0) / t.length
    const sd = Math.sqrt(t.reduce((a, b) => a + (b - mean) ** 2, 0) / t.length)
    const sorted = [...t].sort((a, b) => a - b)
    const median = sorted.length % 2 ? sorted[(sorted.length - 1) / 2] : (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
    const scale = max > 0 ? 10 / max : 1
    const bins = Array.from({ length: 10 }, (_, i) => t.filter((x) => Math.min(9, Math.floor(x * scale)) === i).length)
    const pass = t.filter((x) => x * scale >= 5).length
    return { mean, sd, median, hi: sorted[sorted.length - 1], lo: sorted[0], bins, pass, n: t.length }
  }, [done, max])

  // tỉ lệ đúng từng câu: đúng hoàn toàn (đạt đủ điểm) và điểm trung bình đạt được
  const qStats = useMemo(() => {
    if (!exam) return []
    const ordered = PART_ORDER.flatMap((p) => exam.questions.filter((q) => q.part === p))
    return ordered.map((q) => {
      const got = done.map((a) => (q.part === 'essay' ? a.essay_scores?.[q.id] : a.detail?.[q.id])).filter((x): x is number => typeof x === 'number')
      const full = got.filter((x) => q.points > 0 && x >= q.points - 1e-9).length
      const avg = got.length ? got.reduce((a, b) => a + b, 0) / got.length : 0
      // phương án được chọn nhiều nhất (để phát hiện phương án nhiễu)
      const pick: Record<string, number> = {}
      if (q.part === 'mcq') for (const a of done) { const v = a.answers?.[q.id]; if (typeof v === 'string') pick[v] = (pick[v] || 0) + 1 }
      return { q, n: got.length, rate: got.length ? full / got.length : 0, avgRate: q.points ? avg / q.points : 0, pick }
    })
  }, [exam, done])

  const labels = useMemo(() => {
    const m: Record<string, string> = {}
    if (!exam) return m
    const parts = PART_ORDER.filter((p) => exam.questions.some((q) => q.part === p))
    parts.forEach((p, pi) => exam.questions.filter((q) => q.part === p).forEach((q, i) => (m[q.id] = `${ROMAN[pi]}.${i + 1}`)))
    return m
  }, [exam])

  async function exportXlsx() {
    if (!exam) return
    const XLSX = await import('xlsx')
    const head = ['STT', 'Họ và tên', 'Lớp', 'Bắt đầu', 'Nộp lúc', 'Phút', 'Rời trang', 'Điểm tự chấm', ...(hasEssay ? ['Tự luận'] : []), 'Tổng', `Quy về thang 10`, ...exam.questions.map((q) => `Câu ${labels[q.id]}`)]
    const data = rows.map((a, i) => {
      const t = totalOf(a)
      return [
        i + 1,
        a.student_name,
        a.class_name,
        fmtTime(a.started_at),
        a.submitted_at ? fmtTime(a.submitted_at) : 'Chưa nộp',
        mins(a) ?? '',
        a.tab_switches,
        a.score ?? '',
        ...(hasEssay ? [essaySum(a)] : []),
        t ?? '',
        t === null || !max ? '' : Math.round((t * 10 * 100) / max) / 100,
        ...exam.questions.map((q) => ansText(q, a.answers?.[q.id])),
      ]
    })
    const ws = XLSX.utils.aoa_to_sheet([[exam.title], [`Môn ${subjectOf(exam.subject).name} — Lớp ${exam.grade} — Mã phòng ${exam.room_code}`], [], head, ...data])
    ws['!cols'] = head.map((h, i) => ({ wch: i === 1 ? 26 : i < 11 ? 12 : 9 }))
    const ws2 = XLSX.utils.aoa_to_sheet([
      ['Câu', 'Phần', 'Điểm', 'Số bài', 'Tỉ lệ đúng hoàn toàn (%)', 'Tỉ lệ điểm đạt (%)', 'Đáp án'],
      ...qStats.map((s) => [labels[s.q.id], s.q.part, s.q.points, s.n, Math.round(s.rate * 1000) / 10, Math.round(s.avgRate * 1000) / 10, s.q.part === 'mcq' || s.q.part === 'short_answer' ? s.q.correct_answer : s.q.part === 'true_false' ? ansText(s.q, Object.fromEntries((s.q.options as TrueFalseOption[]).map((o) => [o.key, o.correct]))) : '']),
    ])
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Bảng điểm')
    XLSX.utils.book_append_sheet(wb, ws2, 'Thống kê câu')
    XLSX.writeFile(wb, `Ket_qua_${exam.room_code || 'thi'}.xlsx`)
  }

  async function remove(a: Attempt) {
    if (!confirm(`Xoá bài làm của ${a.student_name}? (để học sinh làm lại)`)) return
    try {
      await deleteAttempt(a.id)
      setAtts((x) => (x || []).filter((y) => y.id !== a.id))
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  async function doRegrade() {
    if (!exam || !atts) return
    const over = atts.filter(isOverdue).length
    if (!confirm(`Chấm lại mọi bài đã nộp theo đáp án hiện tại${over ? ` và thu ${over} bài quá giờ chưa nộp` : ''}?\nĐiểm tự luận đã chấm được giữ nguyên.`)) return
    setRegrading(true)
    setErr('')
    try {
      const fresh = await getExam(id) // lấy đáp án mới nhất đã lưu
      const n = await regrade(fresh, await listAttempts(id))
      setMsg(`Đã chấm lại ${n} bài.`)
      load()
    } catch (e) {
      setErr((e as Error).message)
    }
    setRegrading(false)
  }

  if (!exam || !atts)
    return (
      <div className="tt">
        {err ? <div className="err">{err}</div> : <p className="muted">Đang tải…</p>}
      </div>
    )

  return (
    <div className="tt">
      <div className="row">
        <Link to="/thi-thu" className="b g">
          ← Danh sách đề
        </Link>
        <span className="grow" />
        <Link to={`/thi-thu/${exam.id}`} className="b s">
          Soạn đề
        </Link>
        <button className="b s" onClick={load}>
          Làm mới
        </button>
        <button className="b s" onClick={doRegrade} disabled={regrading || !rows.length} title="Dùng sau khi sửa đáp án, hoặc để thu bài của học sinh quá giờ chưa nộp">
          {regrading ? 'Đang chấm lại…' : 'Chấm lại / thu bài'}
        </button>
        <button className="b" onClick={exportXlsx} disabled={!rows.length}>
          Xuất Excel
        </button>
      </div>
      <h1>{exam.title}</h1>
      <p className="muted">
        {subjectOf(exam.subject).name} · Lớp {exam.grade} · Mã phòng <span className="code">{exam.room_code}</span> · {exam.room_code ? roomLink(exam.room_code) : ''} ·{' '}
        <span className={`tag ${exam.is_open ? '' : 'off'}`}>{exam.is_open ? 'Đang mở (tự làm mới 20 giây)' : 'Đã đóng'}</span>
      </p>
      {err && <div className="err">{err}</div>}
      {msg && <div className="ok">{msg}</div>}
      {atts.some(isOverdue) && <div className="warn">Có {atts.filter(isOverdue).length} học sinh hết giờ mà chưa nộp được (tắt máy, mất mạng). Bấm "Chấm lại / thu bài" để chấm theo câu trả lời đã lưu.</div>}

      {classes.length > 1 && (
        <div className="chips" style={{ marginTop: 10 }}>
          <button className={`chip ${!cls ? 'on' : ''}`} onClick={() => setCls('')}>
            Tất cả lớp
          </button>
          {classes.map((c) => (
            <button key={c} className={`chip ${cls === c ? 'on' : ''}`} onClick={() => setCls(c)}>
              {c}
            </button>
          ))}
        </div>
      )}

      <div className="stats">
        <div className="card stat">
          <b>
            {done.length}/{rows.length}
          </b>
          <span>Đã nộp / đã vào thi</span>
        </div>
        <div className="card stat">
          <b>{stats ? fmtScore(stats.mean) : '—'}</b>
          <span>Điểm trung bình (/{fmtScore(max)})</span>
        </div>
        <div className="card stat">
          <b>{stats ? fmtScore(stats.median) : '—'}</b>
          <span>Trung vị</span>
        </div>
        <div className="card stat">
          <b>{stats ? `${fmtScore(stats.hi)} / ${fmtScore(stats.lo)}` : '—'}</b>
          <span>Cao nhất / thấp nhất</span>
        </div>
        <div className="card stat">
          <b>{stats ? fmtScore(stats.sd) : '—'}</b>
          <span>Độ lệch chuẩn</span>
        </div>
        <div className="card stat">
          <b>{stats ? `${Math.round((stats.pass * 100) / stats.n)}%` : '—'}</b>
          <span>Đạt từ 5,0 (thang 10)</span>
        </div>
      </div>
      {hasEssay && done.some((a) => !Object.keys(a.essay_scores || {}).length) && <div className="warn">Đề có câu tự luận — điểm trên chưa gồm các bài chưa chấm tự luận. Bấm "Chấm TL" ở từng bài.</div>}

      {stats && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h2>Phổ điểm (quy về thang 10)</h2>
          <div className="hist">
            {stats.bins.map((c, i) => (
              <div key={i} title={`${i}–${i + 1} điểm: ${c} bài`}>
                <span>{c || ''}</span>
                <i style={{ height: `${(c / Math.max(1, ...stats.bins)) * 100}%` }} />
                <span>
                  {i}–{i + 1}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {done.length > 0 && (
        <div className="card" style={{ marginBottom: 14 }}>
          <h2>Tỉ lệ đúng từng câu</h2>
          <p className="muted" style={{ marginTop: -4 }}>
            Màu đỏ: dưới 30% (câu khó / cần giảng lại) · vàng: 30–60% · xanh: trên 60%. Câu Đúng/Sai tính "đúng cả 4 ý"; số nhỏ là tỉ lệ điểm đạt.
          </p>
          <div className="qrate">
            {qStats.map((s) => {
              const r = s.q.part === 'essay' ? s.avgRate : s.rate
              const bg = !s.n ? '#f5f7f6' : r < 0.3 ? '#fef2f2' : r < 0.6 ? '#fffbeb' : '#ecfdf5'
              const col = !s.n ? '#7f8f86' : r < 0.3 ? '#b91c1c' : r < 0.6 ? '#b45309' : '#047857'
              const top = Object.entries(s.pick).sort((a, b) => b[1] - a[1])[0]
              return (
                <div key={s.q.id} style={{ background: bg }} title={top ? `Chọn nhiều nhất: ${top[0]} (${top[1]} bài) · đáp án ${s.q.correct_answer}` : ''}>
                  Câu {labels[s.q.id]}
                  <b style={{ color: col }}>{s.n ? `${Math.round(r * 100)}%` : '—'}</b>
                  <span className="muted" style={{ fontSize: 11 }}>
                    {s.q.part === 'true_false' ? `đạt ${Math.round(s.avgRate * 100)}%` : s.q.part === 'mcq' && top && top[0] !== s.q.correct_answer ? `nhiễu: ${top[0]}` : ''}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}

      <div className="card scroll">
        <h2>Bài làm ({rows.length})</h2>
        {rows.length === 0 ? (
          <p className="muted">Chưa có học sinh vào thi. Gửi mã phòng {exam.room_code} hoặc link cho học sinh{exam.is_open ? '.' : ' — nhớ bật "Mở phòng" ở trang Soạn đề.'}</p>
        ) : (
          <table className="tb">
            <thead>
              <tr>
                <th>#</th>
                <th>Họ và tên</th>
                <th>Lớp</th>
                <th>Nộp lúc</th>
                <th>Phút</th>
                <th title="Số lần rời khỏi trang thi (chuyển tab, thu nhỏ)">Rời trang</th>
                <th>Tự chấm</th>
                {hasEssay && <th>Tự luận</th>}
                <th>Tổng</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((a, i) => (
                <tr key={a.id}>
                  <td>{i + 1}</td>
                  <td>
                    <b>{a.student_name}</b>
                  </td>
                  <td>{a.class_name}</td>
                  <td>{a.submitted_at ? fmtTime(a.submitted_at) : <span className="tag off">{isOverdue(a) ? 'Quá giờ' : 'Đang làm'}</span>}</td>
                  <td>{mins(a) ?? '—'}</td>
                  <td style={{ color: a.tab_switches >= 3 ? 'var(--ds-danger)' : undefined, fontWeight: a.tab_switches >= 3 ? 700 : 400 }}>{a.tab_switches}</td>
                  <td>{fmtScore(a.score)}</td>
                  {hasEssay && <td>{Object.keys(a.essay_scores || {}).length ? fmtScore(essaySum(a)) : '—'}</td>}
                  <td>
                    <b>{fmtScore(totalOf(a))}</b>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    {a.submitted_at && (
                      <button className="b g sm" onClick={() => setView(a)}>
                        Xem bài
                      </button>
                    )}
                    {hasEssay && a.submitted_at && (
                      <button className="b g sm" onClick={() => setGrading(a)}>
                        Chấm TL
                      </button>
                    )}
                    <button className="b g sm" style={{ color: 'var(--ds-danger)' }} onClick={() => remove(a)}>
                      Xoá
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {grading && (
        <EssayModal
          exam={exam}
          a={grading}
          onClose={() => setGrading(null)}
          onSaved={(sc) => {
            setAtts((x) => (x || []).map((y) => (y.id === grading.id ? { ...y, essay_scores: sc } : y)))
            setGrading(null)
          }}
        />
      )}
      {view && <ViewModal exam={exam} a={view} labels={labels} onClose={() => setView(null)} />}
    </div>
  )
}

function EssayModal({ exam, a, onClose, onSaved }: { exam: Exam; a: Attempt; onClose: () => void; onSaved: (s: Record<string, number>) => void }) {
  const essays = exam.questions.filter((q) => q.part === 'essay')
  const [sc, setSc] = useState<Record<string, number>>({ ...(a.essay_scores || {}) })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  async function save() {
    setBusy(true)
    try {
      await setEssayScores(a, sc)
      onSaved(sc)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="modal" onClick={onClose}>
      <div className="card stack" onClick={(e) => e.stopPropagation()}>
        <h2>
          Chấm tự luận — {a.student_name} {a.class_name && `(${a.class_name})`}
        </h2>
        {essays.map((q, i) => (
          <div key={q.id} className="stack" style={{ borderTop: '1px solid var(--ds-line)', paddingTop: 10 }}>
            <b>Câu {i + 1}</b>
            <MathHtml html={q.content_html} block />
            <div className="prev" style={{ whiteSpace: 'pre-wrap' }}>
              {String(a.answers?.[q.id] || '(bỏ trống)')}
            </div>
            {q.explanation_html && (
              <details>
                <summary className="muted">Hướng dẫn chấm</summary>
                <MathHtml html={q.explanation_html} block />
              </details>
            )}
            <label className="row">
              Điểm (tối đa {fmtScore(q.points)})
              <input type="number" step={0.25} min={0} max={q.points} style={{ width: 90 }} value={sc[q.id] ?? ''} onChange={(e) => setSc({ ...sc, [q.id]: Math.max(0, Math.min(q.points, +e.target.value)) })} />
            </label>
          </div>
        ))}
        {err && <div className="err">{err}</div>}
        <div className="row" style={{ justifyContent: 'flex-end' }}>
          <button className="b s" onClick={onClose}>
            Huỷ
          </button>
          <button className="b" onClick={save} disabled={busy}>
            Lưu điểm
          </button>
        </div>
      </div>
    </div>
  )
}

function ViewModal({ exam, a, labels, onClose }: { exam: Exam; a: Attempt; labels: Record<string, string>; onClose: () => void }) {
  return (
    <div className="modal" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <h2 style={{ margin: 0 }}>
            {a.student_name} — {fmtScore(totalOf(a))}/{fmtScore(exam.questions.reduce((s, q) => s + q.points, 0))}
          </h2>
          <span className="grow" />
          <button className="b s sm" onClick={onClose}>
            Đóng
          </button>
        </div>
        <table className="tb" style={{ marginTop: 10 }}>
          <thead>
            <tr>
              <th>Câu</th>
              <th>Học sinh trả lời</th>
              <th>Đáp án</th>
              <th>Điểm</th>
            </tr>
          </thead>
          <tbody>
            {exam.questions.map((q) => {
              const got = q.part === 'essay' ? a.essay_scores?.[q.id] : a.detail?.[q.id]
              const key = q.part === 'true_false' ? ansText(q, Object.fromEntries((q.options as TrueFalseOption[]).map((o) => [o.key, o.correct]))) : q.part === 'essay' ? 'GV chấm' : q.correct_answer
              return (
                <tr key={q.id}>
                  <td>{labels[q.id]}</td>
                  <td style={{ maxWidth: 260, whiteSpace: 'pre-wrap' }}>{ansText(q, a.answers?.[q.id])}</td>
                  <td>{key}</td>
                  <td style={{ color: got !== undefined && got >= q.points - 1e-9 ? 'var(--ds-emerald-700)' : got ? '#b45309' : 'var(--ds-danger)', fontWeight: 700 }}>
                    {got === undefined ? '—' : fmtScore(got)}/{fmtScore(q.points)}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
