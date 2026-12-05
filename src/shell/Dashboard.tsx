/** Bảng điều khiển trung tâm: tìm kiếm không dấu + lưới phân hệ theo nhóm */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../cham-phieu/auth'
import Icon from './icons'
import { ART, CARD_BG } from './DashboardIcons'
import { GROUPS, MODULES, searchModules } from './modules'
import type { AppModule } from './modules'

function greeting(): string {
  const h = new Date().getHours()
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
}

function Card({ m }: { m: AppModule }) {
  const Art = ART[m.id]
  const body = (
    <>
      <span className="db-ic">
        <Icon name={m.icon} size={20} stroke={2.2} />
      </span>
      <b className="db-name">{m.title}</b>
      {m.status === 'soon' && <span className="db-tag soon">{m.phase || 'Sắp có'}</span>}
      {Art && (
        <span className="db-art" aria-hidden="true">
          <Art />
        </span>
      )}
    </>
  )
  const props = { className: `db-card ${m.status}`, title: m.desc, style: { background: CARD_BG[m.id] || '#fff' } }
  if (m.path.endsWith('/') && m.path !== '/')
    return (
      <a href={m.path} {...props}>
        {body}
      </a>
    )
  return (
    <Link to={m.path} {...props}>
      {body}
    </Link>
  )
}

function Group({ id, title, items }: { id: string; title: string; items: AppModule[] }) {
  return (
    <section className={`db-group g-${id}`}>
      <h2>{title}</h2>
      <div className="db-grid">
        {items.map((m) => (
          <Card key={m.id} m={m} />
        ))}
      </div>
    </section>
  )
}

export default function Dashboard() {
  const { teacher } = useAuth()
  const [q, setQ] = useState('')
  const box = useRef<HTMLInputElement>(null)

  // phím "/" hoặc Ctrl+K: nhảy vào ô tìm kiếm
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if ((e.key === '/' && tag !== 'INPUT' && tag !== 'TEXTAREA') || (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey))) {
        e.preventDefault()
        box.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const visible = useMemo(() => MODULES.filter((m) => !m.adminOnly || teacher?.is_admin), [teacher])
  const found = useMemo(() => searchModules(visible, q), [visible, q])
  const name = (teacher?.full_name || '').trim()

  return (
    <div className="db">
      <section className="db-hero">
        <div>
          <p className="db-hi">{greeting()}{name ? `, ${name}` : ''}</p>
          <h1>Hôm nay cô/thầy cần làm gì?</h1>
        </div>
        <label className="db-search">
          <Icon name="search" size={20} />
          <input
            ref={box}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setQ('')
            }}
            placeholder="Tìm tiện ích… (gõ không dấu: khbd, cham phieu)"
            aria-label="Tìm tiện ích"
          />
          {q ? (
            <button type="button" className="db-clear" onClick={() => setQ('')} aria-label="Xoá tìm kiếm">
              ×
            </button>
          ) : (
            <kbd>/</kbd>
          )}
        </label>
      </section>

      {q ? (
        <section className="db-group">
          <h2>
            Kết quả cho “{q}” <span>{found.length}</span>
          </h2>
          {found.length ? (
            <div className="db-grid db-found">
              {found.map((m) => (
                <Card key={m.id} m={m} />
              ))}
            </div>
          ) : (
            <p className="db-empty">Không thấy tiện ích phù hợp. Thử gõ ngắn hơn, ví dụ “phieu”, “giao an”.</p>
          )}
        </section>
      ) : (
        <>
          {GROUPS.filter((g) => g.id === 'soan-giang' || g.id === 'kiem-tra').map((g) => {
            const items = visible.filter((m) => m.group === g.id)
            return items.length ? <Group key={g.id} id={g.id} title={g.title} items={items} /> : null
          })}
          {/* Tiện ích dạy học + Quản trị: xếp cùng một hàng trên máy tính */}
          <div className="db-pair">
            {GROUPS.filter((g) => g.id === 'tien-ich' || g.id === 'quan-tri').map((g) => {
              const items = visible.filter((m) => m.group === g.id)
              return items.length ? <Group key={g.id} id={g.id} title={g.title} items={items} /> : null
            })}
          </div>
        </>
      )}
    </div>
  )
}
