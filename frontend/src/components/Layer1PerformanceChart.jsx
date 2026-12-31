// Pembanding multi-aset vs Layer Score. Panel atas: perubahan harga (%) sejak
// awal jendela. Panel bawah: Layer Score (0-100). Sumbu tanggal sama.
import { useEffect, useState } from 'react'

const W = 640
const COLOR = {
  'S&P 500': '#ff5c72', Nasdaq: '#3fd8ff', Dow: '#b48cff', 'Russell 2000': '#ff9a3c',
  VIX: '#ffffff', DXY: '#2ee59d', 'Yield 10Y': '#ffd166', Emas: '#c9a227', Bitcoin: '#f472b6',
}

export default function Layer1PerformanceChart({ layerHistory }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState(false)
  const [on, setOn] = useState(['S&P 500', 'Nasdaq', 'Russell 2000'])
  const [days, setDays] = useState(30)

  useEffect(() => {
    fetch('/api/benchmarks')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setData)
      .catch(() => setError(true))
  }, [])

  const rows = (layerHistory || []).filter((e) => Number.isFinite(e.final_score)).slice(-days)
  const message = error ? 'Data pembanding gagal dimuat.' : !data ? 'Memuat data pembanding…'
    : rows.length < 2 ? 'Riwayat Layer Score belum cukup.' : null

  // harga penutupan terakhir pada/sebelum tanggal itu (akhir pekan ikut hari bursa sebelumnya)
  const closeAt = (series, date) => {
    let last = null
    for (const [d, c] of series) {
      if (d > date) break
      last = c
    }
    return last
  }
  const lines = message ? [] : on.filter((n) => data[n]?.length).map((name) => {
    const px = rows.map((r) => closeAt(data[name], r.date))
    const base = px.find((v) => v != null)
    return { name, values: px.map((v) => (v == null ? null : (v / base - 1) * 100)) }
  })
  const all = lines.flatMap((l) => l.values).filter((v) => v != null)
  const max = Math.max(1, ...all)
  const min = Math.min(-1, ...all)
  const x = (i) => (i / Math.max(1, rows.length - 1)) * W
  const path = (values, y) => values
    .map((v, i) => (v == null ? null : `${x(i).toFixed(1)},${y(v).toFixed(1)}`))
    .filter(Boolean).join(' ')
  const yPct = (v) => 8 + ((max - v) / (max - min)) * 134
  const yScore = (v) => 6 + (1 - v / 100) * 68

  return (
    <div className="chart-card">
      <div className="chart-title">Pasar vs Layer Score</div>
      <div className="cmp-bar">
        {Object.keys(COLOR).map((n) => (
          <button key={n} type="button" aria-pressed={on.includes(n)} disabled={data && !data[n]?.length}
            style={on.includes(n) ? { borderColor: COLOR[n], color: COLOR[n] } : undefined}
            onClick={() => setOn(on.includes(n) ? on.filter((a) => a !== n) : [...on, n])}>
            {n}
          </button>
        ))}
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" aria-pressed={days === d} className={days === d ? 'cmp-on' : ''}
            onClick={() => setDays(d)}>{d}D</button>
        ))}
      </div>
      {message ? <p className="l1-trend-empty">{message}</p> : (
        <>
          <div className="cmp-label">Perubahan harga · skala {min.toFixed(1)}% s/d +{max.toFixed(1)}%</div>
          <svg viewBox={`0 0 ${W} 150`} width="100%" height="150" preserveAspectRatio="none">
            <line x1="0" x2={W} y1={yPct(0)} y2={yPct(0)} stroke="#556" strokeDasharray="3 4" />
            {lines.map((l) => (
              <polyline key={l.name} points={path(l.values, yPct)} fill="none" stroke={COLOR[l.name]}
                strokeWidth="2" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          <div className="cmp-label">Layer Score · 0–100 (garis putus = 50)</div>
          <svg viewBox={`0 0 ${W} 80`} width="100%" height="80" preserveAspectRatio="none">
            <line x1="0" x2={W} y1={yScore(50)} y2={yScore(50)} stroke="#556" strokeDasharray="3 4" />
            <polyline points={path(rows.map((r) => r.final_score), yScore)} fill="none" stroke="#FFA028"
              strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <div className="cmp-label">{rows[0].date} → {rows[rows.length - 1].date} · {rows.length} catatan</div>
          <div className="cmp-stats">
            <span style={{ color: '#FFA028' }}>Layer {rows[rows.length - 1].final_score.toFixed(0)}</span>
            {lines.map((l) => {
              const v = l.values[l.values.length - 1]
              return v == null ? null : (
                <span key={l.name} style={{ color: COLOR[l.name] }}>{l.name} {v > 0 ? '+' : ''}{v.toFixed(2)}%</span>
              )
            })}
          </div>
        </>
      )}
    </div>
  )
}
