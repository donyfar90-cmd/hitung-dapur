const $ = id => document.getElementById(id);
const rupiah = n => 'Rp ' + (Number(n) || 0).toLocaleString('id-ID');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[c]));

function sanitizeSyncCode(raw) {
  const cleaned = String(raw || 'hitung-dapur-utama').trim().replace(/[^a-zA-Z0-9_-]/g, '_');
  return cleaned || 'hitung-dapur-utama';
}

function getSyncKey(code, suffix) {
  return encodeURIComponent(`${sanitizeSyncCode(code)}_${suffix}`);
}

function parseLooseJson(rawText) {
  if (!rawText) return null;
  const trimmed = rawText.trim();
  if (!trimmed || trimmed === 'null' || trimmed === 'undefined') return null;
  let parsed = JSON.parse(trimmed);
  if (typeof parsed === 'string') {
    const inner = parsed.trim();
    if (!inner || inner === 'null') return null;
    parsed = JSON.parse(inner);
  }
  return parsed;
}

async function fetchWithTimeout(url, opts = {}, ms = 7000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRemoteJson(code, suffix) {
  const key = getSyncKey(code, suffix);
  const errors = [];

  const kvdbUrl = `https://kvdb.io/api/v1/buckets/hitungdapur_sync_v1/keys/${key}?_t=${Date.now()}`;
  try {
    const res = await fetchWithTimeout(kvdbUrl, { cache: 'no-store' });
    if (res.ok) {
      const data = parseLooseJson(await res.text());
      if (data !== null) return { data, source: 'kvdb', errors };
    } else {
      errors.push(`kvdb:${res.status}`);
    }
  } catch (e) {
    errors.push(`kvdb:${e && e.name === 'AbortError' ? 'timeout' : 'err'}`);
  }

  const altGet = `https://keyvalue.immanuel.co/api/KeyVal/GetValue/hitungdapur_${key}?_t=${Date.now()}`;
  try {
    const res2 = await fetchWithTimeout(altGet, { cache: 'no-store' });
    if (res2.ok) {
      const data2 = parseLooseJson(await res2.text());
      if (data2 !== null) return { data: data2, source: 'keyvalue', errors };
    } else {
      errors.push(`keyvalue:${res2.status}`);
    }
  } catch (e) {
    errors.push(`keyvalue:${e && e.name === 'AbortError' ? 'timeout' : 'err'}`);
  }

  return { data: null, source: null, errors };
}

async function pushRemoteJson(code, suffix, payload) {
  const key = getSyncKey(code, suffix);
  const serialized = JSON.stringify(payload);
  let okAny = false;
  const errors = [];

  try {
    const res = await fetchWithTimeout(`https://kvdb.io/api/v1/buckets/hitungdapur_sync_v1/keys/${key}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: serialized
    });
    if (res.ok) okAny = true;
    else errors.push(`kvdb:${res.status}`);
  } catch (e) {
    errors.push(`kvdb:${e && e.name === 'AbortError' ? 'timeout' : 'err'}`);
  }

  try {
    const res2 = await fetchWithTimeout(
      `https://keyvalue.immanuel.co/api/KeyVal/UpdateValue/hitungdapur_${key}/${encodeURIComponent(serialized)}`,
      { method: 'POST' }
    );
    if (res2.ok) okAny = true;
    else errors.push(`keyvalue:${res2.status}`);
  } catch (e) {
    errors.push(`keyvalue:${e && e.name === 'AbortError' ? 'timeout' : 'err'}`);
  }

  return { ok: okAny, errors };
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
ownerProfile.syncCode = sanitizeSyncCode(ownerProfile.syncCode);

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
  notify._t = setTimeout(() => { el.style.display = 'none'; }, 3400);
}

function renderOwnerHeader() {
  $('ownerShopTitle').textContent = `${ownerProfile.shopName || 'Hitung Dapur'} Pemilik`;
}

function fillProfileInputs() {
  $('ownerWaInput').value = ownerProfile.ownerWa || '';
  $('ownerShopNameInput').value = ownerProfile.shopName || 'Hitung Dapur';
  $('ownerShopAddressInput').value = ownerProfile.shopAddress || '';
  $('ownerSyncCodeInput').value = ownerProfile.syncCode || 'hitung-dapur-utama';
}

function normalizeOrderItem(item) {
  if (!item || typeof item !== 'object') return null;
  const id = String(item.id || item.code || Date.now() + '_' + Math.random().toString(36).slice(2, 6)).trim();
  const name = item.customerName || item.name || item.nama || '';
  const items = Array.isArray(item.items) ? item.items : [];
  const total = Number(item.total) || items.reduce((s, x) => s + (Number(x.price) || 0) * (Number(x.qty) || 1), 0);
  if (!name && !items.length && total <= 0) return null;
  return {
    ...item,
    id,
    code: item.code || 'HD-' + id.slice(-5),
    customerName: name || 'Pelanggan',
    customerPhone: item.customerPhone || item.phone || '-',
    deliveryMode: item.deliveryMode || 'Antar ke Alamat',
    address: item.address || '',
    note: item.note || '',
    items,
    total,
    status: item.status || 'Baru Masuk',
    createdAt: item.createdAt || new Date().toISOString()
  };
}

function mergeOrdersById(remoteList, localList) {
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

  if (Array.isArray(remoteList)) remoteList.forEach(putOrder);
  if (Array.isArray(localList)) localList.forEach(putOrder);

  return Array.from(map.values()).sort(
    (a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || ''))
  );
}

