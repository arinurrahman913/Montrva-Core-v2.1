// Popup Breadth, Regime, Sentiment gaya terminal. Angka hanya dari value komponen.
const num = (n, d = 1) => (n == null ? '—' : n.toLocaleString('id-ID', { minimumFractionDigits: d, maximumFractionDigits: d }))
const signed = (n, d = 1) => (n == null ? '—' : `${n > 0 ? '+' : ''}${num(n, d)}`)

function Kpi({ items }) {
  return <div className="l1v-kpi">{items.map(([l, n, sub, tone]) => <div key={l}><span>{l}</span><b>{n}</b><small className={tone}>{sub}</small></div>)}</div>
}

const Title = ({ children }) => <div className="l1v-title">{children}</div>

function Screen({ name, summary, children }) {
  return (
    <div className="msection l1v">
      <div className="l1v-head">{name}</div>
      <p className="l1v-summary">{summary}</p>
      {children}
    </div>
  )
}

function Row({ label, value, tone = '' }) {
  return <div className="cs-flag"><span>{label}</span><b className={tone}>{value}</b></div>
}

function Bar({ label, value }) {
  return (
    <div className="mc-bar">
      <span>{label}</span>
      <div><i className={value >= 60 ? 'ok' : value < 40 ? 'no' : ''} style={{ width: `${value}%` }} /></div>
      <b>{num(value, 0)}%</b>
    </div>
  )
}

