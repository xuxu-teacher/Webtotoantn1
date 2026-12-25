/**
 * Giao diện HỌC SINH — không cần tài khoản: /de/<slug>
 * Vào thi (họ tên, lớp, SBD) → làm bài (đồng hồ theo giờ máy chủ, bảng câu hỏi, tự lưu, đếm lần rời tab) → nộp → phiếu điểm.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import '../thithu/thithu.css'
import './thithu-anh.css'
import ExamPaperView, { buildLayout } from './ExamPaper'
import type { PaperQ } from './ExamPaper'
import type { RoomInfo, StartRes, SubmitRes } from './api'
import { fmt, resumeAttempt, resumeByCode, roomInfo, saveAnswers, startAttempt, submitAttempt } from './api'
import type { EngQuestion } from './types'
import { isNetworkError, retryNet } from '../shell/net'

const storeKey = (slug: string) => `eng:${slug.toLowerCase()}`
type Saved = { attempt: string; token: string; answers?: Record<string, string>; flags?: string[]; tabs?: number; name?: string; cls?: string; sbd?: string; client?: string }
const readSaved = (slug: string): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(storeKey(slug)) || 'null')
  } catch {
    return null
  }
}
const writeSaved = (slug: string, s: Saved | null) => {
  try {
    if (s) localStorage.setItem(storeKey(slug), JSON.stringify(s))
    else localStorage.removeItem(storeKey(slug))
  } catch {
    /* trình duyệt chặn lưu trữ — vẫn làm bài bình thường */
  }
}

export default function EngStudent() {
  const { slug = '' } = useParams()
  return <div className="ts ea">{slug ? <Room slug={slug.toLowerCase()} /> : <div className="tt">Thiếu link đề thi.</div>}</div>
}

const when = (s: string | null) => (s ? new Date(s).toLocaleString('vi-VN') : '')

