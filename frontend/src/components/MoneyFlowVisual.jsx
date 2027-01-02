// Popup Money Flow gaya terminal: heatmap, peta sebaran, peringkat, dan catatan.
import './moneyflow.css'

const NAMES = { XLK: 'Teknologi', XLF: 'Keuangan', XLI: 'Industri', XLC: 'Komunikasi', XLY: 'Konsumer siklikal', XLV: 'Kesehatan', XLB: 'Material', XLP: 'Konsumer pokok', XLRE: 'Properti', XLU: 'Utilitas', XLE: 'Energi' }
const LABEL = { inflow: 'Masuk', outflow: 'Keluar', neutral: 'Netral' }
const signed = (x, d = 1) => `${x > 0 ? '+' : ''}${x.toFixed(d)}`

export default function MoneyFlowVisual({ v }) {
  const rows = Object.entries(v.sectors).map(([t, s]) => ({
    t, name: NAMES[t] || t, ratio: s.volume_ratio_vs_20d, price: s.price_change_pct, dir: s.direction,
    force: s.volume_ratio_vs_20d * s.price_change_pct,
  })).sort((a, b) => b.force - a.force)
  const maxR = Math.max(1.7, ...rows.map((r) => r.ratio))
  const minR = Math.min(0.7, ...rows.map((r) => r.ratio))
  const maxP = Math.max(3, ...rows.map((r) => Math.abs(r.price)))
  const maxF = Math.max(1, ...rows.map((r) => Math.abs(r.force)))
  const x = (r) => 30 + ((r - minR) / (maxR - minR)) * 490
  const y = (p) => 120 - (p / maxP) * 105
  const list = (dir) => rows.filter((r) => r.dir === dir).map((r) => r.name).join(', ') || 'tidak ada'
  const inN = rows.filter((r) => r.dir === 'inflow').length
  const outN = rows.filter((r) => r.dir === 'outflow').length
  const status = inN > outN ? 'Net inflow' : outN > inN ? 'Net outflow' : 'Seimbang'

  return (
    <div className="mf">
      <div className="mf-status">
        <span>Status <b>{status}</b></span><span>Masuk <b className="up">{inN}</b></span>
        <span>Keluar <b className="down">{outN}</b></span><span>Netral <b>{rows.length - inN - outN}</b></span>
      </div>

      <section>
        <h3>Heatmap sektor · harga 3 hari, volume vs 20 hari</h3>
        <div className="mf-heat">
          {rows.map((r) => (
            <div key={r.t} className={`${r.dir} ${r.price > 0 ? 'pos' : 'neg'}`}>
              <b>{r.t}</b> {LABEL[r.dir]}<strong>{signed(r.price)}%</strong>{r.name}, {r.ratio.toFixed(2)}x
            </div>
          ))}
        </div>
      </section>

      <div className="mf-two">
        <section>
          <h3>Peta arus · volume vs arah harga</h3>
          <svg viewBox="0 0 560 250" role="img" aria-label="Sebaran sektor menurut rasio volume dan perubahan harga">
            <rect x={x(1.3)} y="15" width={520 - x(1.3)} height="105" fill="#0f3a2a" />
            <rect x={x(1.3)} y="120" width={520 - x(1.3)} height="105" fill="#3a1518" />
            <path d={`M30 120H520M${x(1.3)} 15V225`} stroke="#777" strokeDasharray="4 3" />
            <text x={x(1.3) - 12} y="242">1.3x</text><text x="30" y="242">{minR.toFixed(1)}x</text><text x="495" y="242">{maxR.toFixed(1)}x</text>
            <text x="0" y="12">+{maxP.toFixed(0)}%</text><text x="0" y="238">−{maxP.toFixed(0)}%</text>
            {rows.map((r) => (
              <g key={r.t}>
                <circle cx={x(r.ratio)} cy={y(r.price)} r="5" className={r.dir} />
                <text x={x(r.ratio) + 7} y={y(r.price) + 4}>{r.t}</text>
              </g>
            ))}
          </svg>
        </section>
        <section>
          <h3>Peringkat tekanan arus · harga % × rasio volume</h3>
          {rows.map((r, i) => (
            <div className="mf-rank" key={r.t}>
              <span>{i + 1}. {r.name}</span>
              <span className="mf-track"><i className={`${r.dir} ${r.force > 0 ? 'pos' : 'neg'}`} style={{ width: `${(Math.abs(r.force) / maxF) * 50}%` }} /></span>
              <span>{signed(r.force, 2)}</span>
            </div>
          ))}
          <small>Ukuran bantu tampilan, bukan bagian dari skor model.</small>
        </section>
      </div>

      <section>
        <h3>Catatan analis</h3>
        <p><b className="up">Arus masuk:</b> {list('inflow')}. <b className="down">Arus keluar:</b> {list('outflow')}.</p>
        <p>{v.confirmation_note}</p>
        <small>Arus terdeteksi bila rata-rata volume 3 hari di atas 1,3x rata-rata 20 hari, searah harga. Proksi harga dan volume ETF, bukan data arus dana institusi.</small>
      </section>
    </div>
  )
}
