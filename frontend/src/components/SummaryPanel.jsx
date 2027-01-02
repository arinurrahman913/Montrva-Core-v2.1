// Ringkasan Layer 1 gaya terminal. Semua angka diambil dari data Generate.
import { prettyLabel } from '../format'

const O = '#ffa028', G = '#00d26a', R = '#ff4d4d', B = '#4cc9f0', M = '#9aa0a8', L = '#262626'
const num = (x, d = 1) => (typeof x === 'number' ? x.toFixed(d) : '—')
const tone = (s) => (s >= 60 ? G : s < 45 ? R : O)
const PILAR = {
  Pertumbuhan: ['business_cycle_stage', 'sector_rotation', 'macro_calendar'],
  'Inflasi & bunga': ['inflation', 'real_rate', 'yield_curve', 'commodity_signals'],
  'Likuiditas & kredit': ['liquidity_conditions', 'credit_spread', 'currency_dxy'],
  Pasar: ['market_regime', 'market_breadth', 'volatility_index', 'money_flow', 'market_sentiment'],
}

const SHORT = { credit_spread: 'Kredit', real_rate: 'R.rate', market_regime: 'Regime', market_breadth: 'Breadth',
  money_flow: 'M.flow', currency_dxy: 'DXY', sector_rotation: 'Sektor', liquidity_conditions: 'Likuid.' }
const T = ({ x, y, fill = M, a = 'middle', children }) => (
  <text x={x} y={y} fill={fill} textAnchor={a} fontSize="10">{children}</text>
)
const Chart = ({ title, children }) => (
  <div style={{ border: `1px solid ${L}`, padding: '2px 6px', minWidth: 0 }}>
    <div style={{ color: O, fontWeight: 700 }}>{title}</div>
    <svg viewBox="0 0 300 78" width="100%" height="78" role="img" aria-label={title}>{children}</svg>
  </div>
)

function Radar({ list }) {
  const axes = Object.entries(PILAR).map(([name, keys]) => {
    const m = list.filter((c) => keys.includes(c.component))
    const w = m.reduce((s, c) => s + c.weight, 0)
    return [name, w ? m.reduce((s, c) => s + c.score * c.weight, 0) / w : null]
  })
  const p = (i, v) => {
    const a = (Math.PI / 2) * i - Math.PI / 2
    return `${60 + v * 0.38 * Math.cos(a)},${39 + v * 0.38 * Math.sin(a)}`
  }
  return (
    <Chart title="RADAR PILAR">
      {[50, 100].map((r) => <polygon key={r} points={[0, 1, 2, 3].map((i) => p(i, r)).join(' ')} fill="none" stroke={r === 50 ? M : '#444'} />)}
      <polygon points={axes.map(([, v], i) => p(i, v || 0)).join(' ')} fill={`${O}33`} stroke={O} strokeWidth="1.5" />
      {axes.map(([n, v], i) => (
        <g key={n}>
          <T x={122} y={14 + i * 18} a="start">{['▲', '▶', '▼', '◀'][i]} {n}</T>
          <T x={296} y={14 + i * 18} a="end" fill={v == null ? M : tone(v)}>{v == null ? '—' : Math.round(v)}</T>
        </g>
      ))}
    </Chart>
  )
}

function Drag({ list }) {
  const total = list.reduce((s, c) => s + c.weight, 0)
  const rows = list.filter((c) => c.score < 50).map((c) => [c.component, ((50 - c.score) * c.weight) / total, c.score])
    .sort((a, b) => b[1] - a[1]).slice(0, 5)
  const max = rows[0]?.[1] || 1
  return (
    <Chart title="PENAHAN · poin di bawah netral">
      {!rows.length && <T x={150} y={40}>Tidak ada penahan</T>}
      {rows.map(([k, pts, score], i) => (
        <g key={k}>
          <T x={70} y={11 + i * 16} a="end" fill="#e8e8e8">{SHORT[k] || prettyLabel(k)}</T>
          <rect x="76" y={4 + i * 16} width="170" height="8" rx="4" fill="#1c1c1c" />
          <rect x="76" y={4 + i * 16} width={(pts / max) * 170} height="8" rx="4" fill={R} opacity={1 - i * 0.13} />
          <T x={296} y={11 + i * 16} a="end" fill={R}>−{pts.toFixed(1)}</T>
        </g>
      ))}
    </Chart>
  )
}

function Spectrum({ list, score }) {
  const x = (v) => 10 + v * 2.8
  const placed = []
  const dots = [...list].sort((a, b) => a.score - b.score).map((c) => {
    const r = 3 + c.weight * 22
    const lane = [0, -11, 11, -22, 22].find((l) => !placed.some((p) => p.lane === l && x(c.score) - p.end < r)) ?? 0
    placed.push({ lane, end: x(c.score) + r })
    return { ...c, r, lane }
  })
  return (
    <Chart title="SPEKTRUM SKOR · besar titik = bobot">
      <rect x={x(0)} y="37" width={x(45) - x(0)} height="4" fill={R} opacity=".45" />
      <rect x={x(45)} y="37" width={x(60) - x(45)} height="4" fill={O} opacity=".45" />
      <rect x={x(60)} y="37" width={x(100) - x(60)} height="4" fill={G} opacity=".45" />
      {dots.map((d) => (
        <circle key={d.component} cx={x(d.score)} cy={39 + d.lane} r={d.r} fill={tone(d.score)} stroke="#000">
          <title>{`${prettyLabel(d.component)}: ${Math.round(d.score)}`}</title>
        </circle>
      ))}
      {typeof score === 'number' && <>
        <line x1={x(score)} x2={x(score)} y1="9" y2="66" stroke="#fff" strokeDasharray="3 2" />
        <T x={x(score)} y={8} fill="#fff">skor {score.toFixed(1)}</T>
      </>}
      <T x={10} y={76} a="start">0 lemah</T><T x={x(50)} y={76}>50</T><T x={290} y={76} a="end">kuat 100</T>
    </Chart>
  )
}

