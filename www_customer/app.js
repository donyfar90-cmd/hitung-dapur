const $ = id => document.getElementById(id);
const rupiah = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

function toCompactCode(prefix, obj) {
  const jsonStr = JSON.stringify(obj);
  const bytes = new TextEncoder().encode(jsonStr);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return `${prefix}:${btoa(bin)}`;
}

function fromCompactCode(rawText, expectedPrefix) {
  const clean = String(rawText || '').trim().replace(/\s+/g, '');
  const idx = clean.indexOf(':');
  if (idx === -1) throw new Error('Format kode tidak valid');
  const prefix = clean.slice(0, idx);
  const b64 = clean.slice(idx + 1);
  if (!b64 || (expectedPrefix && prefix !== expectedPrefix)) {
    throw new Error(`Kode harus diawali ${expectedPrefix}:`);
  }
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const jsonStr = new TextDecoder().decode(bytes);
  return { prefix, data: JSON.parse(jsonStr) };
}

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
  shopAddress: 'Jl. Dapur Sehat No. 10',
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
  notify._t = setTimeout(() => { el.style.display = 'none'; }, 3200);
}

function copyTextSafe(text, msg) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => notify(msg)).catch(() => {
      prompt('Salin kode di bawah ini:', text);
    });
  } else {
    prompt('Salin kode di bawah ini:', text);
  }
}

function renderShopHeader() {
  const name = settings.shopName || 'Hitung Dapur';
  const addr = settings.shopAddress || '';
  $('headerShopTitle').textContent = `${name} Order`;
  $('headerShopAddress').textContent = addr ? `📍 ${addr}` : 'Katalog & Pemesanan';
  $('syncStatusText').textContent = 'Mode Kode Teks Lokal: tempel kode menu (HDM1:) atau kirim laporan WA berisi kode (HDO1:).';
}

function applyImportedMenuText(raw) {
  if (!raw || !raw.trim()) {
    notify('Tempel kode menu terlebih dahulu');
    return false;
  }
  try {
    const { data } = fromCompactCode(raw, 'HDM1');
    if (data && data.s && typeof data.s === 'object') {
      settings = {
        ownerWa: data.s.w || settings.ownerWa,
        shopName: data.s.n || settings.shopName,
        shopAddress: data.s.a !== undefined ? data.s.a : settings.shopAddress,
        syncCode: settings.syncCode
      };
      saveJson('hdc_settings', settings);
      renderShopHeader();
    } else if (data && data.shop && typeof data.shop === 'object') {
      settings = {
        ownerWa: data.shop.ownerWa || settings.ownerWa,
        shopName: data.shop.shopName || settings.shopName,
        shopAddress: data.shop.shopAddress !== undefined ? data.shop.shopAddress : settings.shopAddress,
        syncCode: data.shop.syncCode || settings.syncCode
      };
      saveJson('hdc_settings', settings);
      renderShopHeader();
    }

    const rawMenus = Array.isArray(data && data.m) ? data.m : (Array.isArray(data && data.menus) ? data.menus : []);
    if (rawMenus.length > 0) {
      menus = rawMenus.map((item, idx) => ({
        id: item.id || ('m-' + (idx + 1)),
        name: item.name || item.n || 'Menu',
        price: Number(item.price ?? item.p) || 0,
        category: item.category || item.c || 'Best Seller',
        badge: item.badge || item.b || item.category || item.c || 'Pilihan',
        badgeGreen: item.badgeGreen !== undefined ? item.badgeGreen : String(item.badge || item.b || '').toLowerCase() !== 'best seller',
        icon: item.icon || item.i || '🍽️',
        desc: item.desc || item.d || '',
        available: item.available !== false && item.av !== false
      }));
      saveJson('hdc_menus', menus);
      renderMenus();
    }
    notify('Katalog menu & info toko berhasil diperbarui');
    return true;
  } catch (err) {
    notify(err.message || 'Kode menu tidak valid');
    return false;
  }
}

