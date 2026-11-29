const $ = id => document.getElementById(id);
const rupiah = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

const SYNC_ENDPOINT = 'https://kvdb.io/api/v1/buckets/hitungdapur_sync_v1/keys/';

const DEFAULT_MENUS = [
  {
    id: 'm-1',
    name: 'Nasi Goreng Rempah Kampung',
    category: 'Best Seller',
    badge: 'Best Seller',
    badgeGreen: false,
    icon: '🍛',
    desc: 'Bumbu rempah segar, telur kampung, ayam suwir gurih, dan acar renyah.',
    price: 22000,
    available: true
  },
  {
    id: 'm-2',
    name: 'Ayam Bakar Madu Pedas Manis',
    category: 'Makanan Utama',
    badge: 'Favorit',
    badgeGreen: true,
    icon: '🍗',
    desc: 'Ayam pilihan diungkep bumbu rempah lalu dibakar dengan olesan madu & sambal terasi.',
    price: 26000,
    available: true
  },
  {
    id: 'm-3',
    name: 'Mie Goreng Jawa Spesial',
    category: 'Makanan Utama',
    badge: 'Hangat',
    badgeGreen: true,
    icon: '🍜',
    desc: 'Mie kenyal dimasak wajan panas dengan sawi, kol, bakso, dan bawang goreng.',
    price: 20000,
    available: true
  },
  {
    id: 'm-4',
    name: 'Tahu Walik Crispy Isi Ayam',
    category: 'Camilan & Minuman',
    badge: 'Best Seller',
    badgeGreen: false,
    icon: '🥟',
    desc: 'Renyah di luar, lembut gurih di dalam, disajikan dengan cocolan sambal petis.',
    price: 15000,
    available: true
  },
  {
    id: 'm-5',
    name: 'Es Teh Kampul Jeruk Nipis',
    category: 'Camilan & Minuman',
    badge: 'Segar',
    badgeGreen: true,
    icon: '🍹',
    desc: 'Teh seduh wangi berpadu perasan jeruk nipis segar pelepas dahaga.',
    price: 8000,
    available: true
  }
];

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {}
}

let settings = loadJson('hdc_settings', {
  ownerWa: '6281234567890',
  shopName: 'Hitung Dapur',
  syncCode: 'hitung-dapur-utama'
});

let menus = loadJson('hdc_menus', DEFAULT_MENUS);
if (!Array.isArray(menus) || !menus.length) {
  menus = DEFAULT_MENUS;
  saveJson('hdc_menus', menus);
}

let orders = loadJson('hdc_orders', []);
if (!Array.isArray(orders)) orders = [];

let cart = [];
let activeCategory = 'Semua';
let deliveryMode = 'Antar ke Alamat';

function notify(msg) {
  const el = $('toast');
  el.textContent = msg;
  el.style.display = 'block';
  clearTimeout(notify._t);
  notify._t = setTimeout(() => { el.style.display = 'none'; }, 2700);
}

function getSyncKey(suffix) {
  const cleanCode = (settings.syncCode || 'hitung-dapur-utama').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return encodeURIComponent(`${cleanCode}_${suffix}`);
}

async function pullRemoteState(silent = false) {
  try {
    const [mRes, oRes] = await Promise.all([
      fetch(SYNC_ENDPOINT + getSyncKey('menus'), { cache: 'no-store' }),
      fetch(SYNC_ENDPOINT + getSyncKey('orders'), { cache: 'no-store' })
    ]);

    if (mRes.ok) {
      const remoteMenus = await mRes.json();
      if (Array.isArray(remoteMenus) && remoteMenus.length) {
        menus = remoteMenus;
        saveJson('hdc_menus', menus);
        renderMenus();
      }
    }

    if (oRes.ok) {
      const remoteOrders = await oRes.json();
      if (Array.isArray(remoteOrders)) {
        const byId = new Map();
        [...remoteOrders, ...orders].forEach(item => {
          if (item && item.id) byId.set(item.id, item);
        });
        orders = Array.from(byId.values()).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        saveJson('hdc_orders', orders);
        updateHistoryBadge();
        renderHistory();
      }
    }

    $('syncStatusText').textContent = `Tersinkron dengan Mode Pemilik (Kode: ${settings.syncCode}) • Terakhir cek ${new Date().toLocaleTimeString('id-ID')}`;
    if (!silent) notify('Menu & status pesanan berhasil disinkronkan');
  } catch {
    if (!silent) notify('Mode lokal aktif (sinkronisasi online menunggu koneksi internet)');
  }
}

