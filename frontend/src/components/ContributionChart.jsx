import { prettyLabel } from '../format'
import './ContributionChart.css'

function role(score) {
  if (score >= 55) return { key: 'up', text: 'DRIVER' }
  if (score <= 45) return { key: 'down', text: 'DRAG' }
  return { key: 'flat', text: 'NETRAL' }
}

export default function ContributionChart({ contributions, statusByComponent = {} }) {
  const rows = [...contributions].sort((a, b) => b.weighted - a.weighted)
  const max = Math.max(...rows.map((r) => r.weighted), 1)
  const total = rows.reduce((sum, r) => sum + r.weighted, 0)
  const count = (key) => rows.filter((r) => role(r.score).key === key).length

  return (
    <div className="bb">
      <div className="bb-bar"><b>CONTRIBUTION TO LAYER SCORE</b><span>TOTAL {total.toFixed(1)}</span></div>
      <div className="bb-stats">
        <span className="up">{'\u25B2'} {count('up')} DRIVER</span>
        <span className="down">{'\u25BC'} {count('down')} DRAG</span>
        <span className="flat">{'\u25A0'} {count('flat')} NETRAL</span>
      </div>
      <div className="bb-row bb-head">
        <span>#</span><span>KOMPONEN</span><span />
        <span className="bb-opt">SKOR</span><span className="bb-opt">BOBOT</span><span>KONTRIB</span>
      </div>
      {rows.map((r, i) => {
        const meta = role(r.score)
        const status = statusByComponent[r.component] || 'ok'
        return (
          <div className={`bb-row ${meta.key}`} key={r.component} title={`${meta.text} - status ${status}`}>
            <span className="bb-rank">{i + 1}</span>
            <span className="bb-name">{prettyLabel(r.component)}{status !== 'ok' && ' *'}</span>
            <span className="bb-track"><i style={{ width: `${(r.weighted / max) * 100}%` }} /></span>
            <span className="bb-opt bb-score">{r.score.toFixed(0)}</span>
            <span className="bb-opt">{(r.weight * 100).toFixed(0)}%</span>
            <span className="bb-val">{r.weighted.toFixed(1)}</span>
          </div>
        )
      })}
    </div>
  )
}