import { useEffect } from 'react'
import { ratingClass, prettyLabel } from '../format'
import { describeComponent, deltaArrow, interpretationOf } from '../layer1meta'

import MacroVisual from './MacroVisual'
import { BreadthVisual, RegimeVisual, SentimentVisual, VixVisual, YieldVisual } from './Layer1Visuals'
import MoneyFlowVisual from './MoneyFlowVisual'
import RealRateVisual from './RealRateVisual'
import SectorRotationVisual from './SectorRotationVisual'

const FRESHNESS_TONE = { fresh: 'ok', acceptable: 'warn', stale: 'bad' }

function formatValue(v) {
  if (v === null || v === undefined) return '—'
  if (typeof v === 'boolean') return v ? 'Ya' : 'Tidak'
  if (typeof v === 'number') return v.toLocaleString('en-US', { maximumFractionDigits: 2 })
  if (typeof v === 'object') return JSON.stringify(v)
  return String(v)
}

const PHASES = ['early-cycle', 'mid-cycle', 'late-cycle', 'recession']
const PHASE_COLOR = { 'early-cycle': '#4ade80', 'mid-cycle': '#38bdf8', 'late-cycle': '#ffa028', recession: '#f87171' }

function Trend({ data, color }) {
  if (!data || data.length < 2) return '—'
  const min = Math.min(...data), span = Math.max(...data) - min || 1
  const points = data.map((y, i) => `${(i / (data.length - 1)) * 90},${22 - ((y - min) / span) * 20}`).join(' ')
  return (
    <svg width="90" height="24" role="img" aria-label={`Tren 2 tahun: ${data[0]} ke ${data[data.length - 1]}`}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.5" />
    </svg>
  )
}

function CycleVisual({ v }) {
  const groups = [...new Set(v.signals.map((x) => x.group))]
  const ranked = [...PHASES].sort((a, b) => v.phase_pct[b] - v.phase_pct[a])
  const other = ranked.find((p) => p !== v.stage)
  const gap = v.phase_pct[v.stage] - v.phase_pct[other]
  const names = (p) => v.signals.filter((x) => x.vote === p).map((x) => x.label).join(', ') || 'tidak ada'
  return (
    <div className="msection">
      <div className="msection-title">Posisi siklus ({v.signals.length} indikator)</div>
      <div className="bbg-phases">
        {PHASES.map((p) => (
          <div key={p} className={p === v.stage ? 'on' : ''}>{p}<br /><b>{v.phase_pct[p]}%</b></div>
        ))}
      </div>
      <p className="narrative">
        Fase terpilih <b>{v.stage}</b>, unggul {gap.toFixed(1)} poin atas {other}.{' '}
        {gap < 10 ? 'Selisihnya tipis, jadi fase ini mudah berubah.' : 'Selisihnya cukup jelas.'}
      </p>
      <p className="narrative"><span className="bbg-ok">Mendukung:</span> {names(v.stage)}</p>
      <p className="narrative"><span className="bbg-no">Tanda resesi:</span> {names('recession')}</p>

      <div className="msection-title">Suara per kelompok</div>
      {groups.map((g) => {
        const rows = v.signals.filter((x) => x.group === g)
        return (
          <div key={g} className="bbg-group">
            <span>{g}</span>
            <div>
              {PHASES.map((p) => {
                const n = rows.filter((x) => x.vote === p).length
                return n > 0 && <i key={p} title={`${p}: ${n}`} style={{ flex: n, background: PHASE_COLOR[p] }}>{n}</i>
              })}
            </div>
          </div>
        )
      })}
      <p className="narrative">{PHASES.map((p) => <span key={p} style={{ color: PHASE_COLOR[p], marginRight: 12 }}>■ {p}</span>)}</p>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Indikator</th><th>Aktual</th><th>Tren 2 th</th><th>Suara</th><th>Per tanggal</th><th>Sumber</th></tr></thead>
          {groups.map((g) => (
            <tbody key={g}>
              <tr style={{ cursor: 'default' }}><th colSpan="6">{g}</th></tr>
              {v.signals.filter((x) => x.group === g).map((x) => (
                <tr key={x.series} style={{ cursor: 'default' }}>
                  <td>{x.label}</td>
                  <td>{x.actual} {x.unit}</td>
                  <td><Trend data={x.history} color={PHASE_COLOR[x.vote]} /></td>
                  <td style={{ color: PHASE_COLOR[x.vote] }}>{x.vote}</td>
                  <td>{x.as_of}</td>
                  <td>FRED {x.series}</td>
                </tr>
              ))}
            </tbody>
          ))}
        </table>
      </div>
    </div>
  )
}

