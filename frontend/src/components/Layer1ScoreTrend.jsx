// Tren LayerScore dari waktu ke waktu. Awalnya cuma garis auto-scale tanpa
// konteks; pasca-revisi UX ditambah: rentang 7D/30D/90D, moving average 7
// hari, background 4 zona regime (skala tetap 0-100), dan tooltip per titik
// (skor, driver & drag terbesar, confidence). Data dari
// dashboard/data/layer1_history.json (satu entry/hari, ditulis refresh script).
import { useState } from 'react'
import { prettyLabel } from '../format'

const W = 640
const H = 150
const PAD_Y = 12

const RANGES = [
  { k: 7, label: '7D' },
  { k: 30, label: '30D' },
  { k: 90, label: '90D' },
]

function fmtDate(iso) {
  // Tanggal kalender polos (UTC) — paksa timeZone UTC agar tak mundur 1 hari di zona negatif.
  return new Date(iso).toLocaleDateString('id-ID', { day: '2-digit', month: 'short', timeZone: 'UTC' })
}

function movingAvg(vals, w) {
  return vals.map((_, i) => {
    if (i < w - 1) return null
    let s = 0
    for (let j = i - w + 1; j <= i; j++) s += vals[j]
    return s / w
  })
}

export default function Layer1ScoreTrend({ history }) {
  const all = Array.isArray(history) ? history : []
  const [range, setRange] = useState(30)
  const [hover, setHover] = useState(null)

  if (all.length < 2) {
    return (
      <div className="chart-card l1-trend">
        <div className="chart-title">Tren Layer Score</div>
        <p className="l1-trend-empty">
          Histori baru mulai dikumpulkan (
          {all.length === 0 ? 'belum ada data' : '1 hari tercatat'}
          ) — grafik tren muncul setelah beberapa hari refresh berjalan.
        </p>
      </div>
    )
  }

  const entries = all.slice(-range)
  const n = entries.length
  const vals = entries.map((e) => e.final_score)
  const maW = Math.min(7, n)
  const ma7 = movingAvg(vals, maW)

  // Open = skor catatan sebelumnya, close = skor hari itu (satu nilai per hari, jadi tanpa sumbu).
  const offset = all.length - n
  const opens = entries.map((e, i) => (offset + i > 0 ? all[offset + i - 1].final_score : e.final_score))

  // Skala mengikuti data supaya candle terbaca.
  const lo = Math.max(0, Math.floor((Math.min(...vals, ...opens) - 5) / 5) * 5)
  const hi = Math.min(100, Math.ceil((Math.max(...vals, ...opens) + 5) / 5) * 5)
  const y = (v) => PAD_Y + (H - 2 * PAD_Y) * (1 - (v - lo) / (hi - lo || 1))
  const xPx = (i) => ((i + 0.5) / n) * W
  const xPct = (i) => ((i + 0.5) / n) * 100
  const ticks = [0, 1, 2, 3, 4].map((k) => lo + ((hi - lo) * k) / 4)
  const barW = Math.max(2, (W / n) * 0.65)

  const maPts = ma7.map((v, i) => (v == null ? null : `${xPx(i).toFixed(1)},${y(v).toFixed(1)}`)).filter(Boolean)
  const maLine = maPts.length > 1 ? 'M' + maPts.join(' L') : ''

  const first = vals[0]
  const last = vals[n - 1]
  const delta = last - first
  const dir = delta > 1 ? 'up' : delta < -1 ? 'down' : 'flat'
  const deltaColor = dir === 'up' ? 'var(--good)' : dir === 'down' ? 'var(--bad)' : 'var(--gold-hi)'
  const arrow = dir === 'up' ? '▲' : dir === 'down' ? '▼' : '◆'

  const h = hover != null ? entries[hover] : null

  return (
    <div className="chart-card l1-trend l1-term">
      <div className="chart-title l1-trend-head">
        <span>Tren Layer Score</span>
        <div className="l1-trend-ctrl">
          <span className="l1-trend-delta" style={{ color: deltaColor }}>
            {arrow} {delta >= 0 ? '+' : ''}
            {delta.toFixed(1)} vs {fmtDate(entries[0].date)}
          </span>
          <div className="l1-trend-tabs">
            {RANGES.map((r) => (
              <button key={r.k} className={`l1-trend-tab${range === r.k ? ' on' : ''}`} onClick={() => setRange(r.k)}>
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="l1-term-body">
      <div className="l1-trend-plot" onMouseLeave={() => setHover(null)}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" height={H} preserveAspectRatio="none" style={{ display: 'block' }}>
          {ticks.map((t) => (
            <line key={t} x1="0" x2={W} y1={y(t)} y2={y(t)} stroke="#333" strokeDasharray="2 3" />
          ))}
          {vals.map((v, i) => (
            <rect
              key={i}
              x={xPx(i) - barW / 2}
              y={Math.min(y(v), y(opens[i]))}
              width={barW}
              height={Math.max(2, Math.abs(y(v) - y(opens[i])))}
              fill={v >= opens[i] ? '#00d26a' : '#ff4d4d'}
            />
          ))}
          {maLine && <path d={maLine} fill="none" stroke="#4fc3ff" strokeWidth="1.5" strokeDasharray="5 3" />}
          <line x1="0" x2={W} y1={y(last)} y2={y(last)} stroke="#ffd23f" strokeOpacity=".45" />
          {h && <line x1={xPx(hover)} y1={PAD_Y} x2={xPx(hover)} y2={H} stroke="rgba(255,255,255,.25)" strokeWidth="1" />}
        </svg>

        {/* Zona hover transparan per titik → tooltip */}
        <div className="l1-trend-hovers">
          {entries.map((e, i) => (
            <div
              key={i}
              className="l1-trend-hz"
              style={{ left: `${xPct(i)}%` }}
              onMouseEnter={() => setHover(i)}
            />
          ))}
        </div>

        {h && (
          <div className="l1-trend-tip" style={{ left: `${xPct(hover)}%` }}>
            <div className="l1-trend-tip-date">{fmtDate(h.date)}{h.band_label ? ` · ${h.band_label}` : ''}</div>
            <div className="l1-trend-tip-grid">
              <span>Score</span><b>{h.final_score.toFixed(1)}</b>
              {h.top_driver && (<><span>Driver</span><b>{prettyLabel(h.top_driver.component)}</b></>)}
              {h.top_drag && (<><span>Drag</span><b>{prettyLabel(h.top_drag.component)}</b></>)}
              {h.confidence_score != null && (<><span>Confidence</span><b>{h.confidence_score.toFixed(0)}%</b></>)}
            </div>
          </div>
        )}
      </div>

      <div className="l1-term-axis">
        {ticks.map((t) => (
          <span key={t} style={{ top: y(t) }}>{Math.round(t)}</span>
        ))}
        <b style={{ top: y(last) }}>{last.toFixed(0)}</b>
      </div>
      </div>

      <div className="l1-trend-legend">
        <span style={{ color: '#00d26a' }}>▮ Naik</span>
        <span style={{ color: '#ff4d4d' }}>▮ Turun</span>
        <span><i className="ln blue" /> MA{maW}</span>
        <span className="l1-trend-legend-sep">{n} hari · skala {lo}–{hi}</span>
      </div>
    </div>
  )
}
