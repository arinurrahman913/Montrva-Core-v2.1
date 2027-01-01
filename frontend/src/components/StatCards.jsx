import Icon from './Icon'

// stats: [{ label, value, tone?, icon?, accent?, onClick? }]
// tone: 'good' | 'warn' | 'bad' | undefined ; icon: Icon name ; accent: css color for icon badge
// onClick: kalau ada, tile jadi bisa diklik (buka rincian) + tampil hint
// variant 'terminal': gaya Bloomberg; bar (0-100) atau segments mengisi indikator
export default function StatCards({ stats, variant }) {
  return (
    <div className={`stats${variant === 'terminal' ? ' stats-term' : ''}`}>
      {stats.map((s, i) => (
        <div
          className={`stat${s.onClick ? ' stat-click' : ''}`}
          key={s.label}
          onClick={s.onClick}
          role={s.onClick ? 'button' : undefined}
          tabIndex={s.onClick ? 0 : undefined}
          style={{ '--c': s.accent || '#e8b84b', '--i': i }}
        >
          {s.icon && (
            <span className="stat-ic">
              <Icon name={s.icon} size={17} />
            </span>
          )}
          <div className="stat-label">{s.label}</div>
          <div className={`stat-value${s.tone ? ' ' + s.tone : ''}`}>{s.value}</div>
          {s.sub && <div className="stat-sub">{s.sub}</div>}
          {variant === 'terminal' && (
            <div className="stat-meter" aria-hidden="true">
              {s.segments
                ? Array.from({ length: s.segments }, (_, k) => <i key={k} />)
                : <i style={{ flex: 'none', width: `${s.bar || 0}%` }} />}
            </div>
          )}
          {s.onClick && <div className="stat-hint">Lihat perhitungan ›</div>}
        </div>
      ))}
    </div>
  )
}
