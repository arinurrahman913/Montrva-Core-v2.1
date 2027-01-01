import { api } from '../api'
import { useStageData } from '../useStageData'
import './ContributionChart.css'
import './FollowMoney.css'

const tone = (v) => (v == null ? 'flat' : v > 0 ? 'up' : 'down')
const num = (v, d = 1, unit = '') => (v == null ? '—' : `${v > 0 ? '+' : ''}${v.toFixed(d)}${unit}`)

function Box({ title, note, children }) {
  return (
    <div className="bb">
      <div className="bb-bar"><b>{title}</b><span>{note}</span></div>
      {children}
    </div>
  )
}

const List = ({ rows, digits, unit }) => rows.map((r) => (
  <div className="fm-line" key={r.name}><span>{r.name}</span><b className={tone(r.chg)}>{num(r.chg, digits, unit)}</b></div>
))

export default function FollowMoney() {
  const { data, error } = useStageData(api.flow)
  if (!data) return <Box title="FOLLOW THE MONEY"><div className="fm-line">{error ? 'Belum ada data. Tekan Generate (Layer 1).' : 'Memuat…'}</div></Box>
  const names = (s) => data.assets.filter((a) => a.signal === s).map((a) => a.name).join(', ') || '—'

  return (
    <div className="fm">
      <Box title="FOLLOW THE MONEY" note={new Date(data.generated_at).toLocaleString('id-ID')}>
        <div className="fm-line fm-sum"><span><b className="up">MASUK:</b> {names('MASUK')}</span></div>
        <div className="fm-line fm-sum"><span><b className="down">KELUAR:</b> {names('KELUAR')}</span></div>
        <div className="fm-scroll">
          <table>
            <thead><tr>{['KELAS ASET', '1 MGG', '1 BLN', 'VOL', 'CMF', 'ARUS M$', 'SINYAL'].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>
              {data.assets.map((a) => (
                <tr key={a.ticker}>
                  <td title={a.ticker}>{a.name}</td>
                  {[a.w1, a.m1].map((v, i) => <td key={i} className={tone(v)}>{num(v, 1, '%')}</td>)}
                  <td className={a.rvol >= 1.3 ? 'fm-hot' : 'flat'}>{a.rvol == null ? '—' : `${a.rvol.toFixed(1)}x`}</td>
                  <td className={tone(a.cmf)}>{num(a.cmf, 2)}</td>
                  <td className={tone(a.flow)}>{num(a.flow)}</td>
                  <td className={a.signal === 'MASUK' ? 'up' : a.signal === 'KELUAR' ? 'down' : 'flat'}><b>{a.signal}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="fm-line fm-title">ROTASI SEKTOR vs S&P 500</div>
          <div className="fm-quad">
            {Object.entries(data.sectors).map(([k, v]) => <div key={k}><b className={`q-${k}`}>{k}</b><br />{v.join(', ') || '—'}</div>)}
          </div>
        <div className="fm-line flat">Sinyal: harga 1 bln, CMF, dan arus ETF harus searah. Arus ETF tampil setelah riwayat 28 hari terkumpul.</div>
      </Box>
      <div className="fm-two">
        <Box title="SELERA RISIKO" note="1 BULAN"><List rows={data.ratios} unit="%" /></Box>
        <Box title="POSISI SPEKULAN (CFTC)" note={data.cot[0]?.date || 'MINGGUAN'}><List rows={data.cot} digits={0} unit=" kontrak" /></Box>
        <Box title="PARKIR UANG" note="PERUBAHAN, M$"><List rows={data.parking} /></Box>
      </div>
    </div>
  )
}
