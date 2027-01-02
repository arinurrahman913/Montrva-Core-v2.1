// Popup Layer Score gaya terminal: posisi rezim, atribusi per faktor, bukti historis.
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

function outlook(score, up, down) {
  const names = (list) => list.map((r) => prettyLabel(r.component)).join(', ') || 'tidak ada'
  const next = score < 35 ? ['Neutral', 35] : score < 50 ? ['Neutral Positive', 50] : score <= 65 ? ['Risk-On', 65] : null
  const floor = score > 65 ? ['Neutral Positive', 65] : score >= 50 ? ['Neutral', 50] : score >= 35 ? ['Risk-Off', 35] : null
  return [
    `Penopang utama: ${names(up)}. Penekan utama: ${names(down)}.`,
    next && `Jarak ke ${next[0]}: ${(next[1] - score).toFixed(1)} poin.`,
    floor && `Bantalan sebelum turun ke ${floor[0]}: ${(score - floor[1]).toFixed(1)} poin.`,
  ].filter(Boolean).join(' ')
}

export default function Layer1ScorePanel({ ls }) {
  if (!ls) return <p className="narrative">Layer Score tidak tersedia: data layak belum cukup.</p>
  const total = ls.contributions.reduce((s, c) => s + c.weight, 0)
  const rows = ls.contributions
    .map((c) => ({ ...c, points: ((c.score - 50) * c.weight) / total }))
    .sort((a, b) => b.points - a.points)
  const scale = Math.max(1, ...rows.map((r) => Math.abs(r.points)))
  const score = ls.final_score

  return (
    <div className="l1s">
      <div className="l1s-top">
        <section>
          <h3>Skor komposit</h3>
          <div className="l1s-big">{score.toFixed(1)}</div>
          <b>{ls.band_label}</b>
          <small>{signed(score - 50, 1)} dari titik netral 50 · model v{ls.formula_version}</small>
        </section>
        <section>
          <h3>Posisi rezim &amp; pandangan</h3>
          <div className="l1s-gauge" role="img" aria-label={`Skor ${score} dari 100`}>
            <i /><i /><i /><i />
            <u style={{ left: `${score}%` }} />
          </div>
          <div className="l1s-scale"><span>Risk-Off &lt;35</span><span>Neutral</span><span>Neutral+</span><span>Risk-On &gt;65</span></div>
          <p>{outlook(score, rows.filter((r) => r.points > 0).slice(0, 3), rows.filter((r) => r.points < 0).reverse().slice(0, 3))}</p>
        </section>
      </div>

      <section>
        <h3>Atribusi terhadap titik netral (poin) = (skor − 50) × bobot</h3>
        <div className="l1s-row l1s-head"><span>Faktor</span><span>Skor</span><span>Bobot</span><span>Penekan ◀ 0 ▶ Penopang</span><span>Poin</span></div>
        {rows.map((r) => {
          const tone = r.points > 0 ? 'up' : r.points < 0 ? 'down' : ''
          return (
            <div className="l1s-row" key={r.component}>
              <span className="l1s-name">{prettyLabel(r.component)}</span>
              <span>{r.score.toFixed(0)}</span>
              <span>{((r.weight / total) * 100).toFixed(0)}%</span>
              <span className="l1s-track"><i className={tone} style={{ width: `${(Math.abs(r.points) / scale) * 50}%` }} /></span>
              <span className={tone}>{signed(r.points)}</span>
            </div>
          )
        })}
        {ls.excluded?.length > 0 && <small>Tidak dihitung (gagal atau basi): {ls.excluded.map((e) => prettyLabel(e)).join(', ')}.</small>}
      </section>

      <div className="l1s-bottom">
        <section>
          <h3>Bukti historis · 179 akhir bulan, 2012–2026</h3>
          <table>
            <thead><tr><th>Rezim</th><th>N</th><th>Drawdown 1 bln</th><th>Return 1 bln</th></tr></thead>
            <tbody>
              {EVIDENCE.map(([name, n, dd, ret]) => (
                <tr key={name} className={name === ls.band_label ? 'now' : ''}>
                  <td>{name}{name === ls.band_label && ' ◀ kini'}</td><td>{n}</td>
                  <td className="down">{signed(dd)}%</td><td className="up">{signed(ret)}%</td>
                </tr>
              ))}
            </tbody>
          </table>
          <small>Rata-rata per rezim, model v1.3 (11 dari 15 komponen). Drawdown = penutupan terendah sejak tanggal sinyal. Risk-Off hanya 8 sampel.</small>
        </section>
        <section>
          <h3>Keandalan sinyal · v1.4</h3>
          <small>Korelasi peringkat, drawdown 1 bulan</small>
          <div className="l1s-stat">0.18 <em>LEMAH</em></div>
          <small>2012–19: 0.14 · 2020–26: 0.15 · batas acak ±0.15</small>
          <small>Korelasi peringkat, return 1 bulan</small>
          <div className="l1s-stat">−0.03 <em>NIHIL</em></div>
          <p>Gunakan untuk mengukur risiko penurunan, <b>bukan</b> sebagai sinyal beli atau jual.</p>
        </section>
      </div>
    </div>
  )
}
