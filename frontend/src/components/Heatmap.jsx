import { useState } from 'react'
import { api } from '../api'
import { useStageData } from '../useStageData'
import './Heatmap.css'

const color = (v) => {
  if (v == null || Math.abs(v) < 0.1) return '#2a2a2a'
  const i = Math.abs(v) < 0.7 ? 0 : Math.abs(v) < 1.5 ? 1 : 2
  return (v > 0 ? ['#0d3b22', '#10602f', '#0f7a37'] : ['#4a1217', '#7c1620', '#a81824'])[i]
}

function Tiles({ items, period }) {
  return (
    <div className="hm-grid">
      {items.map((t) => {
        const v = t.chg[period]
        return (
          <div className="hm-tile" key={t.ticker} style={{ background: color(v) }} title={`${t.ticker} · data ${t.date || '—'}`}>
            <b>{t.name}</b>
            <strong>{v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(2)}%`}</strong>
            <small>{t.date ? t.date.slice(5).split('-').reverse().join('/') : 'tidak ada data'}</small>
          </div>
        )
      })}
    </div>
  )
}

export default function Heatmap() {
  const { data, error } = useStageData(api.heatmap)
  const [tab, setTab] = useState('world')
  const [period, setPeriod] = useState('1D')
  const sectors = data ? [...data.sectors].sort((a, b) => (b.chg[period] ?? -999) - (a.chg[period] ?? -999)) : []

  return (
    <div className="hm">
      <div className="hm-head">{tab === 'world' ? 'PETA INDEKS DUNIA' : 'PETA SEKTOR AS · terkuat ke terlemah'}</div>
      <div className="hm-bar">
        <div>
          {[['world', 'DUNIA'], ['sector', 'SEKTOR AS']].map(([id, label]) => (
            <button key={id} className={tab === id ? 'on' : ''} onClick={() => setTab(id)}>{label}</button>
          ))}
        </div>
        <div>
          {['1D', '7D', '30D', '90D'].map((p) => (
            <button key={p} className={period === p ? 'on' : ''} onClick={() => setPeriod(p)}>{p}</button>
          ))}
        </div>
      </div>
      {!data ? (
        <div className="hm-empty">{error ? 'Belum ada data heatmap. Tekan Generate (Layer 1).' : 'Memuat…'}</div>
      ) : tab === 'sector' ? (
        <Tiles items={sectors} period={period} />
      ) : (
        Object.entries(data.world).map(([region, items]) => (
          <div key={region}>
            <div className="hm-region">{region}</div>
            <Tiles items={items} period={period} />
          </div>
        ))
      )}
    </div>
  )
}
