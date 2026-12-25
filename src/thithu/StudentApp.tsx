/**
 * Giao diện HỌC SINH — không cần tài khoản: /thi (nhập mã) và /thi/<MÃ PHÒNG>.
 * Sảnh chờ → làm bài (đồng hồ đếm ngược theo giờ máy chủ, bảng câu đã/chưa làm, tự lưu) → nộp → điểm + đáp án ngay.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import './thithu.css'
import MathHtml from './MathHtml'
import type { RoomInfo, StartRes, SubmitRes } from './api'
import { fmtScore, resumeAttempt, roomInfo, saveAnswers, startAttempt, submitAttempt } from './api'
import { LETTERS, placeQuestions } from './layout'
import type { Answer, Question, TrueFalseOption } from './types'
import { PART_NAMES, PART_ORDER } from './types'
import { subjectOf } from './subjects'
import { isNetworkError, retryNet } from '../shell/net'

const storeKey = (code: string) => `thi:${code.toUpperCase()}`
type Saved = { attempt: string; token: string; answers?: Record<string, Answer>; flags?: string[]; tabs?: number }
const readSaved = (code: string): Saved | null => {
  try {
    return JSON.parse(localStorage.getItem(storeKey(code)) || 'null')
  } catch {
    return null
  }
}
const writeSaved = (code: string, s: Saved | null) => {
  try {
    if (s) localStorage.setItem(storeKey(code), JSON.stringify(s))
    else localStorage.removeItem(storeKey(code))
  } catch {
    /* trình duyệt chặn lưu trữ — vẫn làm bài bình thường, chỉ mất khả năng mở lại */
  }
}

export default function StudentApp() {
  const { code = '' } = useParams()
  return <div className="ts">{code ? <Room code={code.toUpperCase()} /> : <EnterCode />}</div>
}

/** Nhận mã phòng, link phòng thi hoặc link đề Tiếng Anh (học sinh hay dán cả link vào ô mã) */
function targetOf(raw: string): string | null {
  const s = raw.trim()
  const m = s.match(/\/(thi|de)\/([A-Za-z0-9-]+)/i)
  if (m) return m[1].toLowerCase() === 'de' ? `/de/${m[2].toLowerCase()}` : `/thi/${m[2].toUpperCase()}`
  const c = s.replace(/\s+/g, '')
  if (!/^[A-Za-z0-9-]{3,20}$/.test(c)) return null
  // mã phòng đa môn có 6 kí tự; đuôi link đề Tiếng Anh có 7 kí tự
  return c.length === 7 ? `/de/${c.toLowerCase()}` : `/thi/${c.toUpperCase()}`
}

function EnterCode() {
  const nav = useNavigate()
  const [c, setC] = useState('')
  const [bad, setBad] = useState(false)
  return (
    <div className="tt">
      <div className="center card hero">
        <h1>Vào phòng thi</h1>
        <p className="muted">Nhập mã phòng thi thầy/cô gửi, hoặc dán cả đường link.</p>
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            const to = targetOf(c)
            if (to) nav(to)
            else setBad(true)
          }}
        >
          <input type="text" value={c} onChange={(e) => {
              setC(/[/:.]/.test(e.target.value) ? e.target.value : e.target.value.toUpperCase())
              setBad(false)
            }} maxLength={200} aria-label="Mã phòng thi" autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="VD: K7M2QX" style={{ fontSize: c.length > 12 ? 15 : 24, textAlign: 'center', letterSpacing: c.length > 12 ? 0 : '0.2em', fontWeight: 700 }} autoFocus />
          {bad && <div className="err">Mã phòng chỉ gồm chữ cái và chữ số — xem lại mã thầy/cô gửi.</div>}
          <button className="b lg" disabled={!c.trim()}>
            Tiếp tục
          </button>
        </form>
      </div>
    </div>
  )
}

