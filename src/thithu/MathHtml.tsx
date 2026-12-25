/**
 * Hiển thị nội dung câu hỏi: HTML (từ Word hoặc giáo viên gõ) + công thức LaTeX $...$ / $$...$$ bằng MathJax
 * (MathJax đã nạp sẵn trong index.html). Lọc bỏ script / thuộc tính on* trước khi hiển thị.
 */
import { useEffect, useRef } from 'react'

// window.MathJax đã khai báo kiểu ở src/types (any)
type MJ = { typesetPromise?: (el?: HTMLElement[]) => Promise<void>; typesetClear?: (el?: HTMLElement[]) => void }
const mj = (): MJ | undefined => (window as unknown as { MathJax?: MJ }).MathJax

// Dựng công thức theo lô, lần lượt từng lô: MathJax không cho nhiều lượt typeset chạy chồng nhau
// (đề 22 câu có hàng trăm công thức — gọi chồng thì một số công thức không hiện).
const queue = new Set<HTMLElement>()
let running = false
let waited = 0
function typeset(el: HTMLElement) {
  queue.add(el)
  if (!running) {
    running = true
    window.setTimeout(flush, 10)
  }
}
async function flush(): Promise<void> {
  const M = mj()
  if (!M?.typesetPromise) {
    // MathJax chưa tải xong (mạng chậm): đợi tối đa 60 giây
    if (waited++ < 200) window.setTimeout(flush, 300)
    else running = false
    return
  }
  while (queue.size) {
    const els = [...queue].filter((e) => e.isConnected)
    queue.clear()
    if (!els.length) break
    try {
      M.typesetClear?.(els)
      await M.typesetPromise(els)
    } catch {
      // một công thức sai cú pháp không được làm hỏng các câu khác
      for (const e of els) await M.typesetPromise([e]).catch(() => {})
    }
  }
  running = false
}

const ALLOWED = new Set(['B', 'STRONG', 'I', 'EM', 'U', 'SUB', 'SUP', 'BR', 'P', 'DIV', 'SPAN', 'IMG', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'UL', 'OL', 'LI', 'CENTER', 'FONT', 'S', 'SMALL', 'MARK', 'HR'])

/**
 * Dấu "<" trong công thức ($a<b$, $0<x<1$) không phải thẻ HTML: đổi thành &lt; để trình duyệt không nuốt mất phần sau.
 * Chỉ giữ nguyên "<" khi nó mở đầu một thẻ định dạng viết đầy đủ.
 */
const TAG = '(?:b|strong|i|em|u|sub|sup|br|p|div|span|img|table|thead|tbody|tr|td|th|ul|ol|li|center|font|s|small|mark|hr)'
const LOOSE_LT = new RegExp(`<(?!/?${TAG}(?:\\s[^<>]*)?/?>)`, 'gi')
const HAS_TAG = new RegExp(`</?${TAG}(?:\\s[^<>]*)?/?>`, 'i')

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
  if (HAS_TAG.test(s)) return s.replace(LOOSE_LT, '&lt;')
  const esc = (t: string) => t.replace(/&(?!(?:lt|gt|amp|quot|nbsp|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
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
    if (/\$|\\[([]/.test(html || '')) typeset(el)
  }, [html])
  const Tag = (block ? 'div' : 'span') as 'div'
  return <Tag ref={ref} className={`tt-math ${className}`} />
}

