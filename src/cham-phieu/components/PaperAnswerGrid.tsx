import { CSSProperties } from 'react'
import { CellId, PaperAnswers, PaperConfig, TF_KEYS, essayModeOf, isEnglish, p3No, p3Point, partNames, tfLabel } from '../utils/omr'

interface Props {
  cfg: PaperConfig
  value: PaperAnswers
  onChange?: (v: PaperAnswers) => void // không truyền = chỉ xem
  flags?: Record<CellId, string> // ô AI không chắc -> tô vàng
  correct?: Record<CellId, boolean> // đúng/sai so với đáp án -> tô xanh/đỏ
  answerKey?: PaperAnswers // hiện đáp án đúng khi rê chuột vào ô sai
  /** đang nhập ĐÁP ÁN (phiếu Tiếng Anh: Phần B nhập đáp án chữ, không có cột điểm) */
  isKey?: boolean
}

const cellBase: CSSProperties = { border: '1px solid var(--border-strong)', padding: 4, textAlign: 'center', minWidth: 44 }
const headBase: CSSProperties = { ...cellBase, background: 'var(--primary-light)', fontWeight: 700, fontSize: 12.5 }
const inputBase: CSSProperties = {
  width: '100%',
  minWidth: 40,
  padding: '4px 2px',
  textAlign: 'center',
  fontWeight: 700,
  fontSize: 15,
  border: '1px solid transparent',
  background: 'transparent',
  margin: 0,
}

function cellStyle(id: CellId, flags?: Record<CellId, string>, correct?: Record<CellId, boolean>): CSSProperties {
  if (flags?.[id]) return { ...cellBase, background: '#fef3c7', outline: '2px solid #f59e0b', outlineOffset: -2 }
  if (correct && id in correct) return { ...cellBase, background: correct[id] ? '#dcfce7' : '#fee2e2' }
  return cellBase
}