function Room({ slug }: { slug: string }) {
  const [info, setInfo] = useState<RoomInfo | null>(null)
  const [session, setSession] = useState<StartRes | null>(null)
  const [initial, setInitial] = useState<Record<string, string>>({})
  const [result, setResult] = useState<{ r: SubmitRes; answers: Record<string, string>; session: StartRes } | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const saved0 = useMemo(() => readSaved(slug), [slug])
  const [name, setName] = useState(saved0?.name || '')
  const [cls, setCls] = useState(saved0?.cls || '')
  const [sbd, setSbd] = useState(saved0?.sbd || '')
  const [codeOpen, setCodeOpen] = useState(false)
  const [code, setCode] = useState('')
  const [resuming, setResuming] = useState(!!saved0?.attempt)
  const [offline, setOffline] = useState(false)
  const [tryNo, setTryNo] = useState(0)

  useEffect(() => {
    setErr('')
    retryNet(() => roomInfo(slug))
      .then(setInfo)
      .catch((e) => setErr(e.message))
  }, [slug, tryNo])

  // mở lại bài đang làm dở (tải lại trang / mất mạng)
  useEffect(() => {
    const s = readSaved(slug)
    if (!s?.attempt) {
      setResuming(false)
      return
    }
    setOffline(false)
    setResuming(true)
    retryNet(() => resumeAttempt(s.attempt, s.token), 4)
      .then(async (r) => {
        if (r.submitted) {
          const res = await retryNet(() => submitAttempt(s.attempt, s.token, r.answers || {}, r.tabs || 0))
          setResult({ r: res, answers: r.answers || {}, session: r })
        } else {
          setInitial({ ...(r.answers || {}), ...(s.answers || {}) })
          setSession(r)
        }
      })
      .catch((e) => {
        // lỗi mạng: giữ bài trên máy, cho thử lại; chỉ xoá khi máy chủ xác nhận không còn bài này
        if (isNetworkError((e as Error).message)) setOffline(true)
        else writeSaved(slug, null)
      })
      .finally(() => setResuming(false))
  }, [slug, tryNo])
  useEffect(() => {
    if (!offline) return
    const again = () => setTryNo((x) => x + 1)
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [offline])

  async function begin() {
    setErr('')
    setBusy(true)
    try {
      // ghi mã lần bấm này TRƯỚC khi gửi: mất phản hồi giữa chừng thì lần sau vẫn nhận đúng lượt đã tạo
      const old = readSaved(slug)
      const client = !old?.attempt && old?.client ? old.client : [...crypto.getRandomValues(new Uint32Array(4))].map((x) => x.toString(36)).join('')
      writeSaved(slug, { attempt: '', token: '', name: name.trim(), cls: cls.trim(), sbd: sbd.trim(), client })
      const r = await retryNet(() => startAttempt(slug, name.trim(), cls.trim(), sbd.trim(), client), 4)
      writeSaved(slug, { attempt: r.attempt, token: r.token, answers: {}, flags: [], tabs: 0, name: name.trim(), cls: cls.trim(), sbd: sbd.trim() })
      setInitial(r.answers || {})
      setSession(r)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function openByCode() {
    setErr('')
    setBusy(true)
    try {
      const r = await retryNet(() => resumeByCode(slug, code))
      writeSaved(slug, { attempt: r.attempt, token: r.token, answers: r.answers || {}, tabs: r.tabs || 0, name, cls, sbd })
      setInitial(r.answers || {})
      setSession(r)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (resuming) return <div className="tt"><p className="muted">Đang mở lại bài làm…</p></div>

  if (offline)
    return (
      <div className="tt">
        <div className="center card stack" style={{ padding: 26, textAlign: 'center' }}>
          <h1>Chưa kết nối được máy chủ</h1>
          <p className="muted">Bài đang làm dở vẫn còn trên máy này. Kiểm tra Wi-Fi/4G rồi bấm nút dưới đây để làm tiếp — đừng xoá dữ liệu trình duyệt.</p>
          <button className="b lg" onClick={() => setTryNo((x) => x + 1)}>Mở lại bài làm</button>
        </div>
      </div>
    )

  if (result)
    return (
      <Result
        r={result.r}
        answers={result.answers}
        session={result.session}
        onLeave={() => {
          writeSaved(slug, null)
          setResult(null)
          setSession(null)
        }}
      />
    )

  if (session)
    return (
      <Take
        slug={slug}
        session={session}
        initial={initial}
        onStale={() => {
          setSession(null)
          setTryNo((x) => x + 1)
        }}
        onDone={(r, a) => {
          writeSaved(slug, { attempt: session.attempt, token: session.token, answers: a, name, cls, sbd })
          setResult({ r, answers: a, session })
        }}
      />
    )

  const h = info?.header
  const ready = name.trim().length >= 2 && cls.trim().length >= 1
  return (
    <div className="tt">
      <div className="ea-lobby card">
        {!info ? (
          err ? (
            <>
              <div className="err">{err}</div>
              <div className="row" style={{ justifyContent: 'center' }}>
                <a className="b s" href="/thi">Nhập mã khác</a>
                <button className="b" onClick={() => setTryNo((x) => x + 1)}>Thử lại</button>
              </div>
            </>
          ) : <p className="muted">Đang tải thông tin đề thi…</p>
        ) : (
          <>
            <div className="ea-head">
              {h?.dept && <div>{h.dept}</div>}
              {h?.school && <b>{h.school}</b>}
            </div>
            <h1 style={{ textAlign: 'center' }}>{h?.exam_name || info.title}</h1>
            <div className="muted" style={{ textAlign: 'center' }}>
              {[h?.school_year && `Năm học ${h.school_year}`, h?.subject && `Môn: ${h.subject}`].filter(Boolean).join(' · ')}
            </div>
            <div className="ea-info">
              <div><span>Mã đề</span><b>{h?.code || '—'}</b></div>
              <div><span>Thời gian</span><b>{info.duration_min} phút</b></div>
              <div><span>Số câu</span><b>{info.count_a + info.count_b}</b></div>
              <div><span>Phần A / Phần B</span><b>{info.count_a} / {info.count_b}</b></div>
            </div>
            {info.tab_warning && <div className="warn">Bài thi có giám sát: hệ thống ghi nhận số lần bạn rời khỏi trang làm bài và báo cho giáo viên.</div>}
            {info.max_attempts > 0 && <p className="muted">Mỗi học sinh được làm tối đa {info.max_attempts} lần.</p>}
            {!info.open ? (
              <div className="warn">
                Đề thi hiện chưa mở hoặc đã đóng.
                {info.open_at && new Date(info.open_at) > new Date() ? ` Mở lúc ${when(info.open_at)}.` : ''}
                {info.close_at && new Date(info.close_at) < new Date() ? ` Đã đóng lúc ${when(info.close_at)}.` : ''}
              </div>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  if (ready) begin()
                }}
              >
                <label className="f">
                  Họ và tên *
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoComplete="name" required />
                </label>
                <div className="two">
                  <label className="f">
                    Lớp *
                    <input type="text" value={cls} onChange={(e) => setCls(e.target.value)} maxLength={20} placeholder="VD: 12A3" required />
                  </label>
                  <label className="f">
                    Số báo danh (nếu có)
                    <input type="text" value={sbd} onChange={(e) => setSbd(e.target.value)} maxLength={20} />
                  </label>
                </div>
                {err && <div className="err">{err}</div>}
                <button className="b lg" type="submit" disabled={!ready || busy}>
                  {busy ? 'Đang vào phòng…' : 'Bắt đầu làm bài'}
                </button>
                <p className="muted" style={{ textAlign: 'center' }}>Đồng hồ chạy ngay khi bấm “Bắt đầu”. Bài được tự lưu — nếu lỡ tải lại trang, mở lại link này để làm tiếp.</p>
                {!codeOpen ? (
                  <button className="b g" type="button" onClick={() => setCodeOpen(true)}>Đang làm dở trên máy khác? Nhập mã làm tiếp</button>
                ) : (
                  <div className="row">
                    <input
                      type="text"
                      className="grow"
                      value={code}
                      maxLength={8}
                      autoComplete="off"
                      placeholder="Mã làm tiếp (hỏi giáo viên)"
                      aria-label="Mã làm tiếp"
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault()
                          if (code.trim().length >= 6 && !busy) openByCode()
                        }
                      }}
                    />
                    <button className="b s" type="button" disabled={busy || code.trim().length < 6} onClick={openByCode}>Làm tiếp</button>
                  </div>
                )}
              </form>
            )}
          </>
        )}
      </div>
    </div>
  )
}

