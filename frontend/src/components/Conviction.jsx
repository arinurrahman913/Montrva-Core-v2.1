// Conviction: seberapa kompak sinyal Layer 1. Bukan probabilitas pasar naik.
// Ambang di file ini adalah titik awal, belum diuji backtest.
const PILLARS = [
  ['Tren & partisipasi', ['market_regime', 'market_breadth', 'money_flow', 'sector_rotation', 'market_sentiment']],
  ['Siklus & inflasi', ['business_cycle_stage', 'inflation']],
  ['Likuiditas & suku bunga', ['liquidity_conditions', 'real_rate', 'yield_curve']],
  ['Kredit & volatilitas', ['credit_spread', 'volatility_index']],
  ['Lintas aset', ['currency_dxy', 'commodity_signals']],
]
const LEVELS = ['Rendah', 'Sedang', 'Tinggi']

export default function Conviction({ ls, history }) {
  const pillars = PILLARS.map(([name, keys]) => {
    const items = ls.contributions.filter((c) => keys.includes(c.component))
    const w = items.reduce((s, c) => s + c.weight, 0)
    const score = w ? items.reduce((s, c) => s + c.score * c.weight, 0) / w : null
    const side = score == null ? null : score > 55 ? 1 : score < 45 ? -1 : 0
    return { name, score, side }
  })
  const gap = ls.final_score - 50
  const dir = gap >= 0 ? 1 : -1
  const avail = pillars.filter((p) => p.score != null)
  const agree = avail.filter((p) => p.side === dir).length
  const ratio = avail.length ? agree / avail.length : 0

  let days = 0
  for (let i = history.length - 1; i >= 0 && history[i].band_label === ls.band_label; i--) days++

  const coverage = ls.contributions.reduce((s, c) => s + c.weight, 0)
  const event = ls.contributions.find((c) => c.component === 'macro_calendar')
  const eventNear = event != null && event.score <= 40

  const points = (ratio >= 0.8 ? 2 : ratio >= 0.6 ? 1 : 0) + (Math.abs(gap) >= 12 ? 2 : Math.abs(gap) >= 5 ? 1 : 0) + (days >= 5 ? 1 : 0)
  let level = points >= 4 ? 2 : points >= 2 ? 1 : 0
  if (coverage < 0.8 || eventNear) level = Math.max(0, level - 1)
  if (Math.abs(gap) < 3) level = 0

  const tone = (side) => (side === 1 ? 'up' : side === -1 ? 'down' : '')
  return (
    <div className="l1s-two">
      <section>
        <h3>Conviction: {LEVELS[level]}</h3>
        <p><b>{agree} dari {avail.length} pilar</b> searah dengan skor ({dir > 0 ? 'positif' : 'negatif'}).</p>
        <p>Jarak dari netral: {Math.abs(gap).toFixed(1)} poin.</p>
        <p>Zona {ls.band_label}: {days} catatan harian berturut-turut.</p>
        <p>Cakupan bobot data: {(coverage * 100).toFixed(0)}%.</p>
        <p>Risiko event: {eventNear ? 'rilis penting dalam 3 hari, conviction diturunkan' : event ? 'tidak ada rilis penting dalam 3 hari' : 'data kalender tidak tersedia'}.</p>
        <small>Mengukur kekompakan sinyal, bukan peluang pasar naik. Ambang belum diuji.</small>
      </section>
      <section>
        <h3>Lima pilar</h3>
        <table>
          <thead><tr><th>Pilar</th><th>Skor</th><th>Arah</th></tr></thead>
          <tbody>
            {pillars.map((p) => (
              <tr key={p.name}>
                <td>{p.name}</td><td>{p.score == null ? '—' : p.score.toFixed(0)}</td>
                <td className={tone(p.side)}>{p.side == null ? 'tanpa data' : p.side === 1 ? 'Mendukung' : p.side === -1 ? 'Menahan' : 'Netral'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
