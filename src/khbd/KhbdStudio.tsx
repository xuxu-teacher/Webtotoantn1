/**
 * Phân hệ Soạn KHBD — 2 phần độc lập:
 *  1. Rà soát lỗi theo SGK & tích hợp NLS – ATM – AI (giữ nguyên giáo án Word gốc)
 *  2. Tích hợp giáo dục hòa nhập (cột điều chỉnh cho HSKT hoặc phụ lục cuối bài)
 */
import { useMemo, useRef, useState } from 'react'
import './khbd.css'
import {
  DISABILITY_LABELS,
  GROUP_NAMES,
  SGK,
  applyFixes,
  baseName,
  buildInclusive,
  buildIntegration,
  guessLesson,
  lessonLabel,
  loadDocx,
  reviewLesson,
  saveDocx,
} from './flows'
import type { IntegrateReport, LoadedDoc, ReviewError, SgkEntry } from './flows'
import { activityTables } from './docxModel'

type Tab = 'nls' | 'hoa-nhap'

function download(blob: Blob, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 15000)
}

function Drop({ onFile, file, hint }: { onFile: (f: File) => void; file: string; hint: string }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  return (
    <div
      className={`kh-drop ${over ? 'over' : ''} ${file ? 'has' : ''}`}
      onClick={() => ref.current?.click()}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const f = e.dataTransfer.files?.[0]
        if (f) onFile(f)
      }}
      role="button"
      tabIndex={0}
    >
      <input
        ref={ref}
        type="file"
        accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          if (f) onFile(f)
          e.target.value = ''
        }}
      />
      <span className="kh-drop-ic">📄</span>
      {file ? (
        <span>
          <b>{file}</b>
          <small>Bấm để chọn file khác</small>
        </span>
      ) : (
        <span>
          <b>Kéo thả hoặc bấm để chọn giáo án Word (.docx)</b>
          <small>{hint}</small>
        </span>
      )}
    </div>
  )
}