const ARROW = { up_strong: '↑↑', up: '↑', flat: '→', down: '↓', down_strong: '↓↓' }
const PATTERNS = [
  ['inflation_shock', 'Inflation shock', '↑↑', '↓', '↑', 'Energi, tambang emas', 'Transportasi, konsumer diskresioner'],
  ['reflation', 'Reflation', '↑', '↑', 'bukan ↓', 'Siklikal dan value', 'Defensif (relatif)'],
  ['risk_off', 'Risk-off', '↓', '↓', '↑', 'Tambang emas, defensif', 'Siklikal'],
  ['deflation', 'Deflation', '↓', '↓', '→ / ↓', 'Pengguna energi', 'Energi, material'],
  ['mixed', 'Mixed', '—', '—', '—', '—', '—'],
]

function CommodityVisual({ v }) {
  const active = PATTERNS.find((p) => p[0] === v.pattern) || PATTERNS[4]
  const pct = (x) => <span className={x >= 0 ? 'bbg-ok' : 'bbg-no'}>{x >= 0 ? '+' : ''}{x}%</span>
  const row = { cursor: 'default' }
  return (
    <div className="msection">
      <div className="msection-title">Harga dan tren</div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Komoditas</th><th>Harga (USD)</th><th>1 minggu</th><th>1 bulan</th><th>3 bulan</th><th>Arah</th><th>Persentil 3 th</th><th>Tren 1 th</th><th>Per tanggal</th><th>Sumber</th></tr></thead>
          <tbody>
            {v.assets.map((a) => (
              <tr key={a.key} style={row}>
                <td>{a.label}</td><td>{a.price}</td><td>{pct(a.w1)}</td><td>{pct(a.m1)}</td><td>{pct(a.m3)}</td>
                <td>{ARROW[a.direction]}</td>
                <td>{a.percentile}<div className="bbg-bar"><i style={{ width: `${a.percentile}%` }} /></div></td>
                <td><Trend data={a.history} color="#ffa028" /></td>
                <td>{a.as_of}</td><td>Yahoo {a.ticker}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="narrative">Rasio tembaga/emas 1 bulan: {pct(v.copper_gold_change_pct)} (turun = selera risiko melemah)</p>
      <div className="msection-title">Peta pola</div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Pola</th><th>Minyak</th><th>Tembaga</th><th>Emas</th><th>Status</th></tr></thead>
          <tbody>
            {PATTERNS.map(([k, name, o, c, g]) => (
              <tr key={k} style={row}>
                <td>{name}</td><td>{o}</td><td>{c}</td><td>{g}</td>
                <td className={k === v.pattern ? 'bbg-ok' : ''}>{k === v.pattern ? '● AKTIF' : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="narrative">Dampak sektor (perkiraan umum). <span className="bbg-ok">Diuntungkan:</span> {active[5]}. <span className="bbg-no">Tertekan:</span> {active[6]}.</p>
    </div>
  )
}

const signed = (n) => `${n > 0 ? '+' : ''}${n}`
const worse = (n) => (n > 0 ? 'bbg-no' : n < 0 ? 'bbg-ok' : '')

function CreditVisual({ v }) {
  const h = v.history
  const all = h.map((x) => x[1])
  const lo = Math.min(...all)
  const span = Math.max(...all) - lo || 1
  const y = (b) => 150 - ((b - lo) / span) * 140
  const points = h.map((x, i) => `${(i / Math.max(h.length - 1, 1)) * 600},${y(x[1])}`).join(' ')
  const ccc = v.ladder.find((r) => r.series === 'BAMLH0A3HYC')
  const bb = v.ladder.find((r) => r.series === 'BAMLH0A1HYBB')
  const maxChg = Math.max(...v.changes.map((c) => Math.abs(c[1])), 1)
  const flags = [
    ['Level di atas persentil 75', v.level === 'wide'],
    ['Melebar 20 bps atau lebih dalam 30 hari', v.rising_fast],
    ['CCC melebar lebih cepat dari BB (1 bulan)', ccc && bb ? ccc.m1 > 0 && ccc.m1 > bb.m1 : null],
  ]
  return (
    <div className="msection">
      <div className="msection-title">Posisi spread: persentil {Math.round(v.percentile_5y * 100)}</div>
      <div className="cs-gauge">
        <span>SEMPIT</span><span>NORMAL</span><span>LEBAR</span>
        <i style={{ left: `${v.percentile_5y * 100}%` }} />
      </div>

      <div className="msection-title">Riwayat (bps), {h[0][0]} sampai {h[h.length - 1][0]}</div>
      <svg className="cs-chart" viewBox="0 0 600 160" preserveAspectRatio="none">
        {[[v.tight_bps, '#22d66b'], [v.wide_bps, '#ff4d4d']].map(([b, c]) => (
          <line key={c} x1="0" x2="600" y1={y(b)} y2={y(b)} stroke={c} strokeDasharray="6 6" vectorEffect="non-scaling-stroke" />
        ))}
        <polyline points={points} fill="none" stroke="#ff9e1b" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      </svg>
      <p className="narrative">Terendah {lo}, tertinggi {Math.max(...all)}. Batas sempit {v.tight_bps}, batas lebar {v.wide_bps}.</p>

      <div className="msection-title">Tangga kredit</div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Peringkat</th><th>Spread</th><th>1 mgg</th><th>1 bln</th><th>Persentil</th></tr></thead>
          <tbody>
            {v.ladder.map((r) => (
              <tr key={r.series} style={{ cursor: 'default' }}>
                <td>{r.name}</td>
                <td>{r.bps}</td>
                <td className={worse(r.w1)}>{signed(r.w1)}</td>
                <td className={worse(r.m1)}>{signed(r.m1)}</td>
                <td className={r.percentile >= 0.75 ? 'bbg-no' : ''}>{Math.round(r.percentile * 100)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="msection-title">Perubahan</div>
      {v.changes.map(([label, n]) => (
        <div key={label} className="cs-chg">
          <span>{label}</span>
          <div><i className={n > 0 ? 'up' : 'down'} style={{ width: `${(Math.abs(n) / maxChg) * 50}%` }} /></div>
          <b className={worse(n)}>{signed(n)} bps</b>
        </div>
      ))}

      <div className="msection-title">Tanda peringatan</div>
      {flags.map(([label, on]) => (
        <div key={label} className="cs-flag">
          <span>{label}</span>
          <b className={on ? 'bbg-no' : on === false ? 'bbg-ok' : ''}>{on == null ? '—' : on ? 'YA' : 'TIDAK'}</b>
        </div>
      ))}
    </div>
  )
}

const DXY_MIX = [['EUR', 57.6], ['JPY', 13.6], ['GBP', 11.9], ['CAD', 9.1], ['SEK', 4.2], ['CHF', 3.6]]
const DXY_VIEW = {
  kuat: ['menjadi hambatan bagi aset berisiko', 'bbg-no', ['Tertekan', 'Cenderung tertahan', 'Translasi kurs merugikan', 'Cenderung mengetat']],
  netral: ['belum memberi tekanan arah yang berarti', '', ['Netral', 'Netral', 'Dampak terbatas', 'Stabil']],
  lemah: ['menjadi penopang bagi aset berisiko', 'bbg-ok', ['Terbantu', 'Cenderung terdorong', 'Translasi kurs menguntungkan', 'Cenderung longgar']],
}
const DXY_IMPACT = ['Rupiah & pasar berkembang', 'Komoditas berdenominasi USD', 'Laba global emiten AS', 'Likuiditas dolar global']
const num = (n) => n.toFixed(2)
const pct = (n) => (n == null ? '—' : `${n > 0 ? '+' : ''}${n.toFixed(2)}%`)

function DxyRow({ label, value, tone = '' }) {
  return <div className="cs-flag"><span>{label}</span><b className={tone}>{value}</b></div>
}

function DxyVisual({ v, score, weight }) {
  const h = v.history
  const all = h.map((x) => x[1])
  const lo = Math.min(...all)
  const hi = Math.max(...all)
  const points = h.map((x, i) => `${(i / Math.max(h.length - 1, 1)) * 600},${150 - ((x[1] - lo) / (hi - lo || 1)) * 140}`).join(' ')
  const p = v.percentile_3y * 100
  const [verdict, tone, impact] = DXY_VIEW[v.level]
  const move = v.change_30d_pct > 0 ? 'menguat' : 'melemah'
  return (
    <div className="msection">
      <p className="dxy-head">Dolar {move} {Math.abs(v.change_30d_pct).toFixed(1)}% dalam sebulan. Momentumnya tergolong {v.level}, sehingga <span className={tone}>{verdict}</span>.</p>
      <div className="dxy-kpi">
        {[['Terakhir', num(v.dxy)], ['1 bulan', pct(v.change_30d_pct)], ['3 bulan', pct(v.change_90d_pct)], ['Jarak ke puncak 52 mgg', pct((v.dxy / v.high_52w - 1) * 100)]].map(([l, n]) => (
          <div key={l}><span>{l}</span><b>{n}</b></div>
        ))}
      </div>

      <div className="dxy-cols">
        <div>
          <div className="msection-title">Harga, {h[0][0]} sampai {h[h.length - 1][0]}</div>
          <svg className="cs-chart" viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label={`DXY ${num(all[0])} ke ${num(v.dxy)}`}>
            <polyline points={points} fill="none" stroke="#ffa028" strokeWidth="2" vectorEffect="non-scaling-stroke" />
          </svg>
          <p className="narrative">Rentang grafik {num(lo)} sampai {num(hi)}.</p>
        </div>
        <div>
          <div className="msection-title">Komposisi indeks</div>
          {DXY_MIX.map(([k, w]) => (
            <div key={k} className="dxy-mix"><span>{k}</span><div><i style={{ width: `${(w / 57.6) * 100}%` }} /></div><b>{w}%</b></div>
          ))}
        </div>
      </div>

      <div className="msection-title">Model kuantitatif: persentil momentum {Math.round(p)}</div>
      <div className="cs-gauge"><span>LEMAH</span><span>NETRAL</span><span>KUAT</span><i style={{ left: `${p}%` }} /></div>
      {score != null && <DxyRow label="Skor: 80 − (persentil × 60)" value={`${score.toFixed(0)} / 100`} />}
      {weight != null && <DxyRow label={`Kontribusi ke Layer Score (bobot ${(weight * 100).toFixed(2)}%)`} value={`${(score * weight).toFixed(2)} poin`} />}

      <div className="dxy-cols">
        <div>
          <div className="msection-title">Dampak umum (interpretasi)</div>
          {DXY_IMPACT.map((l, i) => <DxyRow key={l} label={l} value={impact[i]} tone={tone} />)}
        </div>
        <div>
          <div className="msection-title">Level dan skenario</div>
          <DxyRow label={`Tembus puncak 52 mgg ${num(v.high_52w)}`} value="Tekanan naik" tone="bbg-no" />
          <DxyRow label={`Bertahan ${num(v.low_1m)} – ${num(v.high_52w)}`} value="Konsolidasi" />
          <DxyRow label={`Turun di bawah terendah 1 bln ${num(v.low_1m)}`} value="Tekanan mereda" tone="bbg-ok" />
          <DxyRow label="Terendah 52 minggu" value={num(v.low_52w)} />
        </div>
      </div>
      <p className="narrative">Sumber harga: Yahoo Finance (DX-Y.NYB). Dampak dan skenario bukan saran investasi.</p>
    </div>
  )
}

const CPI_IMPACT = {
  naik: ['Menyempit', 'Cenderung naik', 'Tertekan', 'Cenderung tertopang'],
  stabil: ['Tidak berubah berarti', 'Cenderung stabil', 'Netral', 'Netral'],
  turun: ['Melebar', 'Cenderung turun', 'Terbantu', 'Cenderung melemah'],
}
const CPI_LABEL = ['Ruang pemangkasan suku bunga', 'Yield obligasi', 'Saham growth (valuasi)', 'Dolar AS']
const cpiScore = (y, adj) => Math.min(100, Math.max(0, 100 - Math.max(0, y - 2) * 25 + adj))

function InflationVisual({ v, score, weight }) {
  const h = v.yoy_history
  const top = Math.max(...h.map((x) => x[1]), 2) * 1.15
  const y = (n) => 150 - (n / top) * 150
  const w = 600 / h.length
  const yoy = v.core_cpi_yoy_pct
  const adj = v.trend === 'naik' ? -10 : v.trend === 'turun' ? 10 : 0
  const tone = v.trend === 'naik' ? 'bbg-no' : v.trend === 'turun' ? 'bbg-ok' : ''
  const verb = { naik: 'memanas', turun: 'mereda', stabil: 'bertahan' }[v.trend]
  const show = (n) => (n == null ? '—' : `${n.toFixed(1)}%`)
  return (
    <div className="msection">
      <p className="dxy-head">Inflasi inti <span className={tone}>{verb}</span> di {yoy.toFixed(1)}%, {yoy > 2 ? 'masih di atas' : 'sudah di kisaran'} target The Fed 2%.</p>
      <div className="dxy-kpi">
        {[['Core CPI tahunan', show(yoy)], ['Perubahan 3 bulan', `${v.change_3m_pp > 0 ? '+' : ''}${v.change_3m_pp} pp`], ['Headline CPI tahunan', show(v.headline_yoy_pct)], ['Core 3 bulan disetahunkan', show(v.annualized_3m_pct)]].map(([l, n]) => (
          <div key={l}><span>{l}</span><b>{n}</b></div>
        ))}
      </div>

      <div className="msection-title">Core CPI tahunan, {h[0][0]} sampai {h[h.length - 1][0]} (garis hijau: target 2%)</div>
      <svg className="cs-chart" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label={`Core CPI ${h[0][1]}% ke ${yoy}%`}>
        {h.map(([d, n], i) => (
          <rect key={d} x={i * w + 2} y={y(n)} width={w - 4} height={150 - y(n)} fill={i === h.length - 1 ? '#ffa028' : '#4fc3f7'}><title>{d}: {n}%</title></rect>
        ))}
        <line x1="0" x2="600" y1={y(2)} y2={y(2)} stroke="#3ddc84" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      </svg>

      <div className="dxy-cols">
        <div>
          <div className="msection-title">Model kuantitatif</div>
          <DxyRow label={`Dasar: 100 − 25 × (${yoy} − 2)`} value={cpiScore(yoy, 0).toFixed(1)} />
          <DxyRow label={`Penyesuaian tren (${v.trend})`} value={`${adj > 0 ? '+' : ''}${adj}`} tone={tone} />
          {score != null && <DxyRow label="Skor akhir" value={`${score.toFixed(1)} / 100`} />}
          {weight != null && <DxyRow label={`Kontribusi (bobot ${(weight * 100).toFixed(1)}%)`} value={`${(score * weight).toFixed(2)} poin`} />}
        </div>
        <div>
          <div className="msection-title">Sensitivitas skor (tren tetap {v.trend})</div>
          {[-0.4, 0, 0.4, 0.8].map((d) => (
            <DxyRow key={d} label={`Core ${(yoy + d).toFixed(1)}%${d === 0 ? ' (kini)' : ''}`} value={cpiScore(yoy + d, adj).toFixed(1)} />
          ))}
        </div>
        <div>
          <div className="msection-title">Dampak umum (interpretasi)</div>
          {CPI_LABEL.map((l, i) => <DxyRow key={l} label={l} value={CPI_IMPACT[v.trend][i]} tone={tone} />)}
        </div>
        <div>
          <div className="msection-title">Pendorong dan ekspektasi</div>
          <DxyRow label="Core bulanan" value={v.mom_pct == null ? '—' : `${v.mom_pct.toFixed(2)}%`} />
          <DxyRow label="Shelter, 12 bulan" value={show(v.shelter_yoy_pct)} />
          <DxyRow label="Energi, 12 bulan" value={show(v.energy_yoy_pct)} />
          <DxyRow label="Ekspektasi 10 tahun" value={`${v.breakeven_10y_pct.toFixed(2)}%`} />
        </div>
      </div>
      <p className="narrative">Sumber: FRED (data {v.as_of}). Dampak bukan saran investasi.</p>
    </div>
  )
}

function Bars({ data, unit, fromZero, label }) {
  const all = data.map((x) => x[1])
  const lo = fromZero ? Math.min(0, ...all) : Math.min(...all) - (Math.max(...all) - Math.min(...all)) * 0.15
  const span = Math.max(...all) - lo || 1
  const y = (n) => 150 - ((n - lo) / span) * 145
  const w = 600 / data.length
  return (
    <>
      <svg className="cs-chart" viewBox="0 0 600 150" preserveAspectRatio="none" role="img" aria-label={label}>
        {data.map(([d, n], i) => (
          <rect key={d} x={i * w + 1} width={Math.max(w - 2, 1)} y={Math.min(y(n), y(fromZero ? 0 : lo))} height={Math.abs(y(n) - y(fromZero ? 0 : lo))} fill={i === data.length - 1 ? '#ffa028' : '#4fc3f7'}><title>{d}: {n}{unit}</title></rect>
        ))}
      </svg>
      <p className="narrative">{data[0][0]} sampai {data[data.length - 1][0]}. Terendah {Math.min(...all).toLocaleString('id-ID')}{unit}, tertinggi {Math.max(...all).toLocaleString('id-ID')}{unit}.{!fromZero && ' Sumbu tidak dari nol.'}</p>
    </>
  )
}

function LiquidityVisual({ v, score, weight }) {
  const bn = (m) => (m / 1000).toLocaleString('id-ID', { maximumFractionDigits: 1 })
  const chg = (m) => `${m > 0 ? '+' : m < 0 ? '−' : ''}US$${bn(Math.abs(m))} miliar`
  const state = v.tightening ? 'ketat' : v.m2_yoy_pct > 0 ? 'longgar' : 'netral'
  const tone = { longgar: 'bbg-ok', ketat: 'bbg-no', netral: '' }[state]
  const impact = { longgar: ['Tertopang', 'Mendukung', 'Perlu diawasi'], netral: ['Netral', 'Netral', 'Terbatas'], ketat: ['Tertekan', 'Mengetat', 'Mereda'] }[state]
  const buffer = (v.fed_balance_sheet / v.walcl_3m_ago - 1) * 100
  return (
    <div className="msection">
      <p className="dxy-head">Likuiditas dolar <span className={tone}>{state}</span>: neraca The Fed {v.tightening ? 'menyusut' : 'bertambah'} dalam tiga bulan, M2 tumbuh {v.m2_yoy_pct.toFixed(1)}%.</p>
      <div className="dxy-kpi">
        {[['Neraca The Fed', `US$${(v.fed_balance_sheet / 1e6).toFixed(2)} T`], ['Perubahan 3 bulan', chg(v.fed_balance_sheet_change)], ['Perubahan 1 tahun', chg(v.walcl_change_1y)], ['M2 tahunan', `${v.m2_yoy_pct.toFixed(1)}%`]].map(([l, n]) => (
          <div key={l}><span>{l}</span><b>{n}</b></div>
        ))}
      </div>
      <div className="dxy-cols">
        <div>
          <div className="msection-title">Neraca The Fed, mingguan (US$ miliar)</div>
          <Bars data={v.walcl_history} unit="" label="Riwayat neraca The Fed" />
        </div>
        <div>
          <div className="msection-title">Pertumbuhan M2 tahunan</div>
          <Bars data={v.m2_history} unit="%" fromZero label="Riwayat pertumbuhan M2" />
        </div>
        <div>
          <div className="msection-title">Model kuantitatif</div>
          <DxyRow label="Neraca turun dalam 3 bulan?" value={v.tightening ? 'YA' : 'TIDAK'} tone={v.tightening ? 'bbg-no' : 'bbg-ok'} />
          <DxyRow label="M2 tahunan di atas 0?" value={v.m2_yoy_pct > 0 ? 'YA' : 'TIDAK'} />
          {score != null && <DxyRow label="Skor" value={`${score.toFixed(0)} / 100`} />}
          {weight != null && <DxyRow label={`Kontribusi (bobot ${(weight * 100).toFixed(2)}%)`} value={`${(score * weight).toFixed(2)} poin`} />}
        </div>
        <div>
          <div className="msection-title">Jarak ke perubahan sinyal</div>
          <DxyRow label={`Neraca vs ${v.walcl_3m_ago_date}`} value={`${buffer > 0 ? '+' : ''}${buffer.toFixed(2)}%`} />
          <DxyRow label="Batas neraca" value={`US$${bn(v.walcl_3m_ago)} miliar`} />
          <DxyRow label={v.tightening ? 'Kembali ke atas batas' : 'Turun di bawah batas'} value={v.tightening ? `Skor ${v.m2_yoy_pct > 0 ? 75 : 50}` : 'Skor 25'} tone={v.tightening ? 'bbg-ok' : 'bbg-no'} />
        </div>
        <div>
          <div className="msection-title">Dampak umum (interpretasi)</div>
          {['Aset berisiko', 'Pendanaan dan kredit', 'Risiko inflasi'].map((l, i) => <DxyRow key={l} label={l} value={impact[i]} />)}
        </div>
      </div>
      <p className="narrative">Sumber: FRED WALCL ({v.fed_balance_sheet_as_of}) dan M2SL ({v.m2_as_of}). Dampak bukan saran investasi.</p>
    </div>
  )
}

export default function Layer1ComponentModal({ component, onClose }) {
  useEffect(() => {
    function onKey(e) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!component) return null
  const c = component
  const m = describeComponent(c._key || c.name, c)
  const interp = interpretationOf(c)
  const scoreVal = c.contribution ? c.contribution.score : c.raw_score
  const key = c._key || c.name
  const isVix = key === 'volatility_index' && c.value?.vix != null
  const isYield = key === 'yield_curve' && c.value?.spread_10y_2y != null

  return (
    <div className="modal" onClick={(e) => e.target.classList.contains('modal') && onClose()}>
      <div className={`modal-box bbg${isVix || isYield || c.value?.signals || c.value?.assets || c.value?.ladder || c.value?.high_52w || c.value?.yoy_history || c.value?.walcl_history || c.value?.agenda || c.value?.ma_history || c.value?.price_history || c.value?.per_input || ['money_flow', 'real_rate', 'sector_rotation'].includes(c._key || c.name) ? ' wide' : ''}`}>
        <div className="modal-head">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h2>{prettyLabel(c.name)}</h2>
            <span className={`pill ${ratingClass(c.status)}`}>{c.status}</span>
          </div>
          <button className="x" onClick={onClose}>
            &times;
          </button>
        </div>
        <div className="modal-body">
          <div className="l1sum">
            <div className="l1sum-grid">
              <div className="l1sum-cell">
                <div className="l1sum-l">Result</div>
                <div className="l1sum-v">
                  {m.hero}
                  {m.unit && <span className="l1sum-u"> {m.unit}</span>}
                </div>
                {m.delta && <div className={`l1sum-delta ${m.delta.dir}`}>{deltaArrow(m.delta.dir)} {m.delta.text}</div>}
              </div>
              <div className="l1sum-cell">
                <div className="l1sum-l">Score (raw)</div>
                <div className="l1sum-v">{scoreVal != null ? scoreVal.toFixed(0) : '—'}<span className="l1sum-u"> /100</span></div>
              </div>
              <div className="l1sum-cell">
                <div className="l1sum-l">Contribution</div>
                <div className="l1sum-v">
                  {c.contribution ? c.contribution.weighted.toFixed(1) : '—'}
                  {c.contribution && <span className="l1sum-u"> ({(c.contribution.weight * 100).toFixed(0)}%)</span>}
                </div>
              </div>
            </div>
            <div className="l1sum-interp"><span className="l1sum-so">So what?</span> {interp}</div>
          </div>

          {c._key === "market_regime" && c.value?.aggregate_signals && !c.value?.price_history && (
            <div className="msection">
              <div className="msection-title">Agregasi Konteks</div>
              <div className="agg-summary">
                <span className="agg-bull">Bullish {c.value.aggregate_summary?.bullish_count ?? 0}</span>
                <span className="agg-neutral">Neutral {c.value.aggregate_summary?.neutral_count ?? 0}</span>
                <span className="agg-bear">Bearish {c.value.aggregate_summary?.bearish_count ?? 0}</span>
              </div>
              <div style={{ marginTop: 12 }}>
                {Object.entries(c.value.aggregate_signals).map(([comp, dir]) => (
                  <div key={comp} className="agg-signal">
                    <span className="agg-comp">{prettyLabel(comp)}</span>
                    <span className={`agg-dir ${dir}`}>{dir}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {c._key === "market_regime" && c.value?.triggers && !c.value?.price_history && (
            <div className="msection">
              <div className="msection-title">Apa yang bisa ubah regime ini?</div>
              <ul style={{ paddingLeft: 18, marginTop: 8 }}>
                {c.value.triggers.map((trigger, i) => (
                  <li key={i} className="narrative" style={{ fontSize: 12.5, marginBottom: 6 }}>
                    {trigger}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {c._key === 'business_cycle_stage' && c.value?.signals && <CycleVisual v={c.value} />}

          {(c._key || c.name) === 'money_flow' && c.value?.sectors && <MoneyFlowVisual v={c.value} />}

          {(c._key || c.name) === 'real_rate' && c.value?.percentile_5y != null && <RealRateVisual v={c.value} />}

          {(c._key || c.name) === 'sector_rotation' && c.value?.sectors && <SectorRotationVisual v={c.value} />}

          {c.value?.ladder && <CreditVisual v={c.value} />}

          {c.value?.assets && <CommodityVisual v={c.value} />}

          {c.value?.yoy_history && <InflationVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {c.value?.walcl_history && <LiquidityVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {c.value?.high_52w && <DxyVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {c.value?.agenda && <MacroVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {c.value?.ma_history && <BreadthVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {c.value?.price_history && <RegimeVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {c.value?.per_input && <SentimentVisual v={c.value} score={scoreVal} weight={c.contribution?.weight} />}

          {isVix && <VixVisual v={c.value} />}

          {isYield && <YieldVisual v={c.value} />}

          {c.narrative && !isVix && !isYield && !c.value?.agenda && !c.value?.ma_history && !c.value?.price_history && !c.value?.per_input && (
            <div className="msection">
              <div className="msection-title">Penjelasan</div>
              <p className="narrative">{c.narrative}</p>
            </div>
          )}

          <div className="mrow">
            <div className="mcell">
              <div className="mcell-label">Confidence</div>
              <div className="mcell-val">{c.confidence !== null && c.confidence !== undefined ? `${c.confidence.toFixed(0)}%` : '—'}</div>
            </div>
            <div className="mcell">
              <div className="mcell-label">Data Freshness</div>
              <div className="mcell-val">
                {c.data_freshness ? (
                  <span className={`pill ${FRESHNESS_TONE[c.data_freshness] || 'neutral'}`}>{c.data_freshness}</span>
                ) : (
                  '—'
                )}
              </div>
            </div>
          </div>

          {!isVix && !isYield && !c.value?.signals && !c.value?.assets && !c.value?.high_52w && !c.value?.yoy_history && !c.value?.walcl_history && c.evidence?.length > 0 && (
            <div className="msection">
              <div className="msection-title">Data &amp; sumber ({c.evidence.length})</div>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Indikator</th>
                      <th>Nilai</th>
                      <th>Per tanggal</th>
                      <th>Sumber</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.evidence.map((e, i) => (
                      <tr key={i} style={{ cursor: 'default' }}>
                        <td className="ticker">{prettyLabel(e.field)}</td>
                        <td>{formatValue(e.value)}</td>
                        <td>{e.as_of}</td>
                        <td style={{ whiteSpace: 'normal' }}>{e.source}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {(c.rule || c.thresholds?.length > 0 || c.method_version) && (
            <details className="msection">
              <summary className="msection-title">Detail teknis</summary>
          {c.rule && (
            <div className="msection">
              <div className="msection-title">Rule</div>
              <p className="narrative" style={{ fontFamily: 'var(--mono)', fontSize: 12.5 }}>
                {c.rule}
              </p>
            </div>
          )}

          {c.thresholds?.length > 0 && (
            <div className="msection">
              <div className="msection-title">Thresholds</div>
              {c.thresholds.map((t, i) => (
                <div className="factor" key={i} style={{ fontFamily: 'var(--mono)' }}>
                  {t.label} {t.operator} {t.value}
                </div>
              ))}
            </div>
          )}

          {c.method_version && <p className="narrative">Versi metode {c.method_version}</p>}
            </details>
          )}

          {c.conflicts?.length > 0 && (
            <div className="msection">
              <div className="msection-title">Conflict Check</div>
              {c.conflicts.map((conflict, i) => (
                <div className="flag medium" key={i}>
                  {conflict}
                </div>
              ))}
            </div>
          )}

          {c.note && (
            <div className="msection">
              <div className="msection-title">Note</div>
              <p className="narrative">{c.note}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