function Room({ code }: { code: string }) {
  const [info, setInfo] = useState<RoomInfo | null>(null)
  const [err, setErr] = useState('')
  const [session, setSession] = useState<StartRes | null>(null)
  const [result, setResult] = useState<SubmitRes | null>(null)
  const [answers, setAnswers] = useState<Record<string, Answer>>({})
  const [checking, setChecking] = useState(true)
  /** có bài làm dở trên máy nhưng chưa nối được máy chủ để mở lại */
  const [offline, setOffline] = useState(false)
  const [attemptNo, setAttemptNo] = useState(0)

  // Mở lại bài đang làm dở (tải lại trang, mất mạng, đóng nhầm tab)
  useEffect(() => {
    const s = readSaved(code)
    let alive = true
    const go = async () => {
      setChecking(true)
      setOffline(false)
      setErr('')
      if (s) {
        try {
          const r = await retryNet(() => resumeAttempt(s.attempt, s.token), 4)
          if (!alive) return
          if (r.submitted) {
            const res = await retryNet(() => submitAttempt(s.attempt, s.token, r.answers || {}, s.tabs || 0))
            if (!alive) return
            setSession(r)
            setAnswers(r.answers || {})
            setResult(res)
          } else {
            setSession(r)
            // ưu tiên bản lưu trên máy nếu mới hơn (chưa kịp gửi lên máy chủ)
            setAnswers({ ...(r.answers || {}), ...(s.answers || {}) })
          }
          setChecking(false)
          return
        } catch (e) {
          if (!alive) return
          // Lỗi mạng: GIỮ bài trên máy và cho thử lại. Chỉ xoá khi máy chủ xác nhận không còn bài này (giáo viên đã xoá).
          if (isNetworkError((e as Error).message)) {
            setOffline(true)
            setChecking(false)
            return
          }
          writeSaved(code, null)
        }
      }
      try {
        const i = await retryNet(() => roomInfo(code))
        if (alive) setInfo(i)
      } catch (e) {
        if (alive) setErr((e as Error).message)
      }
      if (alive) setChecking(false)
    }
    go()
    return () => {
      alive = false
    }
  }, [code, attemptNo])

  // có mạng trở lại thì tự mở lại bài
  useEffect(() => {
    if (!offline) return
    const again = () => setAttemptNo((x) => x + 1)
    window.addEventListener('online', again)
    return () => window.removeEventListener('online', again)
  }, [offline])

  if (checking)
    return (
      <div className="tt">
        <p className="muted center">Đang mở phòng thi…</p>
      </div>
    )
  if (offline)
    return (
      <div className="tt">
        <div className="center card stack" style={{ padding: 26, textAlign: 'center' }}>
          <h1>Chưa kết nối được máy chủ</h1>
          <p className="muted">Bài đang làm dở vẫn còn trên máy này. Kiểm tra Wi-Fi/4G rồi bấm nút dưới đây để làm tiếp — đừng xoá dữ liệu trình duyệt.</p>
          <button className="b lg" onClick={() => setAttemptNo((x) => x + 1)}>
            Mở lại bài làm
          </button>
        </div>
      </div>
    )
  if (result && session) return <Result code={code} session={session} result={result} answers={answers} />
  if (session)
    return (
      <Take
        code={code}
        session={session}
        initial={answers}
        onDone={(r, a) => {
          setAnswers(a)
          setResult(r)
        }}
      />
    )
  return <Lobby code={code} info={info} err={err} onStart={(s) => setSession(s)} onRetry={() => setAttemptNo((x) => x + 1)} />
}

