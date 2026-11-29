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

function extractHdoToken(rawText) {
  const match = String(rawText || '').match(/HDO1:[A-Za-z0-9+/=_-]+/);
  return match ? match[0] : '';
}

function fromCompactCode(rawText, expectedPrefix) {
  const extracted = expectedPrefix === 'HDO1'
    ? (extractHdoToken(rawText) || String(rawText || '').trim())
    : String(rawText || '').trim();
  const clean = extracted.replace(/\s+/g, '');
  const idx = clean.indexOf(':');
  if (idx === -1) throw new Error('Kode HDO1: tidak ditemukan dalam teks');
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

let ownerProfile = loadJson('hdo_profile', {
  ownerWa: '6281234567890',
  shopName: 'Hitung Dapur',
  shopAddress: 'Jl. Dapur Sehat No. 10',
  syncCode: 'hitung-dapur-utama'
});

let menus = loadJson('hdo_menus', DEFAULT_MENUS);
if (!Array.isArray(menus) || !menus.length) {
  menus = DEFAULT_MENUS;
  saveJson('hdo_menus', menus);
}

let orders = loadJson('hdo_orders', []);
if (!Array.isArray(orders)) orders = [];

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

function renderOwnerHeader() {
  $('ownerShopTitle').textContent = `${ownerProfile.shopName || 'Hitung Dapur'} Pemilik`;
  $('ownerSyncInfo').textContent = 'Mode Kode Teks Lokal (HDM1: & HDO1:)';
}

function fillProfileInputs() {
  $('ownerWaInput').value = ownerProfile.ownerWa || '';
  $('ownerShopNameInput').value = ownerProfile.shopName || 'Hitung Dapur';
  $('ownerShopAddressInput').value = ownerProfile.shopAddress || '';
  $('ownerSyncCodeInput').value = ownerProfile.syncCode || 'hitung-dapur-utama';
}

function normalizeOrderItem(item) {
  if (!item || typeof item !== 'object') return null;
  const rawItems = Array.isArray(item.items) ? item.items : (Array.isArray(item.i) ? item.i : []);
  const items = rawItems.map(x => ({
    name: x.name || x.n || 'Menu',
    price: Number(x.price ?? x.p) || 0,
    qty: Number(x.qty ?? x.q) || 1
  }));
  const id = String(item.id || item.code || item.c || Date.now() + '_' + Math.random().toString(36).slice(2, 6)).trim();
  const name = item.customerName || item.name || item.n || '';
  const total = Number(item.total ?? item.t) || items.reduce((s, x) => s + x.price * x.qty, 0);
  if (!name && !items.length && total <= 0) return null;
  return {
    id,
    code: item.code || item.c || ('HD-' + id.slice(-5)),
    customerName: name || 'Pelanggan',
    customerPhone: item.customerPhone || item.phone || item.p || '-',
    deliveryMode: item.deliveryMode || item.m || 'Antar ke Alamat',
    address: item.address || item.a || '',
    note: item.note || item.nt || '',
    items,
    total,
    status: item.status || item.s || 'Baru Masuk',
    createdAt: item.createdAt || item.d || new Date().toISOString()
  };
}

function mergeOrdersById(primaryList, secondaryList) {
  const map = new Map();
  const rank = { 'Baru Masuk': 1, 'Diproses': 2, 'Sedang Diantar': 3, 'Selesai': 4 };
  const putOrder = raw => {
    const norm = normalizeOrderItem(raw);
    if (!norm) return;
    const prev = map.get(norm.id);
    if (!prev) {
      map.set(norm.id, norm);
    } else {
      const rPrev = rank[prev.status] || 0;
      const rCurr = rank[norm.status] || 0;
      map.set(norm.id, rPrev > rCurr ? prev : { ...prev, ...norm });
    }
  };

  if (Array.isArray(primaryList)) primaryList.forEach(putOrder);
  if (Array.isArray(secondaryList)) secondaryList.forEach(putOrder);

  return Array.from(map.values()).sort(
    (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
}

function exportMenuCode() {
  saveJson('hdo_menus', menus);
  saveJson('hdo_profile', ownerProfile);
  const compactMenuPayload = {
    s: {
      w: ownerProfile.ownerWa || '',
      n: ownerProfile.shopName || 'Hitung Dapur',
      a: ownerProfile.shopAddress || ''
    },
    m: menus.map(x => ({
      id: x.id,
      n: x.name,
      p: Number(x.price) || 0,
      c: x.category || 'Best Seller',
      b: x.badge || x.category || 'Pilihan',
      i: x.icon || '🍽️',
      d: x.desc || '',
      av: x.available !== false
    }))
  };
  const code = toCompactCode('HDM1', compactMenuPayload);
  copyTextSafe(code, 'Kode Menu (HDM1:) disalin! Kirim ke Customer untuk ditempel.');
}

function applyImportedOrderText(raw) {
  if (!raw || !raw.trim()) {
    notify('Tempel laporan WA atau kode pesanan terlebih dahulu');
    return false;
  }
  try {
    const { data } = fromCompactCode(raw, 'HDO1');
    const list = Array.isArray(data) ? data : [data];
    const valid = list.map(normalizeOrderItem).filter(Boolean);
    if (!valid.length) {
      notify('Data pesanan dalam kode tidak lengkap');
      return false;
    }
    orders = mergeOrdersById(orders, valid);
    saveJson('hdo_orders', orders);
    renderOrders();
    notify(`${valid.length} pesanan berhasil masuk dari laporan/kode`);
    return true;
  } catch (err) {
    notify(err.message || 'Kode pesanan tidak valid');
    return false;
  }
}

function ensureImportModal() {
  let modal = $('importOrderModal');
  if (modal) return modal;

  modal = document.createElement('div');
  modal.id = 'importOrderModal';
  modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.55);display:none;align-items:center;justify-content:center;padding:16px;z-index:9999;';
  modal.innerHTML = `
    <div style="background:#fff;color:#111;width:100%;max-width:440px;border-radius:14px;padding:16px;box-shadow:0 12px 32px rgba(0,0,0,.25);">
      <div style="font-weight:700;font-size:16px;margin-bottom:6px;">Tempel Laporan WA atau Kode (HDO1:)</div>
      <div style="font-size:13px;color:#555;margin-bottom:10px;">Tempel pesan laporan dari Customer lalu tekan Terapkan.</div>
      <textarea id="importOrderTextarea" rows="6" placeholder="Tempel laporan WA atau HDO1:..." style="width:100%;box-sizing:border-box;padding:10px;border:1px solid #ccc;border-radius:8px;font-size:13px;resize:vertical;max-height:180px;"></textarea>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px;">
        <button id="cancelImportOrderBtn" type="button" style="padding:10px 14px;border-radius:8px;border:1px solid #ccc;background:#f5f5f5;color:#111;cursor:pointer;">Batal</button>
        <button id="confirmImportOrderBtn" type="button" style="padding:10px 16px;border-radius:8px;border:none;background:#156f46;color:#fff;font-weight:600;cursor:pointer;">Terapkan</button>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  $('cancelImportOrderBtn').onclick = () => {
    modal.style.display = 'none';
  };

  $('confirmImportOrderBtn').onclick = () => {
    const ok = applyImportedOrderText($('importOrderTextarea').value);
    if (ok) {
      $('importOrderTextarea').value = '';
      modal.style.display = 'none';
    }
  };

  return modal;
}

function importOrderCode() {
  const modal = ensureImportModal();
  $('importOrderTextarea').value = '';
  modal.style.display = 'flex';
  setTimeout(() => $('importOrderTextarea').focus(), 50);
}

function renderStats() {
  const today = new Date().toISOString().slice(0, 10);
  const todayOrders = orders.filter(o => (o.createdAt || '').slice(0, 10) === today);
  $('statOrders').textContent = String(todayOrders.length);
  $('statSales').textContent = rupiah(todayOrders.reduce((s, o) => s + (Number(o.total) || 0), 0));
  $('orderBadge').textContent = String(orders.length);
}

function renderOrders() {
  renderStats();
  const box = $('ordersList');
  const actionBar = `
    <div class="btn-row" style="margin-top:0;margin-bottom:10px;">
      <button id="importOrderBtn" class="primary" type="button">+ Tempel Pesanan / Laporan WA</button>
      <button id="copyMenuCodeBtn2" class="outline" type="button">📋 Salin Kode Menu (HDM1:)</button>
    </div>
  `;

  if (!orders.length) {
    box.innerHTML = `${actionBar}<p class="muted">Belum ada pesanan masuk. Klik "+ Tempel Pesanan / Laporan WA" lalu tempel laporan/kode dari Customer.</p>`;
    $('importOrderBtn').onclick = importOrderCode;
    $('copyMenuCodeBtn2').onclick = exportMenuCode;
    return;
  }

  const nextStatusMap = {
    'Baru Masuk': 'Diproses',
    'Diproses': 'Sedang Diantar',
    'Sedang Diantar': 'Selesai',
    'Selesai': 'Baru Masuk'
  };

  box.innerHTML = actionBar + orders.map(o => `
    <div class="order-row">
      <div class="grow">
        <div><strong>#${esc(o.code || o.id)} • ${esc(o.customerName)}</strong> <span class="status-tag">${esc(o.status || 'Baru Masuk')}</span></div>
        <div class="muted">WA: ${esc(o.customerPhone)} • ${esc(o.deliveryMode || 'Antar')} • ${new Date(o.createdAt || Date.now()).toLocaleString('id-ID')}</div>
        ${o.address ? `<div class="muted">Alamat: <b>${esc(o.address)}</b></div>` : ''}
        <div style="margin:6px 0;">${(o.items || []).map(i => `${esc(i.name)} (${i.qty}x)`).join(', ')}</div>
        <div class="muted">Catatan: ${esc(o.note || '-')}</div>
        <div style="margin-top:4px;"><strong>Total: ${rupiah(o.total)}</strong></div>
      </div>
      <div class="btn-row" style="margin-top:0;">
        <button class="primary advance-status" type="button" data-id="${esc(o.id)}">Ubah ke: ${esc(nextStatusMap[o.status] || 'Diproses')}</button>
        <button class="danger del-order" type="button" data-id="${esc(o.id)}">Hapus</button>
      </div>
    </div>
  `).join('');

  $('importOrderBtn').onclick = importOrderCode;
  $('copyMenuCodeBtn2').onclick = exportMenuCode;

  box.querySelectorAll('.advance-status').forEach(btn => {
    btn.onclick = () => {
      const target = orders.find(x => x.id === btn.dataset.id);
      if (!target) return;
      target.status = nextStatusMap[target.status] || 'Diproses';
      saveJson('hdo_orders', orders);
      renderOrders();
      notify(`Status #${target.code || target.id} menjadi "${target.status}"`);
    };
  });

  box.querySelectorAll('.del-order').forEach(btn => {
    btn.onclick = () => {
      orders = orders.filter(x => x.id !== btn.dataset.id);
      saveJson('hdo_orders', orders);
      renderOrders();
      notify('Pesanan dihapus');
    };
  });
}

