// Công thức gõ bằng Equation có sẵn của Word (OMML) → LaTeX.
// Nút XML dạng preserveOrder của fast-xml-parser: { [tag]: con[], ':@': {thuộc tính} } hoặc { '#text': '…' }
export type XNode = Record<string, any>

export const tagOf = (n: XNode): string => {
  for (const k of Object.keys(n)) if (k !== ':@') return k
  return ''
}
export const kids = (n: XNode | undefined): XNode[] => {
  const v = n && n[tagOf(n)]
  return Array.isArray(v) ? v : []
}
export const attr = (n: XNode | undefined, name: string): string | undefined => n?.[':@']?.[`@_${name}`]
export const child = (n: XNode | undefined, tag: string): XNode | undefined => kids(n).find((c) => tagOf(c) === tag)
export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&')
}

const SYM: Record<string, string> = {
  '−': '-', '–': '-', '×': '\\times ', '·': '\\cdot ', '⋅': '\\cdot ', '÷': '\\div ', '±': '\\pm ', '∓': '\\mp ', '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '≡': '\\equiv ', '∼': '\\sim ',
  '∞': '\\infty ', '∈': '\\in ', '∉': '\\notin ', '⊂': '\\subset ', '⊆': '\\subseteq ', '∪': '\\cup ', '∩': '\\cap ', '∅': '\\varnothing ', '∀': '\\forall ', '∃': '\\exists ', '→': '\\to ', '⇒': '\\Rightarrow ', '⇔': '\\Leftrightarrow ',
  '⟺': '\\Leftrightarrow ', '⟹': '\\Rightarrow ', '∥': '\\parallel ', '⊥': '\\perp ', '°': '^{\\circ}', '∘': '\\circ ', '…': '\\ldots ', '⋯': '\\cdots ', '△': '\\triangle ', '∆': '\\Delta ', '∠': '\\angle ', '′': "'", '∖': '\\setminus ',
  α: '\\alpha ', β: '\\beta ', γ: '\\gamma ', δ: '\\delta ', ε: '\\varepsilon ', θ: '\\theta ', λ: '\\lambda ', μ: '\\mu ', π: '\\pi ', ρ: '\\rho ', σ: '\\sigma ', φ: '\\varphi ', ϕ: '\\phi ', ω: '\\omega ', Δ: '\\Delta ', Ω: '\\Omega ', Σ: '\\Sigma ',
  ℝ: '\\mathbb{R}', ℕ: '\\mathbb{N}', ℤ: '\\mathbb{Z}', ℚ: '\\mathbb{Q}', ℂ: '\\mathbb{C}', '%': '\\%', '&': '\\&', '#': '\\#', '{': '\\{', '}': '\\}', '\u2061': '', '\u200b': '', '\u00a0': ' ',
}
const NARY: Record<string, string> = { '∑': '\\sum', '∫': '\\int', '∬': '\\iint', '∭': '\\iiint', '∮': '\\oint', '∏': '\\prod', '⋃': '\\bigcup', '⋂': '\\bigcap' }
const ACC: Record<string, string> = { '⃗': '\\overrightarrow', '→': '\\overrightarrow', '̂': '\\widehat', '^': '\\widehat', '̅': '\\overline', '¯': '\\overline', '̃': '\\widetilde', '~': '\\widetilde', '̇': '\\dot', '̈': '\\ddot' }
const FN = /^(sin|cos|tan|cot|log|ln|lim|max|min|exp|det|gcd)$/

const text = (s: string) => {
  let o = ''
  // chữ in nghiêng/đậm toán học (𝑥, 𝐴…) → chữ thường; chữ có dấu tiếng Việt → \text{}
  for (const ch of s.normalize('NFC')) o += SYM[ch] ?? ch.normalize('NFKC')
  return o.replace(/[\u00c0-\u1ef9]+(?:[\p{L} ]*[\p{L}])?/gu, (m) => `\\text{${m}}`)
}
const val = (pr: XNode | undefined, tag: string, dflt: string) => {
  const n = child(pr, tag)
  if (!n) return dflt
  const v = attr(n, 'm:val')
  return v === undefined ? dflt : decodeEntities(v)
}
const seq = (n: XNode | undefined): string => kids(n).map(one).join('')
const delim = (c: string) => (c === '' ? '.' : c === '{' ? '\\{' : c === '}' ? '\\}' : c === '⟨' ? '\\langle ' : c === '⟩' ? '\\rangle ' : c === '‖' ? '\\|' : c)