async function pushRemoteOrders() {
  try {
    await fetch(SYNC_ENDPOINT + getSyncKey('orders'), {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(orders)
    });
    $('syncStatusText').textContent = `Pesanan tersinkron ke Pemilik • ${new Date().toLocaleTimeString('id-ID')}`;
  } catch {
    // Tetap tersimpan di lokal jika offline
  }
}

function renderMenus() {
  const q = ($('searchMenu').value || '').trim().toLowerCase();
  const activeMenus = menus.filter(m => m.available !== false);
  const filtered = activeMenus.filter(m => {
    const matchCat = activeCategory === 'Semua' || m.category === activeCategory || m.badge === activeCategory;
    const matchQuery = !q || m.name.toLowerCase().includes(q) || (m.desc || '').toLowerCase().includes(q);
    return matchCat && matchQuery;
  });

  if (!filtered.length) {
    $('menuGrid').innerHTML = '<div class="exclusive-card"><p class="dish-desc">Menu tidak ditemukan untuk kategori atau kata kunci ini.</p></div>';
    return;
  }

  $('menuGrid').innerHTML = filtered.map(m => `
    <article class="exclusive-card">
      <div>
        <div class="card-top">
          <div class="dish-icon">${esc(m.icon || '🍽️')}</div>
          <span class="badge ${m.badgeGreen ? 'green' : ''}">${esc(m.badge || m.category || 'Pilihan')}</span>
        </div>
        <h3 class="dish-title">${esc(m.name)}</h3>
        <p class="dish-desc">${esc(m.desc || '')}</p>
      </div>
      <div class="card-bottom">
        <span class="price-tag">${rupiah(m.price)}</span>
        <button class="add-btn" type="button" data-id="${esc(m.id)}">+ Pesan</button>
      </div>
    </article>
  `).join('');

  document.querySelectorAll('.add-btn').forEach(btn => {
    btn.onclick = () => {
      const item = menus.find(x => x.id === btn.dataset.id);
      if (!item) return;
      const existing = cart.find(x => x.id === item.id);
      if (existing) existing.qty += 1;
      else cart.push({ id: item.id, name: item.name, price: item.price, qty: 1 });
      renderCart();
      notify(`${item.name} ditambahkan ke keranjang`);
    };
  });
}

