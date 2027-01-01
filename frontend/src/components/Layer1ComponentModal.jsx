import { useEffect } from 'react'
import { ratingClass, prettyLabel } from '../format'
import { describeComponent, deltaArrow, interpretationOf } from '../layer1meta'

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

  return (
    <div className="modal" onClick={(e) => e.target.classList.contains('modal') && onClose()}>
      <div className={`modal-box bbg${c.value?.signals || c.value?.assets ? ' wide' : ''}`}>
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

          {c._key === "market_regime" && c.value?.aggregate_signals && (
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

          {c._key === "market_regime" && c.value?.triggers && (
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

          {c.value?.assets && <CommodityVisual v={c.value} />}

          {c.narrative && (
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

          {!c.value?.signals && !c.value?.assets && c.evidence?.length > 0 && (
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
