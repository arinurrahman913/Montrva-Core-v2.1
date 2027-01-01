// Popup Macro Calendar gaya terminal. Semua angka dari value komponen
// macro_calendar; yang tidak tersedia ditampilkan "—", tidak dikarang.
const NAMES = { 'Employment Situation': 'Nonfarm Payrolls', FOMC: 'Keputusan FOMC' }
const SHORT = { 'Employment Situation': 'NFP' }

const num = (n, d = 1) => (n == null ? '—' : n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }))
const signed = (n, d = 0) => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n, d)}`)
const monthName = (m) => (m ? new Date(`${m}T00:00:00Z`).toLocaleDateString('id-ID', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '—')

// Jam ET -> WIB, mengikuti daylight saving AS pada tanggal rilis.
function wib(date, timeET) {
  const noon = new Date(`${date}T12:00:00Z`)
  const zone = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', timeZoneName: 'shortOffset' })
    .formatToParts(noon).find((p) => p.type === 'timeZoneName').value
  const offset = Number(zone.replace('GMT', ''))
  const [h, m] = timeET.split(':').map(Number)
  const [y, mo, d] = date.split('-').map(Number)
  return new Date(Date.UTC(y, mo - 1, d, h - offset, m)).toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta', weekday: 'short', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit',
  })
}

function lastPrint(label, ind) {
  const pct = (k) => (ind[k] ? `${num(ind[k].value)}%` : '—')
  if (label === 'CPI') return `${pct('cpi_yoy')} · inti ${pct('core_cpi_yoy')}`
  if (label === 'PCE') return `inti ${pct('core_pce_yoy')}`
  if (label === 'PPI') return pct('ppi_yoy')
  if (label === 'JOLTS') return ind.jolts ? `${num(ind.jolts.value / 1000, 2)} juta` : '—'
  if (label === 'Employment Situation') {
    const last = ind.payrolls?.at(-1)
    return last ? `${signed(last.change)} rb · UR ${num(last.unrate)}%` : '—'
  }
  return '—'
}

// Pandangan disusun dengan aturan tetap dari angka, jadi ikut berubah tiap run.
function outlook(ind, agenda) {
  const out = []
  const head = ind.cpi_yoy?.value
  const core = ind.core_cpi_yoy?.value
  if (head != null && core != null) {
    const gap = head - core
    out.push(Math.abs(gap) < 0.25
      ? `Inflasi headline (${num(head)}%) sejalan dengan inti (${num(core)}%).`
      : `Inflasi headline ${num(head)}% berada ${num(Math.abs(gap))} poin ${gap > 0 ? 'di atas' : 'di bawah'} inti.`)
  }
  const jobs = ind.payrolls?.slice(-3) ?? []
  if (jobs.length === 3) {
    const avg = jobs.reduce((a, j) => a + j.change, 0) / 3
    out.push(`Rata-rata payrolls 3 bulan ${signed(avg)} ribu.`)
    const [first, , last] = jobs
    if (first.unrate != null && last.unrate != null) {
      const d = last.unrate - first.unrate
      out.push(`Pengangguran ${Math.abs(d) < 0.05 ? 'stabil' : d > 0 ? 'naik' : 'turun'} ke ${num(last.unrate)}%.`)
    }
  }
  const next = agenda.find((e) => e.impact === 'TINGGI')
  if (next) out.push(`Ujian utama berikutnya: ${NAMES[next.label] ?? next.label}, ${next.days_until} hari lagi.`)
  return out.join(' ')
}

function Bar({ label, value, max, text, tone }) {
  return (
    <div className="mc-bar">
      <span>{label}</span>
      <div><i className={tone} style={{ width: `${(Math.abs(value) / max) * 100}%` }} /></div>
      <b>{text}</b>
    </div>
  )
}

export default function MacroVisual({ v, score, weight }) {
  const ind = v.indicators ?? {}
  const agenda = v.agenda
  const next = v.top_events?.[0]
  const risk = { 'High Event Risk': 'TINGGI', 'Medium Event Risk': 'SEDANG', 'Low Event Risk': 'RENDAH' }[v.event_risk] ?? '—'
  const jobs = ind.payrolls ?? []
  const maxJob = Math.max(...jobs.map((j) => Math.abs(j.change)), 1)
  const cpi = [['Headline', 'cpi_yoy'], ['Inti', 'core_cpi_yoy'], ['Energi', 'energy_yoy'], ['Pangan', 'food_yoy'], ['Shelter', 'shelter_yoy']]
    .filter(([, k]) => ind[k])
  const maxCpi = Math.max(...cpi.map(([, k]) => Math.abs(ind[k].value)), 1)
  const mom = ind.core_cpi_mom?.value

  return (
    <div className="msection">
      <div className="msection-title">Kalender risiko AS · per {v.as_of}</div>
      <div className="dxy-kpi">
        {[
          ['Risiko agenda (CPI & NFP)', risk],
          ['Rilis utama berikut', next ? `${SHORT[next.label] ?? next.label} · ${next.days_until} hari` : '—'],
          ['Skor komponen', score != null ? `${score.toFixed(0)} / 100` : '—'],
          ['Kontribusi Layer', score != null && weight != null ? `${num(score * weight, 2)} poin` : '—'],
        ].map(([l, n]) => <div key={l}><span>{l}</span><b>{n}</b></div>)}
      </div>

      <div className="msection-title">Linimasa 30 hari</div>
      <div className="mc-line">
        {agenda.map((e, i) => (
          <span key={`${e.label}${e.date}`} className={e.impact === 'TINGGI' ? 'hi' : ''}
            style={{ left: `${(e.days_until / v.horizon_days) * 90}%`, top: `${(i % 3) * 16}px` }}>
            ▲ {SHORT[e.label] ?? e.label}
          </span>
        ))}
      </div>

      <div className="msection-title">Agenda (jam WIB)</div>
      <div className="table-wrap">
        <table>
          <thead><tr><th>Waktu</th><th>Rilis</th><th>Periode data</th><th>Angka terakhir</th><th>Dampak</th><th>H−</th></tr></thead>
          <tbody>
            {agenda.map((e) => (
              <tr key={`${e.label}${e.date}`} style={{ cursor: 'default' }}>
                <td>{wib(e.date, e.time_et)}</td>
                <td><b>{NAMES[e.label] ?? e.label}</b></td>
                <td>{monthName(e.period)}</td>
                <td>{lastPrint(e.label, ind)}</td>
                <td className={e.impact === 'TINGGI' ? 'bbg-no' : ''}>{e.impact}</td>
                <td>{e.days_until}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="dxy-cols">
        <div>
          <div className="msection-title">Payrolls bulanan (ribu) · pengangguran</div>
          {jobs.map((j) => (
            <Bar key={j.month} label={`${monthName(j.month)} · ${num(j.unrate)}%`} value={j.change} max={maxJob}
              text={signed(j.change)} tone={j.change < 0 ? 'no' : 'ok'} />
          ))}
        </div>
        <div>
          <div className="msection-title">CPI tahunan {monthName(ind.cpi_yoy?.month)}</div>
          {cpi.map(([l, k]) => (
            <Bar key={k} label={l} value={ind[k].value} max={maxCpi} text={`${num(ind[k].value)}%`} tone={ind[k].value < 0 ? 'ok' : ''} />
          ))}
        </div>
        {mom != null && (
          <div>
            <div className="msection-title">Skenario CPI inti bulanan</div>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Hasil</th><th>Yield</th><th>USD</th><th>Saham growth</th></tr></thead>
                <tbody>
                  <tr><td className="bbg-no">Panas ≥{num(mom + 0.1)}%</td><td>▲</td><td>▲</td><td>▼</td></tr>
                  <tr><td>Sejalan {num(mom)}%</td><td>■</td><td>■</td><td>■</td></tr>
                  <tr><td className="bbg-ok">Dingin ≤{num(mom - 0.1)}%</td><td>▼</td><td>▼</td><td>▲</td></tr>
                </tbody>
              </table>
            </div>
            <p className="narrative">Acuan: angka bulan terakhir, bukan konsensus pasar. Arah = kecenderungan umum.</p>
          </div>
        )}
        <div>
          <div className="msection-title">Pandangan</div>
          <p className="narrative">{outlook(ind, agenda)}</p>
        </div>
      </div>

      {v.gaps?.length > 0 && <p className="narrative bbg-no">Gagal diambil: {v.gaps.join(', ')}.</p>}
      <p className="narrative">Sumber: FRED (angka dan tanggal rilis), Federal Reserve (jadwal FOMC, tentatif). Jam rilis mengikuti jadwal lazim. Kategori CPI energi, pangan, shelter disesuaikan musiman. Bukan saran investasi.</p>
    </div>
  )
}