function LessonPicker({ grade, setGrade, lesson, setLesson }: { grade: string; setGrade: (g: string) => void; lesson: SgkEntry | null; setLesson: (e: SgkEntry | null) => void }) {
  const list = useMemo(() => SGK.filter((e) => String(e.grade) === grade), [grade])
  return (
    <div className="kh-row">
      <label className="kh-field small">
        <span>Khối lớp</span>
        <select
          value={grade}
          onChange={(e) => {
            setGrade(e.target.value)
            setLesson(null)
          }}
        >
          <option value="10">Lớp 10</option>
          <option value="11">Lớp 11</option>
          <option value="12">Lớp 12</option>
        </select>
      </label>
      <label className="kh-field grow">
        <span>Bài học trong SGK Kết nối tri thức (để đối chiếu)</span>
        <select value={lesson?.file || ''} onChange={(e) => setLesson(list.find((x) => x.file === e.target.value) || null)}>
          <option value="">— Chưa xác định (AI chỉ rà soát theo nội dung giáo án) —</option>
          {list.map((e) => (
            <option key={e.file} value={e.file}>
              {e.title} · tập {e.vol}, tr. {e.from}–{e.to}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}

export default function KhbdStudio() {
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get('phan') === '2' ? 'hoa-nhap' : 'nls'))
  // tài liệu chung
  const [doc1, setDoc1] = useState<LoadedDoc | null>(null)
  const [grade, setGrade] = useState('12')
  const [lesson, setLesson] = useState<SgkEntry | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  // phần 1
  const [errors, setErrors] = useState<ReviewError[] | null>(null)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [doIntegrate, setDoIntegrate] = useState(true)
  const [result1, setResult1] = useState<{ blob: Blob; name: string; fixes: number; report: IntegrateReport | null } | null>(null)
  // phần 2
  const [doc2, setDoc2] = useState<LoadedDoc | null>(null)
  const [types, setTypes] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [mode, setMode] = useState<'column' | 'end'>('column')
  const [result2, setResult2] = useState<{ blob: Blob; name: string; info: string } | null>(null)

  async function pickFile1(f: File) {
    setErr('')
    setErrors(null)
    setResult1(null)
    try {
      const d = await loadDocx(f, f.name)
      setDoc1(d)
      const g = guessLesson(d.doc)
      if (g) {
        setGrade(String(g.grade))
        setLesson(g)
      } else setLesson(null)
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  async function runReview() {
    if (!doc1) return
    setErr('')
    setBusy('Đang chuẩn bị…')
    try {
      const r = await reviewLesson(doc1, grade, lesson, setBusy)
      setErrors(r.errors)
      setPicked(new Set(r.errors.map((e, k) => (e.canApply ? k : -1)).filter((k) => k >= 0)))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  async function runExport1() {
    if (!doc1) return
    setErr('')
    setBusy('Đang sửa lỗi trong file…')
    try {
      const chosen = (errors || []).filter((_e, k) => picked.has(k))
      const fx = applyFixes(doc1, chosen)
      let xml = fx.xml
      let report: IntegrateReport | null = null
      if (doIntegrate) {
        const r = await buildIntegration(doc1, xml, grade, lesson, setBusy)
        xml = r.xml
        report = r.report
      }
      setBusy('Đang đóng gói file Word…')
      const blob = await saveDocx(doc1, xml)
      const name = `${baseName(doc1.name)}${doIntegrate ? ' (NLS-ATM-AI)' : ' (da sua loi)'}.docx`
      setResult1({ blob, name, fixes: fx.applied, report })
      download(blob, name)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  async function sendToPart2() {
    if (!result1) return
    setDoc2(await loadDocx(result1.blob, result1.name))
    setResult2(null)
    setTab('hoa-nhap')
  }

  async function pickFile2(f: File) {
    setErr('')
    setResult2(null)
    try {
      const d = await loadDocx(f, f.name)
      setDoc2(d)
      const g = guessLesson(d.doc)
      if (g) {
        setGrade(String(g.grade))
        setLesson(g)
      }
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  async function runExport2() {
    if (!doc2) return
    if (!types.length && !notes.trim()) return setErr('Chọn ít nhất một dạng khuyết tật hoặc ghi chú đặc điểm học sinh.')
    setErr('')
    setBusy('Đang chuẩn bị…')
    try {
      const r = await buildInclusive(doc2, grade, lesson, { types, notes }, mode, setBusy)
      setBusy('Đang đóng gói file Word…')
      const blob = await saveDocx(doc2, r.xml)
      const name = `${baseName(doc2.name).replace(/ \(NLS-ATM-AI\)$/, '')} (hoa nhap).docx`
      const info =
        mode === 'column'
          ? `Đã thêm cột "Điều chỉnh cho HSKT" vào ${r.tables} bảng hoạt động.`
          : `Đã thêm phụ lục điều chỉnh cho ${r.activities} hoạt động ở cuối giáo án.`
      setResult2({ blob, name, info: [info, ...r.notes].join(' ') })
      download(blob, name)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  const tables1 = doc1 ? activityTables(doc1.doc).length : 0
  const tables2 = doc2 ? activityTables(doc2.doc).length : 0
  const grouped = useMemo(() => {
    const g = new Map<number, { e: ReviewError; k: number }[]>()
    ;(errors || []).forEach((e, k) => {
      const arr = g.get(e.nhom) || []
      arr.push({ e, k })
      g.set(e.nhom, arr)
    })
    return [...g.entries()].sort((a, b) => a[0] - b[0])
  }, [errors])

  return (
    <div className="kh">
      <section className="kh-head">
        <div>
          <h1>Soạn kế hoạch bài dạy</h1>
          <p>Giữ nguyên giáo án Word của cô/thầy — chỉ sửa lỗi đã duyệt và chèn thêm nội dung đúng vị trí.</p>
        </div>
        <div className="kh-tabs" role="tablist">
          <button role="tab" className={tab === 'nls' ? 'on' : ''} onClick={() => setTab('nls')}>
            <b>Phần 1</b> Rà soát &amp; tích hợp NLS – ATM – AI
          </button>
          <button role="tab" className={tab === 'hoa-nhap' ? 'on' : ''} onClick={() => setTab('hoa-nhap')}>
            <b>Phần 2</b> Giáo dục hòa nhập (HSKT)
          </button>
        </div>
      </section>

      {err && (
        <div className="kh-alert err" role="alert">
          {err}
          <button onClick={() => setErr('')} aria-label="Đóng">
            ×
          </button>
        </div>
      )}
      {busy && (
        <div className="kh-alert busy">
          <span className="kh-spin" /> {busy}
        </div>
      )}

      {tab === 'nls' ? (
        <>
          <section className="kh-card">
            <h2>
              <span className="kh-n">1</span> Giáo án gốc
            </h2>
            <Drop onFile={pickFile1} file={doc1?.name || ''} hint="Giáo án có sẵn của cô/thầy — nội dung, bố cục, công thức, hình vẽ được giữ nguyên." />
            {doc1 && (
              <>
                <LessonPicker grade={grade} setGrade={setGrade} lesson={lesson} setLesson={setLesson} />
                <p className="kh-meta">
                  {doc1.doc.paras.length} đoạn · {tables1} bảng hoạt động (GV–HS | Sản phẩm)
                  {lesson ? ` · đối chiếu: ${lessonLabel(lesson)}` : ''}
                </p>
              </>
            )}
          </section>

          <section className={`kh-card ${doc1 ? '' : 'dim'}`}>
            <h2>
              <span className="kh-n">2</span> Rà soát lỗi theo SGK
            </h2>
            <p className="kh-desc">
              Kiểm tra 5 nhóm lỗi: tên bài – chương – mục tiêu chép nhầm; số hiệu bài tập, số trang, số liệu so với SGK; mã năng lực số; tính
              toán – lời giải – đáp án; chính tả. Cô/thầy chọn lỗi nào thì máy sửa lỗi đó.
            </p>
            <button className="kh-btn" disabled={!doc1 || !!busy} onClick={runReview}>
              {errors ? 'Rà soát lại' : 'Bắt đầu rà soát'}
            </button>
            {errors && (
              <div className="kh-errs">
                {errors.length === 0 ? (
                  <p className="kh-ok">Không phát hiện lỗi.</p>
                ) : (
                  <>
                    <div className="kh-errs-top">
                      <b>{errors.length} lỗi</b> · đã chọn sửa {picked.size}
                      <button className="kh-link" onClick={() => setPicked(new Set(errors.map((e, k) => (e.canApply ? k : -1)).filter((k) => k >= 0)))}>
                        Chọn tất cả lỗi sửa được
                      </button>
                      <button className="kh-link" onClick={() => setPicked(new Set())}>
                        Bỏ chọn
                      </button>
                    </div>
                    {grouped.map(([g, items]) => (
                      <div key={g} className="kh-grp">
                        <h3>
                          {GROUP_NAMES[g] || 'Khác'} <span>{items.length}</span>
                        </h3>
                        {items.map(({ e, k }) => (
                          <label key={k} className={`kh-err ${e.canApply ? '' : 'manual'}`}>
                            <input
                              type="checkbox"
                              disabled={!e.canApply}
                              checked={picked.has(k)}
                              onChange={(ev) => {
                                const s = new Set(picked)
                                if (ev.target.checked) s.add(k)
                                else s.delete(k)
                                setPicked(s)
                              }}
                            />
                            <span>
                              <span className="kh-diff">
                                <del>{e.sai}</del> → <ins>{e.sua || '(xoá)'}</ins>
                              </span>
                              <small>{e.lyDo}</small>
                              <small className="kh-ctx">Đoạn: “{e.context}”</small>
                              {!e.canApply && <em>Cần cô/thầy tự sửa trong Word (lỗi trong công thức hoặc cần viết lại).</em>}
                            </span>
                          </label>
                        ))}
                      </div>
                    ))}
                  </>
                )}
              </div>
            )}
          </section>

          <section className={`kh-card ${doc1 ? '' : 'dim'}`}>
            <h2>
              <span className="kh-n">3</span> Tích hợp &amp; xuất file Word
            </h2>
            <label className="kh-check">
              <input type="checkbox" checked={doIntegrate} onChange={(e) => setDoIntegrate(e.target.checked)} />
              <span>
                <b>Chèn tích hợp Năng lực số – An toàn mạng – AI</b> (CV 3456, CV 6206)
                <small>
                  Thêm mã NLS &amp; nhóm ATM vào Mục tiêu, học liệu số vào Thiết bị, cột “NLS – ATM – AI” vào các bảng hoạt động (bảng không bị
                  rộng ra), dòng tích hợp sau “a) Mục tiêu” của từng hoạt động, bảng kiểm và lưu ý an toàn dữ liệu ở cuối bài.
                </small>
              </span>
            </label>
            <button className="kh-btn primary" disabled={!doc1 || !!busy} onClick={runExport1}>
              Tạo file Word {errors && picked.size ? `(sửa ${picked.size} lỗi)` : ''}
            </button>
            {result1 && (
              <div className="kh-result">
                <p>
                  ✓ Đã tải <b>{result1.name}</b>
                  {result1.fixes ? ` — sửa ${result1.fixes} lỗi` : ''}
                  {result1.report
                    ? ` — thêm cột vào ${result1.report.tables} bảng, ${result1.report.activities} dòng tích hợp hoạt động${result1.report.objectives ? ', mã NLS ở Mục tiêu' : ''}${result1.report.checklist ? ', bảng kiểm cuối bài' : ''}.`
                    : '.'}
                </p>
                {result1.report?.notes.map((n) => (
                  <p key={n} className="kh-note">
                    {n}
                  </p>
                ))}
                <div className="kh-row">
                  <button className="kh-btn" onClick={() => download(result1.blob, result1.name)}>
                    Tải lại
                  </button>
                  <button className="kh-btn" onClick={sendToPart2}>
                    Chuyển file này sang Phần 2 (hòa nhập) →
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      ) : (
        <>
          <section className="kh-card">
            <h2>
              <span className="kh-n">1</span> Giáo án
            </h2>
            <Drop onFile={pickFile2} file={doc2?.name || ''} hint="Giáo án gốc hoặc file đã tích hợp NLS ở Phần 1." />
            {doc2 && (
              <>
                <LessonPicker grade={grade} setGrade={setGrade} lesson={lesson} setLesson={setLesson} />
                <p className="kh-meta">{tables2} bảng hoạt động (GV–HS | Sản phẩm)</p>
              </>
            )}
          </section>
          <section className={`kh-card ${doc2 ? '' : 'dim'}`}>
            <h2>
              <span className="kh-n">2</span> Học sinh khuyết tật trong lớp
            </h2>
            <div className="kh-chips">
              {DISABILITY_LABELS.map(([k, label]) => (
                <label key={k} className={`kh-chip ${types.includes(k) ? 'on' : ''}`}>
                  <input type="checkbox" checked={types.includes(k)} onChange={(e) => setTypes((t) => (e.target.checked ? [...t, k] : t.filter((x) => x !== k)))} />
                  {label}
                </label>
              ))}
            </div>
            <label className="kh-field">
              <span>Đặc điểm cụ thể (không ghi họ tên học sinh)</span>
              <textarea rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="VD: nhìn kém, đọc chữ cỡ lớn; tiếp thu chậm, cần chia nhỏ nhiệm vụ…" />
            </label>
          </section>
          <section className={`kh-card ${doc2 ? '' : 'dim'}`}>
            <h2>
              <span className="kh-n">3</span> Hình thức trình bày
            </h2>
            <div className="kh-modes">
              <label className={`kh-mode ${mode === 'column' ? 'on' : ''}`}>
                <input type="radio" name="mode" checked={mode === 'column'} onChange={() => setMode('column')} />
                <span className="kh-mode-pic col" aria-hidden="true">
                  <i />
                  <i />
                  <i className="hl" />
                </span>
                <span>
                  <b>Dạng theo cột</b>
                  <small>Thêm cột “Điều chỉnh cho HSKT” song song trong mỗi bảng tiến trình; các cột cũ co lại theo tỉ lệ, bảng giữ đúng lề.</small>
                </span>
              </label>
              <label className={`kh-mode ${mode === 'end' ? 'on' : ''}`}>
                <input type="radio" name="mode" checked={mode === 'end'} onChange={() => setMode('end')} />
                <span className="kh-mode-pic end" aria-hidden="true">
                  <i />
                  <i />
                  <i className="hl" />
                </span>
                <span>
                  <b>Dạng cuối bài</b>
                  <small>Phụ lục riêng ở cuối giáo án: đặc điểm HS, mục tiêu điều chỉnh, bảng điều chỉnh từng hoạt động, cách đánh giá.</small>
                </span>
              </label>
            </div>
            <button className="kh-btn primary" disabled={!doc2 || !!busy} onClick={runExport2}>
              Tạo file Word
            </button>
            {result2 && (
              <div className="kh-result">
                <p>
                  ✓ Đã tải <b>{result2.name}</b>. {result2.info}
                </p>
                <button className="kh-btn" onClick={() => download(result2.blob, result2.name)}>
                  Tải lại
                </button>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  )
}
