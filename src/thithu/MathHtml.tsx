/**
 * Hiển thị nội dung câu hỏi: HTML (từ Word hoặc giáo viên gõ) + công thức LaTeX $...$ / $$...$$ bằng MathJax
 * (MathJax đã nạp sẵn trong index.html). Lọc bỏ script / thuộc tính on* trước khi hiển thị.
 */
import { useEffect, useRef } from 'react'

// window.MathJax đã khai báo kiểu ở src/types (any)
type MJ = { typesetPromise?: (el?: HTMLElement[]) => Promise<void>; typesetClear?: (el?: HTMLElement[]) => void }
const mj = (): MJ | undefined => (window as unknown as { MathJax?: MJ }).MathJax

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'SUB', 'SUP', 'BR', 'P', 'DIV', 'SPAN', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'UL', 'OL', 'LI', 'CENTER', 'FONT', 'S', 'SMALL', 'MARK', 'HR'])

/** Lọc HTML: chỉ giữ thẻ định dạng cơ bản + ảnh (data:/https:), bỏ mọi script và sự kiện */
export function sanitize(html: string): string {
  if (typeof DOMParser === 'undefined') return html
  const doc = new DOMParser().parseFromString(`<div>${html || ''}</div>`, 'text/html')
  const walk = (el: Element) => {
    for (const c of [...el.children]) {
      if (!ALLOWED.has(c.tagName)) {
        if (['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'LINK', 'META'].includes(c.tagName)) c.remove()
        else c.replaceWith(...c.childNodes)
        continue
      }
      for (const a of [...c.attributes]) {
        const n = a.name.toLowerCase()
        if (n.startsWith('on')) c.removeAttribute(a.name)
        else if (c.tagName === 'IMG' && n === 'src' && !/^(data:image\/|https:\/\/)/i.test(a.value)) c.removeAttribute(a.name)
        else if (!['src', 'alt', 'width', 'height', 'style', 'colspan', 'rowspan', 'align', 'class'].includes(n)) c.removeAttribute(a.name)
        else if (n === 'style' && /url\(|expression/i.test(a.value)) c.removeAttribute(a.name)
      }
      walk(c)
    }
  }
  const root = doc.body.firstElementChild as Element
  walk(root)
  return root.innerHTML
}

/** Chuyển văn bản thường giáo viên gõ (xuống dòng, **đậm**, bảng | a | b |) sang HTML nếu chưa phải HTML */
export function textToHtml(s: string): string {
  if (/<\/?(p|div|br|table|img|b|strong|i|em|span|sub|sup)\b/i.test(s)) return s
  const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  const lines = s.split('\n')
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    if (/^\s*\|.*\|\s*$/.test(lines[i])) {
      const rows: string[] = []
      while (i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i])) {
        if (!/^\s*\|[\s:|-]+\|\s*$/.test(lines[i])) rows.push(lines[i])
        i++
      }
      out.push(
        '<table class="tt-tbl">' +
          rows.map((r, k) => '<tr>' + r.trim().slice(1, -1).split('|').map((c) => (k === 0 ? `<th>${esc(c.trim())}</th>` : `<td>${esc(c.trim())}</td>`)).join('') + '</tr>').join('') +
          '</table>',
      )
      continue
    }
    out.push(esc(lines[i]).replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>'))
    i++
  }
  return out.join('<br>').replace(/(<\/table>)<br>/g, '$1')
}

export default function MathHtml({ html, className = '', block = false }: { html: string; className?: string; block?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const last = useRef<string | null>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || last.current === html) return
    last.current = html
    el.innerHTML = sanitize(textToHtml(html || ''))
    const t = window.setTimeout(() => {
      const M = mj()
      if (!ref.current || !M?.typesetPromise) return
      M.typesetClear?.([ref.current])
      M.typesetPromise([ref.current]).catch(() => {})
    }, 10)
    return () => window.clearTimeout(t)
  }, [html])
  const Tag = (block ? 'div' : 'span') as 'div'
  return <Tag ref={ref} className={`tt-math ${className}`} />
}