function Lobby({ code, info, err, onStart, onRetry }: { code: string; info: RoomInfo | null; err: string; onStart: (s: StartRes) => void; onRetry: () => void }) {
  const nav = useNavigate()
  const [name, setName] = useState('')
  const [cls, setCls] = useState('')
  const [busy, setBusy] = useState(false)
  const [e2, setE2] = useState('')
  const subj = info ? subjectOf(info.subject) : null
  async function start() {
    setBusy(true)
    setE2('')
    try {
      const s = await startAttempt(code, name, cls)
      writeSaved(code, { attempt: s.attempt, token: s.token })
      onStart(s)
    } catch (e) {
      setE2((e as Error).message)
      setBusy(false)
    }
  }
  return (
    <div className="tt">
      <div className="center card stack" style={{ padding: 26 }}>
        <div className="muted" style={{ textAlign: 'center' }}>
          Phòng thi <span className="code">{code}</span>
        </div>
        {err ? (
          <>
            <div className="err">{err}</div>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="b s" onClick={() => nav('/thi')}>
                Nhập mã khác
              </button>
              <button className="b" onClick={onRetry}>
                Thử lại
              </button>
            </div>
          </>
        ) : info ? (
          <>
            <h1 style={{ textAlign: 'center' }}>{info.title}</h1>
            <p className="muted" style={{ textAlign: 'center', marginTop: -4 }}>
              {subj?.name} · Lớp {info.grade} · {info.duration_min} phút
              <br />
              {Object.entries(info.counts || {})
                .sort((a, b) => PART_ORDER.indexOf(a[0] as Question['part']) - PART_ORDER.indexOf(b[0] as Question['part']))
                .map(([p, n]) => `${PART_NAMES[p as keyof typeof PART_NAMES] || p}: ${n} câu`)
                .join(' · ')}
            </p>
            {!info.open ? (
              <div className="warn">
                Phòng thi chưa mở hoặc đã đóng.
                {info.open_at && new Date(info.open_at) > new Date() && ` Mở lúc ${new Date(info.open_at).toLocaleString('vi-VN')}.`}
                {info.close_at && new Date(info.close_at) < new Date() && ` Đã đóng lúc ${new Date(info.close_at).toLocaleString('vi-VN')}.`}
                <div style={{ marginTop: 10 }}>
                  <button className="b s sm" onClick={onRetry}>
                    Kiểm tra lại
                  </button>
                </div>
              </div>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault()
                  start()
                }}
              >
                <label className="f">
                  Họ và tên
                  <input type="text" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required autoFocus placeholder="Nguyễn Văn A" />
                </label>
                <label className="f">
                  Lớp
                  <input type="text" value={cls} onChange={(e) => setCls(e.target.value.toUpperCase())} maxLength={20} placeholder="12A1" />
                </label>
                <ul className="muted" style={{ margin: '4px 0', paddingLeft: 18, lineHeight: 1.6 }}>
                  <li>Đồng hồ bắt đầu chạy ngay khi bấm "Bắt đầu", hết giờ bài tự nộp.</li>
                  <li>Bài được lưu liên tục; lỡ tải lại trang vẫn làm tiếp được trên máy này.</li>
                  <li>Mỗi lần rời khỏi trang thi (chuyển tab, mở ứng dụng khác) đều được ghi lại.</li>
                </ul>
                {e2 && <div className="err">{e2}</div>}
                <button className="b lg" disabled={busy || name.trim().length < 2}>
                  {busy ? 'Đang vào…' : 'Bắt đầu làm bài'}
                </button>
              </form>
            )}
          </>
        ) : null}
      </div>
    </div>
  )
}

function isAnswered(q: Question, a: Answer | undefined): 0 | 1 | 2 {
  if (a === undefined || a === null) return 0
  if (q.part === 'true_false') {
    const n = Object.keys(a as Record<string, boolean>).length
    return n === 0 ? 0 : n >= q.options.length ? 2 : 1
  }
  return String(a).trim() ? 2 : 0
}

