/* ============================================================
   設定（ここを編集してください）
   ============================================================ */
const CONFIG = {
  // Googleスプレッドシートを「ウェブに公開」したときのCSV URL
  // 設定方法は README.md を参照
  SHEET_CSV_URL: '',

  // 地図の初期中心位置（緯度・経度）※お使いの地域に合わせて変更してください
  MAP_CENTER: [34.6937, 135.5023], // 大阪市のデフォルト
  MAP_ZOOM: 13,
};

/* ============================================================
   ステータス定義
   ============================================================ */
const STATUS = {
  '空き':    { color: '#16a34a', label: '空き' },
  '交渉中':  { color: '#ea580c', label: '交渉中' },
  '契約済み': { color: '#dc2626', label: '契約済み' },
};
const DEFAULT_COLOR = '#6b7280';

/* ============================================================
   サンプルデータ（SHEET_CSV_URL未設定時に表示）
   ============================================================ */
const SAMPLE_STORES = [
  {
    id: 's1', name: '旧〇〇青果店（サンプル）',
    address: '大阪府大阪市中央区難波1丁目',
    lat: 34.6687, lng: 135.4997,
    area: '62', rent: '120,000', zone: '商業地域',
    structure: 'RC造', age: '28',
    photo: '',
    contact_name: '〇〇産業振興課', contact_tel: '06-XXXX-XXXX', contact_email: 'info@example.lg.jp',
    status: '空き', notes: '1階路面店。前面道路幅員6m。飲食・物販可。駐車場なし。',
    date: '2025-04-01', public: '公開',
  },
  {
    id: 's2', name: '△△ビル1F南側（サンプル）',
    address: '大阪府大阪市中央区本町3丁目',
    lat: 34.6822, lng: 135.5002,
    area: '38', rent: '85,000', zone: '商業地域',
    structure: '鉄骨造', age: '42',
    photo: '',
    contact_name: '△△不動産', contact_tel: '06-YYYY-YYYY', contact_email: '',
    status: '交渉中', notes: '地下鉄本町駅から徒歩3分。スケルトン渡し。',
    date: '2025-03-10', public: '公開',
  },
  {
    id: 's3', name: '□□スーパー跡地（サンプル）',
    address: '大阪府大阪市北区梅田2丁目',
    lat: 34.7024, lng: 135.4959,
    area: '145', rent: '280,000', zone: '近隣商業地域',
    structure: 'RC造', age: '35',
    photo: '',
    contact_name: '梅田開発組合', contact_tel: '06-ZZZZ-ZZZZ', contact_email: 'umeda@example.com',
    status: '契約済み', notes: '大型店舗。バックヤード30㎡含む。駐車場3台。',
    date: '2025-01-15', public: '非公開',
  },
  {
    id: 's4', name: '商店街空き区画A（サンプル）',
    address: '大阪府大阪市住吉区長居2丁目',
    lat: 34.6110, lng: 135.5192,
    area: '25', rent: '45,000', zone: '近隣商業地域',
    structure: '木造', age: '55',
    photo: '',
    contact_name: '長居商店街振興組合', contact_tel: '06-WWWW-WWWW', contact_email: '',
    status: '空き', notes: 'アーケード内。小商いやポップアップ向け。',
    date: '2025-05-01', public: '公開',
  },
];

/* ============================================================
   グローバル変数
   ============================================================ */
let map;
let leafletMarkers = [];
let allStores = [];
let filteredStores = [];
let currentFilter = 'all';
let detailModal;
let activeItem = null;

/* ============================================================
   初期化
   ============================================================ */
document.addEventListener('DOMContentLoaded', () => {
  initMap();
  initEventListeners();
  detailModal = new bootstrap.Modal(document.getElementById('detailModal'));
  loadData();
});

/* ============================================================
   地図初期化
   ============================================================ */
function initMap() {
  map = L.map('map', {
    center: CONFIG.MAP_CENTER,
    zoom: CONFIG.MAP_ZOOM,
    zoomControl: true,
  });

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    maxZoom: 19,
  }).addTo(map);
}

/* ============================================================
   イベント設定
   ============================================================ */
function initEventListeners() {
  document.getElementById('searchInput').addEventListener('input', applyFilter);

  document.querySelectorAll('.filter-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentFilter = btn.dataset.status;
      applyFilter();
    });
  });

  // リスト項目クリック（イベント委譲）
  document.getElementById('storeList').addEventListener('click', e => {
    const item = e.target.closest('.store-item');
    if (!item) return;
    const store = allStores.find(s => s.id === item.dataset.id);
    if (store) openDetail(store);
  });
}

