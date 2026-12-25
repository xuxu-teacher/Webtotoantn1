import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import '../thithu/thithu.css'
import './thithu-anh.css'
import { createExamFromParsed, deleteExam, duplicateExam, examLink, fmt, listExams } from './api'
import { parseEnglishDocx } from './parseDocx'
import type { EngExam } from './types'
import { copyText } from '../shell/net'

const SAMPLE = '/mau/De_mau_Tieng_Anh_chuan.docx'

export default function EngList() {
  const nav = useNavigate()
  const [exams, setExams] = useState<EngExam[] | null>(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [over, setOver] = useState(false)
  const [copied, setCopied] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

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

  async function upload(file: File | undefined) {
    if (!file) return
    setErr('')
    setBusy(true)
    try {
      const parsed = await parseEnglishDocx(file)
      const exam = await createExamFromParsed(parsed, file.name)
      try {
        sessionStorage.setItem(`eng-warn:${exam.id}`, JSON.stringify(parsed.warnings))
      } catch {
        /* bỏ qua */
      }
      nav(`/thi-anh/${exam.id}`)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function remove(e: EngExam) {
    if (!confirm(`Xoá đề “${e.title}” cùng toàn bộ bài làm của học sinh? Không khôi phục được.`)) return
    try {
      await deleteExam(e.id)
      setExams((x) => (x || []).filter((y) => y.id !== e.id))
    } catch (er) {
      setErr((er as Error).message)
    }
  }
  async function dup(e: EngExam) {
    try {
      const d = await duplicateExam(e)
      setExams((x) => [d, ...(x || [])])
    } catch (er) {
      setErr((er as Error).message)
    }
  }
  const copy = (slug: string) =>
    copyText(examLink(slug)).then(() => {
      setCopied(slug)
      setTimeout(() => setCopied(''), 1500)
    })

  return (
    <div className="tt ea">
      <h1>Thi thử Tiếng Anh trực tuyến</h1>
      <p className="muted">Đề chuẩn THPT: Phần A trắc nghiệm (phát âm, trọng âm, ngữ pháp – từ vựng, sắp xếp, đọc điền, đọc hiểu) + Phần B tự luận (chia dạng từ, viết lại câu). Máy chủ chấm ngay khi nộp.</p>

      <div className="card" style={{ marginTop: 14 }}>
        <div className="row">
          <h2 style={{ margin: 0 }}>Tải đề lên từ file Word</h2>
          <span className="grow" />
          <a className="b s" href={SAMPLE} download="De_mau_Tieng_Anh_chuan.docx">
            ⬇ Tải file đề mẫu chuẩn (.docx)
          </a>
        </div>
        <div
          className={`ea-drop ${over ? 'over' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault()
            setOver(false)
            upload(e.dataTransfer.files?.[0])
          }}
          onClick={() => fileRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => e.key === 'Enter' && fileRef.current?.click()}
        >
          {busy ? 'Đang đọc file Word và tạo đề…' : 'Kéo thả file .docx vào đây, hoặc bấm để chọn file'}
          <input ref={fileRef} type="file" accept=".docx" hidden onChange={(e) => upload(e.target.files?.[0])} />
        </div>
        <p className="muted" style={{ margin: '8px 0 0' }}>
          Giữ nguyên gạch chân, in đậm, in nghiêng trong Word. Sau khi tải lên, thầy/cô xem trước, sửa nhanh lỗi nhận diện, chỉnh đáp án, rồi xuất bản link làm bài.
        </p>
      </div>

      {err && <div className="err">{err}</div>}

      {exams === null ? (
        <p className="muted" style={{ marginTop: 18 }}>
          Đang tải…
        </p>
      ) : exams.length === 0 ? (
        <p className="muted" style={{ marginTop: 18 }}>
          Chưa có đề nào — tải file đề mẫu về soạn, hoặc kéo thả đề Word của thầy/cô vào khung trên.
        </p>
      ) : (
        <div className="grid">
          {exams.map((e) => {
            const total = e.questions.reduce((a, x) => a + (+x.points || 0), 0)
            const miss = e.questions.filter((q) => (q.part === 'A' ? !q.correct : !(q.answers && q.answers.length))).length
            return (
              <div key={e.id} className="card ex">
                <div className="row">
                  <span className="subj" style={{ color: '#dc2626' }}>
                    <i style={{ background: '#dc2626' }} />
                    Tiếng Anh {e.header?.code ? `· Mã đề ${e.header.code}` : ''}
                  </span>
                  <span className="grow" />
                  <span className={`tag ${e.is_open ? '' : 'off'}`}>{e.is_open ? 'Đang mở' : 'Đóng'}</span>
                </div>
                <h3>{e.title}</h3>
                <div className="muted">
                  {e.questions.length} câu · {fmt(total)} điểm · {e.duration_min} phút
                </div>
                {miss > 0 && <div className="warn" style={{ margin: '4px 0' }}>{miss} câu chưa có đáp án</div>}
                {e.slug && (
                  <div className="row">
                    <span className="muted">Link</span>
                    <span className="code" style={{ fontSize: 14 }}>/de/{e.slug}</span>
                    <button className="b g sm" onClick={() => copy(e.slug!)}>
                      {copied === e.slug ? 'Đã chép ✓' : 'Chép link'}
                    </button>
                  </div>
                )}
                <div className="row" style={{ marginTop: 4 }}>
                  <Link className="b sm" to={`/thi-anh/${e.id}`}>
                    Xem & sửa đề
                  </Link>
                  <Link className="b s sm" to={`/thi-anh/${e.id}/ket-qua`}>
                    Kết quả
                  </Link>
                  <span className="grow" />
                  <button className="b g sm" onClick={() => dup(e)}>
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
