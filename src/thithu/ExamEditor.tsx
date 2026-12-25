/**
 * Soạn đề: cài đặt (môn, khối, thời gian, trộn câu/đáp án, chế độ xem kết quả, mã phòng, giờ mở/đóng),
 * nhập đề từ Word, sửa từng câu (LaTeX $...$, ảnh, bảng), đoạn đọc hiểu dùng chung.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import MathHtml from './MathHtml'
import { blankQuestion, examProblems, getExam, newRoomCode, roomLink, saveExam, uid } from './api'
import { useUnsaved } from '../shell/useUnsaved'
import { copyText } from '../shell/net'
import { SUBJECTS, subjectOf } from './subjects'
import type { Exam, MCQOption, Passage, Question, QuestionPart, TrueFalseOption } from './types'
import { PART_NAMES, PART_ORDER, ROMAN } from './types'

const toLocal = (iso: string | null) => {
  if (!iso) return ''
  const d = new Date(iso)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`
}
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)
const fmt = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',')

function fileToDataUrl(f: File): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader()
    r.onload = () => res(String(r.result))
    r.onerror = () => rej(r.error)
    r.readAsDataURL(f)
  })
}

/** Thu nhỏ ảnh dán vào (ảnh chụp màn hình, ảnh điện thoại) để đề không quá nặng */
const shrinkImage = async (f: File) => shrinkUrl(await fileToDataUrl(f))

async function shrinkUrl(url: string, maxW = 1100): Promise<string> {
  if (!/^data:image\/(png|jpe?g|webp)/.test(url)) return url
  const img = new Image()
  await new Promise((r, j) => {
    img.onload = r
    img.onerror = j
    img.src = url
  })
  if (img.width <= maxW && url.length < 400_000) return url
  const k = Math.min(1, maxW / img.width)
  const c = document.createElement('canvas')
  c.width = Math.round(img.width * k)
  c.height = Math.round(img.height * k)
  const g = c.getContext('2d')!
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.drawImage(img, 0, 0, c.width, c.height)
  return c.toDataURL(/png/.test(url) ? 'image/png' : 'image/jpeg', 0.85)
}

