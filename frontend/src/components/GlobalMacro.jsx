// Panel Global Macro: terpisah dari Layer Score (AS), belum dibacktest.
import { useEffect, useState } from 'react'

const TONE = { Goldilocks: '#2ee59d', Reflasi: '#ffa028', Stagflasi: '#ff5c5c', Perlambatan: '#4fd1e0' }
const num = (x, d = 2) => (x == null ? '—' : x.toFixed(d))
const signed = (x, d = 2) => (x == null ? '—' : `${x > 0 ? '+' : ''}${x.toFixed(d)}`)
const cell = { padding: '6px 8px', borderBottom: '1px solid #222a35', textAlign: 'right', whiteSpace: 'nowrap' }
const left = { ...cell, textAlign: 'left' }

function Spark({ history }) {
  if (!history || history.length < 2) return null
  const v = history.map((h) => h[1])
  const lo = Math.min(...v), span = Math.max(...v) - lo || 1
  const pts = v.map((y, i) => `${(i * 70) / (v.length - 1)},${18 - ((y - lo) / span) * 16}`).join(' ')
  return <svg width="70" height="20" aria-hidden="true"><polyline points={pts} fill="none" stroke="#ffa028" strokeWidth="1.5" /></svg>
}

function Metric({ item, unit = '' }) {
  if (!item) return <td style={cell}>—</td>
  return (
    <td style={cell} title={`Data ${item.month}${item.stale ? ' (basi)' : ''}`}>
      {num(item.value)}{unit} <small style={{ color: '#8a93a0' }}>{signed(item.change_3m)}{item.stale ? ' · basi' : ''}</small>
    </td>
  )
}

export default function GlobalMacro() {
  const [data, setData] = useState(null)
  useEffect(() => {
    fetch('/api/global_macro').then((r) => r.json()).then(setData).catch(() => {})
  }, [])
  const regions = data?.regions ?? []
  if (!regions.length) return null

  const known = regions.filter((r) => r.growth?.change_3m != null && !r.growth.stale)
  const rising = known.filter((r) => r.growth.change_3m > 0).length
  const us = regions.find((r) => r.name === 'Amerika Serikat')
  const id = regions.find((r) => r.name === 'Indonesia')
  const gap = us?.policy && id?.policy ? id.policy.value - us.policy.value : null

  return (
    <section style={{ background: '#05070a', border: '1px solid #ffa028', margin: '14px 0', fontFamily: 'monospace', color: '#e8e6e1' }}>
      <h2 style={{ margin: 0, padding: '6px 12px', fontSize: 13, background: '#ffa028', color: '#000' }}>GLOBAL MACRO · SIKLUS LIMA EKONOMI</h2>
      <div style={{ padding: 12, overflowX: 'auto', fontSize: 12 }}>
        <p><b>{rising} dari {known.length} ekonomi</b> indikator pendahulunya naik dalam 3 bulan.</p>
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ color: '#4fd1e0' }}>
              <th style={left}>Wilayah</th><th style={left}>Rezim</th><th style={cell}>CLI (Δ3 bln)</th><th style={left}>Tren CLI</th>
              <th style={cell}>Inflasi (Δ3 bln)</th><th style={cell}>Suku bunga (Δ3 bln)</th><th style={cell}>Indeks 90 hari</th>
            </tr>
          </thead>
          <tbody>
            {regions.map((r) => (
              <tr key={r.name}>
                <td style={left}>{r.name}</td>
                <td style={{ ...left, color: TONE[r.regime] ?? '#8a93a0', fontWeight: 700 }}>{r.regime ?? 'Belum jelas'}</td>
                <Metric item={r.growth} />
                <td style={left}><Spark history={r.growth?.history} /></td>
                <Metric item={r.inflation} unit="%" />
                <Metric item={r.policy} unit="%" />
                <td style={{ ...cell, color: r.market_90d >= 0 ? '#2ee59d' : '#ff5c5c' }}>{signed(r.market_90d)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
        {id && (
          <p>
            <b style={{ color: '#ffa028' }}>Indonesia:</b> {id.regime ? `rezim ${id.regime.toLowerCase()}` : 'rezim belum jelas'}, IHSG {signed(id.market_90d)}% dalam 90 hari
            {gap != null && `, selisih suku bunga BI terhadap The Fed ${signed(gap)} poin persen`}.
          </p>
        )}
        <small style={{ color: '#8a93a0' }}>
          Rezim dari arah CLI dan inflasi 3 bulan. Eropa: CLI dan inflasi memakai Jerman. Sumber: OECD, BIS, Yahoo Finance.
          Diperbarui {data.generated_at?.slice(0, 10)}. Tidak masuk Layer Score, belum dibacktest.
        </small>
      </div>
    </section>
  )
}