function renderCart() {
  const box = $('cartList');
  if (!cart.length) {
    box.innerHTML = '<p class="muted">Keranjang masih kosong. Pilih menu di atas untuk mulai membuat pesanan.</p>';
    $('subtotalText').textContent = rupiah(0);
    $('totalQtyText').textContent = '0 porsi/item';
    return;
  }

  box.innerHTML = cart.map(item => `
    <div class="cart-item">
      <div>
        <strong>${esc(item.name)}</strong>
        <div class="muted">${rupiah(item.price)} × ${item.qty} = <b>${rupiah(item.price * item.qty)}</b></div>
      </div>
      <div class="qty-group">
        <button class="qty-btn dec" type="button" data-id="${esc(item.id)}">−</button>
        <span><b>${item.qty}</b></span>
        <button class="qty-btn inc" type="button" data-id="${esc(item.id)}">+</button>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('.dec').forEach(b => {
    b.onclick = () => {
      const target = cart.find(x => x.id === b.dataset.id);
      if (!target) return;
      if (target.qty > 1) target.qty -= 1;
      else cart = cart.filter(x => x.id !== target.id);
      renderCart();
    };
  });

  box.querySelectorAll('.inc').forEach(b => {
    b.onclick = () => {
      const target = cart.find(x => x.id === b.dataset.id);
      if (target) target.qty += 1;
      renderCart();
    };
  });

  const subtotal = cart.reduce((acc, i) => acc + i.price * i.qty, 0);
  const totalQty = cart.reduce((acc, i) => acc + i.qty, 0);
  $('subtotalText').textContent = rupiah(subtotal);
  $('totalQtyText').textContent = `${totalQty} porsi/item`;
}

function buildOrderReport(order) {
  const lines = [
    `*LAPORAN PESANAN BARU — ${order.shopName || 'Hitung Dapur'}*`,
    `No. Pesanan: #${order.code}`,
    `Waktu: ${new Date(order.createdAt).toLocaleString('id-ID')}`,
    `Nama Pelanggan: ${order.customerName}`,
    `WA Pelanggan: ${order.customerPhone}`,
    `Metode: ${order.deliveryMode}`,
    order.address ? `Alamat Antar: ${order.address}` : null,
    ``,
    `*Daftar Pesanan:*`,
    ...order.items.map(i => `• ${i.name} (${i.qty}x) = ${rupiah(i.price * i.qty)}`),
    ``,
    `*Total Tagihan: ${rupiah(order.total)}*`,
    `Catatan: ${order.note || '-'}`,
    ``,
    `Mohon konfirmasi pesanan agar bisa segera diproses & diantar.`
  ].filter(Boolean);
  return lines.join('
');
}

function createOrderRecord() {
  if (!cart.length) {
    notify('Keranjang masih kosong. Pilih menu terlebih dahulu.');
    return null;
  }
  const customerName = $('custName').value.trim();
  const customerPhone = $('custPhone').value.trim();
  const address = $('custAddress').value.trim();
  const note = $('custNote').value.trim();

  if (!customerName || !customerPhone) {
    notify('Isi Nama Pelanggan dan Nomor WhatsApp terlebih dahulu.');
    return null;
  }

  if (deliveryMode === 'Antar ke Alamat' && !address) {
    notify('Isi Alamat Pengantaran atau pilih "Ambil di Tempat".');
    return null;
  }

  const total = cart.reduce((acc, i) => acc + i.price * i.qty, 0);
  const record = {
    id: Date.now().toString(),
    code: 'HD-' + String(Date.now()).slice(-5),
    shopName: settings.shopName || 'Hitung Dapur',
    customerName,
    customerPhone,
    deliveryMode,
    address,
    note,
    items: cart.map(i => ({ ...i })),
    total,
    status: 'Baru Masuk',
    createdAt: new Date().toISOString()
  };

  orders.unshift(record);
  saveJson('hdc_orders', orders);
  pushRemoteOrders();
  cart = [];
  renderCart();
  updateHistoryBadge();
  renderHistory();
  return record;
}

function updateHistoryBadge() {
  $('historyCount').textContent = String(orders.length);
}

function renderHistory() {
  const box = $('historyList');
  if (!orders.length) {
    box.innerHTML = '<p class="muted">Belum ada pesanan yang tercatat di perangkat ini.</p>';
    return;
  }

  box.innerHTML = orders.map(o => `
    <div class="history-item">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
        <strong>#${esc(o.code)} • ${esc(o.customerName)} (${esc(o.customerPhone)})</strong>
        <span class="status-pill">${esc(o.status || 'Baru Masuk')}</span>
      </div>
      <div class="muted">${new Date(o.createdAt).toLocaleString('id-ID')} • <b>${esc(o.deliveryMode)}</b></div>
      ${o.address ? `<div class="muted">Alamat: ${esc(o.address)}</div>` : ''}
      <div style="margin:8px 0;font-size:14px;">
        ${o.items.map(i => `${esc(i.name)} (${i.qty}x)`).join(', ')}
      </div>
      ${o.note ? `<div class="muted">Catatan: ${esc(o.note)}</div>` : ''}
      <div style="margin-top:6px;"><strong>Total: ${rupiah(o.total)}</strong></div>
      <div class="history-actions">
        <button class="pill-btn solid resend-wa" type="button" style="border:1px solid var(--line);" data-id="${esc(o.id)}">📲 Kirim ke WA Pemilik</button>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('.resend-wa').forEach(btn => {
    btn.onclick = () => {
      const ord = orders.find(x => x.id === btn.dataset.id);
      if (ord) openWhatsAppReport(ord);
    };
  });
}

function openWhatsAppReport(order) {
  const cleanWa = (settings.ownerWa || '').replace(/[^0-9]/g, '');
  if (!cleanWa) {
    notify('Nomor WA pemilik belum diatur. Klik "Atur WA & Sync".');
    $('waModal').classList.remove('hidden');
    return;
  }
  const text = encodeURIComponent(buildOrderReport(order));
  const url = `https://wa.me/${cleanWa}?text=${text}`;
  window.open(url, '_blank');
}

document.querySelectorAll('.cat-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.cat-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = btn.dataset.cat;
    renderMenus();
  };
});