function Price({ history }) {
  const ok = history && history.length > 1
  const all = ok ? history.flatMap((h) => [h.price, h.ma50, h.ma200]).filter((v) => v != null) : []
  const min = Math.min(...all), max = Math.max(...all)
  const y = (v) => 72 - ((v - min) / (max - min || 1)) * 66
  const line = (k, c) => (
    <polyline fill="none" stroke={c} strokeWidth="1.5"
      points={history.map((h, i) => (h[k] == null ? '' : `${(i / (history.length - 1)) * 262},${y(h[k])}`)).join(' ')} />
  )
  return (
    <Chart title="S&P 500 · MA50 biru · MA200 merah">
      {!ok && <T x={150} y={40}>Data harga belum tersedia</T>}
      {ok && <>{line('ma200', R)}{line('ma50', B)}{line('price', O)}
        <T x={298} y={10} a="end">{Math.round(max)}</T><T x={298} y={74} a="end">{Math.round(min)}</T></>}
    </Chart>
  )
}

export default function SummaryPanel({ data }) {
  const comps = data.components || {}
  const v = (k) => (comps[k]?.status === 'ok' ? comps[k].value : {})
  const ls = data.layer_score
  const list = ls?.contributions || []
  const pull = (c) => (c.score - 50) * c.weight
  const sorted = [...list].sort((a, b) => pull(a) - pull(b))
  const drags = sorted.filter((c) => c.score < 50).slice(0, 3)
  const drivers = sorted.filter((c) => c.score > 50).reverse().slice(0, 3)
  const conflicts = [...new Set(Object.values(comps).flatMap((c) => c.conflicts || []))]
  const all = Object.values(comps)
  const count = (k, x) => all.filter((c) => c[k] === x).length
  const names = (rows) => rows.map((c) => `${prettyLabel(c.component)} ${Math.round(c.score)}`).join(', ') || 'tidak ada'

  const r = v('market_regime')
  const facts = [
    ['S&P 500', r.price && Math.round(r.price).toLocaleString('en-US'), typeof r.distance_to_ma200_pct === 'number' && `${num(r.distance_to_ma200_pct)}% vs MA200`],
    ['VIX', num(v('volatility_index').vix), v('volatility_index').level],
    ['Saham > MA200', `${num(v('market_breadth').pct_above_ma200)}%`, 'universe internal'],
    ['HY spread', `${num(v('credit_spread').oas_bps, 0)} bps`, v('credit_spread').level],
    ['DXY', num(v('currency_dxy').dxy, 2), `${num(v('currency_dxy').change_30d_pct)}% / 1 bln`],
    ['Inflasi inti', `${num(v('inflation').core_cpi_yoy_pct)}%`, v('inflation').trend],
    ['Real yield 10Y', `${num(v('real_rate').real_yield_10y_pct, 2)}%`, v('real_rate').level],
    ['GDP QoQ', `${num(v('business_cycle_stage').gdp_qoq_pct)}%`, v('business_cycle_stage').stage],
  ]

  return (
    <div style={{ border: `1px solid ${O}`, background: '#000', color: '#e8e8e8', font: '11px/1.35 Consolas, Menlo, monospace', marginBottom: 14 }}>
      <div style={{ background: O, color: '#000', fontWeight: 700, padding: '2px 8px', display: 'flex', justifyContent: 'space-between' }}>
        <span>RINGKASAN PASAR</span>
        <span>{count('status', 'ok')}/{all.length} AKTIF · {count('data_freshness', 'fresh')} FRESH</span>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, padding: 6 }}>
        <div style={{ flex: '1 1 220px', minWidth: 0 }}>
          <div style={{ color: ls ? tone(ls.final_score) : M, fontSize: 24, fontWeight: 700 }}>
            {ls?.band_label || '—'} <small style={{ fontSize: 14 }}>{num(ls?.final_score)}</small>
          </div>
          <div>{data.context_summary?.executive_summary}</div>
          <div style={{ marginTop: 6 }}><b style={{ color: R }}>Menahan:</b> {names(drags)}</div>
          <div><b style={{ color: G }}>Menopang:</b> {names(drivers)}</div>
        </div>
        <div style={{ flex: '1 1 190px', minWidth: 0 }}>
          {facts.map(([label, value, note]) => {
            const ok = value && !String(value).startsWith('—')
            return (
              <div key={label} style={{ display: 'flex', gap: 6, borderBottom: `1px solid ${L}`, padding: '3.5px 0' }}>
                <span style={{ flex: 1, color: M }}>{label}</span>
                <b style={{ fontSize: 13 }}>{ok ? value : '—'}</b>
                <span style={{ color: O, width: 66, textAlign: 'right', overflow: 'hidden', whiteSpace: 'nowrap' }}>{ok ? String(note || '').replace(' vs MA200', '').replace('universe internal', 'internal') : ''}</span>
              </div>
            )
          })}
        </div>
        <div style={{ flex: '3 1 520px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, minWidth: 0 }}>
          <Price history={data.spx_history} /><Radar list={list} /><Drag list={list} /><Spectrum list={list} score={ls?.final_score} />
        </div>
      </div>
      {conflicts.length > 0 && (
        <div style={{ borderTop: `1px solid ${L}`, padding: '3px 8px' }}>
          {conflicts.map((c, i) => <div key={c}><b style={{ color: R }}>Konflik {i + 1}.</b> {c}</div>)}
        </div>
      )}
    </div>
  )
}
