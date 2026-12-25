import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createExam, deleteExam, duplicateExam, examProblems, getExam, listExams, roomLink, setExamOpen } from './api'
import type { ExamRow } from './api'
import { copyText } from '../shell/net'
import { SUBJECTS, subjectOf } from './subjects'
import { examLink, listExams as listEngExams } from '../thithu-anh/api'
import type { EngExam } from '../thithu-anh/types'
import { PART_NAMES, PART_ORDER } from './types'

const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase()

export default function ExamList() {
  const nav = useNavigate()
  const [exams, setExams] = useState<ExamRow[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [subject, setSubject] = useState('toan')
  const [grade, setGrade] = useState(12)
  const [title, setTitle] = useState('')
  const [fSubj, setFSubj] = useState('')
  const [fGrade, setFGrade] = useState(0)
  const [q, setQ] = useState('')
  const [copied, setCopied] = useState('')
  const [working, setWorking] = useState('') // id đề đang mở/đóng/nhân bản
  // Đề Tiếng Anh (phân hệ riêng /thi-anh) gộp chung vào danh sách đa môn
  const [engExams, setEngExams] = useState<EngExam[]>([])
  useEffect(() => {
    listEngExams().then(setEngExams).catch(() => setEngExams([]))
  }, [])

  const load = () =>
    listExams()
      .then(setExams)
      .catch((e) => {
        setErr(e.message)
        setExams([])
      })
  useEffect(() => {
    load()
  }, [])

  const shown = useMemo(
    () =>
      (exams || []).filter(
        (e) => (!fSubj || e.subject === fSubj) && (!fGrade || e.grade === fGrade) && (!q || fold(`${e.title} ${e.room_code}`).includes(fold(q))),
      ),
    [exams, fSubj, fGrade, q],
  )

  const preset = subjectOf(subject)
  const engShown = engExams.filter((e) => (!fSubj || fSubj === 'anh') && !fGrade && (!q || fold(`${e.title} ${e.slug || ''}`).includes(fold(q))))
  async function create() {
    // Môn Tiếng Anh dùng đề chuẩn THPT (Phần A + Phần B, tải file Word) ở phân hệ riêng
    if (subject === 'anh') {
      nav('/thi-anh')
      return
    }
    setBusy(true)
    setErr('')
    try {
      const e = await createExam(subject, grade, title.trim() || `Đề thi thử ${preset.name} ${grade}`)
      nav(`/thi-thu/${e.id}`)
    } catch (e) {
      setErr((e as Error).message)
      setBusy(false)
    }
  }

  async function remove(e: ExamRow) {
    if (!confirm(`Xoá đề "${e.title}" cùng toàn bộ bài làm của học sinh? Không thể hoàn tác.`)) return
    try {
      await deleteExam(e.id)
      setExams((x) => (x || []).filter((y) => y.id !== e.id))
    } catch (er) {
      setErr((er as Error).message)
    }
  }
  async function dup(e: ExamRow) {
    setWorking(e.id)
    setErr('')
    try {
      const d = await duplicateExam(await getExam(e.id))
      setExams((x) => [d, ...(x || [])])
    } catch (er) {
      setErr((er as Error).message)
    }
    setWorking('')
  }
  /** Mở / đóng phòng ngay tại danh sách; trước khi mở thì kiểm tra đề có làm được không */
  async function toggle(e: ExamRow) {
    setWorking(e.id)
    setErr('')
    try {
      if (!e.is_open) {
        const { block, warn } = examProblems(await getExam(e.id))
        if (block.length) throw new Error(`Chưa mở được phòng "${e.title}": ${block.join('; ')}.`)
        if (warn.length && !confirm(`Lưu ý trước khi mở phòng:\n• ${warn.join('\n• ')}\n\nVẫn mở phòng?`)) return setWorking('')
      }
      await setExamOpen(e.id, !e.is_open)
      setExams((x) => (x || []).map((y) => (y.id === e.id ? { ...y, is_open: !e.is_open } : y)))
    } catch (er) {
      setErr((er as Error).message)
    }
    setWorking('')
  }
  function copy(code: string) {
    copyText(roomLink(code)).then((ok) => {
      if (!ok) return setErr(`Trình duyệt không cho chép tự động — link phòng thi: ${roomLink(code)}`)
      setCopied(code)
      setTimeout(() => setCopied(''), 1500)
    })
  }

  return (
    <div className="tt">
      <h1>Thi thử trực tuyến đa môn</h1>
      <p className="muted">Soạn đề theo cấu trúc mới (Phần I nhiều lựa chọn · Phần II Đúng/Sai · Phần III trả lời ngắn · tự luận), cấp mã phòng cho học sinh, máy chủ chấm ngay khi nộp.</p>

      <div className="card" style={{ marginTop: 14 }}>
        <h2>Tạo đề mới</h2>
        <div className="newbox">
          <label className="f">
            Tên đề
            <input type="text" value={title} onChange={(e) => setTitle(e.target.value)} placeholder={`Đề thi thử ${preset.name} ${grade}`} />
          </label>
          <label className="f">
            Môn
            <select value={subject} onChange={(e) => setSubject(e.target.value)}>
              {SUBJECTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="f">
            Khối
            <select value={grade} onChange={(e) => setGrade(+e.target.value)}>
              {[10, 11, 12, 9, 8, 7, 6].map((g) => (
                <option key={g} value={g}>
                  Lớp {g}
                </option>
              ))}
            </select>
          </label>
          <button className="b" onClick={create} disabled={busy}>
            {busy ? 'Đang tạo…' : subject === 'anh' ? 'Soạn đề Tiếng Anh →' : '+ Tạo đề'}
          </button>
        </div>
        {subject === 'anh' ? (
          <p className="muted" style={{ margin: '10px 0 0' }}>
            Môn Tiếng Anh dùng đề chuẩn THPT 2 phần: Phần A trắc nghiệm (phát âm, trọng âm, ngữ pháp – từ vựng, sắp xếp, đọc điền, đọc hiểu) + Phần B tự luận (chia dạng từ, viết lại câu). Bấm “Soạn đề Tiếng Anh” để tải đề Word lên, xem trước và lấy link/QR.{' '}
            <a href="/mau/De_mau_Tieng_Anh_chuan.docx" download="De_mau_Tieng_Anh_chuan.docx">
              ⬇ Tải file Word mẫu Tiếng Anh (.docx)
            </a>
          </p>
        ) : (
        <p className="muted" style={{ margin: '10px 0 0' }}>
          Cấu trúc mặc định {preset.name}:{' '}
          {PART_ORDER.filter((p) => preset.parts[p])
            .map((p) => `${PART_NAMES[p]} ${preset.parts[p]!.n} câu × ${String(preset.parts[p]!.pts).replace('.', ',')}đ`)
            .join(' · ')}{' '}
          · {preset.duration} phút. Sửa được sau khi tạo, hoặc nhập thẳng từ file Word.{' '}
          <a href="/mau/De-mau-thi-thu.docx" download="De-mau-thi-thu.docx">
            ⬇ Tải file Word mẫu chuẩn (.docx)
          </a>
        </p>
        )}
      </div>

      {err && <div className="err">{err}</div>}

      <div className="row" style={{ marginTop: 18 }}>
        <input type="text" className="grow" placeholder="Tìm theo tên đề hoặc mã phòng…" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: 340 }} />
        <div className="chips">
          <button className={`chip ${!fSubj ? 'on' : ''}`} onClick={() => setFSubj('')}>
            Tất cả môn
          </button>
          {SUBJECTS.filter((s) => (exams || []).some((e) => e.subject === s.id) || (s.id === 'anh' && engExams.length > 0)).map((s) => (
            <button key={s.id} className={`chip ${fSubj === s.id ? 'on' : ''}`} onClick={() => setFSubj(fSubj === s.id ? '' : s.id)}>
              {s.short}
            </button>
          ))}
        </div>
        <select value={fGrade} onChange={(e) => setFGrade(+e.target.value)}>
          <option value={0}>Mọi khối</option>
          {[12, 11, 10, 9, 8, 7, 6].map((g) => (
            <option key={g} value={g}>
              Lớp {g}
            </option>
          ))}
        </select>
      </div>

      {exams === null ? (
        <p className="muted" style={{ marginTop: 18 }}>
          Đang tải…
        </p>
      ) : shown.length === 0 && engShown.length === 0 ? (
        <p className="muted" style={{ marginTop: 18 }}>
          {exams.length ? 'Không có đề khớp bộ lọc.' : 'Chưa có đề nào — tạo đề đầu tiên ở trên.'}
        </p>
      ) : (
        <div className="grid">
          {engShown.map((e) => {
            const total = e.questions.reduce((a, x) => a + (+x.points || 0), 0)
            return (
              <div key={`eng-${e.id}`} className="card ex">
                <div className="row">
                  <span className="subj" style={{ color: '#dc2626' }}>
                    <i style={{ background: '#dc2626' }} />
                    Tiếng Anh · đề chuẩn THPT
                  </span>
                  <span className="grow" />
                  <span className={`tag ${e.is_open ? '' : 'off'}`}>{e.is_open ? 'Đang mở' : 'Đóng'}</span>
                </div>
                <h3>{e.title}</h3>
                <div className="muted">
                  {e.questions.length} câu · {String(Math.round(total * 100) / 100).replace('.', ',')} điểm · {e.duration_min} phút
                </div>
                {e.slug && (
                  <div className="row">
                    <span className="muted">Link</span>
                    <span className="code" style={{ fontSize: 14 }}>/de/{e.slug}</span>
                    <button
                      className="b g sm"
                      onClick={() =>
                        copyText(examLink(e.slug!)).then(() => {
                          setCopied(e.slug!)
                          setTimeout(() => setCopied(''), 1500)
                        })
                      }
                    >
                      {copied === e.slug ? 'Đã chép ✓' : 'Chép link'}
                    </button>
                  </div>
                )}
                <div className="row" style={{ marginTop: 4 }}>
                  <Link className="b sm" to={`/thi-anh/${e.id}`}>
                    Soạn đề
                  </Link>
                  <Link className="b s sm" to={`/thi-anh/${e.id}/ket-qua`}>
                    Kết quả
                  </Link>
                </div>
              </div>
            )
          })}
          {shown.map((e) => {
            const s = subjectOf(e.subject)
            return (
              <div key={e.id} className="card ex">
                <div className="row">
                  <span className="subj" style={{ color: s.color }}>
                    <i style={{ background: s.color }} />
                    {s.name} · Lớp {e.grade}
                  </span>
                  <span className="grow" />
                  <span className={`tag ${e.is_open ? '' : 'off'}`}>{e.is_open ? 'Đang mở' : 'Đóng'}</span>
                </div>
                <h3>{e.title}</h3>
                <div className="muted">
                  {e.duration_min} phút · tạo ngày {new Date(e.created_at).toLocaleDateString('vi-VN')}
                </div>
                <div className="row">
                  <span className="muted">Mã phòng</span>
                  <span className="code">{e.room_code}</span>
                  {e.room_code && (
                    <button className="b g sm" onClick={() => copy(e.room_code!)}>
                      {copied === e.room_code ? 'Đã chép ✓' : 'Chép link'}
                    </button>
                  )}
                </div>
                <div className="row" style={{ marginTop: 4 }}>
                  <Link className="b sm" to={`/thi-thu/${e.id}`}>
                    Soạn đề
                  </Link>
                  <Link className="b s sm" to={`/thi-thu/${e.id}/ket-qua`}>
                    Kết quả
                  </Link>
                  <button className="b s sm" disabled={working === e.id} onClick={() => toggle(e)} title={e.is_open ? 'Học sinh sẽ không vào thi được nữa' : 'Cho học sinh vào thi'}>
                    {working === e.id ? 'Đang xử lí…' : e.is_open ? 'Đóng phòng' : 'Mở phòng'}
                  </button>
                  <span className="grow" />
                  <button className="b g sm" disabled={working === e.id} onClick={() => dup(e)} title="Nhân bản đề">
                    Nhân bản
                  </button>
                  <button className="b g sm" style={{ color: 'var(--ds-danger)' }} onClick={() => remove(e)}>
                    Xoá
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