document.querySelectorAll('.mode-btn').forEach(btn => {
  btn.onclick = () => {
    document.querySelectorAll('.mode-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    deliveryMode = btn.dataset.mode;
    $('modeText').textContent = deliveryMode;
    $('addressFieldWrap').classList.toggle('hidden', deliveryMode === 'Ambil di Tempat');
  };
});

$('searchMenu').addEventListener('input', renderMenus);
$('syncNowBtn').onclick = () => pullRemoteState(false);

$('clearCartBtn').onclick = () => {
  cart = [];
  renderCart();
  notify('Keranjang dikosongkan');
};

$('sendWaOrderBtn').onclick = () => {
  const ord = createOrderRecord();
  if (!ord) return;
  notify(`Laporan #${ord.code} disinkronkan & siap dikirim ke WA`);
  openWhatsAppReport(ord);
};

$('saveLocalOrderBtn').onclick = () => {
  const ord = createOrderRecord();
  if (!ord) return;
  $('historySection').classList.remove('hidden');
  $('historySection').scrollIntoView({ behavior: 'smooth' });
  notify(`Pesanan #${ord.code} dicatat & disinkronkan ke Pemilik`);
};

$('openHistoryBtn').onclick = () => {
  pullRemoteState(true);
  renderHistory();
  $('historySection').classList.toggle('hidden');
  if (!$('historySection').classList.contains('hidden')) {
    $('historySection').scrollIntoView({ behavior: 'smooth' });
  }
};

$('closeHistoryBtn').onclick = () => $('historySection').classList.add('hidden');

$('openWaSettingsBtn').onclick = () => {
  $('ownerWaInput').value = settings.ownerWa || '';
  $('shopNameInput').value = settings.shopName || 'Hitung Dapur';
  $('syncCodeInput').value = settings.syncCode || 'hitung-dapur-utama';
  $('waModal').classList.remove('hidden');
};

$('closeWaModalBtn').onclick = () => $('waModal').classList.add('hidden');

$('saveWaSettingsBtn').onclick = () => {
  const wa = $('ownerWaInput').value.replace(/[^0-9]/g, '');
  const shop = $('shopNameInput').value.trim() || 'Hitung Dapur';
  const syncCode = ($('syncCodeInput').value.trim() || 'hitung-dapur-utama').replace(/[^a-zA-Z0-9_-]/g, '_');
  if (wa.length < 8) {
    notify('Masukkan nomor WhatsApp pemilik yang valid (contoh: 6281234567890)');
    return;
  }
  settings = { ownerWa: wa, shopName: shop, syncCode };
  saveJson('hdc_settings', settings);
  $('waModal').classList.add('hidden');
  notify('Pengaturan disimpan, menyinkronkan data...');
  pullRemoteState(true);
};

renderMenus();
renderCart();
updateHistoryBadge();
renderHistory();
pullRemoteState(true);
setInterval(() => pullRemoteState(true), 25000);