export default function PaperAnswerGrid({ cfg, value, onChange, flags, correct, answerKey, isKey }: Props) {
  const ro = !onChange
  const eng = isEnglish(cfg)
  const names = partNames(cfg)
  const tip = (id: CellId, right: string) =>
    [flags?.[id], correct && correct[id] === false && answerKey ? `Đáp án: ${right || '(trống)'}` : '']
      .filter(Boolean)
      .join(' — ') || undefined

  const setP1 = (i: number, v: string) => {
    const p1 = [...value.p1]
    p1[i] = v || null
    onChange?.({ ...value, p1 })
  }
  const setP2 = (i: number, j: number, v: string) => {
    const p2 = value.p2.map((r) => [...r])
    p2[i][j] = v === 'Đ' ? true : v === 'S' ? false : null
    onChange?.({ ...value, p2 })
  }
  const setP3 = (i: number, v: string) => {
    const p3 = [...value.p3]
    // phiếu Tiếng Anh: giữ nguyên dấu cách khi đang gõ câu (chỉ bỏ khi ô trống)
    p3[i] = v.trim() ? (eng ? v : v.trim()) : null
    onChange?.({ ...value, p3 })
  }
  /** Phiếu Tiếng Anh: điểm giáo viên chấm câu Phần B thứ i ('' = để máy / chưa chấm) */
  const setScore = (i: number, v: string) => {
    const p3Score = Array.from({ length: cfg.n3 }, (_, k) => value.p3Score?.[k] ?? null)
    p3Score[i] = v === '' ? null : Number(v)
    onChange?.({ ...value, p3Score })
  }
  const pts = (x: number) => String(Math.round(x * 100) / 100).replace('.', ',')

  return (
    <div style={{ overflowX: 'auto' }}>
      {cfg.n1 > 0 && (
        <>
          <b>{eng ? `${names.p1}. Trắc nghiệm` : 'Phần 1.'}</b>
          <table style={{ borderCollapse: 'collapse', margin: '4px 0 12px' }}>
            <tbody>
              <tr>
                {value.p1.map((_, i) => (
                  <td key={i} style={headBase}>
                    Câu {i + 1}
                  </td>
                ))}
              </tr>
              <tr>
                {value.p1.map((v, i) => {
                  const id = `1.${i + 1}`
                  return (
                    <td key={i} style={cellStyle(id, flags, correct)} title={tip(id, answerKey?.p1[i] || '')}>
                      {ro ? (
                        <b>{v || ''}</b>
                      ) : (
                        <select value={v || ''} onChange={(e) => setP1(i, e.target.value)} style={inputBase}>
                          <option value=""></option>
                          {['A', 'B', 'C', 'D'].map((x) => (
                            <option key={x} value={x}>
                              {x}
                            </option>
                          ))}
                        </select>
                      )}
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </>
      )}

      {cfg.n2 > 0 && (
        <>
          <b>Phần 2.</b> <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>(Đ = Đúng, S = Sai)</span>
          <table style={{ borderCollapse: 'collapse', margin: '4px 0 12px' }}>
            <tbody>
              <tr>
                <td style={headBase}>Ý</td>
                {value.p2.map((_, i) => (
                  <td key={i} style={{ ...headBase, minWidth: 70 }}>
                    Câu {i + 1}
                  </td>
                ))}
              </tr>
              {TF_KEYS.map((k, j) => (
                <tr key={k}>
                  <td style={headBase}>{k})</td>
                  {value.p2.map((row, i) => {
                    const id = `2.${i + 1}${k}`
                    return (
                      <td key={i} style={cellStyle(id, flags, correct)} title={tip(id, tfLabel(answerKey?.p2[i]?.[j]))}>
                        {ro ? (
                          <b>{tfLabel(row[j])}</b>
                        ) : (
                          <select value={tfLabel(row[j])} onChange={(e) => setP2(i, j, e.target.value)} style={inputBase}>
                            <option value=""></option>
                            <option value="Đ">Đ</option>
                            <option value="S">S</option>
                          </select>
                        )}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {cfg.n3 > 0 && eng && (
        <>
          <b>{names.p3}. Tự luận</b>{' '}
          <span style={{ color: 'var(--muted)', fontSize: 12.5 }}>
            {isKey
              ? '(nhiều đáp án chấp nhận: ngăn bằng dấu |, VD "happiness | happyness")'
              : essayModeOf(cfg) === 'ai'
                ? '(chấm máy: so chữ AI đọc với đáp án; chọn điểm ở cột "GV chấm" để chấm tay câu đó)'
                : '(chấm tay: chọn điểm ở cột "GV chấm")'}
          </span>
          <table style={{ borderCollapse: 'collapse', margin: '4px 0 4px', width: '100%' }}>
            <tbody>
              <tr>
                <td style={{ ...headBase, minWidth: 54 }}>Câu</td>
                <td style={{ ...headBase, textAlign: 'left' }}>{isKey ? 'Đáp án' : 'Bài làm (chữ máy đọc / cô sửa)'}</td>
                {!isKey && answerKey && <td style={{ ...headBase, textAlign: 'left' }}>Đáp án</td>}
                {!isKey && <td style={{ ...headBase, minWidth: 96 }}>GV chấm</td>}
                {!isKey && answerKey && <td style={{ ...headBase, minWidth: 56 }}>Điểm</td>}
              </tr>
              {value.p3.map((v, i) => {
                const id = `3.${i + 1}`
                const t = value.p3Score?.[i]
                const pt = answerKey ? p3Point(value, answerKey, i, cfg) : null
                const st = cellStyle(id, flags, correct)
                return (
                  <tr key={i}>
                    <td style={{ ...headBase, background: st.background ?? headBase.background }}>
                      {p3No(cfg, i)}
                      {i < 4 ? <div style={{ fontWeight: 400, fontSize: 10.5 }}>word form</div> : null}
                    </td>
                    <td style={{ ...st, textAlign: 'left' }} title={flags?.[id]}>
                      {ro ? (
                        <span style={{ fontWeight: 600 }}>{v || <span className="muted">(trống)</span>}</span>
                      ) : (
                        <input
                          value={v || ''}
                          onChange={(e) => setP3(i, e.target.value)}
                          style={{ ...inputBase, textAlign: 'left', fontWeight: 600, fontSize: 14, minWidth: 220 }}
                          placeholder={isKey ? (i < 4 ? 'VD: happiness' : 'VD: If I were you, I would…') : ''}
                          spellCheck={false}
                        />
                      )}
                    </td>
                    {!isKey && answerKey && (
                      <td style={{ ...cellBase, textAlign: 'left', fontSize: 13, color: 'var(--muted)' }}>{answerKey.p3[i] || '—'}</td>
                    )}
                    {!isKey && (
                      <td style={cellBase}>
                        {ro ? (
                          <b>{typeof t === 'number' ? pts(t) : '—'}</b>
                        ) : (
                          <select
                            value={typeof t === 'number' ? String(t) : ''}
                            onChange={(e) => setScore(i, e.target.value)}
                            style={{ ...inputBase, fontSize: 13 }}
                            title="Điểm giáo viên chấm — luôn được ưu tiên hơn chấm máy"
                          >
                            <option value="">{essayModeOf(cfg) === 'ai' ? 'Máy chấm' : 'Chưa chấm'}</option>
                            <option value={String(cfg.p3)}>Đ · {pts(cfg.p3)}</option>
                            <option value="0">S · 0</option>
                          </select>
                        )}
                      </td>
                    )}
                    {!isKey && answerKey && (
                      <td style={{ ...cellBase, fontWeight: 700 }}>{pt ? (pt.graded ? pts(pt.pts) : '?') : ''}</td>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </>
      )}

      {cfg.n3 > 0 && !eng && (
        <>
          <b>Phần 3.</b>
          <table style={{ borderCollapse: 'collapse', margin: '4px 0 4px' }}>
            <tbody>
              <tr>
                {value.p3.map((_, i) => (
                  <td key={i} style={{ ...headBase, minWidth: 70 }}>
                    Câu {i + 1}
                  </td>
                ))}
              </tr>
              <tr>
                {value.p3.map((v, i) => {
                  const id = `3.${i + 1}`
                  return (
                    <td key={i} style={cellStyle(id, flags, correct)} title={tip(id, answerKey?.p3[i] || '')}>
                      {ro ? (
                        <b>{v || ''}</b>
                      ) : (
                        <input
                          value={v || ''}
                          onChange={(e) => setP3(i, e.target.value)}
                          style={{ ...inputBase, width: 70 }}
                          inputMode="decimal"
                        />
                      )}
                    </td>
                  )
                })}
              </tr>
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}