export default function ExamEditor() {
  const { id = '' } = useParams()
  const [exam, setExam] = useState<Exam | null>(null)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState('')
  const [msg, setMsg] = useState('')
  const [importing, setImporting] = useState(false)
  const [importMsg, setImportMsg] = useState('')
  const [askImport, setAskImport] = useState(false)
  const [openQ, setOpenQ] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const importMode = useRef<'replace' | 'append'>('replace')

  useEffect(() => {
    getExam(id)
      .then(setExam)
      .catch((e) => setErr(e.message))
  }, [id])

  const patch = useCallback((p: Partial<Exam>) => {
    setExam((e) => (e ? { ...e, ...p } : e))
    setDirty(true)
  }, [])
  const setQ = useCallback((qid: string, p: Partial<Question>) => {
    setExam((e) => (e ? { ...e, questions: e.questions.map((q) => (q.id === qid ? { ...q, ...p } : q)) } : e))
    setDirty(true)
  }, [])

  const latest = useRef<Exam | null>(null)
  latest.current = exam
  const save = useCallback(
    async (change?: Partial<Exam>, note = 'Đã lưu.') => {
      if (!exam) return
      const sent = { ...exam, ...change }
      if (!sent.title.trim()) sent.title = 'Đề thi thử'
      setSaving(true)
      setErr('')
      try {
        const saved = await saveExam(sent)
        // giáo viên gõ tiếp trong lúc đang lưu: giữ phần vừa gõ, vẫn coi là chưa lưu
        if (latest.current === exam) {
          setExam(saved)
          setDirty(false)
        } else setExam((e) => (e ? { ...e, ...change } : e))
        setMsg(note)
        setTimeout(() => setMsg(''), 4000)
      } catch (e) {
        setErr((e as Error).message)
      } finally {
        setSaving(false)
      }
    },
    [exam],
  )

  /** Mở/đóng phòng có hiệu lực NGAY (trước đây tick xong phải nhớ bấm Lưu, quên là học sinh không vào được) */
  function setOpen(v: boolean) {
    if (!exam) return
    if (v) {
      const { block, warn } = examProblems(exam)
      if (block.length) return setErr(`Chưa mở được phòng thi: ${block.join('; ')}.`)
      if (warn.length && !confirm(`Lưu ý trước khi mở phòng:\n• ${warn.join('\n• ')}\n\nVẫn mở phòng?`)) return
    }
    save({ is_open: v }, v ? 'Đã lưu đề và MỞ phòng — học sinh vào thi được ngay.' : 'Đã đóng phòng thi.')
  }

  useUnsaved(dirty)

  // Ctrl+S để lưu
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        save()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [save])

  const byPart = useMemo(() => {
    const m: Record<QuestionPart, Question[]> = { mcq: [], true_false: [], short_answer: [], essay: [] }
    for (const q of exam?.questions || []) m[q.part]?.push(q)
    return m
  }, [exam])

  if (!exam)
    return (
      <div className="tt">
        {err ? <div className="err">{err}</div> : <p className="muted">Đang tải đề…</p>}
        <Link to="/thi-thu" className="b s">
          ← Danh sách đề
        </Link>
      </div>
    )

  const preset = subjectOf(exam.subject)
  const total = exam.questions.reduce((a, q) => a + (+q.points || 0), 0)
  const nReview = exam.questions.filter((q) => q.review).length
  const usedParts = PART_ORDER.filter((p) => byPart[p].length)

  function addQ(part: QuestionPart) {
    const same = byPart[part]
    const pts = same.length ? same[same.length - 1].points : preset.parts[part]?.pts ?? (part === 'essay' ? 1 : 0.25)
    const q = blankQuestion(part, pts)
    // chèn ngay sau câu cuối cùng của phần đó để giữ thứ tự phần
    const qs = exam!.questions.slice()
    const lastIdx = qs.map((x) => x.part).lastIndexOf(part)
    if (lastIdx >= 0) qs.splice(lastIdx + 1, 0, q)
    else {
      const after = PART_ORDER.indexOf(part)
      const pos = qs.findIndex((x) => PART_ORDER.indexOf(x.part) > after)
      qs.splice(pos < 0 ? qs.length : pos, 0, q)
    }
    patch({ questions: qs })
    setOpenQ(q.id)
  }
  function delQ(qid: string) {
    patch({ questions: exam!.questions.filter((q) => q.id !== qid) })
  }
  function moveQ(qid: string, d: -1 | 1) {
    const qs = exam!.questions.slice()
    const i = qs.findIndex((q) => q.id === qid)
    const j = i + d
    if (j < 0 || j >= qs.length || qs[j].part !== qs[i].part) return
    ;[qs[i], qs[j]] = [qs[j], qs[i]]
    patch({ questions: qs })
  }
  function setPartPoints(part: QuestionPart, pts: number) {
    patch({ questions: exam!.questions.map((q) => (q.part === part ? { ...q, points: pts } : q)) })
  }

  async function onWord(f: File | undefined) {
    if (!f) return
    setImporting(true)
    setErr('')
    try {
      const { parseWordExam } = await import('./docxParser')
      const r = await parseWordExam(f, { onProgress: setImportMsg, shrink: (u) => shrinkUrl(u) })
      if (!r.questions.length) throw new Error('không nhận ra câu hỏi nào. Kiểm tra file có "PHẦN I/II/III" và "Câu 1." như mẫu đề Bộ.')
      const qs: Question[] = r.questions.map((d) => ({
        id: uid(),
        part: d.part,
        content_html: d.content_html,
        options: d.options as (MCQOption | TrueFalseOption)[],
        correct_answer: d.correct_answer,
        explanation_html: d.explanation_html,
        points: preset.parts[d.part]?.pts ?? d.points ?? 0.25,
        review: d.needsReview || undefined,
        review_note: d.reviewNote || undefined,
      }))
      const keepEssay = importMode.current === 'replace' ? exam!.questions.filter((q) => q.part === 'essay') : []
      patch({ questions: importMode.current === 'replace' ? [...qs, ...keepEssay] : [...exam!.questions, ...qs] })
      const nr = qs.filter((q) => q.review).length
      let m = `Đã nhập ${qs.length} câu từ "${f.name}".`
      if (nr) m += ` ${nr} câu cần rà lại (viền vàng, có ghi lí do).`
      if (r.mathTypeDetected && r.mathTypeConvertedCount) m += ` Đã chuyển ${r.mathTypeConvertedCount}/${r.mathTypeTotal} công thức MathType.`
      setMsg(m + ' Bấm "Lưu đề" để giữ lại.')
      const lost = r.mathTypeTotal - r.mathTypeConvertedCount
      if (lost > 0)
        setErr(
          r.mathTypeServerConfigured
            ? `Còn ${lost}/${r.mathTypeTotal} công thức MathType chưa chuyển được (chỗ thiếu ghi "[công thức chưa đọc được]"). Máy chủ công thức có thể đang khởi động — đợi khoảng 1 phút rồi nhập lại file và chọn "Thay thế".`
            : 'File có công thức MathType nhưng web chưa cấu hình máy chủ chuyển MathType (VITE_MATHTYPE_SERVER_URL).',
        )
    } catch (e) {
      setErr('Không đọc được file Word: ' + (e as Error).message)
    } finally {
      setImporting(false)
      setImportMsg('')
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  function addPassage() {
    const p: Passage = { id: uid(), title: `Đoạn ${exam!.passages.length + 1}`, html: '' }
    patch({ passages: [...exam!.passages, p] })
  }

  return (
    <div className="tt">
      <div className="row">
        <Link to="/thi-thu" className="b g">
          ← Danh sách đề
        </Link>
        <span className="grow" />
        <Link to={`/thi-thu/${exam.id}/ket-qua`} className="b s">
          Kết quả &amp; thống kê
        </Link>
      </div>
      <input
        type="text"
        value={exam.title}
        onChange={(e) => patch({ title: e.target.value })}
        style={{ fontSize: 22, fontWeight: 700, width: '100%', margin: '10px 0 4px', border: '1px solid transparent', background: 'transparent' }}
        aria-label="Tên đề"
      />
      {err && <div className="err">{err}</div>}
      {msg && <div className="ok">{msg}</div>}

      <div className="ed">
        <aside className="side">
          <div className="card stack">
            <div className="room">
              <small>Mã phòng thi</small>
              <div className="code">{exam.room_code}</div>
              <small style={{ wordBreak: 'break-all' }}>{exam.room_code ? roomLink(exam.room_code).replace(/^https?:\/\//, '') : ''}</small>
            </div>
            <div className="row">
              <button className="b s sm" onClick={() => exam.room_code && copyText(roomLink(exam.room_code)).then((ok) => setMsg(ok ? 'Đã chép link phòng thi.' : `Link phòng thi: ${roomLink(exam.room_code!)}`))}>
                Chép link
              </button>
              <button className="b g sm" onClick={() => confirm('Đổi mã phòng? Link cũ sẽ không vào được nữa.') && patch({ room_code: newRoomCode() })}>
                Đổi mã
              </button>
              {exam.room_code && (
                <a className="b g sm" href={`/thi/${exam.room_code}`} target="_blank" rel="noreferrer">
                  Xem như HS ↗
                </a>
              )}
            </div>
            <label className="ck" style={{ fontWeight: 700 }}>
              <input type="checkbox" checked={exam.is_open} disabled={saving || importing} onChange={(e) => setOpen(e.target.checked)} />
              Mở phòng cho học sinh vào thi
            </label>
            <span className={`tag ${exam.is_open ? '' : 'off'}`} style={{ alignSelf: 'flex-start' }}>
              {exam.is_open ? 'Phòng đang mở' : 'Phòng đang đóng — học sinh chưa vào được'}
            </span>
            <div className="stack">
              <label className="f">
                Mở lúc
                <input type="datetime-local" value={toLocal(exam.open_at)} onChange={(e) => patch({ open_at: fromLocal(e.target.value) })} />
              </label>
              <label className="f">
                Đóng lúc
                <input type="datetime-local" value={toLocal(exam.close_at)} onChange={(e) => patch({ close_at: fromLocal(e.target.value) })} />
              </label>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Để trống = không giới hạn. Học sinh vào sát giờ đóng sẽ bị rút ngắn thời gian làm bài.
            </p>
          </div>

          <div className="card stack">
            <div className="two">
              <label className="f">
                Môn
                <select value={exam.subject} onChange={(e) => patch({ subject: e.target.value })}>
                  {SUBJECTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="f">
                Khối
                <select value={exam.grade} onChange={(e) => patch({ grade: +e.target.value })}>
                  {[12, 11, 10, 9, 8, 7, 6].map((g) => (
                    <option key={g} value={g}>
                      Lớp {g}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="f">
              Thời gian làm bài (phút)
              <input type="number" min={5} max={300} value={exam.duration_min} onChange={(e) => patch({ duration_min: Math.max(5, Math.min(300, +e.target.value || 5)) })} />
            </label>
            <label className="ck">
              <input type="checkbox" checked={exam.shuffle_questions} onChange={(e) => patch({ shuffle_questions: e.target.checked })} />
              Trộn thứ tự câu (trong từng phần)
            </label>
            <label className="ck">
              <input type="checkbox" checked={exam.shuffle_options} onChange={(e) => patch({ shuffle_options: e.target.checked })} />
              Trộn phương án A, B, C, D
            </label>
            <label className="f">
              Sau khi nộp, học sinh xem
              <select value={exam.show_result} onChange={(e) => patch({ show_result: e.target.value as Exam['show_result'] })}>
                <option value="full">Điểm + đáp án + lời giải từng câu</option>
                <option value="score">Chỉ điểm</option>
                <option value="none">Không xem gì (chỉ báo đã nộp)</option>
              </select>
            </label>
            <label className="f">
              Chấm câu Đúng/Sai
              <select value={exam.scoring} onChange={(e) => patch({ scoring: e.target.value as Exam['scoring'] })}>
                <option value="ministry">Theo quy chế Bộ (1 ý 10%, 2 ý 25%, 3 ý 50%, 4 ý 100%)</option>
                <option value="equal">Chia đều theo số ý đúng</option>
              </select>
            </label>
          </div>

          <div className="card stack">
            <b>
              Tổng: {exam.questions.length} câu · {fmt(total)} điểm
            </b>
            {Math.abs(total - 10) > 1e-6 && <span className="muted">Thang 10 điểm: tổng hiện {fmt(total)} — chỉnh điểm từng phần nếu cần.</span>}
            {nReview > 0 && <span className="tag rv">{nReview} câu cần rà</span>}
            <input ref={fileRef} type="file" accept=".docx" hidden onChange={(e) => onWord(e.target.files?.[0])} />
            <button
              className="b s"
              disabled={importing}
              onClick={() => {
                if (exam.questions.some((q) => q.content_html.trim())) return setAskImport(true)
                importMode.current = 'replace'
                fileRef.current?.click()
              }}
            >
              {importing ? 'Đang đọc file Word…' : '⬆ Nhập đề từ Word (.docx)'}
            </button>
            {importMsg && <span className="muted">{importMsg}</span>}
            <a className="b g" href="/mau/De-mau-thi-thu.docx" download="De-mau-thi-thu.docx" style={{ textAlign: 'center' }}>
              ⬇ Tải file Word mẫu chuẩn (.docx)
            </a>
            <span className="muted">
              Web nhận: "PHẦN I/II/III/IV", "Câu 1." (gõ tay hoặc đánh số tự động), phương án A. B. C. D. / a) b) c) d); đáp án gạch chân, "Chọn B", "a) Đúng", "Đáp án/Trả lời/ĐS: …" hoặc bảng đáp án cuối đề; công thức $…$, MathType, Equation của Word; bảng số liệu và ảnh PNG/JPG.
            </span>
          </div>
        </aside>

        <main>
          {/* ĐOẠN ĐỌC HIỂU / TƯ LIỆU */}
          {(preset.passages || exam.passages.length > 0) && (
            <>
              <div className="part-h">
                <h2>Đoạn đọc hiểu / tư liệu dùng chung</h2>
                <span className="grow" />
                <button className="b s sm" onClick={addPassage}>
                  + Thêm đoạn
                </button>
              </div>
              {exam.passages.length === 0 && <p className="muted">Dùng cho bài đọc Tiếng Anh, văn bản đọc hiểu, tư liệu Lịch sử/Địa lí… rồi gắn vào các câu hỏi liên quan.</p>}
              {exam.passages.map((p, i) => (
                <div key={p.id} className="card q">
                  <div className="q-h">
                    <input type="text" value={p.title} onChange={(e) => patch({ passages: exam.passages.map((x) => (x.id === p.id ? { ...x, title: e.target.value } : x)) })} />
                    <span className="grow" />
                    <button
                      className="b g sm"
                      style={{ color: 'var(--ds-danger)' }}
                      onClick={() =>
                        patch({
                          passages: exam.passages.filter((x) => x.id !== p.id),
                          questions: exam.questions.map((q) => (q.passage === p.id ? { ...q, passage: null } : q)),
                        })
                      }
                    >
                      Xoá đoạn {i + 1}
                    </button>
                  </div>
                  <div className="q-edit">
                    <textarea rows={6} value={p.html} placeholder="Dán văn bản đọc hiểu…" onChange={(e) => patch({ passages: exam.passages.map((x) => (x.id === p.id ? { ...x, html: e.target.value } : x)) })} />
                    <MathHtml html={p.html} block className="prev" />
                  </div>
                </div>
              ))}
            </>
          )}

          {PART_ORDER.map((part) => {
            const qs = byPart[part]
            const enabled = qs.length > 0 || preset.parts[part]
            if (!enabled && part !== 'essay') return null
            const pIdx = usedParts.indexOf(part)
            return (
              <section key={part}>
                <div className="part-h">
                  <h2>
                    {pIdx >= 0 ? `PHẦN ${ROMAN[pIdx]}. ` : ''}
                    {PART_NAMES[part]}
                  </h2>
                  <span className="muted">{qs.length} câu</span>
                  {qs.length > 0 && (
                    <label className="row muted" style={{ gap: 6 }}>
                      điểm/câu
                      <input
                        type="number"
                        step={0.05}
                        min={0}
                        style={{ width: 80 }}
                        value={qs[0].points}
                        onChange={(e) => setPartPoints(part, Math.max(0, +e.target.value))}
                        title="Đặt cùng một mức điểm cho mọi câu của phần này"
                      />
                    </label>
                  )}
                  <span className="grow" />
                  <button className="b s sm" onClick={() => addQ(part)}>
                    + Thêm câu
                  </button>
                </div>
                {qs.map((q, qi) => {
                  const num = qi + 1
                  return (
                    <QuestionCard
                      key={q.id}
                      q={q}
                      num={num}
                      open={openQ === q.id}
                      passages={exam.passages}
                      onToggle={() => setOpenQ(openQ === q.id ? null : q.id)}
                      onChange={(p) => setQ(q.id, p)}
                      onDelete={() => delQ(q.id)}
                      onMove={(d) => moveQ(q.id, d)}
                    />
                  )
                })}
              </section>
            )
          })}

          <div className="savebar">
            <span className="muted">{dirty ? 'Có thay đổi chưa lưu' : 'Đã lưu mọi thay đổi'}</span>
            <button className="b" onClick={() => save()} disabled={saving || !dirty}>
              {saving ? 'Đang lưu…' : 'Lưu đề (Ctrl+S)'}
            </button>
          </div>
        </main>
      </div>

      {askImport && (
        <div className="modal" onClick={() => setAskImport(false)}>
          <div className="card stack" style={{ width: 'min(460px,100%)' }} role="dialog" aria-label="Nhập đề từ Word" onClick={(e) => e.stopPropagation()}>
            <h2>Đề đã có câu hỏi</h2>
            <p className="muted">Thầy/cô muốn dùng file Word thế nào? Đề trên máy chủ chỉ thay đổi sau khi bấm "Lưu đề".</p>
            {(['replace', 'append'] as const).map((m) => (
              <button
                key={m}
                className={`b ${m === 'append' ? 's' : ''}`}
                onClick={() => {
                  importMode.current = m
                  setAskImport(false)
                  fileRef.current?.click()
                }}
              >
                {m === 'replace' ? 'Thay thế các câu hiện có' : 'Thêm vào cuối đề'}
              </button>
            ))}
            <button className="b g" onClick={() => setAskImport(false)}>
              Huỷ
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function QuestionCard({
  q,
  num,
  open,
  passages,
  onToggle,
  onChange,
  onDelete,
  onMove,
}: {
  q: Question
  num: number
  open: boolean
  passages: Passage[]
  onToggle: () => void
  onChange: (p: Partial<Question>) => void
  onDelete: () => void
  onMove: (d: -1 | 1) => void
}) {
  const imgRef = useRef<HTMLInputElement>(null)
  const empty = !q.content_html.trim()
  const keyState =
    q.part === 'mcq'
      ? `Đáp án ${q.correct_answer || '?'}`
      : q.part === 'true_false'
        ? (q.options as TrueFalseOption[]).map((o) => `${o.key}${o.correct ? 'Đ' : 'S'}`).join(' ')
        : q.part === 'short_answer'
          ? `Đáp số: ${q.correct_answer || '?'}`
          : 'Giáo viên chấm'

  async function addImage(f: File | undefined) {
    if (!f) return
    const url = await shrinkImage(f)
    onChange({ content_html: `${q.content_html}${q.content_html ? '\n' : ''}<img src="${url}" style="max-width:100%">`, review: q.review })
    if (imgRef.current) imgRef.current.value = ''
  }
  const setOpt = (i: number, p: Partial<MCQOption & TrueFalseOption>) => onChange({ options: q.options.map((o, k) => (k === i ? { ...o, ...p } : o)) as Question['options'] })

  return (
    <div className={`card q ${q.review ? 'rv' : ''}`}>
      <div className="q-h">
        <b>Câu {num}</b>
        <span className="muted">{fmt(q.points)}đ</span>
        <span className={`tag ${empty ? 'off' : ''}`}>{empty ? 'Chưa có nội dung' : keyState}</span>
        {q.review && (
          <button className="tag rv" style={{ border: 0, cursor: 'pointer' }} title="Bấm khi đã rà xong" onClick={() => onChange({ review: undefined, review_note: undefined })}>
            Cần rà{q.review_note ? `: ${q.review_note}` : ''} · bấm khi xong
          </button>
        )}
        <span className="grow" />
        <button className="b g sm" onClick={() => onMove(-1)} title="Lên">
          ↑
        </button>
        <button className="b g sm" onClick={() => onMove(1)} title="Xuống">
          ↓
        </button>
        <button className="b g sm" onClick={onToggle}>
          {open ? 'Thu gọn' : 'Sửa'}
        </button>
        <button className="b g sm" style={{ color: 'var(--ds-danger)' }} onClick={() => confirm(`Xoá câu ${num}?`) && onDelete()}>
          Xoá
        </button>
      </div>

      {!open ? (
        <div style={{ cursor: 'pointer' }} onClick={onToggle}>
          {empty ? <span className="muted">Bấm để soạn câu hỏi…</span> : <MathHtml html={q.content_html} block />}
          {q.part === 'mcq' && !empty && (
            <div className="muted" style={{ marginTop: 6, fontSize: 14 }}>
              {(q.options as MCQOption[]).map((o) => (
                <span key={o.key} style={{ marginRight: 16, fontWeight: o.key === q.correct_answer ? 700 : 400, color: o.key === q.correct_answer ? 'var(--ds-emerald-700)' : undefined }}>
                  {o.key}. <MathHtml html={o.html} />
                </span>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="stack">
          <div className="q-edit">
            <div className="stack">
              <textarea rows={5} value={q.content_html} placeholder="Nội dung câu hỏi. Công thức viết $...$, ví dụ $\int_0^1 x^2\,dx$. Bảng: | x | 1 | 2 |. Dán ảnh: Ctrl+V"
                onPaste={(e) => {
                  const f = [...e.clipboardData.files].find((x) => x.type.startsWith('image/'))
                  if (!f || e.clipboardData.getData('text/plain').trim()) return
                  e.preventDefault()
                  addImage(f)
                }} onChange={(e) => onChange({ content_html: e.target.value })} />
              <div className="row">
                <input ref={imgRef} type="file" accept="image/*" hidden onChange={(e) => addImage(e.target.files?.[0])} />
                <button className="b s sm" onClick={() => imgRef.current?.click()}>
                  + Ảnh / hình vẽ
                </button>
                {passages.length > 0 && (
                  <select value={q.passage || ''} onChange={(e) => onChange({ passage: e.target.value || null })}>
                    <option value="">— Không gắn đoạn đọc —</option>
                    {passages.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.title}
                      </option>
                    ))}
                  </select>
                )}
                <label className="row muted" style={{ gap: 6 }}>
                  Điểm
                  <input type="number" step={0.05} min={0} style={{ width: 80 }} value={q.points} onChange={(e) => onChange({ points: Math.max(0, +e.target.value) })} />
                </label>
              </div>
            </div>
            <MathHtml html={q.content_html} block className="prev" />
          </div>

          {q.part === 'mcq' && (
            <div className="opts">
              <span className="muted">Bấm chữ cái để chọn đáp án đúng</span>
              {(q.options as MCQOption[]).map((o, i) => (
                <div key={o.key} className="opt">
                  <button className={`k ${q.correct_answer === o.key ? 'on' : ''}`} onClick={() => onChange({ correct_answer: o.key })}>
                    {o.key}
                  </button>
                  <input type="text" value={o.html} onChange={(e) => setOpt(i, { html: e.target.value })} placeholder={`Phương án ${o.key}`} />
                </div>
              ))}
            </div>
          )}
          {q.part === 'true_false' && (
            <div className="opts">
              {(q.options as TrueFalseOption[]).map((o, i) => (
                <div key={o.key} className="opt tf">
                  <span className="k">{o.key}</span>
                  <input type="text" value={o.html} onChange={(e) => setOpt(i, { html: e.target.value })} placeholder={`Ý ${o.key})`} />
                  <span className="tfsw">
                    <button className={`t ${o.correct ? 'on' : ''}`} onClick={() => setOpt(i, { correct: true })}>
                      Đúng
                    </button>
                    <button className={`f ${!o.correct ? 'on' : ''}`} onClick={() => setOpt(i, { correct: false })}>
                      Sai
                    </button>
                  </span>
                </div>
              ))}
            </div>
          )}
          {q.part === 'short_answer' && (
            <label className="f">
              Đáp án đúng (nhiều cách viết chấp nhận thì ngăn bằng dấu ; — ví dụ: 0,5;1/2). Máy chủ tự hiểu 0,5 = 0.5 = 1/2.
              <input type="text" value={q.correct_answer || ''} onChange={(e) => onChange({ correct_answer: e.target.value })} style={{ maxWidth: 260 }} />
            </label>
          )}
          {q.part === 'essay' && <p className="muted">Câu tự luận: học sinh gõ bài làm, giáo viên chấm ở trang Kết quả.</p>}

          <label className="f">
            Lời giải / hướng dẫn chấm (học sinh thấy sau khi nộp nếu chọn chế độ xem đầy đủ)
            <textarea rows={3} value={q.explanation_html || ''} onChange={(e) => onChange({ explanation_html: e.target.value })} />
          </label>
          {q.explanation_html ? <MathHtml html={q.explanation_html} block className="prev" /> : null}
        </div>
      )}
    </div>
  )
}