function ensureMenuImportModal() {
  let modal = $('importMenuModal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'importMenuModal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:16px;z-index:9999;';
  modal.innerHTML = `
    <div style="background:#fff;color:#111;width:100%;max-width:440px;border-radius:14px;padding:16px;box-shadow:0 12px 32px rgba(0,0,0,.25);">
      <div style="font-weight:700;font-size:16px;margin-bottom:6px;">Tempel Kode Menu (HDM1:)</div>
      <div style="font-size:13px;color:#555;margin-bottom:10px;">Tempel kode dari Pemilik lalu tekan Terapkan.</div>
      <textarea id="importMenuTextarea" rows="5" placeholder="HDM1:..." style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:13px;resize:vertical;max-height:140px;"></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button id="cancelImportMenuBtn" type="button" style="padding:10px 14px;border-radius:8px;border:1px solid #ccc;background:#f5f5f5;color:#111;cursor:pointer;">Batal</button>
        <button id="confirmImportMenuBtn" type="button" style="padding:10px 16px;border-radius:8px;border:none;background:#156f46;color:#fff;font-weight:600;cursor:pointer;">Terapkan</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  $('cancelImportMenuBtn').onclick = () => {
    modal.style.display = 'none';
  };

  $('confirmImportMenuBtn').onclick = () => {
    const ok = applyImportedMenuText($('importMenuTextarea').value);
    if (ok) {
      $('importMenuTextarea').value = '';
      modal.style.display = 'none';
    }
  };

  return modal;
}

function importMenuFromCode() {
  const modal = ensureMenuImportModal();
  $('importMenuTextarea').value = '';
  modal.style.display = 'flex';
  setTimeout(() => $('importMenuTextarea').focus(), 50);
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

function encodeOrderCompact(order) {
  const compactPayload = {
    id: order.id,
    c: order.code,
    n: order.customerName,
    p: order.customerPhone,
    m: order.deliveryMode,
    a: order.address || '',
    nt: order.note || '',
    i: (order.items || []).map(x => ({ n: x.name, p: x.price, q: x.qty })),
    t: order.total,
    s: order.status || 'Baru Masuk',
    d: order.createdAt
  };
  return toCompactCode('HDO1', compactPayload);
}

function buildOrderReport(order) {
  const orderCode = encodeOrderCompact(order);
  const lines = [
    `*LAPORAN PESANAN BARU — ${order.shopName || 'Hitung Dapur'}*`,
    order.shopAddress ? `Alamat Toko: ${order.shopAddress}` : null,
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
    `Mohon konfirmasi pesanan agar bisa segera diproses & diantar.`,
    ``,
    `Kode Input Owner:`,
    orderCode
  ].filter(Boolean);
  return lines.join('\n');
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
  const nowId = Date.now().toString();
  const record = {
    id: nowId,
    code: 'HD-' + nowId.slice(-5),
    shopName: settings.shopName || 'Hitung Dapur',
    shopAddress: settings.shopAddress || '',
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
  cart = [];
  renderCart();
  updateHistoryBadge();
  renderHistory();
  return record;
}

function updateHistoryBadge() {
  $('historyCount').textContent = String(orders.length);
}

function copyOrderCode(order) {
  const code = encodeOrderCompact(order);
  copyTextSafe(code, `Kode pesanan #${order.code} (HDO1:) disalin!`);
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
        <button class="pill-btn ghost-dark copy-code" type="button" data-id="${esc(o.id)}">📋 Salin Kode Pesanan</button>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('.resend-wa').forEach(btn => {
    btn.onclick = () => {
      const ord = orders.find(x => x.id === btn.dataset.id);
      if (ord) openWhatsAppReport(ord);
    };
  });

  box.querySelectorAll('.copy-code').forEach(btn => {
    btn.onclick = () => {
      const ord = orders.find(x => x.id === btn.dataset.id);
      if (ord) copyOrderCode(ord);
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
$('syncNowBtn').textContent = '📥 Tempel Kode Menu';
$('syncNowBtn').onclick = importMenuFromCode;

$('clearCartBtn').onclick = () => {
  cart = [];
  renderCart();
  notify('Keranjang dikosongkan');
};

$('sendWaOrderBtn').onclick = () => {
  const ord = createOrderRecord();
  if (!ord) return;
  copyOrderCode(ord);
  openWhatsAppReport(ord);
};

$('saveLocalOrderBtn').onclick = () => {
  const ord = createOrderRecord();
  if (!ord) return;
  copyOrderCode(ord);
  $('historySection').classList.remove('hidden');
  $('historySection').scrollIntoView({ behavior: 'smooth' });
};

$('openHistoryBtn').onclick = () => {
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
  $('shopAddressInput').value = settings.shopAddress || '';
  $('syncCodeInput').value = settings.syncCode || 'hitung-dapur-utama';
  $('waModal').classList.remove('hidden');
};

$('closeWaModalBtn').onclick = () => $('waModal').classList.add('hidden');

$('saveWaSettingsBtn').onclick = () => {
  const wa = $('ownerWaInput').value.replace(/[^0-9]/g, '');
  const shop = $('shopNameInput').value.trim() || 'Hitung Dapur';
  const addr = $('shopAddressInput').value.trim();
  const syncCode = $('syncCodeInput').value.trim() || 'hitung-dapur-utama';
  if (wa.length < 8) {
    notify('Masukkan nomor WhatsApp pemilik yang valid (contoh: 6281234567890)');
    return;
  }
  settings = { ownerWa: wa, shopName: shop, shopAddress: addr, syncCode };
  saveJson('hdc_settings', settings);
  renderShopHeader();
  $('waModal').classList.add('hidden');
  notify('Pengaturan WA & toko disimpan');
};

renderShopHeader();
renderMenus();
renderCart();
updateHistoryBadge();
renderHistory();
