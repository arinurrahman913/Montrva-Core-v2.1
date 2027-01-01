import { useEffect, useState } from 'react'

const jam = (t) => new Date(t * 1000).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })

export default function NewsStrip() {
  const [items, setItems] = useState([])

  useEffect(() => {
    let alive = true
    const load = () =>
      fetch('/api/news')
        .then((r) => (r.ok ? r.json() : []))
        .then((d) => alive && setItems(d))
        .catch(() => {})
    load()
    const id = setInterval(load, 300000)
    return () => {
      alive = false
      clearInterval(id)
    }
  }, [])

  return (
    <div className="news-strip">
      <div className="news-tab">NEWS</div>
      <div className="news-list">
        {items.length === 0 && <div className="news-row">Berita belum tersedia</div>}
        {items.map((n) => (
          <a className="news-row" key={n.url} href={n.url} target="_blank" rel="noreferrer" title={n.headline}>
            <span>{jam(n.datetime)}</span>
            <b>{n.headline}</b>
            <em>{n.source}</em>
          </a>
        ))}
      </div>
    </div>
  )
}