async function pushMenusSync(silent = false) {
  saveJson('hdo_menus', menus);
  const shopPush = await pushRemoteJson(ownerProfile.syncCode, 'shop', ownerProfile);
  const menuPush = await pushRemoteJson(ownerProfile.syncCode, 'menus', menus);
  const ok = shopPush.ok || menuPush.ok;
  const errs = [...shopPush.errors, ...menuPush.errors];
  const timeStr = new Date().toLocaleTimeString('id-ID');
  $('ownerSyncInfo').textContent = ok
    ? `Kode: ${ownerProfile.syncCode} • Menu & toko tersinkron (${timeStr})`
    : `Kode: ${ownerProfile.syncCode} • Cloud gagal (${errs.slice(0, 2).join(', ') || 'offline'}) • ${timeStr}`;
  if (!silent) {
    notify(ok
      ? 'Menu berhasil dikirim & disinkronkan ke Customer'
      : `Tersimpan lokal — server cloud gagal (${errs.slice(0, 2).join(', ') || 'cek jaringan'})`);
  }
  return ok;
}

async function pushOrdersSync() {
  saveJson('hdo_orders', orders);
  return pushRemoteJson(ownerProfile.syncCode, 'orders', orders);
}

async function pullOrdersSync(silent = false) {
  const res = await fetchRemoteJson(ownerProfile.syncCode, 'orders');
  const timeStr = new Date().toLocaleTimeString('id-ID');
  if (Array.isArray(res.data)) {
    orders = mergeOrdersById(res.data, orders);
    saveJson('hdo_orders', orders);
    renderOrders();
    $('ownerSyncInfo').textContent = `Kode: ${ownerProfile.syncCode} • Sinkron ${timeStr}`;
    if (!silent) notify(`Sinkron selesai (${orders.length} pesanan tersimpan)`);
  } else if (res.errors.length) {
    $('ownerSyncInfo').textContent = `Kode: ${ownerProfile.syncCode} • Cloud gagal (${res.errors.join(', ')}) • ${timeStr}`;
    if (!silent) notify(`Gagal tarik dari cloud (${res.errors.join(', ')}). Gunakan "+ Impor Kode Pesanan".`);
  } else {
    $('ownerSyncInfo').textContent = `Kode: ${ownerProfile.syncCode} • Cek ${timeStr}`;
    if (!silent) notify('Belum ada pesanan baru di cloud untuk kode ini');
  }
}

function extractJsonCandidates(rawText) {
  const cleaned = rawText
    .trim()
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2018\u2019]/g, "'");

  const candidates = [cleaned];
  const firstArr = cleaned.indexOf('[');
  const lastArr = cleaned.lastIndexOf(']');
  if (firstArr !== -1 && lastArr > firstArr) {
    candidates.push(cleaned.slice(firstArr, lastArr + 1));
  }
  const firstObj = cleaned.indexOf('{');
  const lastObj = cleaned.lastIndexOf('}');
  if (firstObj !== -1 && lastObj > firstObj) {
    candidates.push(cleaned.slice(firstObj, lastObj + 1));
  }
  return candidates;
}