function resetMenuForm() {
  $('editMenuId').value = '';
  $('menuName').value = '';
  $('menuPrice').value = '';
  $('menuCategory').value = 'Best Seller';
  $('menuBadge').value = 'Best Seller';
  $('menuIcon').value = '🍛';
  $('menuDesc').value = '';
  $('cancelEditBtn').classList.add('hidden');
  $('saveMenuBtn').textContent = 'Simpan Menu';
}

function renderOwnerMenus() {
  const box = $('ownerMenuList');
  if (!menus.length) {
    box.innerHTML = '<p class="muted">Belum ada menu.</p>';
    return;
  }

  box.innerHTML = menus.map(m => `
    <div class="admin-row">
      <div class="grow">
        <strong>${esc(m.icon || '🍽️')} ${esc(m.name)}</strong>
        <div class="muted">${rupiah(m.price)} • ${esc(m.category || '')} • ${esc(m.badge || '')} • <b>${m.available === false ? 'Nonaktif' : 'Aktif'}</b></div>
      </div>
      <div class="btn-row" style="margin-top:0;">
        <button class="outline edit-menu" type="button" data-id="${esc(m.id)}">Edit</button>
        <button class="outline toggle-menu" type="button" data-id="${esc(m.id)}">${m.available === false ? 'Aktifkan' : 'Nonaktifkan'}</button>
        <button class="danger del-menu" type="button" data-id="${esc(m.id)}">Hapus</button>
      </div>
    </div>
  `).join('');

  box.querySelectorAll('.edit-menu').forEach(btn => {
    btn.onclick = () => {
      const m = menus.find(x => x.id === btn.dataset.id);
      if (!m) return;
      $('editMenuId').value = m.id;
      $('menuName').value = m.name;
      $('menuPrice').value = m.price;
      $('menuCategory').value = m.category || 'Best Seller';
      $('menuBadge').value = m.badge || 'Best Seller';
      $('menuIcon').value = m.icon || '🍽️';
      $('menuDesc').value = m.desc || '';
      $('cancelEditBtn').classList.remove('hidden');
      $('saveMenuBtn').textContent = 'Update Menu';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });

  box.querySelectorAll('.toggle-menu').forEach(btn => {
    btn.onclick = () => {
      const m = menus.find(x => x.id === btn.dataset.id);
      if (!m) return;
      m.available = m.available === false;
      saveJson('hdo_menus', menus);
      renderOwnerMenus();
      notify('Status menu diperbarui');
    };
  });

  box.querySelectorAll('.del-menu').forEach(btn => {
    btn.onclick = () => {
      menus = menus.filter(x => x.id !== btn.dataset.id);
      saveJson('hdo_menus', menus);
      renderOwnerMenus();
      notify('Menu dihapus');
    };
  });
}

$('saveMenuBtn').onclick = () => {
  const name = $('menuName').value.trim();
  const price = Number($('menuPrice').value);
  if (!name || price <= 0) {
    notify('Isi nama menu dan harga jual yang valid');
    return;
  }
  const category = $('menuCategory').value;
  const badge = $('menuBadge').value.trim() || category;
  const icon = $('menuIcon').value.trim() || '🍽️';
  const desc = $('menuDesc').value.trim();
  const badgeGreen = badge.toLowerCase() !== 'best seller';
  const editId = $('editMenuId').value;

  if (editId) {
    const target = menus.find(x => x.id === editId);
    if (target) Object.assign(target, { name, price, category, badge, icon, desc, badgeGreen });
  } else {
    menus.unshift({
      id: 'm-' + Date.now(),
      name,
      price,
      category,
      badge,
      icon,
      desc,
      badgeGreen,
      available: true
    });
  }

  saveJson('hdo_menus', menus);
  resetMenuForm();
  renderOwnerMenus();
  notify('Menu tersimpan. Klik "Salin Kode Menu" untuk mengirim ke Customer.');
};

$('cancelEditBtn').onclick = resetMenuForm;

document.querySelectorAll('#ownerTabs .tab').forEach(tab => {
  tab.onclick = () => {
    document.querySelectorAll('#ownerTabs .tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach(p => p.classList.remove('active'));
    tab.classList.add('active');
    $(tab.dataset.tab).classList.add('active');
  };
});

function addIngredientRow() {
  const row = document.createElement('div');
  row.className = 'ingredient-row';
  row.innerHTML = `
    <input class="ing-name grow" type="text" placeholder="Nama bahan">
    <input class="ing-price" type="number" min="0" placeholder="Harga bahan" style="width:140px;">
    <input class="ing-qty" type="number" min="0" value="1" placeholder="Jumlah" style="width:90px;">
    <button class="danger remove-ing" type="button">×</button>
  `;
  row.querySelector('.remove-ing').onclick = () => row.remove();
  $('ingredientsList').appendChild(row);
}

$('addIngredientBtn').onclick = addIngredientRow;
addIngredientRow();

$('calculateHppBtn').onclick = () => {
  const ingTotal = [...document.querySelectorAll('.ingredient-row')].reduce((sum, r) => {
    const p = Number(r.querySelector('.ing-price').value) || 0;
    const q = Number(r.querySelector('.ing-qty').value) || 0;
    return sum + p * q;
  }, 0);
  const portion = Math.max(1, Number($('portion').value) || 1);
  const extra = Number($('extraCost').value) || 0;
  const margin = Number($('margin').value) || 0;
  const totalModal = ingTotal + extra;
  const hpp = totalModal / portion;
  const suggestSell = hpp * (1 + margin / 100);

  $('hppResult').classList.remove('hidden');
  $('hppResult').innerHTML = `
    <strong>Ringkasan HPP</strong>
    <p>Total bahan: <b>${rupiah(ingTotal)}</b> • Biaya tambahan: <b>${rupiah(extra)}</b></p>
    <p>Total modal: <b>${rupiah(totalModal)}</b> • HPP/porsi: <b>${rupiah(Math.round(hpp))}</b></p>
    <p>Saran harga jual (margin ${margin}%): <b>${rupiah(Math.round(suggestSell))}</b></p>
  `;
};

$('refreshSyncBtn').textContent = '📥 Tempel Pesanan';
$('pushMenuSyncBtn').textContent = '📋 Salin Kode Menu';
$('refreshSyncBtn').onclick = importOrderCode;
$('pushMenuSyncBtn').onclick = exportMenuCode;

$('saveOwnerSyncBtn').onclick = () => {
  const wa = $('ownerWaInput').value.replace(/[^0-9]/g, '');
  const shopName = $('ownerShopNameInput').value.trim() || 'Hitung Dapur';
  const shopAddress = $('ownerShopAddressInput').value.trim();
  const syncCode = $('ownerSyncCodeInput').value.trim() || 'hitung-dapur-utama';

  if (wa.length < 8) {
    notify('Masukkan nomor WA owner yang valid (contoh: 6281234567890)');
    return;
  }

  ownerProfile = { ownerWa: wa, shopName, shopAddress, syncCode };
  saveJson('hdo_profile', ownerProfile);
  fillProfileInputs();
  renderOwnerHeader();
  notify('Profil toko tersimpan. Salin Kode Menu untuk memperbarui Customer.');
};

$('clearOrdersBtn').onclick = () => {
  orders = [];
  saveJson('hdo_orders', orders);
  renderOrders();
  notify('Riwayat pesanan dibersihkan');
};

fillProfileInputs();
renderOwnerHeader();
renderOwnerMenus();
renderOrders();
