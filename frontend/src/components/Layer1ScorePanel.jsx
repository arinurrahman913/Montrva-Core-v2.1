// Popup Layer Score gaya terminal: posisi rezim, atribusi per faktor, bukti historis.
import { useEffect, useState } from 'react'
import { api } from '../api'
import Conviction from './Conviction'
import { prettyLabel } from '../format'
import './layer1score.css'

// Hasil backtest akhir bulan 2012-2026 (scripts/backtest_layer1.py). Angka tetap,
// perbarui manual kalau backtest dijalankan ulang. Tabel rezim: model v1.3.
const EVIDENCE = [
  ['Risk-Off', 8, -3.76, 1.96],
  ['Neutral', 27, -3.94, 0.28],
  ['Neutral Positive', 57, -2.75, 1.39],
  ['Risk-On', 87, -1.82, 1.22],
]
const signed = (x, d = 2) => `${x > 0.004 ? '+' : x < -0.004 ? '−' : ''}${Math.abs(x).toFixed(d)}`

function Trend({ history }) {
  if (history.length < 2) return <small>Riwayat skor belum cukup untuk grafik.</small>
  const y = (v) => 165 - v * 1.6
  const pts = history.map((e, i) => `${30 + (i * 500) / (history.length - 1)},${y(e.final_score)}`).join(' ')
  return (
    <>
      <svg viewBox="0 0 560 175" role="img" aria-label="Tren Layer Score">
        {[35, 50, 65].map((v) => <g key={v}><line x1="30" x2="530" y1={y(v)} y2={y(v)} className="l1s-grid" /><text x="4" y={y(v) + 4}>{v}</text></g>)}
        <polyline points={pts} fill="none" stroke="#ffa028" strokeWidth="2.5" />
      </svg>
      <small>{history[0].date} s.d. {history.at(-1).date} · {history.length} catatan</small>
    </>
  )
}

function Waterfall({ rows, score }) {
  const top = [...rows].sort((a, b) => Math.abs(b.points) - Math.abs(a.points)).slice(0, 6).sort((a, b) => b.points - a.points)
  const rest = score - 50 - top.reduce((s, r) => s + r.points, 0)
  const steps = [...top.map((r) => [prettyLabel(r.component), r.points]), ['Lainnya', rest]]
  let run = 50
  const bars = steps.map(([name, p]) => ({ name, p, from: run, to: (run += p) }))
  const all = [50, score, ...bars.flatMap((b) => [b.from, b.to])]
  const lo = Math.min(...all) - 4, hi = Math.max(...all) + 2
  const y = (v) => 20 + ((hi - v) / (hi - lo)) * 150
  const cols = [{ name: 'Netral', from: lo, to: 50, fill: '#8a93a0', label: '50' }, ...bars.map((b) => ({ ...b, fill: b.p >= 0 ? '#2ee59d' : '#ff5c5c', label: signed(b.p, 1) })), { name: 'Skor', from: lo, to: score, fill: '#ffa028', label: score.toFixed(1) }]
  const w = 560 / cols.length
  return (
    <svg viewBox="0 0 560 195" role="img" aria-label={`Jembatan skor dari 50 ke ${score.toFixed(1)}`}>
      {cols.map((c, i) => (
        <g key={c.name} textAnchor="middle">
          <title>{c.name}</title>
          <rect x={i * w + 8} width={w - 16} y={y(Math.max(c.from, c.to))} height={Math.max(1, Math.abs(y(c.from) - y(c.to)))} fill={c.fill} />
          <text x={i * w + w / 2} y={y(Math.max(c.from, c.to)) - 4}>{c.label}</text>
          <text x={i * w + w / 2} y="188">{c.name.slice(0, 9)}</text>
        </g>
      ))}
    </svg>
  )
}

function Evidence({ band }) {
  return (
    <svg viewBox="0 0 440 190" role="img" aria-label="Rata-rata drawdown dan return satu bulan per rezim">
      <line x1="0" x2="440" y1="80" y2="80" className="l1s-grid" />
      {EVIDENCE.map(([name, n, dd, ret], i) => (
        <g key={name} transform={`translate(${i * 110},0)`} textAnchor="middle">
          {name === band && <rect width="110" height="190" fill="#ffa028" opacity=".14" />}
          <rect x="22" y="80" width="30" height={-dd * 20} fill="#ff5c5c" />
          <rect x="58" y={80 - ret * 20} width="30" height={ret * 20} fill="#2ee59d" />
          <text x="37" y={94 - dd * 20}>{signed(dd)}</text>
          <text x="73" y={75 - ret * 20}>{signed(ret)}</text>
          <text x="55" y="184">{name.replace('Neutral Positive', 'Neutral+')} ({n})</text>
        </g>
      ))}
    </svg>
  )
}