function importOrderJson() {
  const raw = prompt('Tempel kode data pesanan dari Customer (bisa 1 pesanan atau daftar pesanan):');
  if (raw === null) return;
  if (!raw.trim()) {
    notify('Kode pesanan masih kosong');
    return;
  }

  let parsed = null;
  for (const cand of extractJsonCandidates(raw)) {
    try {
      parsed = JSON.parse(cand);
      break;
    } catch {}
  }

  if (!parsed) {
    notify('Kode tidak valid atau terpotong saat disalin. Salin ulang tanpa mengurangi tanda kurung/kutip.');
    return;
  }

  const list = Array.isArray(parsed)
    ? parsed
    : (parsed && Array.isArray(parsed.orders) ? parsed.orders : [parsed]);

  const normalizedList = list.map(normalizeOrderItem).filter(Boolean);
  if (!normalizedList.length) {
    notify('Data pesanan tidak memiliki nama pelanggan atau item pesanan.');
    return;
  }

  const beforeCount = orders.length;
  orders = mergeOrdersById(orders, normalizedList);
  saveJson('hdo_orders', orders);
  renderOrders();
  pushOrdersSync();
  notify(`Berhasil memproses ${normalizedList.length} pesanan (total tersimpan: ${orders.length}, sebelumnya: ${beforeCount})`);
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
  const importBar = `<div class="btn-row" style="margin-top:0;margin-bottom:10px;"><button id="importOrderBtn" class="outline" type="button">+ Impor Kode Pesanan</button></div>`;

  if (!orders.length) {
    box.innerHTML = `${importBar}<p class="muted">Belum ada pesanan masuk. Klik "Tarik Pesanan" atau gunakan "+ Impor Kode Pesanan".</p>`;
    $('importOrderBtn').onclick = importOrderJson;
    return;
  }

  const nextStatusMap = {
    'Baru Masuk': 'Diproses',
    'Diproses': 'Sedang Diantar',
    'Sedang Diantar': 'Selesai',
    'Selesai': 'Baru Masuk'
  };

  box.innerHTML = importBar + orders.map(o => `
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

  $('importOrderBtn').onclick = importOrderJson;

  box.querySelectorAll('.advance-status').forEach(btn => {
    btn.onclick = () => {
      const target = orders.find(x => x.id === btn.dataset.id);
      if (!target) return;
      target.status = nextStatusMap[target.status] || 'Diproses';
      renderOrders();
      pushOrdersSync();
      notify(`Status #${target.code || target.id} menjadi "${target.status}"`);
    };
  });

  box.querySelectorAll('.del-order').forEach(btn => {
    btn.onclick = () => {
      orders = orders.filter(x => x.id !== btn.dataset.id);
      renderOrders();
      pushOrdersSync();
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
  $('saveMenuBtn').textContent = 'Simpan & Sinkronkan Menu';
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
      $('saveMenuBtn').textContent = 'Update & Sinkronkan';
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
  });

  box.querySelectorAll('.toggle-menu').forEach(btn => {
    btn.onclick = () => {
      const m = menus.find(x => x.id === btn.dataset.id);
      if (!m) return;
      m.available = m.available === false;
      renderOwnerMenus();
      pushMenusSync(false);
    };
  });

  box.querySelectorAll('.del-menu').forEach(btn => {
    btn.onclick = () => {
      menus = menus.filter(x => x.id !== btn.dataset.id);
      renderOwnerMenus();
      pushMenusSync(false);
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

  resetMenuForm();
  renderOwnerMenus();
  pushMenusSync(false);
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

$('refreshSyncBtn').onclick = () => pullOrdersSync(false);
$('pushMenuSyncBtn').onclick = () => pushMenusSync(false);

$('saveOwnerSyncBtn').onclick = () => {
  const wa = $('ownerWaInput').value.replace(/[^0-9]/g, '');
  const shopName = $('ownerShopNameInput').value.trim() || 'Hitung Dapur';
  const shopAddress = $('ownerShopAddressInput').value.trim();
  const nextCode = sanitizeSyncCode($('ownerSyncCodeInput').value || 'hitung-dapur-utama');

  if (wa.length < 8) {
    notify('Masukkan nomor WA owner yang valid (contoh: 6281234567890)');
    return;
  }

  ownerProfile = {
    ownerWa: wa,
    shopName,
    shopAddress,
    syncCode: nextCode
  };
  saveJson('hdo_profile', ownerProfile);
  fillProfileInputs();
  renderOwnerHeader();
  pushMenusSync(true);
  pullOrdersSync(false);
  notify('WA Owner, Nama Toko & Alamat tersimpan dan disinkronkan');
};

$('clearOrdersBtn').onclick = () => {
  orders = [];
  renderOrders();
  pushOrdersSync();
  notify('Riwayat pesanan dibersihkan');
};

fillProfileInputs();
renderOwnerHeader();
renderOwnerMenus();
renderOrders();
pushMenusSync(true);
pullOrdersSync(true);
setInterval(() => pullOrdersSync(true), 15000);
