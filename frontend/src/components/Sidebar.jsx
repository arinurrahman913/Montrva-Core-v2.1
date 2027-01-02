import { useState, useEffect } from 'react'
import Icon from './Icon'
import './sidebar.css'
import logo from '../assets/montrva-logo.png'
import { api } from '../api'

// Tahapnya tetap dihitung pipeline, hanya nav-nya yang disembunyikan: menyajikan
// /api/aggregator (43 MB) ke browser terlalu berat.
const HIDDEN_NAV_ITEMS = new Set(['aggregator', 'historical'])

const it = (id, code, label, desc, personal) => ({ id, code, label, desc, personal })
const NAV_GROUPS = [
  { title: 'Pasar', sub: 'top-down', color: '#ffa028', items: [it('layer1', 'MACR', 'Macro Conditions', 'Skor & zona pasar')] },
  { title: 'Riset emiten', sub: 'bottom-up', color: '#ffa028', items: [
    it('screening', 'SCRN', 'Equity Screener', 'Saring emiten'),
    it('evidence', 'DATA', 'Data & Filings', 'Data pasar & laporan'),
    it('knowledge', 'FUND', 'Fundamental Profile', 'Profil keuangan'),
    it('catalyst', 'EVNT', 'Catalyst Calendar', 'Agenda pemicu'),
  ] },
  { title: 'Analitik populasi', color: '#ffa028', items: [
    it('institutional_flow', 'FLOW', 'Institutional Flow', 'Arus dana institusi'),
    it('peer', 'RVAL', 'Relative Valuation', 'Murah atau mahal'),
    it('confidence', 'CONF', 'Data Confidence', 'Mutu & kesegaran data'),
    it('risk', 'RISK', 'Risk Monitor', 'Pantau risiko'),
    it('reasoning', 'THES', 'Investment Lenses', 'Sudut pandang tesis'),
    it('aggregator', 'SYNT', 'Cross-Lens Synthesis', 'Gabungan lensa'),
    it('personal_aggregator', 'IDEA', 'Conviction Board', 'Daftar keyakinan', true),
  ] },
  { title: 'Kinerja', color: '#ffa028', items: [
    it('historical', 'HIST', 'Historical Snapshots', 'Rekam harian'),
    it('personal_historical', 'TRCK', 'Signal Track Record', 'Rapor sinyal', true),
  ] },
]
// Hanya dirender kalau backend personalEnabled.
const PERSONAL_NAV_GROUP = { title: 'Keputusan', sub: 'pribadi', color: '#ffa028', items: [
  it('portfolio', 'PORT', 'Portfolio', 'Posisi saya'),
  it('action_rules', 'RULE', 'Decision Rules', 'Aturan keputusan'),
  it('personal_calibration', 'CALB', 'Model Calibration', 'Akurasi model'),
] }

function ScoreCard() {
  const [ls, setLs] = useState(null)
  useEffect(() => {
    let cancelled = false
    api.layer1().then((d) => { if (!cancelled) setLs(d?.layer_score || null) }).catch(() => {})
    return () => { cancelled = true }
  }, [])
  if (typeof ls?.final_score !== 'number') return null
  const s = ls.final_score
  const color = s < 35 ? '#ff4d4d' : s <= 65 ? '#ffa028' : '#00d26a'
  return (
    <div style={{ margin: '8px 0', padding: 8, border: '1px solid #242a33', fontFamily: 'Consolas, monospace' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
        <span style={{ color: '#a8adb5', fontSize: 10 }}>LAYER SCORE</span>
        <b style={{ color, fontSize: 20 }}>{s.toFixed(1)}</b>
      </div>
      <div style={{ height: 5, margin: '4px 0', position: 'relative', background: 'linear-gradient(90deg,#ff4d4d 0 35%,#ffa028 35% 65%,#00d26a 65%)' }}>
        <span style={{ position: 'absolute', left: `${s}%`, top: -3, width: 3, height: 11, background: '#fff' }} />
      </div>
      <div style={{ color, fontSize: 11 }}>{ls.band_label}</div>
    </div>
  )
}

function Item({ item, color, on, onSelect }) {
  const sub = on ? '#000' : '#9aa2ad'
  return (
    <button type="button" onClick={() => onSelect(item.id)} aria-current={on ? 'page' : undefined}
      style={{ display: 'flex', alignItems: 'center', gap: 8, width: '100%', flexShrink: 0, padding: 3, marginBottom: 4, borderRadius: 0,
        cursor: 'pointer', textAlign: 'left', font: '12px Arial, sans-serif', background: on ? color : '#000',
        border: `1px solid ${on ? color : '#333'}`, color: on ? '#000' : '#e6e9ee' }}>
      <span style={{ width: 36, height: 30, flexShrink: 0, borderRadius: 0, textAlign: 'center', font: 'bold 10px/30px Consolas, monospace',
        background: on ? '#000' : '#1c1400', color }}>{item.code}</span>
      <span style={{ flex: 1, minWidth: 0, lineHeight: 1.25 }}>
        <b style={{ display: 'block' }}>{item.label}</b>
        <span style={{ fontSize: 10, color: sub }}>{item.desc}</span>
      </span>
      <span aria-hidden="true" style={{ fontSize: 14, color: sub, paddingRight: 4 }}>›</span>
    </button>
  )
}

export default function Sidebar({ activeView, onSelect, personalEnabled }) {
  const all = personalEnabled ? [...NAV_GROUPS, PERSONAL_NAV_GROUP] : NAV_GROUPS
  const groups = all
    .map((g) => ({ ...g, locked: g === PERSONAL_NAV_GROUP,
      items: g.items.filter((i) => !HIDDEN_NAV_ITEMS.has(i.id) && (!i.personal || personalEnabled)) }))
    .filter((g) => g.items.length > 0)

  return (
    <div className="sidebar" style={{ overflowY: 'auto' }}>
      <div style={{ padding: '0 10px 12px' }}>
        <img src={logo} alt="MONTRVA" style={{ display: 'block', width: 130, maxWidth: '100%', margin: '0 auto' }} />
        <div style={{ textAlign: 'center', color: '#a8adb5', fontSize: 9, letterSpacing: '.14em', marginTop: 4 }}>MARKET INTELLIGENCE &amp; RESEARCH</div>
        <ScoreCard />
        <nav aria-label="Menu utama">
          {groups.map((g, n) => (
            <div key={g.title}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, margin: '8px 0 4px', padding: '3px 6px', background: '#0b3d91' }}>
                <span style={{ width: 16, height: 16, background: g.color, color: '#000', textAlign: 'center', font: 'bold 10px/16px Consolas, monospace' }}>{n + 1}</span>
                <b style={{ color: '#fff', fontSize: 11 }}>{g.title}</b>
                <span style={{ color: '#cfe0ff', fontSize: 10 }}>{g.sub}</span>
                {g.locked && <Icon name="lock" size={11} />}
              </div>
              {g.items.map((item) => (
                <Item key={item.id} item={item} color={g.color} on={activeView === item.id} onSelect={onSelect} />
              ))}
            </div>
          ))}
        </nav>
      </div>
    </div>
  )
}
