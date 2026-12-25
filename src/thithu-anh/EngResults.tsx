/** Giáo viên: danh sách bài nộp, thống kê, mở bài chi tiết để phúc khảo / ghi đè điểm từng câu, xuất Excel. */
import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import * as XLSX from 'xlsx'
import '../thithu/thithu.css'
import './thithu-anh.css'
import { Html } from './ExamPaper'
import { codeOf, collectOverdue, deleteAttempt, fmt, getExam, listAttempts, overrideScore, regradeExam, reopenAttempt } from './api'
import type { EngAttempt, EngExam, EngQuestion } from './types'
import { KIND_NAMES } from './types'

const nReview = (a: EngAttempt) => Object.entries(a.detail || {}).filter(([qid, d]) => d.st === 'review' && !a.overrides?.[qid]).length
const dur = (a: EngAttempt) => (a.submitted_at ? Math.max(0, Math.round((+new Date(a.submitted_at) - +new Date(a.started_at)) / 60000)) : null)

export default function EngResults() {
  const { id = '' } = useParams()
  const [exam, setExam] = useState<EngExam | null>(null)
  const [rows, setRows] = useState<EngAttempt[] | null>(null)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [onlyReview, setOnlyReview] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = () =>
    Promise.all([getExam(id), listAttempts(id)])
      .then(([e, a]) => {
        setExam(e)
        setRows(a)
      })
      .catch((e) => setErr(e.message))
  useEffect(() => {
    load()
  }, [id])

  // đang có học sinh làm bài: tự làm mới mỗi 20 giây
  const live = !!exam?.is_open || !!rows?.some((a) => !a.submitted_at)
  useEffect(() => {
    if (!live) return
    const t = setInterval(() => document.visibilityState === 'visible' && listAttempts(id).then(setRows).catch(() => {}), 20000)
    return () => clearInterval(t)
  }, [live, id])

  const done = useMemo(() => (rows || []).filter((a) => a.submitted_at), [rows])
  const shown = useMemo(
    () =>
      done
        .filter((a) => !q || `${a.student_name} ${a.class_name} ${a.student_no}`.toLowerCase().includes(q.toLowerCase()))
        .filter((a) => !onlyReview || nReview(a) > 0)
        .sort((a, b) => (a.class_name || '').localeCompare(b.class_name || '') || a.student_name.localeCompare(b.student_name, 'vi')),
    [done, q, onlyReview],
  )
  if (!exam || !rows) return <div className="tt">{err ? <div className="err">{err}</div> : <p className="muted">Đang tải…</p>}</div>

  const scores = done.map((a) => a.score || 0)
  const avg = scores.length ? scores.reduce((x, y) => x + y, 0) / scores.length : 0
  const max = exam.questions.reduce((a, x) => a + (+x.points || 0), 0)
  const pending = done.reduce((n, a) => n + nReview(a), 0)

  function exportXlsx() {
    const data = shown.map((a, i) => ({
      STT: i + 1,
      'Họ và tên': a.student_name,
      Lớp: a.class_name,
      'Số báo danh': a.student_no,
      'Điểm Phần A': a.score_a ?? 0,
      'Điểm Phần B': a.score_b ?? 0,
      'Tổng điểm': a.score ?? 0,
      'Số câu chờ xem lại': nReview(a),
      'Số lần rời tab': a.tab_switches,
      'Thời gian làm (phút)': dur(a) ?? '',
      'Nộp lúc': a.submitted_at ? new Date(a.submitted_at).toLocaleString('vi-VN') : '',
    }))
    const ws = XLSX.utils.json_to_sheet(data)
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, ws, 'Kết quả')
    XLSX.writeFile(wb, `Ket-qua-${(exam!.header?.code || exam!.slug || 'de')}.xlsx`)
  }

  async function regrade() {
    if (!confirm('Chấm lại toàn bộ bài đã nộp theo đáp án hiện tại trong đề? (Điểm phúc khảo đã cho được giữ nguyên.)')) return
    try {
      const n = await regradeExam(id)
      setMsg(`Đã chấm lại ${n} bài.`)
      load()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  async function del(a: EngAttempt) {
    if (!confirm(`Xoá bài của ${a.student_name}?`)) return
    try {
      await deleteAttempt(a.id)
      setRows((r) => (r || []).filter((x) => x.id !== a.id))
      setOpen(null)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const isLate = (a: EngAttempt) => Date.now() > +new Date(a.deadline) + 120000
  const doing = rows.filter((a) => !a.submitted_at)
  const late = doing.filter(isLate).length
  const dup = new Map<string, number>()
  for (const a of rows) {
    const k = `${a.student_name}|${a.class_name}`.normalize('NFC').toLowerCase().replace(/\s+/g, ' ')
    dup.set(k, (dup.get(k) || 0) + 1)
  }
  const nDup = [...dup.values()].filter((n) => n > 1).length

  async function collect() {
    setBusy(true)
    setErr('')
    try {
      const n = await collectOverdue(id)
      setMsg(`Đã thu và chấm ${n} bài quá giờ.`)
      await load()
    } catch (e) {
      setErr((e as Error).message)
    }
    setBusy(false)
  }
  async function reopen(a: EngAttempt) {
    const v = prompt(`Cho ${a.student_name} làm tiếp trong bao nhiêu phút kể từ bây giờ?${a.submitted_at ? '\n(Bài đã nộp sẽ được mở lại, câu trả lời giữ nguyên.)' : ''}`, '10')
    if (v === null) return
    setErr('')
    try {
      await reopenAttempt(a.id, Math.round(+v))
      setMsg(`Đã mở lại bài của ${a.student_name}. Học sinh tải lại link đề trên máy cũ, hoặc nhập mã làm tiếp ${codeOf(a.token)} trên máy khác.`)
      setOpen(null)
      await load()
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  const cur = rows.find((a) => a.id === open)
  return (
    <div className="tt ea">
      <div className="row">
        <Link to="/thi-anh" className="b g sm">
          ← Danh sách đề
        </Link>
        <Link to={`/thi-anh/${exam.id}`} className="b g sm">
          Xem & sửa đề
        </Link>
      </div>
      <h1>{exam.title}</h1>
      <p className="muted">
        Mã đề {exam.header?.code || '—'} · {exam.questions.length} câu · {fmt(max)} điểm · link /de/{exam.slug}
      </p>
      {err && <div className="err">{err}</div>}
      {msg && <div className="ok">{msg}</div>}

      <div className="stats">
        <div className="stat"><b>{done.length}</b><span>bài đã nộp</span></div>
        <div className="stat"><b>{(rows || []).length - done.length}</b><span>đang làm</span></div>
        <div className="stat"><b>{fmt(avg)}</b><span>điểm trung bình</span></div>
        <div className="stat"><b>{scores.length ? fmt(Math.max(...scores)) : '—'}</b><span>cao nhất</span></div>
        <div className="stat"><b>{scores.length ? fmt(Math.min(...scores)) : '—'}</b><span>thấp nhất</span></div>
        <div className="stat"><b style={{ color: pending ? '#b45309' : undefined }}>{pending}</b><span>câu chờ xem lại</span></div>
      </div>

      {doing.length > 0 && (
        <div className="card scroll" style={{ marginTop: 12 }}>
          <div className="row">
            <h2 style={{ margin: 0 }}>Chưa nộp ({doing.length})</h2>
            <span className="grow" />
            {late > 0 && (
              <button className="b sm" onClick={collect} disabled={busy}>
                {busy ? 'Đang thu…' : `Thu ${late} bài quá giờ`}
              </button>
            )}
          </div>
          <p className="muted" style={{ margin: '6px 0' }}>
            Học sinh đổi máy hoặc mất bài đang làm: đọc cho em "mã làm tiếp" để mở lại đúng bài cũ. Không cần vào thi lại từ đầu.
          </p>
          <table className="tb">
            <thead>
              <tr>
                <th>Họ và tên</th>
                <th>Lớp</th>
                <th>Bắt đầu</th>
                <th>Đã trả lời</th>
                <th>Tình trạng</th>
                <th>Mã làm tiếp</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {doing.map((a) => (
                <tr key={a.id}>
                  <td><b>{a.student_name}</b></td>
                  <td>{a.class_name}</td>
                  <td>{new Date(a.started_at).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}</td>
                  <td>{Object.keys(a.answers || {}).length}/{exam.questions.length}</td>
                  <td>{isLate(a) ? <span className="tag rv">Quá giờ, chưa nộp</span> : <span className="tag">Còn {Math.max(0, Math.ceil((+new Date(a.deadline) - Date.now()) / 60000))} phút</span>}</td>
                  <td><span className="code">{codeOf(a.token)}</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button className="b s sm" onClick={() => reopen(a)}>Cộng giờ</button>{' '}
                    <button className="b g sm" style={{ color: 'var(--ds-danger)' }} onClick={() => del(a)}>Xoá</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {nDup > 0 && <div className="warn">Có {nDup} học sinh vào thi nhiều hơn một lượt — kiểm tra trước khi lấy điểm.</div>}

      <div className="row" style={{ margin: '12px 0' }}>
        <input type="text" placeholder="Tìm theo tên / lớp / SBD…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 280 }} />
        <label className="ck">
          <input type="checkbox" checked={onlyReview} onChange={(e) => setOnlyReview(e.target.checked)} /> Chỉ bài có câu cần xem lại
        </label>
        <span className="grow" />
        <button className="b s sm" onClick={load}>Tải lại</button>
        <button className="b s sm" onClick={regrade} title="Sau khi sửa đáp án trong đề">Chấm lại tất cả</button>
        <button className="b sm" onClick={exportXlsx} disabled={!shown.length}>⬇ Xuất Excel</button>
      </div>

      <div className="card scroll">
        <table className="tb">
          <thead>
            <tr>
              <th>#</th>
              <th>Họ và tên</th>
              <th>Lớp</th>
              <th>SBD</th>
              <th>Phần A</th>
              <th>Phần B</th>
              <th>Tổng</th>
              <th>Cần xem lại</th>
              <th>Rời tab</th>
              <th>Thời gian</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {shown.map((a, i) => (
              <tr key={a.id}>
                <td>{i + 1}</td>
                <td><b>{a.student_name}</b></td>
                <td>{a.class_name}</td>
                <td>{a.student_no}</td>
                <td>{fmt(a.score_a)}</td>
                <td>{fmt(a.score_b)}</td>
                <td><b>{fmt(a.score)}</b></td>
                <td>{nReview(a) > 0 ? <span className="tag rv">{nReview(a)} câu</span> : ''}</td>
                <td style={{ color: a.tab_switches > 2 ? 'var(--ds-danger)' : undefined }}>{a.tab_switches || ''}</td>
                <td>{dur(a) === null ? '' : `${dur(a)}′`}</td>
                <td>
                  <button className="b s sm" onClick={() => setOpen(a.id)}>
                    Chi tiết / chấm lại
                  </button>
                </td>
              </tr>
            ))}
            {!shown.length && (
              <tr>
                <td colSpan={11} className="muted" style={{ textAlign: 'center', padding: 24 }}>
                  Chưa có bài nộp nào.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {cur && (
        <Detail
          exam={exam}
          a={cur}
          onClose={() => setOpen(null)}
          onDelete={() => del(cur)}
          onReopen={() => reopen(cur)}
          onChange={(patch) => setRows((r) => (r || []).map((x) => (x.id === cur.id ? { ...x, ...patch } : x)))}
        />
      )}
    </div>
  )
}

function Detail({ exam, a, onClose, onDelete, onReopen, onChange }: { onReopen: () => void; exam: EngExam; a: EngAttempt; onClose: () => void; onDelete: () => void; onChange: (p: Partial<EngAttempt>) => void }) {
  const [showA, setShowA] = useState(false)
  const [err, setErr] = useState('')
  const list = exam.questions.filter((q) => showA || q.part === 'B' || a.detail?.[q.id]?.st === 'review')
  return (
    <div className="modal" onClick={onClose}>
      <div className="card ea-detail" onClick={(e) => e.stopPropagation()}>
        <div className="row">
          <h2 style={{ margin: 0 }}>
            {a.student_name} · {a.class_name} {a.student_no && `· SBD ${a.student_no}`}
          </h2>
          <span className="grow" />
          <button className="b s sm" onClick={onClose}>Đóng</button>
        </div>
        <div className="stats" style={{ marginTop: 10 }}>
          <div className="stat"><b>{fmt(a.score)}</b><span>tổng điểm / {fmt(a.max_score)}</span></div>
          <div className="stat"><b>{fmt(a.score_a)}</b><span>Phần A</span></div>
          <div className="stat"><b>{fmt(a.score_b)}</b><span>Phần B</span></div>
          <div className="stat"><b>{a.tab_switches}</b><span>lần rời tab</span></div>
        </div>
        {err && <div className="err">{err}</div>}
        <label className="ck" style={{ margin: '8px 0' }}>
          <input type="checkbox" checked={showA} onChange={(e) => setShowA(e.target.checked)} /> Hiện cả các câu Phần A (mặc định chỉ Phần B và câu chờ xem lại)
        </label>
        <div className="ea-dlist">
          {list.map((q) => (
            <Row key={q.id} q={q} a={a} setErr={setErr} onChange={onChange} />
          ))}
        </div>
        <div className="row" style={{ marginTop: 12 }}>
          <button className="b d sm" onClick={onDelete}>Xoá bài làm này</button>
          <button className="b s sm" onClick={onReopen}>Cho làm tiếp</button>
          <span className="grow" />
          <button className="b" onClick={onClose}>Xong</button>
        </div>
      </div>
    </div>
  )
}

function Row({ q, a, setErr, onChange }: { q: EngQuestion; a: EngAttempt; setErr: (s: string) => void; onChange: (p: Partial<EngAttempt>) => void }) {
  const ov = a.overrides?.[q.id]
  const det = a.detail?.[q.id]
  const auto = det?.s ?? 0
  const eff = ov ? ov.s : auto
  const [val, setVal] = useState(String(eff))
  const [note, setNote] = useState(ov?.note || '')
  const [busy, setBusy] = useState(false)
  const ans = a.answers?.[q.id]
  const st = det?.st

  async function apply(score: number | null) {
    setBusy(true)
    setErr('')
    try {
      const r = await overrideScore(a.id, q.id, score, note)
      onChange({ overrides: r.overrides, score_a: r.score_a, score_b: r.score_b, score: r.score, max_score: r.max })
      setVal(String(score ?? auto))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={`ea-drow ${st === 'review' && !ov ? 'rv' : ''}`}>
      <div className="row">
        <b>Question {q.no}</b>
        <span className="muted">{KIND_NAMES[q.kind]}</span>
        <span className="grow" />
        {ov ? <span className="tag">Đã phúc khảo</span> : st === 'review' ? <span className="tag rv">Cần xem lại</span> : st === 'ok' ? <span className="tag">Máy chấm: đúng</span> : st === 'blank' ? <span className="tag off">Bỏ trống</span> : <span className="tag off">Máy chấm: sai</span>}
        <b>{fmt(eff, 3)}</b>/{fmt(q.points, 3)}
      </div>
      {q.part === 'B' && (
        <div className="ea-dqa">
          <div className="ea-dstem">
            <Html html={q.stem_html} />
            {q.requirement_html && <> (<Html html={q.requirement_html} />)</>}
            {q.cue && <b> ({q.cue})</b>}
            {q.kind === 'rewrite' && (
              <div>
                → <Html html={q.lead_html} /> <b className="ea-mine">{ans || '(bỏ trống)'}</b>
                {q.tail}
              </div>
            )}
            {q.kind === 'wordform' && (
              <div>
                Bài làm: <b className="ea-mine">{ans || '(bỏ trống)'}</b>
              </div>
            )}
          </div>
          <div className="muted">Đáp án chấp nhận: <b>{(q.answers || []).join('  |  ')}</b></div>
        </div>
      )}
      {q.part === 'A' && (
        <div className="muted">
          Học sinh chọn <b>{ans || '—'}</b> · đáp án đúng <b>{q.correct}</b>
        </div>
      )}
      <div className="row ea-ovr">
        <button className="b s sm" disabled={busy} onClick={() => apply(q.points)}>Đúng</button>
        <button className="b s sm" disabled={busy} onClick={() => apply(Math.round((q.points / 2) * 1000) / 1000)}>½ điểm</button>
        <button className="b s sm" disabled={busy} onClick={() => apply(0)}>Sai</button>
        <input type="number" step="0.025" min="0" max={q.points} value={val} onChange={(e) => setVal(e.target.value)} style={{ width: 90 }} aria-label="Điểm cho câu" />
        <input type="text" className="grow" placeholder="Nhận xét (không bắt buộc)" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className="b sm" disabled={busy || val === '' || isNaN(+val)} onClick={() => apply(+val)}>
          Lưu điểm
        </button>
        {ov && (
          <button className="b g sm" disabled={busy} onClick={() => apply(null)} title="Về điểm máy chấm">
            Bỏ ghi đè
          </button>
        )}
      </div>
    </div>
  )
}