export default function Layer1ScorePanel({ ls }) {
  const [history, setHistory] = useState([])
  useEffect(() => {
    api.layer1History().then((d) => setHistory(Array.isArray(d) ? d : [])).catch(() => {})
  }, [])
  if (!ls) return <p className="narrative">Layer Score tidak tersedia: data layak belum cukup.</p>
  const total = ls.contributions.reduce((s, c) => s + c.weight, 0)
  const rows = ls.contributions
    .map((c) => ({ ...c, points: ((c.score - 50) * c.weight) / total }))
    .sort((a, b) => b.points - a.points)
  const score = ls.final_score
  const next = score < 35 ? ['Neutral', 35] : score < 50 ? ['Neutral Positive', 50] : score <= 65 ? ['Risk-On', 65] : null
  const floor = score > 65 ? ['Neutral Positive', 65] : score >= 50 ? ['Neutral', 50] : score >= 35 ? ['Risk-Off', 35] : null
  const now = EVIDENCE.find(([name]) => name === ls.band_label)
  const up = rows.filter((r) => r.points > 0).slice(0, 3)
  const down = rows.filter((r) => r.points < 0).reverse().slice(0, 3)
  const names = (list) => list.map((r) => `${prettyLabel(r.component)} (${r.score.toFixed(0)})`).join(', ') || 'tidak ada'
  const stance = score > 65 ? 'Kondisi mendukung aset berisiko.' : score >= 50 ? 'Konstruktif, tetapi terbatas.' : score >= 35 ? 'Netral cenderung defensif.' : 'Defensif: tekanan risiko dominan.'

  return (
    <div className="l1s">
      <div className="l1s-kpi">
        <section><h3>Skor komposit</h3><strong>{score.toFixed(1)}</strong><small>{signed(score - 50, 1)} dari netral · model v{ls.formula_version}</small></section>
        <section><h3>Rezim</h3><strong>{ls.band_label}</strong><small>{floor ? `Bantalan ke ${floor[0]}: ${(score - floor[1]).toFixed(1)} poin` : 'Zona terbawah'}</small></section>
        <section><h3>{next ? `Jarak ke ${next[0]}` : 'Posisi'}</h3><strong>{next ? (next[1] - score).toFixed(1) : 'Teratas'}</strong><small>poin</small></section>
        <section><h3>Drawdown historis</h3><strong className="down">{now ? `${signed(now[2])}%` : '—'}</strong><small>{now ? `Rata-rata 1 bulan, ${now[1]} sampel` : ''}</small></section>
      </div>

      <Conviction ls={ls} history={history} />

      <div className="l1s-two">
        <section><h3>Tren skor</h3><Trend history={history} /></section>
        <section><h3>Jembatan skor dari netral 50</h3><Waterfall rows={rows} score={score} /></section>
      </div>

      <div className="l1s-two">
        <section>
          <h3>Papan faktor</h3>
          <table>
            <thead><tr><th>Faktor</th><th>Skor</th><th>Bobot</th><th>Posisi 0–100</th><th>Poin</th></tr></thead>
            <tbody>
              {rows.map((r) => {
                const tone = r.points > 0 ? 'up' : r.points < 0 ? 'down' : ''
                return (
                  <tr key={r.component}>
                    <td>{prettyLabel(r.component)}</td><td>{r.score.toFixed(0)}</td><td>{((r.weight / total) * 100).toFixed(0)}%</td>
                    <td className={tone}><span className="l1s-meter"><i style={{ width: `${r.score}%` }} /></span></td>
                    <td className={tone}>{signed(r.points)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {ls.excluded?.length > 0 && <small>Tidak dihitung (gagal atau basi): {ls.excluded.map((e) => prettyLabel(e)).join(', ')}.</small>}
        </section>
        <section>
          <h3>Historis per rezim · 2012–2026</h3>
          <Evidence band={ls.band_label} />
          <small>Merah: drawdown. Hijau: return. Rata-rata 1 bulan (%) dari 179 akhir bulan, model v1.3 (11 dari 15 komponen); jumlah sampel dalam kurung. Risk-Off hanya 8 sampel.</small>
          <h3 className="l1s-sub">Catatan analis</h3>
          <p><b>{stance}</b></p>
          <p>Penopang utama: {names(up)}.</p>
          <p>Risiko utama: {names(down)}.</p>
          <p>Pantau: {next && `naik ke ${next[0]} butuh ${(next[1] - score).toFixed(1)} poin`}{next && floor && '; '}{floor && `turun ke ${floor[0]} jika skor kehilangan lebih dari ${(score - floor[1]).toFixed(1)} poin`}.</p>
        </section>
      </div>

      <section className="l1s-foot"><small>Keandalan v1.4: korelasi peringkat drawdown 1 bulan 0.18 (lemah; 2012–19 0.14, 2020–26 0.15, batas acak ±0.15), return −0.03 (tidak ada). Alat ukur risiko penurunan, bukan sinyal beli atau jual.</small></section>
    </div>
  )
}
