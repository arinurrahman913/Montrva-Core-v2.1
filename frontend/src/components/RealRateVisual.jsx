// Popup Real Rate gaya terminal: ringkasan, tren, posisi persentil, dan catatan.
import './moneyflow.css'

const num = (x, d = 2) => x.toFixed(d)

function History({ data }) {
  if (!data || data.length < 2) return <small>Riwayat belum tersedia. Jalankan Generate (Layer 1) sekali lagi.</small>
  const vals = data.map((d) => d[1])
  const lo = Math.min(0, ...vals), hi = Math.max(0.5, ...vals)
  const y = (v) => 15 + ((hi - v) / (hi - lo)) * 200
  const pts = data.map((d, i) => `${40 + (i * 600) / (data.length - 1)},${y(d[1])}`).join(' ')
  return (
    <svg viewBox="0 0 700 245" role="img" aria-label="Riwayat real yield 10 tahun">
      {[lo, 0, hi].map((v, i) => <g key={i}><line x1="40" x2="640" y1={y(v)} y2={y(v)} stroke="#555" strokeDasharray="4 3" /><text x="0" y={y(v) + 4}>{num(v, 1)}%</text></g>)}
      <polyline points={pts} fill="none" stroke="#ffa028" strokeWidth="2.5" />
      <text x="646" y={y(vals.at(-1)) + 4}>{num(vals.at(-1))}</text>
      <text x="40" y="240">{data[0][0]}</text><text x="570" y="240">{data.at(-1)[0]}</text>
    </svg>
  )
}

export default function RealRateVisual({ v }) {
  const pct = v.percentile_5y * 100
  const score = 100 - pct
  const stance = { ketat: 'Restriktif: biaya uang riil tinggi dibanding lima tahun terakhir.', longgar: 'Akomodatif: biaya uang riil rendah dibanding lima tahun terakhir.', normal: 'Dalam kisaran normal lima tahun.' }[v.level]
  const kpi = [
    ['Real yield 10 tahun', `${num(v.real_yield_10y_pct)}%`],
    ['Perubahan 30 hari', `${v.change_30d_bps > 0 ? '+' : ''}${v.change_30d_bps} bps`],
    ['Persentil 5 tahun', num(pct, 0)],
    ['Fed funds rate', `${num(v.fed_funds_pct)}%`],
  ]
  return (
    <div className="mf">
      <div className="mf-status">{kpi.map(([l, x]) => <span key={l}>{l} <b>{x}</b></span>)}</div>
      <section><h3>Real yield 10 tahun · FRED DFII10</h3><History data={v.history} /></section>
      <div className="mf-two">
        <section>
          <h3>Posisi dalam rentang 5 tahun</h3>
          <svg viewBox="0 0 400 100" role="img" aria-label={`Persentil ${num(pct, 0)}`}>
            <rect x="10" y="30" width="95" height="28" fill="#0b7a45" /><rect x="105" y="30" width="190" height="28" fill="#8a6d12" /><rect x="295" y="30" width="95" height="28" fill="#a8323a" />
            <rect x={8 + pct * 3.8} y="20" width="4" height="48" fill="#fff" />
            <text x="10" y="86">Longgar ≤25</text><text x="180" y="86">Normal</text><text x="330" y="86">Ketat ≥75</text>
          </svg>
          <p>Skor komponen <b>{num(score, 0)}</b> = (1 − persentil) × 100.</p>
        </section>
        <section>
          <h3>Catatan analis</h3>
          <p><b>{stance}</b></p>
          <p>Dalam 30 hari biaya uang riil {v.change_30d_bps > 0 ? 'naik' : v.change_30d_bps < 0 ? 'turun' : 'tidak berubah'}.</p>
          <small>Prinsip umum: real yield yang naik cenderung menekan valuasi saham pertumbuhan dan emas. Ini bukan hasil hitungan model.</small>
        </section>
      </div>
    </div>
  )
}
