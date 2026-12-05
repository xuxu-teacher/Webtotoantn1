/** Bảng điều khiển trung tâm: tìm kiếm không dấu + lưới phân hệ theo nhóm */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../cham-phieu/auth'
import Icon from './icons'
import { GROUPS, MODULES, searchModules } from './modules'
import type { AppModule } from './modules'

function greeting(): string {
  const h = new Date().getHours()
  return h < 11 ? 'Chào buổi sáng' : h < 14 ? 'Chào buổi trưa' : h < 18 ? 'Chào buổi chiều' : 'Chào buổi tối'
}

function Card({ m }: { m: AppModule }) {
  const body = (
    <>
      <span className={`db-ic g-${m.group}`}>
        <Icon name={m.icon} size={24} />
      </span>
      <span className="db-txt">
        <b>{m.title}</b>
        <small>{m.desc}</small>
      </span>
      {m.status === 'soon' ? <span className="db-tag soon">{m.phase || 'Sắp có'}</span> : <span className="db-go">→</span>}
    </>
  )
  if (m.path.endsWith('/') && m.path !== '/')
    return (
      <a href={m.path} className={`db-card ${m.status}`}>
        {body}
      </a>
    )
  return (
    <Link to={m.path} className={`db-card ${m.status}`}>
      {body}
    </Link>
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
            <div className="db-grid">
              {found.map((m) => (
                <Card key={m.id} m={m} />
              ))}
            </div>
          ) : (
            <p className="db-empty">Không thấy tiện ích phù hợp. Thử gõ ngắn hơn, ví dụ “phieu”, “giao an”.</p>
          )}
        </section>
      ) : (
        GROUPS.map((g) => {
          const items = visible.filter((m) => m.group === g.id)
          if (!items.length) return null
          return (
            <section className="db-group" key={g.id}>
              <h2>{g.title}</h2>
              <div className="db-grid">
                {items.map((m) => (
                  <Card key={m.id} m={m} />
                ))}
              </div>
            </section>
          )
        })
      )}
    </div>
  )
}
