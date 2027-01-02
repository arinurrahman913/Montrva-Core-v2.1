// Sinyal Risiko (diuji backtest) dan lima pilar (hanya gambaran).
import { useEffect, useState } from 'react'

// [kondisi, % turun >5% dalam 3 bulan 2012-2019, sama 2020-2026, % turun >10% seluruh periode]
const EVIDENCE = [['Aman', 19, 13, 4], ['Campuran', 17, 37, null], ['Waspada', 42, 45, 20], ['Semua bulan', 24, 36, 12]]
const PILLARS = [
  ['Tren & partisipasi', ['market_regime', 'market_breadth', 'money_flow', 'sector_rotation', 'market_sentiment']],
  ['Siklus & inflasi', ['business_cycle_stage', 'inflation']],
  ['Likuiditas & suku bunga', ['liquidity_conditions', 'real_rate', 'yield_curve']],
  ['Kredit & volatilitas', ['credit_spread', 'volatility_index']],
  ['Lintas aset', ['currency_dxy', 'commodity_signals']],
]

export default function Conviction({ ls }) {
  const [log, setLog] = useState([])
  useEffect(() => {
    fetch('/api/risk_signal').then((r) => r.json()).then((d) => setLog(Array.isArray(d) ? d : [])).catch(() => {})
  }, [])
  const now = log.at(-1)
  let days = 0
  for (let i = log.length - 1; i >= 0 && log[i].signal === now.signal; i--) days++
  const tone = now?.signal === 'Aman' ? 'up' : now?.signal === 'Waspada' ? 'down' : ''

  return (
    <div className="l1s-two">
      <section>
        <h3>Sinyal risiko 3 bulan</h3>
        {now ? (
          <>
            <p><b className={tone} style={{ fontSize: 22 }}>{now.signal}</b> · {days} catatan harian</p>
            <p>Skor {now.score.toFixed(1)}; likuiditas bersih {now.liquidity_change_13w_pct > 0 ? '+' : ''}{now.liquidity_change_13w_pct.toFixed(1)}% dalam 13 minggu. Data {now.date}.</p>
          </>
        ) : <p>Belum ada catatan. Jalankan refresh Layer 1.</p>}
        <table>
          <thead><tr><th>Kondisi</th><th>Turun &gt;5% 2012–19</th><th>2020–26</th><th>Turun &gt;10%</th></tr></thead>
          <tbody>
            {EVIDENCE.map(([name, a, b, deep]) => (
              <tr key={name}>
                <td>{name === now?.signal ? <b>▶ {name}</b> : name}</td><td>{a}%</td><td>{b}%</td><td>{deep == null ? '—' : `${deep}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <small>Peringatan risiko, bukan sinyal beli atau jual. Keyakinan sedang: aturan dipilih setelah melihat kedua periode. Skor backtest hanya memakai 8–11 komponen, tidak sama persis dengan skor sekarang.</small>
      </section>
      <section>
        <h3>Lima pilar</h3>
        <table>
          <thead><tr><th>Pilar</th><th>Skor</th><th>Arah</th></tr></thead>
          <tbody>
            {PILLARS.map(([name, keys]) => {
              const items = ls.contributions.filter((c) => keys.includes(c.component))
              const w = items.reduce((s, c) => s + c.weight, 0)
              const score = w ? items.reduce((s, c) => s + c.score * c.weight, 0) / w : null
              const [label, cls] = score == null ? ['tanpa data', ''] : score > 55 ? ['Mendukung', 'up'] : score < 45 ? ['Menahan', 'down'] : ['Netral', '']
              return <tr key={name}><td>{name}</td><td>{score == null ? '—' : score.toFixed(0)}</td><td className={cls}>{label}</td></tr>
            })}
          </tbody>
        </table>
        <small>Gambaran komposisi skor saat ini; pilar belum diuji backtest.</small>
      </section>
    </div>
  )
}
