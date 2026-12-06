/**
 * Phân hệ Soạn KHBD — 2 phần:
 *  1. MỘT quy trình khép kín: tải giáo án + chọn tích hợp → AI tự chạy: tích hợp NLS – AI – ATM – PPCT
 *     → đối chiếu & rà soát lỗi theo SGK → tự sửa lỗi trên bản thảo → xem tóm tắt → xuất Word.
 *     Nguồn SGK: thư viện SGK Toán Kết nối tri thức có sẵn, HOẶC trang SGK giáo viên tải lên / dán (môn khác).
 *  2. Tích hợp giáo dục hòa nhập (cột điều chỉnh cho HSKT hoặc phụ lục cuối bài)
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import './khbd.css'
import {
  DISABILITY_LABELS,
  GROUP_NAMES,
  SGK,
  SUBJECTS,
  applyFixes,
  baseName,
  buildInclusive,
  guessLesson,
  includeTag,
  lessonLabel,
  loadDocx,
  readSgkPages,
  runPipeline,
  saveDocx,
} from './flows'
import type { IncludeOpts, LessonCtx, LoadedDoc, PipelineResult, PipelineStep, ReviewError, SgkEntry } from './flows'
import { activityTables } from './docxModel'
import { SGK_ACCEPT, filesFromClipboard, filesToSgkPages, readClipboardImages } from './sgkPages'
import type { SgkPage } from './sgkPages'

type Tab = 'nls' | 'hoa-nhap'
type SgkMode = 'lib' | 'upload'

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

/** Chọn bài trong thư viện SGK Toán (khối lớp chọn ở ô "Khối lớp" phía trên) */
function LessonPicker({ grade, lesson, setLesson }: { grade: string; lesson: SgkEntry | null; setLesson: (e: SgkEntry | null) => void }) {
  const list = useMemo(() => SGK.filter((e) => String(e.grade) === grade), [grade])
  return (
    <div className="kh-row">
      <label className="kh-field grow">
        <span>Bài học trong SGK Toán Kết nối tri thức (để đối chiếu)</span>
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

function SubjectGrade({ subject, setSubject, grade, setGrade }: { subject: string; setSubject: (s: string) => void; grade: string; setGrade: (g: string) => void }) {
  return (
    <div className="kh-row">
      <label className="kh-field grow">
        <span>Môn học</span>
        <select value={subject} onChange={(e) => setSubject(e.target.value)}>
          {SUBJECTS.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>
      <label className="kh-field small">
        <span>Khối lớp</span>
        <select value={grade} onChange={(e) => setGrade(e.target.value)}>
          <option value="10">Lớp 10</option>
          <option value="11">Lớp 11</option>
          <option value="12">Lớp 12</option>
        </select>
      </label>
    </div>
  )
}

/** Khung tải trang SGK: ảnh / PDF, kéo thả, bấm chọn, dán Ctrl + V (cả khi không bấm vào khung) */
function SgkPagesBox({ pages, setPages, setErr }: { pages: SgkPage[]; setPages: (f: (p: SgkPage[]) => SgkPage[]) => void; setErr: (m: string) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [loading, setLoading] = useState('')
  const countRef = useRef(pages.length)
  countRef.current = pages.length

  async function add(files: File[]) {
    if (!files.length) return
    setErr('')
    setLoading('Đang xử lý ảnh…')
    try {
      const got = await filesToSgkPages(files, countRef.current, setLoading)
      setPages((p) => [...p, ...got])
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setLoading('')
    }
  }
  const addRef = useRef(add)
  addRef.current = add

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = filesFromClipboard(e.clipboardData)
      if (!files.length) return // dán chữ vào ô nhập: để trình duyệt xử lý bình thường
      e.preventDefault()
      void addRef.current(files)
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  }, [])

  const move = (k: number, d: number) =>
    setPages((p) => {
      const q = p.slice()
      const j = k + d
      if (j < 0 || j >= q.length) return p
      ;[q[k], q[j]] = [q[j], q[k]]
      return q
    })

  return (
    <div className="kh-sgkbox">
      <div
        className={`kh-drop ${over ? 'over' : ''}`}
        onClick={() => ref.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setOver(true)
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setOver(false)
          void add(Array.from(e.dataTransfer.files || []))
        }}
        role="button"
        tabIndex={0}
      >
        <input
          ref={ref}
          type="file"
          accept={SGK_ACCEPT}
          multiple
          hidden
          onChange={(e) => {
            void add(Array.from(e.target.files || []))
            e.target.value = ''
          }}
        />
        <span className="kh-drop-ic">📖</span>
        <span>
          <b>Kéo thả, bấm để chọn, hoặc nhấn Ctrl + V để dán ảnh trang SGK</b>
          <small>Ảnh .png .jpg .jpeg .webp hoặc file PDF — chụp thẳng, rõ chữ các trang của bài dạy (tối đa 30 trang).</small>
        </span>
      </div>
      <div className="kh-row" style={{ marginTop: 8 }}>
        <button
          type="button"
          className="kh-link"
          onClick={async () => {
            try {
              await add(await readClipboardImages())
            } catch (e) {
              setErr((e as Error).message)
            }
          }}
        >
          📋 Dán ảnh từ clipboard
        </button>
        {pages.length > 0 && (
          <button type="button" className="kh-link" onClick={() => setPages(() => [])}>
            Xoá hết trang
          </button>
        )}
        {loading && (
          <span className="kh-meta">
            <span className="kh-spin" /> {loading}
          </span>
        )}
      </div>
      {pages.length > 0 && (
        <ol className="kh-thumbs">
          {pages.map((p, k) => (
            <li key={p.id} title={p.name}>
              <img src={p.img} alt={p.name} />
              <span className="kh-thumb-n">{k + 1}</span>
              {p.text.replace(/\s+/g, '').length >= 120 && <span className="kh-thumb-t">có chữ</span>}
              <span className="kh-thumb-ac">
                <button type="button" onClick={() => move(k, -1)} disabled={k === 0} aria-label="Lên trước">
                  ‹
                </button>
                <button type="button" onClick={() => setPages((q) => q.filter((x) => x.id !== p.id))} aria-label="Xoá trang">
                  ×
                </button>
                <button type="button" onClick={() => move(k, 1)} disabled={k === pages.length - 1} aria-label="Ra sau">
                  ›
                </button>
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

const STEP_LABEL: Record<PipelineStep, string> = {
  sgk: 'Đọc trang SGK',
  integrate: 'Tích hợp nội dung mới',
  review: 'Đối chiếu & rà soát theo SGK',
  fix: 'Tự sửa lỗi trên bản thảo',
}

export default function KhbdStudio() {
  const [tab, setTab] = useState<Tab>(() => (new URLSearchParams(window.location.search).get('phan') === '2' ? 'hoa-nhap' : 'nls'))
  // ngữ cảnh bài học (dùng chung 2 phần)
  const [subject, setSubjectRaw] = useState('Toán')
  const [grade, setGrade] = useState('12')
  const [sgkMode, setSgkMode] = useState<SgkMode>('lib')
  const [lesson, setLesson] = useState<SgkEntry | null>(null)
  const [lessonName, setLessonName] = useState('')
  const [pages, setPages] = useState<SgkPage[]>([])
  const [sgkCache, setSgkCache] = useState<{ key: string; text: string } | null>(null)
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  // phần 1
  const [doc1, setDoc1] = useState<LoadedDoc | null>(null)
  const [inc, setInc] = useState<IncludeOpts>({ nls: true, ai: true, atm: true })
  const [ppct, setPpct] = useState('')
  const [step, setStep] = useState<PipelineStep | null>(null)
  const [runSteps, setRunSteps] = useState<PipelineStep[]>([])
  const [result, setResult] = useState<(PipelineResult & { key: string }) | null>(null)
  const [picked, setPicked] = useState<Set<number>>(new Set())
  const [exported, setExported] = useState<{ blob: Blob; name: string; fixes: number; skipped: number } | null>(null)
  // phần 2
  const [doc2, setDoc2] = useState<LoadedDoc | null>(null)
  const [types, setTypes] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [mode, setMode] = useState<'column' | 'end'>('column')
  const [result2, setResult2] = useState<{ blob: Blob; name: string; info: string } | null>(null)

  const isMath = subject === 'Toán'
  const useUpload = !isMath || sgkMode === 'upload'
  function changeGrade(g: string) {
    setGrade(g)
    if (lesson && String(lesson.grade) !== g) setLesson(null)
  }
  function setSubject(s: string) {
    setSubjectRaw(s)
    if (s !== 'Toán') setSgkMode('upload')
  }

  const ctx: LessonCtx = useUpload
    ? { subject, grade, label: lessonName.trim() ? `${subject} ${grade} – ${lessonName.trim()}` : '', sgkText: sgkCache?.text, ppct: ppct.trim() || undefined }
    : { subject, grade, label: lesson ? lessonLabel(lesson) : '', sgkFile: lesson?.file, ppct: ppct.trim() || undefined }
  const pagesKey = `${subject}|${grade}|${pages.map((p) => p.id).join(',')}`
  const runKey = JSON.stringify([doc1?.name, subject, grade, useUpload, lesson?.file, lessonName.trim(), pagesKey, inc, ppct.trim()])
  const tag = includeTag(inc)

  async function pickFile1(f: File) {
    setErr('')
    setResult(null)
    setExported(null)
    try {
      const d = await loadDocx(f, f.name)
      setDoc1(d)
      if (isMath) {
        const g = guessLesson(d.doc)
        if (g) {
          setGrade(String(g.grade))
          setLesson(g)
        } else setLesson(null)
      }
    } catch (e) {
      setErr((e as Error).message)
    }
  }

  async function runAll() {
    if (!doc1) return
    if (useUpload && !pages.length && !confirm('Chưa có trang SGK nào — AI chỉ rà soát theo kiến thức chuẩn của môn và nội dung giáo án. Tiếp tục?')) return
    setErr('')
    setResult(null)
    setExported(null)
    const needOcr = useUpload && pages.length > 0 && sgkCache?.key !== pagesKey
    setRunSteps([...(needOcr ? (['sgk'] as PipelineStep[]) : []), 'integrate', 'review', 'fix'])
    setStep(needOcr ? 'sgk' : 'integrate')
    setBusy('Đang chuẩn bị…')
    try {
      let c = ctx
      let name = lessonName.trim()
      if (useUpload && pages.length) {
        let text = sgkCache?.key === pagesKey ? sgkCache.text : ''
        if (!text) {
          setStep('sgk')
          const r = await readSgkPages(pages, subject, grade, setBusy)
          text = r.text
          setSgkCache({ key: pagesKey, text })
          if (!name && r.tenBai) {
            name = r.tenBai
            setLessonName(r.tenBai)
          }
        }
        c = { ...c, sgkText: text, label: name ? `${subject} ${grade} – ${name}` : c.label }
      }
      const r = await runPipeline(doc1, c, inc, (s, m) => {
        setStep(s)
        setBusy(m)
      })
      // tự sửa: chọn sẵn mọi lỗi sửa được trực tiếp trong file
      setPicked(new Set(r.errors.map((e, k) => (e.canApply ? k : -1)).filter((k) => k >= 0)))
      setResult({ ...r, key: JSON.stringify([doc1.name, subject, grade, useUpload, lesson?.file, name, pagesKey, inc, ppct.trim()]) })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setStep(null)
      setBusy('')
    }
  }

  async function exportWord() {
    if (!result) return
    setErr('')
    setBusy('Đang sửa lỗi và đóng gói file Word…')
    try {
      const chosen = result.errors.filter((_e, k) => picked.has(k))
      const fx = applyFixes(result.draft, chosen)
      const blob = await saveDocx(result.draft, fx.xml)
      const t = result.report.tag ? result.report.tag.replace(/ – /g, '-') : 'da ra soat'
      const name = `${baseName(result.draft.name)} (${t}).docx`
      setExported({ blob, name, fixes: fx.applied, skipped: fx.skipped })
      download(blob, name)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy('')
    }
  }

  async function sendToPart2() {
    if (!exported) return
    setDoc2(await loadDocx(exported.blob, exported.name))
    setResult2(null)
    setTab('hoa-nhap')
  }

  async function pickFile2(f: File) {
    setErr('')
    setResult2(null)
    try {
      const d = await loadDocx(f, f.name)
      setDoc2(d)
      if (isMath) {
        const g = guessLesson(d.doc)
        if (g) {
          setGrade(String(g.grade))
          setLesson(g)
        }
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
      const r = await buildInclusive(doc2, ctx, { types, notes }, mode, setBusy)
      setBusy('Đang đóng gói file Word…')
      const blob = await saveDocx(doc2, r.xml)
      const name = `${baseName(doc2.name).replace(/ \((?:NLS|ATM|AI)[^)]*\)$| \(da ra soat\)$/, '')} (hoa nhap).docx`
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
  const fixable = useMemo(() => (result?.errors || []).map((e, k) => ({ e, k })).filter((x) => x.e.canApply), [result])
  const manual = useMemo(() => (result?.errors || []).map((e, k) => ({ e, k })).filter((x) => !x.e.canApply), [result])
  const steps = runSteps
  const stepIdx = step ? steps.indexOf(step) : -1

  const errItem = ({ e, k }: { e: ReviewError; k: number }, checkable: boolean) => (
    <label key={k} className={`kh-err ${checkable ? '' : 'manual'}`}>
      {checkable && (
        <input
          type="checkbox"
          checked={picked.has(k)}
          onChange={(ev) => {
            const s = new Set(picked)
            if (ev.target.checked) s.add(k)
            else s.delete(k)
            setPicked(s)
            setExported(null)
          }}
        />
      )}
      <span>
        <span className="kh-grp-tag">{GROUP_NAMES[e.nhom] || 'Khác'}</span>
        <span className="kh-diff">
          <del>{e.sai}</del> → <ins>{e.sua || '(xoá)'}</ins>
        </span>
        <small>{e.lyDo}</small>
        <small className="kh-ctx">Đoạn: “{e.context}”</small>
      </span>
    </label>
  )

  return (
    <div className="kh">
      <section className="kh-head">
        <div>
          <h1>Soạn kế hoạch bài dạy</h1>
          <p>Giữ nguyên giáo án Word của cô/thầy — AI tích hợp nội dung mới, rà soát theo SGK và sửa lỗi ngay trên bản thảo.</p>
        </div>
        <div className="kh-tabs" role="tablist">
          <button role="tab" className={tab === 'nls' ? 'on' : ''} onClick={() => setTab('nls')}>
            <b>Phần 1</b> Tích hợp – rà soát – xuất Word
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
      {busy && !step && (
        <div className="kh-alert busy">
          <span className="kh-spin" /> {busy}
        </div>
      )}

      {tab === 'nls' ? (
        <>
          <section className="kh-card">
            <h2>
              <span className="kh-n">1</span> Giáo án gốc &amp; tùy chọn tích hợp
            </h2>
            <Drop onFile={pickFile1} file={doc1?.name || ''} hint="Giáo án có sẵn của cô/thầy — nội dung, bố cục, bảng biểu, công thức, hình vẽ được giữ nguyên." />
            {doc1 && (
              <p className="kh-meta">
                {doc1.doc.paras.length} đoạn · {tables1} bảng hoạt động (GV–HS | Sản phẩm)
              </p>
            )}
            <SubjectGrade subject={subject} setSubject={setSubject} grade={grade} setGrade={changeGrade} />

            <h3 className="kh-sub">Nội dung tích hợp</h3>
            <div className="kh-chips">
              {(
                [
                  ['nls', 'Năng lực số (CV 3456)'],
                  ['ai', 'Trí tuệ nhân tạo – AI'],
                  ['atm', 'An toàn thông tin – an toàn mạng (CV 6206)'],
                ] as [keyof IncludeOpts, string][]
              ).map(([k, label]) => (
                <label key={k} className={`kh-chip ${inc[k] ? 'on' : ''}`}>
                  <input type="checkbox" checked={inc[k]} onChange={(e) => setInc((o) => ({ ...o, [k]: e.target.checked }))} />
                  {label}
                </label>
              ))}
            </div>
            <div className="kh-row">
              <label className="kh-field grow">
                <span>Tiết theo phân phối chương trình (PPCT) — không bắt buộc</span>
                <input type="text" value={ppct} onChange={(e) => setPpct(e.target.value)} placeholder="VD: Tiết 23, 24 (2 tiết)" />
              </label>
            </div>
            <p className="kh-desc">
              {tag ? (
                <>
                  Thêm mã {tag} vào Mục tiêu, học liệu số vào Thiết bị, cột “{tag}” vào các bảng hoạt động (bảng không rộng ra), dòng tích hợp sau “a) Mục
                  tiêu” của từng hoạt động, bảng kiểm và lưu ý an toàn dữ liệu ở cuối bài.
                </>
              ) : (
                'Không chọn nội dung tích hợp — chỉ rà soát và sửa lỗi theo SGK.'
              )}
              {ppct.trim() ? ' Ghi thời lượng theo PPCT dưới tên bài (nếu giáo án chưa có) và đối chiếu số tiết khi rà soát.' : ''}
            </p>
          </section>

          <section className="kh-card">
            <h2>
              <span className="kh-n">2</span> Sách giáo khoa để đối chiếu
            </h2>
            <div className="kh-modes">
              <label className={`kh-mode ${!useUpload ? 'on' : ''} ${isMath ? '' : 'off'}`}>
                <input type="radio" name="sgk" disabled={!isMath} checked={!useUpload} onChange={() => setSgkMode('lib')} />
                <span>
                  <b>Thư viện SGK Toán có sẵn</b>
                  <small>{isMath ? 'Toán 10–12 Kết nối tri thức — chọn bài, máy tự lấy văn bản SGK.' : 'Chỉ có cho môn Toán (Kết nối tri thức).'}</small>
                </span>
              </label>
              <label className={`kh-mode ${useUpload ? 'on' : ''}`}>
                <input type="radio" name="sgk" checked={useUpload} onChange={() => setSgkMode('upload')} />
                <span>
                  <b>Tải trang SGK của bài học</b>
                  <small>Dành cho môn khác / sách chưa có sẵn: ảnh, PDF hoặc dán Ctrl + V — AI đọc trang sách làm căn cứ đối chiếu.</small>
                </span>
              </label>
            </div>
            {useUpload ? (
              <>
                <SgkPagesBox
                  pages={pages}
                  setPages={(f) => {
                    setPages(f)
                    setSgkCache(null)
                  }}
                  setErr={setErr}
                />
                <div className="kh-row">
                  <label className="kh-field grow">
                    <span>Tên bài học (theo SGK) — để trống, AI tự đọc từ trang sách</span>
                    <input type="text" value={lessonName} onChange={(e) => setLessonName(e.target.value)} placeholder="VD: Bài 5. Phản ứng oxi hoá – khử (Hoá học 10, Kết nối tri thức)" />
                  </label>
                </div>
              </>
            ) : (
              <LessonPicker grade={grade} lesson={lesson} setLesson={setLesson} />
            )}
          </section>

          <section className={`kh-card ${doc1 ? '' : 'dim'}`}>
            <h2>
              <span className="kh-n">3</span> Xử lý tự động
            </h2>
            <p className="kh-desc">
              AI chạy liền một mạch: {useUpload && pages.length ? 'đọc trang SGK → ' : ''}tích hợp nội dung mới → đối chiếu &amp; rà soát lỗi kiến thức, thuật ngữ, cấu
              trúc, số hiệu bài tập, chính tả theo SGK (kiểm cả phần vừa chèn) → tự sửa lỗi trực tiếp trên bản thảo.
            </p>
            <button className="kh-btn primary" disabled={!doc1 || !!busy} onClick={runAll}>
              {result ? 'Chạy lại toàn bộ' : 'Bắt đầu xử lý'}
            </button>
            {step && (
              <ol className="kh-steps">
                {steps.map((s, k) => (
                  <li key={s} className={k < stepIdx ? 'done' : k === stepIdx ? 'on' : ''}>
                    <span className="kh-step-dot">{k < stepIdx ? '✓' : k + 1}</span>
                    <span>
                      <b>{STEP_LABEL[s]}</b>
                      {k === stepIdx && busy && (
                        <small>
                          <span className="kh-spin" /> {busy}
                        </small>
                      )}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {result && (
            <section className="kh-card">
              <h2>
                <span className="kh-n">4</span> Tóm tắt &amp; xuất file Word
              </h2>
              {result.key !== runKey && <p className="kh-note">Cô/thầy đã đổi giáo án hoặc tùy chọn sau lần chạy này — bấm “Chạy lại toàn bộ” để cập nhật.</p>}

              <div className="kh-sum">
                <div>
                  <b>{result.report.tables + result.report.activities + (result.report.objectives ? 1 : 0) + (result.report.checklist ? 1 : 0) + (result.report.hocLieu ? 1 : 0) + (result.report.ppct ? 1 : 0)}</b>
                  <span>điểm đã tích hợp</span>
                </div>
                <div>
                  <b>{picked.size}</b>
                  <span>lỗi tự sửa</span>
                </div>
                <div className={manual.length ? 'warn' : ''}>
                  <b>{manual.length}</b>
                  <span>lỗi cần tự xem</span>
                </div>
              </div>

              <h3 className="kh-sub">Đã tích hợp</h3>
              <ul className="kh-list">
                {result.report.ppct && <li>Dòng “Thời lượng: {ppct.trim()} (theo phân phối chương trình)” dưới tên bài.</li>}
                {result.report.objectives && (
                  <li>
                    Mục I. Mục tiêu: mã {result.report.tag} trọng tâm
                    {result.report.codes.length > 0 && (
                      <span className="kh-codes">
                        {result.report.codes.map((c) => (
                          <code key={c}>{c}</code>
                        ))}
                      </span>
                    )}
                  </li>
                )}
                {result.report.hocLieu && <li>Mục II. Thiết bị dạy học: học liệu số &amp; phần mềm ứng dụng.</li>}
                {result.report.tables > 0 && (
                  <li>
                    Cột “{result.report.tag}” trong {result.report.tables} bảng hoạt động.
                  </li>
                )}
                {result.report.activities > 0 && <li>Dòng “Tích hợp {result.report.tag}” sau mục tiêu của {result.report.activities} hoạt động.</li>}
                {result.report.checklist && <li>Bảng kiểm đánh giá và lưu ý an toàn dữ liệu học sinh ở cuối giáo án.</li>}
                {result.report.notes.map((n) => (
                  <li key={n} className="kh-note">
                    {n}
                  </li>
                ))}
                {!result.report.tag && !result.report.ppct && !result.report.notes.length && <li>Không tích hợp thêm (chỉ rà soát).</li>}
              </ul>

              <h3 className="kh-sub">
                Lỗi đã tự sửa trên bản thảo <span className="kh-count">{fixable.length}</span>
                {fixable.length > 0 && (
                  <>
                    <button className="kh-link" onClick={() => setPicked(new Set(fixable.map((x) => x.k)))}>
                      Sửa tất cả
                    </button>
                    <button className="kh-link" onClick={() => setPicked(new Set())}>
                      Không sửa lỗi nào
                    </button>
                  </>
                )}
              </h3>
              {fixable.length === 0 ? (
                <p className="kh-ok">Không có lỗi cần sửa tự động.</p>
              ) : (
                <>
                  <p className="kh-desc">Bỏ đánh dấu lỗi nào cô/thầy muốn giữ nguyên như bản gốc.</p>
                  <div className="kh-errs">{fixable.map((x) => errItem(x, true))}</div>
                </>
              )}

              {manual.length > 0 && (
                <>
                  <h3 className="kh-sub">
                    Cần cô/thầy tự xem trong Word <span className="kh-count warn">{manual.length}</span>
                  </h3>
                  <p className="kh-desc">Lỗi nằm trong công thức, cần viết lại cả đoạn hoặc cần giáo viên quyết định — máy không tự sửa, gợi ý sửa ở bên phải mũi tên.</p>
                  <div className="kh-errs">{manual.map((x) => errItem(x, false))}</div>
                </>
              )}

              <div className="kh-row" style={{ marginTop: 16 }}>
                <button className="kh-btn primary" disabled={!!busy} onClick={exportWord}>
                  Xuất file Word (.docx){picked.size ? ` — sửa ${picked.size} lỗi` : ''}
                </button>
              </div>
              {exported && (
                <div className="kh-result">
                  <p>
                    ✓ Đã tải <b>{exported.name}</b>
                    {exported.fixes ? ` — đã sửa ${exported.fixes} lỗi` : ''}
                    {exported.skipped ? ` (bỏ qua ${exported.skipped} lỗi chồng lên lỗi khác — chạy lại để kiểm tra)` : ''}. Định dạng, bảng biểu và công thức gốc được giữ nguyên.
                  </p>
                  <div className="kh-row">
                    <button className="kh-btn" onClick={() => download(exported.blob, exported.name)}>
                      Tải lại
                    </button>
                    <button className="kh-btn" onClick={sendToPart2}>
                      Chuyển file này sang Phần 2 (hòa nhập) →
                    </button>
                  </div>
                </div>
              )}
            </section>
          )}
        </>
      ) : (
        <>
          <section className="kh-card">
            <h2>
              <span className="kh-n">1</span> Giáo án
            </h2>
            <Drop onFile={pickFile2} file={doc2?.name || ''} hint="Giáo án gốc hoặc file đã xử lý ở Phần 1." />
            {doc2 && (
              <>
                <SubjectGrade subject={subject} setSubject={setSubject} grade={grade} setGrade={changeGrade} />
                {isMath && !useUpload ? (
                  <LessonPicker grade={grade} lesson={lesson} setLesson={setLesson} />
                ) : (
                  <div className="kh-row">
                    <label className="kh-field grow">
                      <span>Tên bài học</span>
                      <input type="text" value={lessonName} onChange={(e) => setLessonName(e.target.value)} placeholder="VD: Bài 5. Phản ứng oxi hoá – khử" />
                    </label>
                  </div>
                )}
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
