import { useState, useEffect } from 'react'
import Sidebar from './components/Sidebar'
import TickerModal from './components/TickerModal'
import GenerateButton from './components/GenerateButton'
import NewsStrip from './components/NewsStrip'
import ViewErrorBoundary from './components/ViewErrorBoundary'
import Layer1View from './views/Layer1View'
import ScreeningView from './views/ScreeningView'
import EvidenceView from './views/EvidenceView'
import KnowledgeView from './views/KnowledgeView'
import CatalystView from './views/CatalystView'
import InstitutionalFlowView from './views/InstitutionalFlowView'
import PeerView from './views/PeerView'
import ConfidenceView from './views/ConfidenceView'
import RiskView from './views/RiskView'
import ReasoningView from './views/ReasoningView'
import AggregatorView from './views/AggregatorView'
import HistoricalView from './views/HistoricalView'
import PortfolioView from './views/PortfolioView'
import PersonalAggregatorView from './views/PersonalAggregatorView'
import PersonalHistoricalView from './views/PersonalHistoricalView'
import PersonalCalibrationView from './views/PersonalCalibrationView'
import ActionRulesView from './views/ActionRulesView'
import { api } from './api'

const TITLES = {
  layer1: ['Macro Conditions', '15 komponen makro, membaca data/layer1_context.json'],
  screening: ['Equity Screener', 'Filter kandidat dari universe mentah — data/screening.json'],
  evidence: ['Market Data & Filings', 'Fakta terverifikasi per ticker (price, fundamental, ownership, news, SEC filings)'],
  knowledge: ['Fundamental Profile', '7-section profile per ticker, hasil sintesis Evidence'],
  catalyst: ['Catalyst Calendar', 'Peristiwa mendatang per ticker (earnings, dll) — data/catalysts.json'],
  institutional_flow: ['Institutional Flow', 'Arah kepemilikan ±10 pemegang institusi terbesar per saham — 13F via Yahoo, bukan net flow seluruh institusi'],
  peer: ['Relative Valuation', 'Posisi percentile terhadap peer group'],
  confidence: ['Data Confidence', 'Kekuatan data 0-100 per 7 section Knowledge + penalti peer/context'],
  risk: ['Risk Monitor', 'Deteksi anomali governance, financial, momentum, valuation'],
  reasoning: ['Investment Lenses', 'Multibagger, Quality/Compound, Speculative — masing-masing kosakata stance sendiri (D-09)'],
  aggregator: ['Cross-Lens Synthesis', '3 lensa berdampingan + peta kesepakatan/perbedaan — tanpa skor tunggal (D-04)'],
  historical: ['Historical Snapshots', 'Snapshot per hari: yang terakhir utuh, yang lebih tua ringkas (evaluasi outcome menyusul v2.1)'],
  portfolio: ['Portfolio', 'Posisi riil + buku transaksi. holdings.json diturunkan dari halaman ini — tidak diedit tangan, tidak pernah masuk git'],
  personal_aggregator: ['Conviction Board', 'Action + horizon per lensa, dibaca dari stance Reasoning — satu-satunya lapisan yang menyebut beli/tahan/jual'],
  personal_historical: ['Signal Track Record', 'Snapshot keputusan per hari — outcome dievaluasi otomatis begitu call jatuh tempo'],
  action_rules: ['Decision Rules', 'ACTION_TABLE utuh berdampingan dengan berapa kali tiap selnya benar-benar menyala — stance + skor masuk, action keluar, tanpa mesin skor kedua'],
  personal_calibration: ['Model Calibration', 'Hit rate per irisan keputusan, dengan gerbang bukti — melaporkan juga apa yang belum bisa dinilai'],
}

const VIEWS = {
  layer1: Layer1View,
  screening: ScreeningView,
  evidence: EvidenceView,
  knowledge: KnowledgeView,
  catalyst: CatalystView,
  institutional_flow: InstitutionalFlowView,
  peer: PeerView,
  confidence: ConfidenceView,
  risk: RiskView,
  reasoning: ReasoningView,
  aggregator: AggregatorView,
  historical: HistoricalView,
  portfolio: PortfolioView,
  personal_aggregator: PersonalAggregatorView,
  personal_historical: PersonalHistoricalView,
  action_rules: ActionRulesView,
  personal_calibration: PersonalCalibrationView,
}

export default function App() {
  const [activeView, setActiveView] = useState('layer1')
  const [modalTicker, setModalTicker] = useState(null)
  const [personalEnabled, setPersonalEnabled] = useState(false)
  const [inconsistent, setInconsistent] = useState(false)

  useEffect(() => {
    let cancelled = false
    api.capabilities()
      .then((d) => { if (!cancelled) setPersonalEnabled(!!d.personal_enabled) })
      .catch(() => { if (!cancelled) setPersonalEnabled(false) })
    return () => { cancelled = true }
  }, [])

  useEffect(() => {
    // Audit item C2/C9: 10 file stage ditulis atomik satu-satu di akhir
    // pipeline, bukan satu transaksi -- kill eksternal di tengah blok itu
    // bisa menyisakan campuran dua run berbeda. /api/consistency membaca
    // marker session_id yang sekarang ditulis seragam di semua file itu;
    // kalau tidak seragam, tampilkan peringatan di sini -- daripada diam-diam
    // menyajikan data campuran tanpa satu pun yang memeriksanya (temuan
    // audit: info-nya sudah ada sejak lama, cuma tidak ada konsumennya).
    let cancelled = false
    api.consistency()
      .then((d) => { if (!cancelled) setInconsistent(!d.consistent) })
      .catch(() => { if (!cancelled) setInconsistent(false) })
    return () => { cancelled = true }
  }, [])

  const ActiveView = VIEWS[activeView]
  const [title, desc] = TITLES[activeView]

  return (
    <div className="app">
      <Sidebar activeView={activeView} onSelect={setActiveView} personalEnabled={personalEnabled} />

      <div className="main">
        <div className="topbar">
          {activeView === 'layer1' ? (
            <div className="l1-head">
              <h1><i>L1</i><span>MACRO CONDITIONS</span></h1>
              <p>MACRO &lt;GO&gt;</p>
              <small>15 KOMPONEN MAKRO</small>
            </div>
          ) : (
            <div>
              <h1>{title}</h1>
              <p>{desc}</p>
            </div>
          )}
          {activeView === 'layer1' && <NewsStrip />}
          <GenerateButton />
        </div>

        {inconsistent && (
          <div
            style={{
              padding: '8px 26px', fontSize: 12.5, fontFamily: 'var(--sans)',
              color: 'var(--bad)', background: 'rgba(251,113,133,.08)',
              borderBottom: '1px solid rgba(251,113,133,.28)',
            }}
            title="File di dashboard/data/ punya session_id yang tidak seragam -- kemungkinan run pipeline terhenti di tengah blok tulis. Lihat /api/consistency untuk detail."
          >
            ⚠ Data tidak konsisten: sebagian file berasal dari run pipeline yang berbeda (kemungkinan run sebelumnya terhenti di tengah jalan).
          </div>
        )}

        <div className="content">
          <ViewErrorBoundary viewKey={activeView}>
            <ActiveView onSelectTicker={setModalTicker} />
          </ViewErrorBoundary>
        </div>
      </div>

      {modalTicker && (
        <TickerModal ticker={modalTicker} context={activeView} onClose={() => setModalTicker(null)} />
      )}
    </div>
  )
}