// ------------------------------------------------------------------------------------------
function Take({ slug, session, initial, onDone, onStale }: { onStale: () => void; slug: string; session: StartRes; initial: Record<string, string>; onDone: (r: SubmitRes, a: Record<string, string>) => void }) {
  const paper = session.paper
  const settings = paper.settings || {}
  const layout = useMemo(
    () => buildLayout<PaperQ>(paper.groups, paper.questions, session.attempt, !!settings.shuffle_questions, !!settings.shuffle_options),
    [paper, session.attempt, settings.shuffle_questions, settings.shuffle_options],
  )
  const flat = useMemo(() => layout.flatMap((g) => g.items.map((it) => ({ ...it, part: g.group.part }))), [layout])
  const saved0 = readSaved(slug)
  const [answers, setAnswers] = useState<Record<string, string>>(initial)
  const [flags, setFlags] = useState<string[]>(saved0?.flags || [])
  const [tabs, setTabs] = useState(Math.max(saved0?.tabs || 0, session.tabs || 0))
  const [left, setLeft] = useState(+new Date(session.deadline) - +new Date(session.now))
  const [sync, setSync] = useState<'ok' | 'saving' | 'off'>('ok')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState('')
  const [tabWarn, setTabWarn] = useState(false)
  const [lowWarn, setLowWarn] = useState(false)
  const [navOpen, setNavOpen] = useState(false)
  const skew = useRef(+new Date(session.now) - Date.now())
  const deadline = +new Date(session.deadline)
  const ansRef = useRef(answers)
  ansRef.current = answers
  const tabsRef = useRef(tabs)
  tabsRef.current = tabs
  const doneRef = useRef(false)
  const warned5 = useRef(false)

  // lưu trên máy ngay, gửi máy chủ sau 1,2 giây không thao tác
  useEffect(() => {
    const s = readSaved(slug)
    writeSaved(slug, { ...(s || {}), attempt: session.attempt, token: session.token, answers, flags, tabs })
  }, [answers, flags, tabs, slug, session])
  // gửi hỏng thì TỰ gửi lại (2s, 4s, 8s… tối đa 30s, lệch ngẫu nhiên để cả lớp không dồn cùng lúc) và gửi ngay khi có mạng / sắp rời trang
  const sentRef = useRef(JSON.stringify([session.answers || {}, session.tabs || 0])) // đúng phần máy chủ ĐANG có
  const sendingRef = useRef(false)
  const failRef = useRef(0)
  const timerRef = useRef(0)
  const staleRef = useRef(onStale)
  staleRef.current = onStale
  const push = useCallback(async () => {
    window.clearTimeout(timerRef.current)
    if (doneRef.current || sendingRef.current) return
    const now = JSON.stringify([ansRef.current, tabsRef.current])
    if (now === sentRef.current) return setSync('ok')
    sendingRef.current = true
    let next = -1
    try {
      const ok = await saveAnswers(session.attempt, session.token, ansRef.current, tabsRef.current)
      if (ok) {
        sentRef.current = now
        failRef.current = 0
        const more = JSON.stringify([ansRef.current, tabsRef.current]) !== now
        setSync(more ? 'saving' : 'ok')
        if (more) next = 600
      } else if (!doneRef.current && deadline - (Date.now() + skew.current) > 0) {
        // máy chủ không nhận dù còn giờ: bài đã nộp ở tab/máy khác → nạp lại trạng thái thật
        doneRef.current = true
        staleRef.current()
      }
    } catch {
      setSync('off')
      next = Math.min(30000, 2000 * 2 ** failRef.current++) * (0.7 + Math.random() * 0.6)
    }
    sendingRef.current = false
    if (next >= 0) timerRef.current = window.setTimeout(push, next)
  }, [session, deadline])
  useEffect(() => {
    if (JSON.stringify([answers, tabs]) === sentRef.current) return
    setSync((s) => (s === 'off' ? s : 'saving'))
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(push, 1000 + Math.random() * 600)
  }, [answers, tabs, push])
  useEffect(() => {
    const now = () => {
      failRef.current = 0
      push()
    }
    const hide = () => document.visibilityState === 'hidden' && now()
    window.addEventListener('online', now)
    window.addEventListener('pagehide', now)
    document.addEventListener('visibilitychange', hide)
    return () => {
      window.clearTimeout(timerRef.current)
      window.removeEventListener('online', now)
      window.removeEventListener('pagehide', now)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [push])

  const submit = useCallback(async () => {
    if (doneRef.current) return
    doneRef.current = true
    setSubmitting(true)
    setErr('')
    for (let i = 0; i < 4; i++) {
      try {
        const r = await submitAttempt(session.attempt, session.token, ansRef.current, tabsRef.current)
        onDone(r, ansRef.current)
        return
      } catch (e) {
        setErr(`Chưa gửi được bài (${(e as Error).message}). Đang thử lại…`)
        await new Promise((r) => setTimeout(r, 1200 * 2 ** i * (0.6 + Math.random() * 0.8)))
      }
    }
    doneRef.current = false
    setSubmitting(false)
    setErr('Không gửi được bài — kiểm tra mạng rồi bấm Nộp bài lần nữa. Bài làm vẫn được giữ trên máy này.')
  }, [session, onDone])

  // đồng hồ đếm ngược theo giờ máy chủ; cảnh báo còn 5 phút; hết giờ tự nộp
  useEffect(() => {
    const tick = () => {
      const ms = deadline - (Date.now() + skew.current)
      setLeft(Math.max(0, ms))
      if (ms <= 5 * 60 * 1000 && ms > 0 && !warned5.current) {
        warned5.current = true
        setLowWarn(true)
      }
      if (ms <= 0) submit()
    }
    tick()
    const t = setInterval(tick, 500)
    return () => clearInterval(t)
  }, [deadline, submit])

  // ghi nhận rời tab (chỉ khi giáo viên bật giám sát)
  useEffect(() => {
    const watch = !!settings.tab_warning
    const onVis = () => {
      if (watch && document.visibilityState === 'hidden' && !doneRef.current) {
        setTabs((x) => x + 1)
        setTabWarn(true)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    const onLeave = (e: BeforeUnloadEvent) => {
      if (!doneRef.current) {
        e.preventDefault()
        e.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onLeave)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('beforeunload', onLeave)
    }
  }, [settings.tab_warning])

  const setA = (qid: string, v: string) =>
    setAnswers((a) => {
      const n = { ...a }
      if (!v || !v.trim()) delete n[qid]
      else n[qid] = v
      return n
    })
  const toggleFlag = (qid: string) => setFlags((f) => (f.includes(qid) ? f.filter((x) => x !== qid) : [...f, qid]))

  const done = (id: string) => !!answers[id]?.trim()
  const nDone = flat.filter((p) => done(p.q.id)).length
  const nNone = flat.length - nDone
  const low = left < 5 * 60 * 1000
  const hh = Math.floor(left / 3600000)
  const mm = Math.floor((left % 3600000) / 60000)
  const ss = Math.floor((left % 60000) / 1000)
  const clock = `${hh ? `${hh}:` : ''}${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`

  return (
    <>
      <div className="ts-top">
        <div className="in">
          <div className="ttl">
            <b>{paper.header?.exam_name || paper.title}</b>
            <small>
              Mã đề {paper.header?.code || '—'} · đã làm {nDone}/{flat.length} câu ·{' '}
              {sync === 'ok' ? 'đã lưu' : sync === 'saving' ? 'đang lưu…' : <span style={{ color: 'var(--ds-danger)' }}>mất kết nối — vẫn lưu trên máy</span>}
            </small>
          </div>
          <span className={`ts-clock ${low ? 'low' : ''}`} title="Thời gian còn lại">
            {clock}
          </span>
          <button className="b" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            {submitting ? 'Đang nộp…' : 'Nộp bài'}
          </button>
        </div>
        <div className="ts-bar">
          <i style={{ width: `${(nDone / Math.max(1, flat.length)) * 100}%` }} />
        </div>
      </div>

      <div className="tt">
        {err && <div className="err">{err}</div>}
        {lowWarn && (
          <div className="warn row">
            <span className="grow"><b>Chỉ còn 5 phút!</b> Hãy rà soát lại các câu chưa làm — bài sẽ tự động nộp khi hết giờ.</span>
            <button className="b s sm" onClick={() => setLowWarn(false)}>Đã hiểu</button>
          </div>
        )}
        {tabWarn && (
          <div className="warn row">
            <span className="grow">Bạn vừa rời khỏi trang thi (lần {tabs}). Giáo viên sẽ thấy số lần này.</span>
            <button className="b s sm" onClick={() => setTabWarn(false)}>Đã hiểu</button>
          </div>
        )}
        <div className="ts-body">
          <main>
            <ExamPaperView layout={layout} mode="exam" answers={answers} onAnswer={setA} flags={flags} onFlag={toggleFlag} />
            <div style={{ textAlign: 'center', margin: '24px 0' }}>
              <button className="b lg" onClick={() => setConfirmOpen(true)} disabled={submitting}>
                Nộp bài
              </button>
            </div>
          </main>

          <aside className={`nav card ${navOpen ? 'open' : ''}`}>
            <button type="button" className="navl" aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>
              Bảng câu hỏi <span className="navn">đã làm {nDone}/{flat.length}</span>
            </button>
            {(['A', 'B'] as const).map((part) => {
              const list = flat.filter((p) => p.part === part)
              if (!list.length) return null
              return (
                <div key={part}>
                  <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Phần {part}</div>
                  <div className="navg">
                    {list.map((p) => (
                      <button
                        key={p.q.id}
                        className={`${done(p.q.id) ? 'done' : ''} ${flags.includes(p.q.id) ? 'flag' : ''}`}
                        onClick={() => {
                          setNavOpen(false)
                          setTimeout(() => document.getElementById(`q-${p.no}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 30)
                        }}
                      >
                        {p.no}
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>
              <span className="tag">■ đã làm</span> <span className="tag off">□ chưa làm</span> <span className="tag" style={{ background: '#ffedd5', color: '#9a3412' }}>⚑ xem lại</span>
              <br />
              Chưa làm: <b>{nNone}</b> câu · đánh dấu: <b>{flags.length}</b>
            </div>
          </aside>
        </div>

        {confirmOpen && (
          <div className="modal" onClick={() => setConfirmOpen(false)}>
            <div className="card stack" style={{ width: 'min(440px,100%)' }} onClick={(e) => e.stopPropagation()}>
              <h2>Nộp bài?</h2>
              {nNone > 0 ? <div className="warn">Còn {nNone} câu chưa làm{flags.length ? ` và ${flags.length} câu đang đánh dấu xem lại` : ''}.</div> : <div className="ok">Đã làm đủ {flat.length} câu.</div>}
              <p className="muted">Còn {clock}. Sau khi nộp sẽ không sửa được nữa.</p>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="b s" onClick={() => setConfirmOpen(false)}>Làm tiếp</button>
                <button
                  className="b"
                  onClick={() => {
                    setConfirmOpen(false)
                    submit()
                  }}
                >
                  Nộp bài
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  )
}

// ------------------------------------------------------------------------------------------
function Result({ r, answers, session, onLeave }: { r: SubmitRes; answers: Record<string, string>; session: StartRes; onLeave: () => void }) {
  const paper = session.paper
  const layout = useMemo(
    () => buildLayout<PaperQ>(paper.groups, paper.questions, session.attempt, !!paper.settings?.shuffle_questions, !!paper.settings?.shuffle_options),
    [paper, session.attempt],
  )
  const keyMap = useMemo(() => Object.fromEntries((r.key || []).map((k: EngQuestion) => [k.id, k])), [r.key])
  const spent = r.started_at && r.submitted_at ? Math.max(0, Math.round((+new Date(r.submitted_at) - +new Date(r.started_at)) / 1000)) : null
  const nRev = Object.values(r.detail || {}).filter((d) => d.st === 'review').length
  return (
    <div className="tt">
      <div className="center card hero ea-result" style={{ marginTop: 24 }}>
        <h1>Đã nộp bài</h1>
        {r.show === 'none' ? (
          <p className="muted">Bài làm của bạn đã được ghi nhận. Giáo viên sẽ công bố kết quả sau.</p>
        ) : (
          <>
            <div className="big">
              {fmt(r.score)} <small>/ {fmt(r.max)}</small>
            </div>
            <div className="ea-info">
              <div><span>Phần A (trắc nghiệm)</span><b>{fmt(r.score_a)}</b></div>
              <div><span>Phần B (tự luận)</span><b>{fmt(r.score_b)}</b></div>
              <div><span>Thời gian làm bài</span><b>{spent === null ? '—' : `${Math.floor(spent / 60)} phút ${spent % 60} giây`}</b></div>
            </div>
            {nRev > 0 && <div className="warn">Có {nRev} câu tự luận viết gần đúng đang chờ giáo viên xem lại — điểm có thể tăng sau khi giáo viên chấm.</div>}
            <p className="muted">Điểm Phần B do máy chấm theo đáp án giáo viên cài sẵn; giáo viên có thể điều chỉnh sau phúc khảo.</p>
          </>
        )}
        <button className="b s" onClick={onLeave}>Đóng</button>
      </div>
      {r.show === 'full' && r.key && (
        <div style={{ marginTop: 18 }}>
          <h2>Chi tiết từng câu</h2>
          <ExamPaperView
            layout={layout}
            mode="review"
            answers={answers}
            review={{ key: keyMap, detail: r.detail, overrides: r.overrides }}
          />
        </div>
      )}
    </div>
  )
}