function one(n: XNode): string {
  const t = tagOf(n)
  const e = () => seq(child(n, 'm:e'))
  switch (t) {
    case 'm:r': {
      const s = kids(n).filter((c) => tagOf(c) === 'm:t').map((c) => kids(c).map((x) => decodeEntities(String(x['#text'] ?? ''))).join('')).join('')
      return FN.test(s.trim()) ? `\\${s.trim()} ` : text(s)
    }
    case 'm:f': {
      const bar = val(child(n, 'm:fPr'), 'm:type', 'bar')
      const a = seq(child(n, 'm:num'))
      const b = seq(child(n, 'm:den'))
      return bar === 'noBar' ? `\\genfrac{}{}{0pt}{}{${a}}{${b}}` : `\\dfrac{${a}}{${b}}`
    }
    case 'm:rad': {
      const d = seq(child(n, 'm:deg')).trim()
      return d ? `\\sqrt[${d}]{${e()}}` : `\\sqrt{${e()}}`
    }
    case 'm:sSup': return `{${e()}}^{${seq(child(n, 'm:sup'))}}`
    case 'm:sSub': return `{${e()}}_{${seq(child(n, 'm:sub'))}}`
    case 'm:sSubSup': return `{${e()}}_{${seq(child(n, 'm:sub'))}}^{${seq(child(n, 'm:sup'))}}`
    case 'm:sPre': return `{}_{${seq(child(n, 'm:sub'))}}^{${seq(child(n, 'm:sup'))}}{${e()}}`
    case 'm:d': {
      const pr = child(n, 'm:dPr')
      const es = kids(n).filter((c) => tagOf(c) === 'm:e').map(seq)
      return `\\left${delim(val(pr, 'm:begChr', '('))}${es.join(val(pr, 'm:sepChr', '|'))}\\right${delim(val(pr, 'm:endChr', ')'))}`
    }
    case 'm:nary': {
      const c = val(child(n, 'm:naryPr'), 'm:chr', '∫')
      const lo = seq(child(n, 'm:sub'))
      const hi = seq(child(n, 'm:sup'))
      return `${NARY[c] || text(c)}${lo ? `_{${lo}}` : ''}${hi ? `^{${hi}}` : ''}{${e()}}`
    }
    case 'm:func': return `${seq(child(n, 'm:fName'))}{${e()}}`
    case 'm:limLow': {
      const b = e()
      return /\\(lim|max|min)\s*$/.test(b) ? `${b.trim()}_{${seq(child(n, 'm:lim'))}}` : `\\underset{${seq(child(n, 'm:lim'))}}{${b}}`
    }
    case 'm:limUpp': return `\\overset{${seq(child(n, 'm:lim'))}}{${e()}}`
    case 'm:bar': return val(child(n, 'm:barPr'), 'm:pos', 'bot') === 'top' ? `\\overline{${e()}}` : `\\underline{${e()}}`
    case 'm:acc': return `${ACC[val(child(n, 'm:accPr'), 'm:chr', '̂')] || '\\widehat'}{${e()}}`
    case 'm:groupChr': return val(child(n, 'm:groupChrPr'), 'm:chr', '⏟') === '→' ? `\\overrightarrow{${e()}}` : `\\underbrace{${e()}}`
    case 'm:m': {
      const rows = kids(n).filter((c) => tagOf(c) === 'm:mr').map((r) => kids(r).filter((c) => tagOf(c) === 'm:e').map(seq).join(' & '))
      return `\\begin{matrix}${rows.join(' \\\\ ')}\\end{matrix}`
    }
    case 'm:eqArr': return `\\begin{array}{l}${kids(n).filter((c) => tagOf(c) === 'm:e').map((r) => seq(r).replace(/\\&/g, '')).join(' \\\\ ')}\\end{array}`
    default:
      // thẻ định dạng (…Pr) không chứa nội dung; thẻ bọc khác (m:box, w:ins…) → đi tiếp vào trong
      return t === '#text' || /Pr$/.test(t) ? '' : seq(n)
  }
}

/** Nhận nút <m:oMath>, trả LaTeX (không kèm dấu $) */
export const ommlToLatex = (oMath: XNode): string => seq(oMath).replace(/[ \t\n]+/g, ' ').trim()
