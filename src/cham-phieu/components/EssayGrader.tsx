/**
 * CHẤM NHANH PHẦN B (TỰ LUẬN) PHIẾU TIẾNG ANH TRÊN MÀN HÌNH
 * Mỗi câu 36–47: ảnh cắt đúng vùng chữ viết của học sinh (từ ảnh phiếu đã nắn thẳng) + chữ AI đọc (nếu chấm máy)
 * + đáp án; giáo viên bấm Đ (0,25 điểm) hoặc S (0 điểm). Điểm giáo viên luôn được ưu tiên hơn chấm máy.
 */
import { useEffect, useRef, useState } from 'react'
import type { CellId, OverlayGeo, PaperAnswers, PaperConfig } from '../utils/omr'
import { essayModeOf, p3No, p3Point } from '../utils/omr'
import { loadImage } from '../utils/overlay'

interface Props {
  cfg: PaperConfig
  base?: string
  geo?: OverlayGeo
  answers: PaperAnswers
  answerKey?: PaperAnswers
  flags: Record<CellId, string>
  disabled?: boolean
  onChange: (answers: PaperAnswers, flags: Record<CellId, string>) => void
}

/** Ảnh cắt một câu từ ảnh phiếu đã nắn thẳng */
function Crop({ base, box }: { base: string; box: { x: number; y: number; w: number; h: number } }) {
  const cv = useRef<HTMLCanvasElement>(null)
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let alive = true
    loadImage(base)
      .then((img) => {
        const c = cv.current
        if (!alive || !c) return
        const pad = Math.round(box.h * 0.08)
        const sx = Math.max(0, box.x - pad),
          sy = Math.max(0, box.y - pad)
        const sw = Math.min(img.naturalWidth - sx, box.w + 2 * pad),
          sh = Math.min(img.naturalHeight - sy, box.h + 2 * pad)
        c.width = Math.max(1, Math.round(sw))
        c.height = Math.max(1, Math.round(sh))
        c.getContext('2d')?.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
        setOk(true)
      })
      .catch(() => setOk(false))
    return () => {
      alive = false
    }
  }, [base, box.x, box.y, box.w, box.h])
  return <canvas ref={cv} className="eg-crop" style={{ display: ok ? 'block' : 'none' }} />
}

export default function EssayGrader({ cfg, base, geo, answers, answerKey, flags, disabled, onChange }: Props) {
  const ai = essayModeOf(cfg) === 'ai'
  const fmt = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',')

  const setScore = (idx: number[], v: number | null) => {
    const p3Score = Array.from({ length: cfg.n3 }, (_, k) => answers.p3Score?.[k] ?? null)
    const f = { ...flags }
    for (const i of idx) {
      p3Score[i] = v
      if (v !== null) delete f[`3.${i + 1}`]
    }
    onChange({ ...answers, p3Score }, f)
  }

  const items = Array.from({ length: cfg.n3 }, (_, i) => ({
    i,
    box: geo?.p3.find((b) => b.q === i + 1),
    pt: answerKey ? p3Point(answers, answerKey, i, cfg) : null,
    teacher: answers.p3Score?.[i],
  }))
  const ungraded = items.filter((x) => typeof x.teacher !== 'number' && (!ai || !answerKey)).map((x) => x.i)
  const graded = items.filter((x) => x.pt?.graded)
  const total = graded.reduce((t, x) => t + (x.pt?.pts || 0), 0)

  return (
    <div className="essay-grader">
      <div className="eg-head">
        <b>✍ Chấm Phần B (tự luận) — câu {p3No(cfg, 0)}–{p3No(cfg, cfg.n3 - 1)}</b>
        <span className="badge gray">{ai ? 'Chấm máy (AI đề xuất) · cô duyệt' : 'Chấm tay'}</span>
        {answerKey && (
          <span className="badge ok">
            Phần B: {fmt(total)}/{fmt(cfg.n3 * cfg.p3)}đ{graded.length < cfg.n3 ? ` · còn ${cfg.n3 - graded.length} câu chưa chấm` : ''}
          </span>
        )}
        {!disabled && !ai && ungraded.length > 0 && (
          <button type="button" className="btn ghost sm" onClick={() => setScore(ungraded, 0)} title="Câu bỏ trống / không cần xem">
            Các câu chưa chấm → 0 điểm
          </button>
        )}
      </div>
      {!base || !geo ? <p className="small muted">Không có ảnh phiếu đã nắn thẳng — chấm bằng cột "GV chấm" trong bảng bên dưới.</p> : null}
      <div className="eg-list">
        {items.map(({ i, box, pt, teacher }) => {
          const id = `3.${i + 1}`
          const read = answers.p3[i]
          const state = !pt ? '' : !pt.graded ? 'todo' : pt.ok ? 'ok' : 'bad'
          return (
            <div key={i} className={`eg-item ${state} ${flags[id] ? 'flag' : ''}`}>
              <div className="eg-no">
                <b>{p3No(cfg, i)}</b>
                <small>{i < 4 ? 'Word form' : 'Rewrite'}</small>
              </div>
              <div className="eg-body">
                {base && box ? <Crop base={base} box={box} /> : null}
                <div className="eg-text">
                  {ai && (
                    <span>
                      Máy đọc: <b>{read || <i className="muted">(trống)</i>}</b>
                    </span>
                  )}
                  {answerKey && (
                    <span className="muted">
                      Đáp án: <b>{answerKey.p3[i] || '—'}</b>
                    </span>
                  )}
                  {flags[id] && <span className="eg-why">⚠ {flags[id]}</span>}
                </div>
              </div>
              <div className="eg-btns">
                <button
                  type="button"
                  disabled={disabled}
                  className={`eg-btn ok ${teacher === cfg.p3 ? 'on' : ''}`}
                  onClick={() => setScore([i], cfg.p3)}
                  title={`Đúng: ${fmt(cfg.p3)} điểm`}
                >
                  Đ {fmt(cfg.p3)}
                </button>
                <button
                  type="button"
                  disabled={disabled}
                  className={`eg-btn bad ${teacher === 0 ? 'on' : ''}`}
                  onClick={() => setScore([i], 0)}
                  title="Sai: 0 điểm"
                >
                  S 0
                </button>
                {typeof teacher === 'number' && !disabled && (
                  <button type="button" className="eg-btn reset" onClick={() => setScore([i], null)} title={ai ? 'Bỏ điểm cô chấm, để máy chấm' : 'Bỏ điểm đã chấm'}>
                    ↺
                  </button>
                )}
                {pt && (
                  <span className="eg-pts">
                    {pt.graded ? `${fmt(pt.pts)}đ` : '?'}
                    {pt.graded && !pt.byTeacher ? <small> máy</small> : null}
                  </span>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
