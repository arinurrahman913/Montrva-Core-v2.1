// Ringkasan Layer 1 gaya terminal: semua angka dan kalimat diambil dari data Generate.
import { prettyLabel } from '../format'

const num = (x, d = 1) => (typeof x === 'number' ? x.toFixed(d) : '—')
const plus = (x, d = 1) => (typeof x === 'number' ? `${x > 0 ? '+' : ''}${x.toFixed(d)}` : '—')

function Bars({ title, rows, color }) {
  return (
    <>
      <div className="sum-h">{title}</div>
      {rows.length === 0 && <div className="sum-dim">Tidak ada</div>}
      {rows.map((c) => (
        <div className="sum-bar" key={c.component}>
          <span>{prettyLabel(c.component)}</span>
          <div><i style={{ width: `${c.score}%`, background: color }} /></div>
          <b style={{ color }}>{Math.round(c.score)}</b>
        </div>
      ))}
    </>
  )
}

export default function SummaryPanel({ data }) {
  const comps = data.components || {}
  const v = (k) => (comps[k]?.status === 'ok' ? comps[k].value : {})
  const ls = data.layer_score
  const list = ls?.contributions || []
  const pull = (c) => (c.score - 50) * c.weight
  const drags = list.filter((c) => c.score < 50).sort((a, b) => pull(a) - pull(b)).slice(0, 4)
  const drivers = list.filter((c) => c.score > 50).sort((a, b) => pull(b) - pull(a)).slice(0, 3)
  const conflicts = [...new Set(Object.values(comps).flatMap((c) => c.conflicts || []))]
  const all = Object.values(comps)
  const ok = all.filter((c) => c.status === 'ok').length
  const fresh = all.filter((c) => c.data_freshness === 'fresh').length

  const r = v('market_regime')
  const facts = [
    ['S&P 500', r.price && Math.round(r.price).toLocaleString('en-US'), `${plus(r.distance_to_ma200_pct)}% vs MA200`],
    ['Saham > MA200', v('market_breadth').pct_above_ma200 != null && `${num(v('market_breadth').pct_above_ma200)}%`, 'universe internal'],
    ['HY spread', v('credit_spread').oas_bps != null && `${num(v('credit_spread').oas_bps, 0)} bps`, v('credit_spread').level],
    ['DXY', v('currency_dxy').dxy != null && num(v('currency_dxy').dxy, 2), `${plus(v('currency_dxy').change_30d_pct)}% / 1 bln`],
    ['Inflasi inti', v('inflation').core_cpi_yoy_pct != null && `${num(v('inflation').core_cpi_yoy_pct)}%`, v('inflation').trend],
    ['Real yield 10Y', v('real_rate').real_yield_10y_pct != null && `${num(v('real_rate').real_yield_10y_pct, 2)}%`, v('real_rate').level],
    ['GDP QoQ', v('business_cycle_stage').gdp_qoq_pct != null && `${plus(v('business_cycle_stage').gdp_qoq_pct)}%`, v('business_cycle_stage').stage],
    ['VIX', v('volatility_index').vix != null && num(v('volatility_index').vix), v('volatility_index').level],
  ]

  return (
    <div className="sum">
      <div className="sum-title">
        <span>RINGKASAN PASAR</span>
        <span>{ok}/{all.length} AKTIF · {fresh} FRESH</span>
      </div>
      <div className="sum-grid">
        <div>
          <div className="sum-h">KESIMPULAN</div>
          <div className="sum-band">{ls?.band_label || '—'} <small>{num(ls?.final_score)}</small></div>
          <p>{data.context_summary.executive_summary}</p>
        </div>
        <div>
          <Bars title="PALING MENAHAN (skor 0–100)" rows={drags} color="#ff4d4d" />
          <Bars title="PENDUKUNG" rows={drivers} color="#00d26a" />
        </div>
        <div>
          <div className="sum-h">FAKTA KUNCI</div>
          {facts.map(([label, value, note]) => (
            <div className="sum-fact" key={label}>
              <span>{label}</span>
              <b>{value || '—'}</b>
              <em>{value ? note : ''}</em>
            </div>
          ))}
        </div>
      </div>
      <div className="sum-foot">
        <b>{conflicts.length} KONFLIK</b>
        {conflicts.map((c, i) => <div key={c}>{i + 1}. {c}</div>)}
      </div>
    </div>
  )
}
