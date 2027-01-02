// Popup Sector Rotation gaya terminal: kuadran rotasi, peringkat, dan catatan.
import './moneyflow.css'

const NAMES = { XLK: 'Teknologi', XLF: 'Keuangan', XLI: 'Industri', XLC: 'Komunikasi', XLY: 'Konsumer siklikal', XLV: 'Kesehatan', XLB: 'Material', XLP: 'Konsumer pokok', XLRE: 'Properti', XLU: 'Utilitas', XLE: 'Energi' }
const signed = (x) => `${x > 0 ? '+' : ''}${x.toFixed(1)}`
const tone = (x) => (x > 0 ? 'up' : 'down')

export default function SectorRotationVisual({ v }) {
  const rows = Object.entries(v.sectors)
    .map(([t, s]) => ({ t, name: NAMES[t] || t, m1: s.relative_1m_pct, m3: s.relative_3m_pct }))
    .sort((a, b) => b.m1 - a.m1)
  const top = rows[0], bottom = rows.at(-1)
  const max1 = Math.max(1, ...rows.map((r) => Math.abs(r.m1)))
  const max3 = Math.max(1, ...rows.map((r) => Math.abs(r.m3)))
  const names = (list) => list.map((l) => NAMES[l.etf] || l.etf).join(', ')

  return (
    <div className="mf">
      <div className="mf-status">
        <span>Pemimpin <b className={tone(top.m1)}>{top.name} {signed(top.m1)} pp</b></span>
        <span>Tertinggal <b className={tone(bottom.m1)}>{bottom.name} {signed(bottom.m1)} pp</b></span>
        <span>Selisih <b>{(top.m1 - bottom.m1).toFixed(1)} pp</b></span>
      </div>

      <div className="mf-two">
        <section>
          <h3>Kuadran rotasi · 3 bulan vs 1 bulan (pp)</h3>
          <svg viewBox="0 0 560 360" role="img" aria-label="Posisi sektor menurut kinerja relatif 1 dan 3 bulan">
            <rect x="280" y="10" width="270" height="165" fill="#0f3a2a" /><rect x="10" y="10" width="270" height="165" fill="#10293d" />
            <rect x="280" y="175" width="270" height="165" fill="#3a2a00" /><rect x="10" y="175" width="270" height="165" fill="#3a1518" />
            <text x="480" y="26">Memimpin</text><text x="18" y="26">Membaik</text><text x="488" y="332">Melemah</text><text x="18" y="332">Tertinggal</text>
            <text x="440" y="356">3 bulan →</text><text x="286" y="26">1 bulan ↑</text>
            {rows.map((r) => {
              const x = 280 + (r.m3 / max3) * 220, y = 175 - (r.m1 / max1) * 130
              return <g key={r.t}><circle cx={x} cy={y} r="6" className={r.m1 > 0 ? 'inflow' : 'outflow'} /><text x={x + 9} y={y + 4}>{r.t}</text></g>
            })}
          </svg>
        </section>
        <section>
          <h3>Peringkat relatif 1 bulan vs {v.benchmark}</h3>
          {rows.map((r, i) => (
            <div className="mf-rank" key={r.t}>
              <span>{i + 1}. {r.name}</span>
              <span className="mf-track"><i className={r.m1 > 0 ? 'inflow pos' : 'outflow neg'} style={{ width: `${(Math.abs(r.m1) / max1) * 50}%` }} /></span>
              <span className={tone(r.m1)}>{signed(r.m1)}</span>
            </div>
          ))}
        </section>
      </div>

      <section>
        <h3>Catatan analis</h3>
        <p><b className="up">Tiga teratas:</b> {names(v.leaders)}. <b className="down">Tiga terbawah:</b> {names(v.laggards)}.</p>
        <p>{v.screening_implication}</p>
        <small>Skor: siklikal (XLK, XLY, XLF, XLI) mendominasi tiga teratas = 70; seimbang = 55; defensif (XLP, XLU, XLV, XLRE) mendominasi = 40.</small>
      </section>
    </div>
  )
}