/* ============================================================
   データ読み込み
   ============================================================ */
async function loadData() {
  if (!CONFIG.SHEET_CSV_URL) {
    document.getElementById('sampleNotice').classList.remove('d-none');
    await processStores(SAMPLE_STORES);
    return;
  }

  try {
    const res = await fetch(CONFIG.SHEET_CSV_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const csv = await res.text();

    Papa.parse(csv, {
      header: true,
      skipEmptyLines: true,
      complete: async result => {
        const stores = result.data.map((row, i) => ({
          id:           String(row['ID'] || row['id'] || `r${i}`),
          name:         row['店舗名']       || '',
          address:      row['住所']         || '',
          lat:          parseFloat(row['緯度'] || row['lat']) || null,
          lng:          parseFloat(row['経度'] || row['lng']) || null,
          area:         row['面積(㎡)']     || '',
          rent:         row['賃料']         || '',
          zone:         row['用途地域']     || '',
          structure:    row['建物構造']     || '',
          age:          row['築年数']       || '',
          photo:        row['写真URL']      || '',
          contact_name: row['問い合わせ先'] || '',
          contact_tel:  row['電話番号']     || '',
          contact_email:row['メール']       || '',
          status:       row['ステータス']   || '',
          notes:        row['備考']         || '',
          date:         row['登録日']       || '',
          public:       row['公開']         || '公開',
        }));
        await processStores(stores);
      },
      error: err => showListError('CSVの解析に失敗しました: ' + err.message),
    });
  } catch (err) {
    showListError('データ取得エラー: ' + err.message);
  }
}

/* ============================================================
   ストアデータ処理（ジオコーディング含む）
   ============================================================ */
async function processStores(stores) {
  const needGeocode = stores.filter(s => !s.lat || !s.lng);

  if (needGeocode.length > 0) {
    renderLoadingState(`住所から座標を取得中... (${needGeocode.length}件)`);
    for (const store of needGeocode) {
      await geocode(store);
      await sleep(1100); // Nominatim: 利用規約上1req/秒以下
    }
  }

  allStores = stores.filter(s => s.lat && s.lng);
  document.getElementById('totalCount').textContent = allStores.length;
  applyFilter();
}

/* ============================================================
   ジオコーディング（OpenStreetMap Nominatim）
   ============================================================ */
async function geocode(store) {
  if (!store.address) return;
  try {
    const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(store.address)}&format=json&limit=1`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'ja,en' } });
    const data = await res.json();
    if (data && data.length > 0) {
      store.lat = parseFloat(data[0].lat);
      store.lng = parseFloat(data[0].lon);
    }
  } catch (e) {
    console.warn('Geocoding failed:', store.address);
  }
}

/* ============================================================
   フィルター適用
   ============================================================ */
function applyFilter() {
  const q = document.getElementById('searchInput').value.trim().toLowerCase();

  filteredStores = allStores.filter(s => {
    const matchStatus = currentFilter === 'all' || s.status === currentFilter;
    const matchSearch = !q
      || s.name.toLowerCase().includes(q)
      || s.address.toLowerCase().includes(q)
      || (s.notes || '').toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  document.getElementById('filteredCount').textContent = `${filteredStores.length}件`;
  renderMarkers(filteredStores);
  renderList(filteredStores);
}

/* ============================================================
   マーカー描画
   ============================================================ */
function renderMarkers(stores) {
  leafletMarkers.forEach(m => m.remove());
  leafletMarkers = [];

  stores.forEach(store => {
    const color = (STATUS[store.status] || {}).color || DEFAULT_COLOR;

    const icon = L.divIcon({
      className: '',
      html: `<div class="marker-wrap">
               <div class="marker-head" style="background:${color}">
                 <i class="fas fa-store"></i>
               </div>
               <div class="marker-tail" style="border-top:10px solid ${color}; border-left:7px solid transparent; border-right:7px solid transparent; margin:0 auto; width:0; height:0;"></div>
             </div>`,
      iconSize: [32, 42],
      iconAnchor: [16, 42],
      popupAnchor: [0, -44],
    });

    const marker = L.marker([store.lat, store.lng], { icon })
      .addTo(map)
      .bindTooltip(
        `<strong>${escHtml(store.name)}</strong><br><span style="color:${color}">●</span> ${escHtml(store.status)}`,
        { direction: 'top', offset: [0, -44] }
      )
      .on('click', () => openDetail(store));

    leafletMarkers.push(marker);
    store._marker = marker;
  });
}

/* ============================================================
   リスト描画
   ============================================================ */
function renderList(stores) {
  const el = document.getElementById('storeList');

  if (stores.length === 0) {
    el.innerHTML = `
      <div class="empty-state">
        <i class="fas fa-search"></i>
        <p>該当する店舗がありません</p>
      </div>`;
    return;
  }

  el.innerHTML = stores.map(store => {
    const color = (STATUS[store.status] || {}).color || DEFAULT_COLOR;
    const rent  = store.rent  ? `${store.rent}円/月` : '要相談';
    const area  = store.area  ? `${store.area}㎡` : '';
    return `
      <div class="store-item" data-id="${escHtml(store.id)}">
        <div class="store-item-header">
          <span class="si-dot" style="background:${color}"></span>
          <span class="store-name">${escHtml(store.name)}</span>
        </div>
        <div class="store-address">
          <i class="fas fa-map-marker-alt"></i>
          ${escHtml(store.address)}
        </div>
        <div class="store-meta">
          ${area ? `<span><i class="fas fa-expand-arrows-alt"></i>${area}</span>` : ''}
          <span><i class="fas fa-yen-sign"></i>${escHtml(rent)}</span>
        </div>
      </div>`;
  }).join('');
}

/* ============================================================
   詳細表示
   ============================================================ */
function openDetail(store) {
  // アクティブカードの切り替え
  if (activeItem) activeItem.classList.remove('active');
  const card = document.querySelector(`.store-item[data-id="${store.id}"]`);
  if (card) {
    card.classList.add('active');
    card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    activeItem = card;
  }

  // 地図を移動
  map.setView([store.lat, store.lng], Math.max(map.getZoom(), 15), { animate: true });

  // モーダル内容を設定
  const color = (STATUS[store.status] || {}).color || DEFAULT_COLOR;

  document.getElementById('modalTitle').textContent = store.name;

  const pill = document.getElementById('modalStatus');
  pill.textContent = store.status || '不明';
  pill.style.background = color;

  // 写真
  const photoWrap = document.getElementById('modalPhoto');
  if (store.photo) {
    document.getElementById('photoImg').src = store.photo;
    photoWrap.classList.remove('d-none');
  } else {
    photoWrap.classList.add('d-none');
  }

  // 情報グリッド
  const fields = [
    { icon: 'fa-map-marker-alt', label: '住所',       value: store.address,       full: false },
    { icon: 'fa-expand-arrows-alt', label: '面積',    value: store.area ? store.area + '㎡' : '', full: false },
    { icon: 'fa-yen-sign',       label: '賃料',       value: store.rent ? store.rent + '円/月' : '要相談', full: false },
    { icon: 'fa-map',            label: '用途地域',   value: store.zone,          full: false },
    { icon: 'fa-building',       label: '建物構造',   value: store.structure,     full: false },
    { icon: 'fa-history',        label: '築年数',     value: store.age ? store.age + '年' : '', full: false },
    { icon: 'fa-user',           label: '問い合わせ先', value: store.contact_name, full: false },
    { icon: 'fa-phone',          label: '電話番号',   value: store.contact_tel,   full: false },
    { icon: 'fa-envelope',       label: 'メール',     value: store.contact_email, full: false },
    { icon: 'fa-calendar-alt',   label: '登録日',     value: store.date,          full: false },
    { icon: 'fa-sticky-note',    label: '備考',       value: store.notes,         full: true  },
  ].filter(f => f.value);

  document.getElementById('modalInfo').innerHTML = fields.map(f => `
    <div class="info-item${f.full ? ' full-width' : ''}">
      <div class="info-label"><i class="fas ${f.icon}"></i>${f.label}</div>
      <div class="info-value">${escHtml(f.value)}</div>
    </div>`
  ).join('');

  // Googleマップリンク
  document.getElementById('gmapLink').href =
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(store.address)}`;

  // 公開バッジ
  const pb = document.getElementById('modalPublic');
  if (store.public === '非公開') {
    pb.textContent = '非公開';
    pb.className = 'public-badge private';
  } else {
    pb.textContent = '公開';
    pb.className = 'public-badge public';
  }

  detailModal.show();
}

/* ============================================================
   ヘルパー
   ============================================================ */
function renderLoadingState(msg = 'データを読み込み中...') {
  document.getElementById('storeList').innerHTML = `
    <div class="loading-state">
      <div class="spinner-border text-primary" role="status"></div>
      <p>${msg}</p>
    </div>`;
}

function showListError(msg) {
  document.getElementById('storeList').innerHTML = `
    <div class="empty-state error">
      <i class="fas fa-exclamation-triangle"></i>
      <p>${msg}</p>
    </div>`;
}

function escHtml(str) {
  if (str == null) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