function Take({ code, session, initial, onDone }: { code: string; session: StartRes; initial: Record<string, Answer>; onDone: (r: SubmitRes, a: Record<string, Answer>) => void }) {
  const paper = session.paper
  const placed = useMemo(() => placeQuestions(paper.questions, session.attempt, paper.shuffle_questions, paper.shuffle_options), [paper, session.attempt])
  const passages = useMemo(() => Object.fromEntries(paper.passages.map((p) => [p.id, p])), [paper])
  const [answers, setAnswers] = useState<Record<string, Answer>>(initial)
  const saved0 = readSaved(code)
  const [flags, setFlags] = useState<string[]>(saved0?.flags || [])
  const [tabs, setTabs] = useState(saved0?.tabs || 0)
  const [left, setLeft] = useState(0)
  const [sync, setSync] = useState<'ok' | 'saving' | 'off'>('ok')
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState('')
  const [tabWarn, setTabWarn] = useState(false)
  const [navOpen, setNavOpen] = useState(false) // điện thoại: bảng câu hỏi thu gọn
  const skew = useRef(+new Date(session.now) - Date.now())
  const deadline = +new Date(session.deadline)
  const ansRef = useRef(answers)
  ansRef.current = answers
  const tabsRef = useRef(tabs)
  tabsRef.current = tabs
  const doneRef = useRef(false)

  // lưu trên máy ngay, gửi máy chủ sau 1,2 giây không thao tác
  useEffect(() => {
    writeSaved(code, { attempt: session.attempt, token: session.token, answers, flags, tabs })
  }, [answers, flags, tabs, code, session])
  useEffect(() => {
    if (doneRef.current) return
    setSync('saving')
    const t = setTimeout(() => {
      saveAnswers(session.attempt, session.token, ansRef.current, tabsRef.current)
        .then((ok) => setSync(ok ? 'ok' : 'off'))
        .catch(() => setSync('off'))
    }, 1200)
    return () => clearTimeout(t)
  }, [answers, tabs, session])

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
        await new Promise((r) => setTimeout(r, 1500 * (i + 1)))
      }
    }
    doneRef.current = false
    setSubmitting(false)
    setErr('Không gửi được bài — kiểm tra mạng rồi bấm Nộp bài lần nữa. Bài làm vẫn được giữ trên máy này.')
  }, [session, onDone])

  // đồng hồ đếm ngược theo giờ máy chủ
  useEffect(() => {
    const tick = () => {
      const ms = deadline - (Date.now() + skew.current)
      setLeft(Math.max(0, ms))
      if (ms <= 0) submit()
    }
    tick()
    const t = setInterval(tick, 500)
    return () => clearInterval(t)
  }, [deadline, submit])

  // ghi nhận rời trang
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && !doneRef.current) {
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
  }, [])

  const setA = (qid: string, v: Answer | undefined) =>
    setAnswers((a) => {
      const n = { ...a }
      if (v === undefined || v === '') delete n[qid]
      else n[qid] = v
      return n
    })

  const states = placed.map((p) => isAnswered(p.q, answers[p.q.id]))
  const nDone = states.filter((s) => s === 2).length
  const nNone = states.filter((s) => s === 0).length
  const low = left < 5 * 60 * 1000
  const hh = Math.floor(left / 3600000)
  const mm = Math.floor((left % 3600000) / 60000)
  const ss = Math.floor((left % 60000) / 1000)
  const clock = `${hh ? `${hh}:` : ''}${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')}`
  const partsShown: string[] = []

  return (
    <>
      <div className="ts-top">
        <div className="in">
          <div className="ttl">
            <b>{paper.title}</b>
            <small>
              {subjectOf(paper.subject).name} · đã làm {nDone}/{placed.length} câu ·{' '}
              {sync === 'ok' ? 'đã lưu' : sync === 'saving' ? 'đang lưu…' : <span style={{ color: 'var(--ds-danger)' }}>mất kết nối — vẫn lưu trên máy</span>}
            </small>
          </div>
          <span className={`ts-clock ${low ? 'low' : ''}`} aria-live="off" title="Thời gian còn lại">
            {clock}
          </span>
          <button className="b" onClick={() => setConfirmOpen(true)} disabled={submitting}>
            {submitting ? 'Đang nộp…' : 'Nộp bài'}
          </button>
        </div>
        <div className="ts-bar">
          <i style={{ width: `${(nDone / Math.max(1, placed.length)) * 100}%` }} />
        </div>
      </div>

      <div className="tt">
        {err && <div className="err">{err}</div>}
        {tabWarn && (
          <div className="warn row">
            <span className="grow">Bạn vừa rời khỏi trang thi (lần {tabs}). Thầy/cô sẽ thấy số lần này.</span>
            <button className="b s sm" onClick={() => setTabWarn(false)}>
              Đã hiểu
            </button>
          </div>
        )}
        <div className="ts-body">
          <main>
            {placed.map((p, i) => {
              const head = !partsShown.includes(p.partNo)
              if (head) partsShown.push(p.partNo)
              const q = p.q
              const a = answers[q.id]
              return (
                <div key={q.id}>
                  {head && (
                    <div className="part-h">
                      <h2>
                        PHẦN {p.partNo}. {PART_NAMES[q.part]}
                      </h2>
                    </div>
                  )}
                  {p.passageBefore && passages[p.passageBefore] && (
                    <div className="card passage">
                      <b>{passages[p.passageBefore].title}</b>
                      <MathHtml html={passages[p.passageBefore].html} block />
                    </div>
                  )}
                  <div className="card sq" id={`c${i}`}>
                    <div className="row" style={{ alignItems: 'flex-start' }}>
                      <div className="content grow">
                        <span className="qn">Câu {p.no}.</span>
                        <MathHtml html={q.content_html} />
                      </div>
                      <button
                        className="b g sm"
                        title="Đánh dấu để xem lại"
                        style={{ color: flags.includes(q.id) ? 'var(--ds-amber)' : 'var(--ds-ink-3)' }}
                        onClick={() => setFlags((f) => (f.includes(q.id) ? f.filter((x) => x !== q.id) : [...f, q.id]))}
                      >
                        {flags.includes(q.id) ? '★ Xem lại' : '☆'}
                      </button>
                    </div>

                    {q.part === 'mcq' && (
                      <div className={`ch ${p.optKeys.every((k) => (q.options.find((o) => o.key === k)?.html || '').replace(/<[^>]+>/g, '').length < 40) ? 'c4' : ''}`}>
                        {p.optKeys.map((k, j) => {
                          const o = q.options.find((x) => x.key === k)!
                          return (
                            <button key={k} className={`o ${a === k ? 'on' : ''}`} onClick={() => setA(q.id, a === k ? undefined : k)}>
                              <span className="L">{LETTERS[j]}</span>
                              <MathHtml html={o.html} />
                            </button>
                          )
                        })}
                      </div>
                    )}

                    {q.part === 'true_false' && (
                      <div className="ch">
                        {(q.options as TrueFalseOption[]).map((o) => {
                          const v = (a as Record<string, boolean> | undefined)?.[o.key]
                          const set = (val: boolean) => {
                            const cur = { ...((a as Record<string, boolean>) || {}) }
                            if (cur[o.key] === val) delete cur[o.key]
                            else cur[o.key] = val
                            setA(q.id, Object.keys(cur).length ? cur : undefined)
                          }
                          return (
                            <div key={o.key} className="tfr">
                              <div>
                                <b>{o.key})</b> <MathHtml html={o.html} />
                              </div>
                              <span className="tfsw">
                                <button className={`t ${v === true ? 'on' : ''}`} onClick={() => set(true)}>
                                  Đúng
                                </button>
                                <button className={`f ${v === false ? 'on' : ''}`} onClick={() => set(false)}>
                                  Sai
                                </button>
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    )}

                    {q.part === 'short_answer' && (
                      <div className="row" style={{ marginTop: 12 }}>
                        <span className="muted">Đáp số:</span>
                        <input
                          type="text"
                          inputMode="text"
                          autoComplete="off"
                          aria-label={`Đáp số câu ${p.no}`}
                          value={(a as string) || ''}
                          onChange={(e) => setA(q.id, e.target.value.replace(/[−–]/g, '-').replace(/[^0-9,.\-/]/g, '').slice(0, 12))}
                          placeholder="VD: -1,25"
                          style={{ width: 160, fontSize: 17, fontWeight: 700, letterSpacing: '0.05em' }}
                        />
                        <span className="muted">Dùng dấu phẩy cho số thập phân.</span>
                      </div>
                    )}

                    {q.part === 'essay' && <textarea style={{ marginTop: 12 }} rows={8} value={(a as string) || ''} onChange={(e) => setA(q.id, e.target.value)} placeholder="Trình bày bài làm…" />}
                  </div>
                </div>
              )
            })}
            <div style={{ textAlign: 'center', margin: '24px 0' }}>
              <button className="b lg" onClick={() => setConfirmOpen(true)} disabled={submitting}>
                Nộp bài
              </button>
            </div>
          </main>

          <aside className={`nav card ${navOpen ? 'open' : ''}`}>
            <button type="button" className="navl" aria-expanded={navOpen} onClick={() => setNavOpen(!navOpen)}>
              Bảng câu hỏi <span className="navn">đã làm {nDone}/{placed.length}</span>
            </button>
            {[...new Set(placed.map((p) => p.partNo))].map((pn) => (
              <div key={pn}>
                <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>
                  Phần {pn}
                </div>
                <div className="navg">
                  {placed.map((p, i) =>
                    p.partNo !== pn ? null : (
                      <button
                        key={p.q.id}
                        className={`${states[i] === 2 ? 'done' : states[i] === 1 ? 'half' : ''} ${flags.includes(p.q.id) ? 'flag' : ''}`}
                        onClick={() => {
                          setNavOpen(false)
                          setTimeout(() => document.getElementById(`c${i}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30)
                        }}
                      >
                        {p.no}
                      </button>
                    ),
                  )}
                </div>
              </div>
            ))}
            <div className="muted" style={{ fontSize: 12, lineHeight: 1.7 }}>
              <span className="tag">■ đã làm</span> <span className="tag" style={{ background: 'var(--ds-emerald-100)' }}>■ làm dở</span> <span className="tag off">□ chưa làm</span>
              <br />
              Chưa làm: <b>{nNone}</b> câu · đánh dấu: <b>{flags.length}</b>
            </div>
          </aside>
        </div>

        {confirmOpen && (
          <div className="modal" onClick={() => setConfirmOpen(false)}>
            <div className="card stack" style={{ width: 'min(440px,100%)' }} onClick={(e) => e.stopPropagation()}>
              <h2>Nộp bài?</h2>
              {nNone + states.filter((s) => s === 1).length > 0 ? (
                <div className="warn">
                  Còn {nNone} câu chưa làm{states.filter((s) => s === 1).length ? ` và ${states.filter((s) => s === 1).length} câu Đúng/Sai chưa đủ 4 ý` : ''}.
                </div>
              ) : (
                <div className="ok">Đã làm đủ {placed.length} câu.</div>
              )}
              <p className="muted">Còn {clock}. Sau khi nộp sẽ không sửa được nữa.</p>
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="b s" onClick={() => setConfirmOpen(false)}>
                  Làm tiếp
                </button>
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

function Result({ code, session, result, answers }: { code: string; session: StartRes; result: SubmitRes; answers: Record<string, Answer> }) {
  const paper = session.paper
  const placed = useMemo(() => placeQuestions(paper.questions, session.attempt, paper.shuffle_questions, paper.shuffle_options), [paper, session.attempt])
  const key = useMemo(() => Object.fromEntries((result.key || []).map((q) => [q.id, q])), [result])
  const ans = result.answers || answers
  // điểm tối đa phần máy chấm (không gồm tự luận — giáo viên chấm sau)
  const essayPts = paper.questions.filter((q) => q.part === 'essay').reduce((s, q) => s + (+q.points || 0), 0)
  const max = Math.max(0, (result.max || 0) - essayPts)
  const on10 = max ? ((result.score || 0) * 10) / max : 0

  return (
    <>
      <div className="ts-top">
        <div className="in">
          <div className="ttl">
            <b>{paper.title}</b>
            <small>Đã nộp bài</small>
          </div>
        </div>
      </div>
      <div className="tt">
        <div className="center card hero" style={{ marginTop: 24 }}>
          {result.show === 'none' ? (
            <>
              <h1>Đã nộp bài ✓</h1>
              <p className="muted">Thầy/cô sẽ công bố kết quả sau.</p>
            </>
          ) : (
            <>
              <div className="muted">Điểm của em</div>
              <div className="big">{fmtScore(result.score)}</div>
              <div className="muted" style={{ marginTop: 6 }}>
                trên {fmtScore(max)} điểm{essayPts ? ' phần trắc nghiệm' : ''}
                {!essayPts && Math.abs(max - 10) > 1e-6 && max ? ` · quy về thang 10: ${fmtScore(on10)}` : ''}
              </div>
              {result.has_essay && <div className="warn">Phần tự luận thầy/cô sẽ chấm sau — điểm trên chưa gồm tự luận.</div>}
            </>
          )}
          <button
            className="b s"
            style={{ marginTop: 14 }}
            onClick={() => {
              writeSaved(code, null)
              window.location.href = '/thi'
            }}
          >
            Thoát
          </button>
        </div>

        {result.show === 'full' && result.key && (
          <div style={{ maxWidth: 860, margin: '0 auto' }}>
            <h2 style={{ marginTop: 24 }}>Đáp án chi tiết</h2>
            {placed.map((p) => {
              const q = key[p.q.id] || p.q
              const got = result.detail?.[q.id]
              const a = ans[q.id]
              const cls = q.part === 'essay' ? '' : got !== undefined && got >= q.points - 1e-9 ? 'rv-ok' : got ? 'rv-half' : 'rv-no'
              return (
                <div key={q.id} className={`card sq ${cls}`}>
                  <div className="row">
                    <span className="qn">
                      Câu {p.no} (Phần {p.partNo})
                    </span>
                    <span className="grow" />
                    {q.part !== 'essay' && (
                      <b className={got && got >= q.points - 1e-9 ? 'mark-ok' : 'mark-no'}>
                        {fmtScore(got ?? 0)}/{fmtScore(q.points)}đ
                      </b>
                    )}
                  </div>
                  <div className="content">
                    <MathHtml html={q.content_html} block />
                  </div>
                  {q.part === 'mcq' && (
                    <div className="ch">
                      {p.optKeys.map((k, j) => {
                        const o = q.options.find((x) => x.key === k)!
                        const right = k === q.correct_answer
                        const mine = a === k
                        return (
                          <div key={k} className={`o ${right ? 'on' : ''}`} style={{ display: 'flex', gap: 10, padding: '8px 12px', border: '1.5px solid', borderColor: right ? 'var(--ds-emerald-600)' : mine ? '#ef4444' : 'var(--ds-line)', borderRadius: 12, background: right ? 'var(--ds-mint-50)' : mine ? '#fef2f2' : '#fff' }}>
                            <b>{LETTERS[j]}.</b>
                            <MathHtml html={o.html} />
                            <span className="grow" />
                            {mine && <span className={right ? 'mark-ok' : 'mark-no'}>{right ? '✓ em chọn' : '✗ em chọn'}</span>}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {q.part === 'true_false' && (
                    <table className="tb" style={{ marginTop: 8 }}>
                      <tbody>
                        {(q.options as TrueFalseOption[]).map((o) => {
                          const mine = (a as Record<string, boolean> | undefined)?.[o.key]
                          const ok = mine === o.correct
                          return (
                            <tr key={o.key}>
                              <td style={{ width: '70%' }}>
                                <b>{o.key})</b> <MathHtml html={o.html} />
                              </td>
                              <td>Đáp án: <b>{o.correct ? 'Đúng' : 'Sai'}</b></td>
                              <td className={mine === undefined ? 'muted' : ok ? 'mark-ok' : 'mark-no'}>{mine === undefined ? 'bỏ trống' : `em: ${mine ? 'Đúng' : 'Sai'} ${ok ? '✓' : '✗'}`}</td>
                            </tr>
                          )
                        })}
                      </tbody>
                    </table>
                  )}
                  {q.part === 'short_answer' && (
                    <p>
                      Em trả lời: <b className={got ? 'mark-ok' : 'mark-no'}>{(a as string) || '(bỏ trống)'}</b> · Đáp án: <b>{(q.correct_answer || '').split(';')[0]}</b>
                    </p>
                  )}
                  {q.part === 'essay' && <div className="prev" style={{ whiteSpace: 'pre-wrap', marginTop: 8 }}>{(a as string) || '(bỏ trống)'}</div>}
                  {q.explanation_html && (
                    <div className="expl">
                      <b>Lời giải: </b>
                      <MathHtml html={q.explanation_html} block />
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </>
  )
}
