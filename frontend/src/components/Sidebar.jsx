import Icon from './Icon'
import './sidebar.css'
import logo from '../assets/montrva-logo.png'

// Halaman yang tahapnya TETAP DIHITUNG pipeline tapi nav-nya disembunyikan
// (15 Agu 2026, atas permintaan pengguna). Menghapus itemnya dari daftar di
// bawah akan menghilangkan alasannya juga; disimpan sebagai set terpisah supaya
// mengembalikannya cukup mengosongkan set ini.
//
// KENAPA disembunyikan, bukan tahapnya dibuang: ongkos MENGHITUNG keduanya cuma
// 14 detik dari 17.026 (0,08% satu run penuh). Yang berat justru penyajiannya —
// /api/aggregator mengirim 43 MB ke browser tiap halaman itu dibuka. Nav yang
// disembunyikan menghapus 43 MB itu tanpa membuang datanya.
//
// `reasoning` SENGAJA TIDAK di sini walau juga jarang dibuka: seluruh lapisan
// pribadi berdiri di atasnya (action pribadi = tabel lookup dari stance yang
// dihasilkan reasoning.py, "tidak ada mesin skor kedua"). Aggregator &
// Historical umum diperiksa dan TIDAK disentuh montrva/personal/ sama sekali.
const HIDDEN_NAV_ITEMS = new Set(['aggregator', 'historical'])

const NAV_GROUPS = [
  { title: 'Pasar · Top-Down', items: [{ id: 'layer1', code: 'MACR', label: 'Macro Conditions' }] },
  {
    title: 'Riset Emiten · Bottom-Up',
    items: [
      { id: 'screening', code: 'SCRN', label: 'Equity Screener' },
      { id: 'evidence', code: 'DATA', label: 'Market Data & Filings' },
      { id: 'knowledge', code: 'FUND', label: 'Fundamental Profile' },
      { id: 'catalyst', code: 'EVNT', label: 'Catalyst Calendar' },
    ],
  },
  {
    title: 'Analitik Populasi',
    items: [
      // Data publik (13F lewat Yahoo), nol data pribadi — karena itu ia duduk
      // di grup publik ini, bukan di grup "Pribadi" yang hilang total saat
      // personal_enabled false (§9 pemisahan lapisan pribadi).
      { id: 'institutional_flow', code: 'FLOW', label: 'Institutional Flow' },
      { id: 'peer', code: 'RVAL', label: 'Relative Valuation' },
      { id: 'confidence', code: 'CONF', label: 'Data Confidence' },
      { id: 'risk', code: 'RISK', label: 'Risk Monitor' },
      { id: 'reasoning', code: 'THES', label: 'Investment Lenses' },
      { id: 'aggregator', code: 'SYNT', label: 'Cross-Lens Synthesis' },
      // Butuh backend PERSONAL_ENABLED. Sejak ia keluar dari grup bersyarat,
      // penyaringnya harus PER ITEM — grup ini publik dan tetap dirender di
      // rilis publik, jadi tanpa penanda ini menu-nya muncul lalu 404.
      { id: 'personal_aggregator', code: 'IDEA', label: 'Conviction Board', personal: true },
    ],
  },
  {
    title: 'Kinerja',
    items: [
      { id: 'historical', code: 'HIST', label: 'Historical Snapshots' },
      { id: 'personal_historical', code: 'TRCK', label: 'Signal Track Record', personal: true },
    ],
  },
]

// Grup terpisah, dirender cuma kalau personalEnabled (backend /api/
// capabilities) -- rilis publik (folder montrva/personal/ dihapus)
// membuat capabilities.personal_enabled otomatis false, grup ini hilang
// total tanpa menyentuh NAV_GROUPS publik di atas sama sekali.
const PERSONAL_NAV_GROUP = {
  // Judulnya "Keputusan", bukan "Pribadi": yang membedakan grup ini dari
  // halaman publik BUKAN kerahasiaannya melainkan apa yang dikerjakannya --
  // ini satu-satunya tempat sistem menyebut beli/tahan/jual, dan satu-satunya
  // tempat pengguna menulis. Nama lama juga menjanjikan hal yang tidak
  // dijamin: data ini tetap ada di berkas biasa, bukan terenkripsi.
  // Gerbangnya sendiri tidak berubah (personalEnabled).
  title: 'Keputusan',
  items: [
    // Paling atas: satu-satunya halaman tempat pengguna MENULIS, dan yang
    // memberi makan seluruh sisa grup ini (holdings.json -> position_status
    // -> kolom `holding` di ACTION_TABLE).
    { id: 'portfolio', code: 'PORT', label: 'Portfolio' },
    // Aturan yang MENGHASILKAN isi halaman lain di grup ini — ditaruh
    // sebelum rapornya, karena memahami aturannya lebih dulu membuat
    // angka hit rate di Rapor Kalibrasi punya arti.
    { id: 'action_rules', code: 'RULE', label: 'Decision Rules' },
    { id: 'personal_calibration', code: 'CALB', label: 'Model Calibration' },
  ],
}

export default function Sidebar({ activeView, onSelect, personalEnabled }) {
  const all = personalEnabled ? [...NAV_GROUPS, PERSONAL_NAV_GROUP] : NAV_GROUPS
  // Grup yang seluruh itemnya tersembunyi ikut hilang — kalau tidak, "Tracking"
  // tersisa sebagai judul tanpa isi (Historical satu-satunya penghuninya).
  const groups = all
    // `personal` ditandai eksplisit, BUKAN dibandingkan lewat identitas objek:
    // .map() di bawah membuat objek baru, jadi `group === PERSONAL_NAV_GROUP`
    // akan diam-diam jadi false dan grup Pribadi kehilangan gembok + gayanya.
    .map((g) => ({ ...g, personal: g === PERSONAL_NAV_GROUP,
                   items: g.items.filter((i) => !HIDDEN_NAV_ITEMS.has(i.id)
                                          && (!i.personal || personalEnabled)) }))
    .filter((g) => g.items.length > 0)

  return (
    <div className="sidebar">
      <div className="brand">
        <img className="brand-logo" src={logo} alt="MONTRVA" style={{ display: 'block', width: 150, maxWidth: '100%', margin: '0 auto' }} />
        <div className="brand-rule" />
        <div className="brand-sub" style={{ fontFamily: 'var(--sans)', fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: '.12em', textIndent: '.12em', lineHeight: 1.7 }}>Market Intelligence</div>
        <div className="brand-sub" style={{ fontFamily: 'var(--sans)', fontSize: 12, fontWeight: 600, color: '#fff', letterSpacing: '.12em', textIndent: '.12em', lineHeight: 1.7 }}>&amp; Research</div>
      </div>

      {groups.map((group) => (
        <div className={`nav-group${group.personal ? ' nav-group-personal' : ''}`} key={group.title}>
          <div className="nav-group-title">
            {group.personal && (
              <span className="nav-lock"><Icon name="lock" size={11} /></span>
            )}
            {group.title}
          </div>
          {group.items.map((item) => (
            <div
              key={item.id}
              className={`nav-item${activeView === item.id ? ' active' : ''}`}
              onClick={() => onSelect(item.id)}
            >
              <span className="nav-code">{item.code}</span>{item.label}
            </div>
          ))}
        </div>
      ))}
    </div>
  )
}