// lines: [[nama, warna, [angka|null]]], semua di sumbu yang sama.
function Lines({ dates, lines, label }) {
  const all = lines.flatMap(([, , vals]) => vals).filter((n) => n != null)
  if (all.length < 2) return <p className="narrative">Riwayat belum tersedia.</p>
  const lo = Math.min(...all)
  const span = Math.max(...all) - lo || 1
  const pts = (vals) => vals.map((n, i) => (n == null ? null : `${(i / Math.max(vals.length - 1, 1)) * 600},${155 - ((n - lo) / span) * 150}`)).filter(Boolean).join(' ')
  return (
    <>
      <svg className="cs-chart" viewBox="0 0 600 160" preserveAspectRatio="none" role="img" aria-label={label}>
        {lines.map(([name, color, vals]) => <polyline key={name} points={pts(vals)} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div className="l1v-legend">{lines.map(([name, color]) => <span key={name} style={{ color }}>━ {name}</span>)}</div>
      <p className="narrative">{dates[0]} sampai {dates.at(-1)}. Rentang {num(lo, 0)} – {num(Math.max(...all), 0)}.</p>
    </>
  )
}

const contribution = (score, weight) => (score != null && weight != null ? `${num(score * weight, 2)} poin` : '—')
const UP = 'bbg-ok', DOWN = 'bbg-no', FLAT = 'l1v-amber'

export function BreadthVisual({ v, score, weight }) {
  const h = v.ma_history
  const dates = (h.ma20.length ? h.ma20 : h.ma200).map((x) => x[0])
  const align = (rows) => { const m = new Map(rows); return dates.map((d) => m.get(d) ?? null) }
  const p = v.pct_above_ma200
  const short = h.ma20.at(-1)?.[1]
  const chg = h.ma200.length > 20 ? h.ma200.at(-1)[1] - h.ma200.at(-21)[1] : null
  const ratio = v.declines ? v.advances / v.declines : null
  const net = v.new_highs - v.new_lows
  const sectors = v.sectors ?? []
  const gap = sectors.length > 1 ? sectors[0][1] - sectors.at(-1)[1] : null
  const trend = p >= 60 ? 'Konstruktif' : p >= 40 ? 'Campuran' : 'Lemah'
  const momentum = short == null ? '—' : short < p - 5 ? 'Melemah' : short > p + 5 ? 'Menguat' : 'Stabil'
  const base = p >= 60 ? 'Tren jangka panjang ditopang mayoritas saham' : p > 50 ? 'Tren jangka panjang masih ditopang mayoritas tipis' : p >= 40 ? 'Partisipasi tren jangka panjang terbelah' : 'Sebagian besar saham berada di bawah tren jangka panjang'
  const tail = momentum === 'Melemah' ? ', sementara momentum jangka pendek melemah.' : momentum === 'Menguat' ? ', dan momentum jangka pendek menguat.' : '.'
  return (
    <Screen name="Partisipasi Pasar (Market Breadth)" summary={base + tail}>
      <Kpi items={[
        ['Saham di atas MA200', `${num(p)}%`, chg == null ? '' : `${signed(chg)} poin / 20 hari`, chg < 0 ? DOWN : UP],
        ['Rasio naik / turun', ratio == null ? '—' : num(ratio, 2), `${v.advances} naik · ${v.declines} turun`, ratio >= 1 ? UP : DOWN],
        ['Net new high 52 mg', signed(net, 0), `${v.new_highs} high · ${v.new_lows} low`, net >= 0 ? UP : DOWN],
        ['Momentum jangka pendek', short == null ? '—' : `${num(short)}%`, 'di atas MA20', momentum === 'Melemah' ? DOWN : FLAT],
        ['Kontribusi skor', contribution(score, weight), `${num(v.universe_size, 0)} saham dipantau`, ''],
      ]} />
      <Title>Partisipasi tren (% saham di atas rata-rata)</Title>
      <Lines dates={dates} label="Persentase saham di atas MA20, MA50, MA200" lines={[['MA20', '#4fd1e0', align(h.ma20)], ['MA50', '#ffa028', align(h.ma50)], ['MA200', '#eee', align(h.ma200)]]} />
      <div className="dxy-cols">
        <div>
          <Title>Garis advance/decline</Title>
          <Lines dates={(v.ad_line ?? []).map((x) => x[0])} label="Garis advance decline" lines={[['A/D kumulatif', '#ffa028', (v.ad_line ?? []).map((x) => x[1])]]} />
          <Title>S&P 500</Title>
          <Lines dates={(v.index_history ?? []).map((x) => x[0])} label="S&P 500" lines={[['S&P 500', '#4fd1e0', (v.index_history ?? []).map((x) => x[1])]]} />
        </div>
        <div>
          <Title>Kepemimpinan sektor (% di atas MA200)</Title>
          {sectors.length ? sectors.map(([s, pct]) => <Bar key={s} label={s} value={pct} />) : <p className="narrative">Data sektor belum tersedia.</p>}
        </div>
        <div>
          <Title>Penilaian</Title>
          <Row label="Struktur tren" value={trend} tone={p >= 60 ? UP : p >= 40 ? FLAT : DOWN} />
          <Row label="Momentum" value={momentum} tone={momentum === 'Melemah' ? DOWN : momentum === 'Menguat' ? UP : FLAT} />
          <Row label="Selisih antar sektor" value={gap == null ? '—' : `${num(gap, 0)} poin`} />
          <Row label="Jarak ke zona lemah (<40%)" value={`${signed(p - 40)} poin`} tone={p < 40 ? DOWN : ''} />
        </div>
      </div>
      <p className="narrative">Universe internal, bukan konstituen S&P 500. Sumber: cache harga Screening dan Yahoo Finance.</p>
    </Screen>
  )
}

const NAMES = { volatility_index: 'Volatilitas (VIX)', market_breadth: 'Partisipasi saham', liquidity_conditions: 'Likuiditas', credit_spread: 'Spread kredit', currency_dxy: 'Dolar AS (DXY)', business_cycle_stage: 'Siklus bisnis' }
const SIGNAL = { bullish: ['▲ Mendukung', UP], bearish: ['▼ Menekan', DOWN], neutral: ['■ Netral', FLAT] }

export function RegimeVisual({ v, score, weight }) {
  const h = v.price_history
  const [date, price, ma50, ma200] = h.at(-1)
  const dist = (ma) => (ma ? (price / ma - 1) * 100 : null)
  const closes = h.map((x) => x[1])
  const drawdown = (price / Math.max(...closes) - 1) * 100
  const rets = closes.slice(-21).map((c, i, a) => (i ? Math.log(c / a[i - 1]) : null)).slice(1)
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length
  const vol = rets.length > 1 ? Math.sqrt(rets.reduce((a, r) => a + (r - mean) ** 2, 0) / (rets.length - 1) * 252) * 100 : null
  const text = {
    bull: ['Bullish', 'Tren naik terkonfirmasi: harga di atas MA50, dan MA50 di atas MA200.', 'Tren naik berlanjut', `Tutup di bawah MA50 (${num(ma50, 0)})`],
    bear: ['Bearish', 'Tren turun terkonfirmasi: harga di bawah MA50, dan MA50 di bawah MA200.', 'Tren turun berlanjut', `Tutup di atas MA50 (${num(ma50, 0)})`],
    sideways: ['Konsolidasi', 'Belum ada tren yang tegas: susunan harga, MA50, dan MA200 tidak searah.', 'Pergerakan dalam rentang', `Perubahan posisi terhadap MA50 (${num(ma50, 0)})`],
  }[v.regime]
  const tone = v.regime === 'bull' ? UP : v.regime === 'bear' ? DOWN : FLAT
  return (
    <Screen name="Rezim Pasar (S&P 500)" summary={text[1]}>
      <Kpi items={[
        ['Rezim', text[0], `skor ${num(score, 0)} · ${contribution(score, weight)}`, tone],
        ['S&P 500', num(price, 0), `${signed(dist(ma50))}% vs MA50`, price > ma50 ? UP : DOWN],
        ['Jarak ke MA200', `${signed(dist(ma200))}%`, `MA200 ${num(ma200, 0)}`, price > ma200 ? UP : DOWN],
        ['Drawdown', `${num(drawdown)}%`, `dari puncak ${h.length} sesi`, FLAT],
        ['Volatilitas 20 hari', vol == null ? '—' : `${num(vol)}%`, 'disetahunkan', FLAT],
      ]} />
      <Title>Harga dan tren, per {date}</Title>
      <Lines dates={h.map((x) => x[0])} label="S&P 500 dengan MA50 dan MA200" lines={[['S&P 500', '#eee', closes], ['MA50', '#ffa028', h.map((x) => x[2])], ['MA200', '#4fd1e0', h.map((x) => x[3])]]} />
      <div className="dxy-cols">
        <div>
          <Title>Konfirmasi lintas aset</Title>
          {Object.entries(v.aggregate_signals ?? {}).map(([k, d]) => <Row key={k} label={NAMES[k] ?? k} value={SIGNAL[d]?.[0] ?? d} tone={SIGNAL[d]?.[1]} />)}
          <p className="narrative">Konfirmasi tidak mengubah skor rezim.</p>
        </div>
        <div>
          <Title>Skenario</Title>
          <Row label="Dasar" value={text[2]} tone={tone} />
          <Row label="Waspada" value={text[3]} tone={FLAT} />
          <Row label="Perubahan struktur" value={`MA50 memotong MA200 (${num(ma200, 0)})`} />
        </div>
      </div>
    </Screen>
  )
}

const INPUTS = { vix: 'VIX', market_breadth: 'Partisipasi saham', cftc: 'Posisi futures (CFTC)', finra: 'Short volume (FINRA)', put_call: 'Put/Call (CBOE)', aaii: 'Survei AAII' }

export function SentimentVisual({ v, score, weight }) {
  const s = v.score_0_100
  const used = new Map(v.per_input.map((x) => [x.input, x.score]))
  const scores = [...used.values()]
  const spread = scores.length > 1 ? Math.max(...scores) - Math.min(...scores) : null
  const overlap = ['vix', 'market_breadth'].filter((k) => used.has(k))
  const mood = s >= 65 ? 'Optimisme tinggi (Greed)' : s > 55 ? 'Optimisme moderat, belum euforia' : s >= 45 ? 'Sentimen berimbang' : s > 35 ? 'Cenderung hati-hati' : 'Pesimisme tinggi (Fear)'
  const split = spread != null && spread >= 30
  const c = v.composition
  return (
    <Screen name="Sentimen Investor" summary={`${mood}.${split ? ' Indikator masih terbelah, sehingga keyakinan sinyal rendah.' : ''}`}>
      <Kpi items={[
        ['Skor komposit', num(s), `${c.bullish} bullish · ${c.neutral} netral · ${c.bearish} bearish`, FLAT],
        ['Jarak ke zona Greed', num(Math.max(65 - s, 0)), 'poin (ambang 65)', FLAT],
        ['Jarak ke zona Fear', num(Math.max(s - 35, 0)), 'poin (ambang 35)', FLAT],
        ['Selisih antar indikator', spread == null ? '—' : num(spread, 0), split ? 'sinyal terbelah' : 'sinyal searah', split ? DOWN : UP],
        ['Cakupan data', `${used.size} / ${v.inputs_total}`, contribution(score, weight), ''],
      ]} />
      <div className="l1v-gauge"><span>FEAR</span><span>NETRAL</span><span>GREED</span><i style={{ left: `${s}%` }} /></div>
      <div className="dxy-cols">
        <div>
          <Title>Kontributor skor (0–100)</Title>
          {Object.entries(INPUTS).map(([k, label]) => (used.has(k)
            ? <Bar key={k} label={label} value={used.get(k)} />
            : <Row key={k} label={label} value="Tidak tersedia" />))}
        </div>
        <div>
          <Title>Catatan metodologi</Title>
          <p className="narrative">Skor komposit adalah rata-rata indikator yang tersedia.</p>
          {overlap.length > 0 && <p className="narrative">{overlap.map((k) => INPUTS[k]).join(' dan ')} juga dibobot sebagai komponen tersendiri, sehingga terhitung ganda.</p>}
        </div>
      </div>
    </Screen>
  )
}

export function VixVisual({ v }) {
  const h = v.vix_history ?? []
  const ratio = v.vix / v.median_5y
  const low = v.median_5y * 0.85, high = v.median_5y * 1.25
  const term = v.vix3m ? v.vix / v.vix3m : null
  const [label, tone, view] = {
    low: ['Tenang', UP, 'Premi lindung nilai murah. Kondisi mendukung aset berisiko, tetapi waspadai rasa aman berlebihan.'],
    normal: ['Normal', FLAT, 'Volatilitas dalam rentang wajar. Eksposur dapat dipertahankan dengan disiplin risiko biasa.'],
    high: ['Tertekan', DOWN, 'Pasar membayar mahal untuk perlindungan. Utamakan pengurangan risiko dan likuiditas.'],
  }[v.level]
  const flat = (n) => h.map(() => n)
  return (
    <Screen name="Volatilitas Pasar (CBOE VIX)" summary={`VIX ${num(v.vix, 2)}, rezim ${label.toLowerCase()}: ${signed((ratio - 1) * 100)}% terhadap median 5 tahun.`}>
      <Kpi items={[
        ['VIX', num(v.vix, 2), label, tone],
        ['vs median 5 tahun', `${num(ratio, 2)}×`, `median ${num(v.median_5y, 2)}`, tone],
        ['Gerak harian tersirat', `±${num(v.vix / Math.sqrt(252), 2)}%`, 'VIX ÷ √252', FLAT],
        ['Gerak 30 hari tersirat', `±${num(v.vix / Math.sqrt(12), 2)}%`, 'VIX ÷ √12', FLAT],
      ]} />
      <Title>Tren 12 bulan dan batas rezim</Title>
      <Lines dates={h.map((x) => x[0])} label="VIX 12 bulan" lines={[['VIX', '#ffa028', h.map((x) => x[1])], ['Batas tinggi', '#ff6b6b', flat(high)], ['Median 5 th', '#4fd1e0', flat(v.median_5y)], ['Batas rendah', '#33d17a', flat(low)]]} />
      <div className="dxy-cols">
        <div>
          <Title>Struktur tenor</Title>
          <Row label="VIX3M (3 bulan)" value={num(v.vix3m, 2)} />
          <Row label="Rasio VIX / VIX3M" value={term == null ? '—' : `${num(term, 2)} · ${term < 1 ? 'Contango' : 'Backwardation'}`} tone={term == null ? '' : term < 1 ? UP : DOWN} />
          <Row label="Jarak ke batas tinggi" value={`${signed(high - v.vix)} poin`} />
        </div>
        <div>
          <Title>Pandangan analis</Title>
          <p className="narrative">{view}</p>
          <p className="narrative">Pemicu tinjau ulang: VIX di atas {num(high)} atau rasio tenor di atas 1,00.</p>
        </div>
      </div>
      <p className="narrative">Sumber: Yahoo Finance (^VIX, ^VIX3M). Bukan saran investasi.</p>
    </Screen>
  )
}

export function YieldVisual({ v }) {
  const h = v.spread_history ?? []
  const bp = (n) => Math.round(n * 100)
  const s = v.spread_10y_2y, d2 = v.yield_2y_delta_1m, d10 = v.yield_10y_delta_1m
  const chg = bp(v.spread_delta_1m)
  const side = d2 <= 0 && d10 <= 0 ? 'bull' : d2 >= 0 && d10 >= 0 ? 'bear' : 'twist'
  const pattern = chg === 0 ? 'pergeseran paralel' : `${side} ${chg > 0 ? 'steepening' : 'flattening'}`
  const [label, tone, view] = {
    normal: ['Normal', UP, 'Sinyal resesi dari bentuk kurva tidak aktif. Kurva positif cenderung menopang margin perbankan.'],
    flat: ['Datar', FLAT, 'Pasar melihat prospek pertumbuhan melemah. Selektif pada sektor siklikal.'],
    inverted: ['Inversi', DOWN, 'Peringatan dini resesi aktif. Utamakan kualitas neraca dan sikap defensif.'],
  }[v.shape]
  return (
    <Screen name="Kurva Imbal Hasil US Treasury" summary={`Spread 10Y–2Y ${signed(bp(s), 0)} bp, kurva ${label.toLowerCase()} dengan ${pattern} dalam sebulan.`}>
      <Kpi items={[
        ['UST 2 tahun', `${num(v.yield_2y, 2)}%`, `${signed(bp(d2), 0)} bp / 1 bln`, FLAT],
        ['UST 10 tahun', `${num(v.yield_10y, 2)}%`, `${signed(bp(d10), 0)} bp / 1 bln`, FLAT],
        ['Spread 10Y–2Y', `${signed(bp(s), 0)} bp`, label, tone],
        ['Perubahan spread', `${signed(chg, 0)} bp`, `3 bln ${signed(bp(v.spread_delta_3m), 0)} bp`, FLAT],
      ]} />
      <Title>Spread 10Y–2Y, 3 bulan (bp)</Title>
      <Lines dates={h.map((x) => x[0])} label="Spread 10Y-2Y" lines={[['Spread', '#4fd1e0', h.map((x) => bp(x[1]))], ['Ambang datar', '#ffa028', h.map(() => 25)], ['Inversi', '#ff6b6b', h.map(() => 0)]]} />
      <div className="dxy-cols">
        <div>
          <Title>Dekomposisi 1 bulan</Title>
          <Row label="2Y: lalu → kini" value={`${num(v.yield_2y - d2, 2)}% → ${num(v.yield_2y, 2)}%`} />
          <Row label="10Y: lalu → kini" value={`${num(v.yield_10y - d10, 2)}% → ${num(v.yield_10y, 2)}%`} />
          <Row label="Pola" value={pattern} tone={FLAT} />
          <Row label="Jarak ke ambang datar" value={`${signed(bp(s) - 25, 0)} bp`} tone={s < 0.25 ? DOWN : ''} />
        </div>
        <div>
          <Title>Pandangan analis</Title>
          <p className="narrative">{view}</p>
          <p className="narrative">Catatan risiko: kurva yang kembali positif setelah inversi belum berarti aman; resesi historisnya kerap mulai pada fase tersebut.</p>
        </div>
      </div>
      <p className="narrative">Sumber: FRED DGS2, DGS10, T10Y2Y (per {v.as_of}). Bukan saran investasi.</p>
    </Screen>
  )
}
