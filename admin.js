
const SUPABASE_URL = 'https://aujjhgfmmddqzuzfpsez.supabase.co';
const KEY = 'sb_publishable_1j8R2rqUhAcQF4ltdD_ezg_eUZXYRUv';

let db = null;
let all = [];

const $ = s => document.querySelector(s);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

function message(text) {
  $('#loginMsg').textContent = text;
}

function showDash(v) {
  $('#login').hidden = v;
  $('#dash').hidden = !v;
}

async function boot() {
  try {
    if (!window.supabase?.createClient &&
        typeof supabase?.createClient !== 'function') {
      throw new Error('Supabase library load nahi hui.');
    }

    db = supabase.createClient(SUPABASE_URL, KEY);

    const { data, error } = await db.auth.getSession();

    if (error) throw error;

    if (data.session) {
      showDash(true);
      await load();
    } else {
      showDash(false);
    }

  } catch (error) {
    db = null;
    showDash(false);
    message('Connection error: ' + error.message);
  }
}

// LOGIN
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();

  if (!db) {
    message('Database connect nahi hua. Page refresh karein.');
    return;
  }

  const form = new FormData(e.currentTarget);
  const btn = e.currentTarget.querySelector('button[type="submit"]');

  btn.disabled = true;
  message('Signing in...');

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: form.get('email'),
      password: form.get('password')
    });

    if (error) throw error;

    if (!data.session) {
      throw new Error('Login session nahi mili.');
    }

    message('');
    showDash(true);
    await load();

  } catch (error) {
    message('Login failed: ' + error.message);
  } finally {
    btn.disabled = false;
  }
});

// LOGOUT
$('#logout').onclick = async () => {
  if (!db) return;

  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  showDash(false);
};

// LOAD PRODUCTS AND ORDERS
async function load() {
  try {
    const { data, error } = await db
      .from('products')
      .select('*')
      .order('name');

    if (error) throw error;

    all = data || [];

    $('#productList').innerHTML = all.map(p => `
      <div class="rowitem">
        <img src="${esc(p.image_url)}">
        <span>
          <b>${esc(p.name)}</b><br>
          MRP ₹${p.mrp} · Price ₹${p.price} · Stock ${p.stock}
        </span>
        <button type="button" data-edit="${p.id}">Edit</button>
      </div>
    `).join('');

    const r = await db.from('orders')
      .select('*')
      .order('created_at', { ascending: false });

    $('#orderList').innerHTML = r.error
      ? r.error.message
      : (r.data || []).map(o => `
        <div class="orderitem">
          <span>
            <b>${esc(o.customer_name)}</b><br>
            ${esc(o.phone)} · ₹${o.total_amount}<br>
            ${esc(o.order_status)} / ${esc(o.payment_status)}
          </span>

          <select data-status="${o.id}">
            ${['New','Processing','Shipped','Delivered','Cancelled']
              .map(s => `<option ${o.order_status === s ? 'selected' : ''}>${s}</option>`)
              .join('')}
          </select>
        </div>
      `).join('') || 'No orders yet.';

  } catch (error) {
    $('#productList').textContent = 'Error: ' + error.message;
  }
}

// PRODUCT EDIT
function edit(p = {}) {
  const f = $('#productForm');
  f.reset();

  for (const k of [
    'id','name','category','pack_size',
    'image_url','mrp','price','stock'
  ]) {
    f.elements[k].value = p[k] ?? '';
  }

  f.elements.active.checked = p.active !== false;
  $('#saveMsg').textContent = '';
  $('#modal').hidden = false;
}

$('#add').onclick = () => edit();

$('#close').onclick = () => {
  $('#modal').hidden = true;
};

$('#productList').onclick = e => {
  const b = e.target.closest('[data-edit]');
  if (b) {
    edit(all.find(p => String(p.id) === b.dataset.edit));
  }
};

// SAVE PRODUCT
$('#productForm').onsubmit = async e => {
  e.preventDefault();

  const f = e.currentTarget;
  const d = new FormData(f);
  const id = d.get('id');

  const p = {
    name: d.get('name'),
    category: d.get('category'),
    pack_size: d.get('pack_size'),
    image_url: d.get('image_url'),
    mrp: Number(d.get('mrp')),
    price: Number(d.get('price')),
    stock: Number(d.get('stock')),
    active: f.elements.active.checked
  };

  try {
    const q = id
      ? db.from('products').update(p).eq('id', id)
      : db.from('products').insert(p);

    const { error } = await q;

    if (error) throw error;

    $('#modal').hidden = true;
    await load();

  } catch (error) {
    $('#saveMsg').textContent = error.message;
  }
};

// UPDATE ORDER STATUS
$('#orderList').onchange = async e => {
  const s = e.target.closest('[data-status]');
  if (!s) return;

  try {
    const { error } = await db.from('orders')
      .update({ order_status: s.value })
      .eq('id', s.dataset.status);

    if (error) throw error;

  } catch (error) {
    alert('Order update failed: ' + error.message);
  }
};

// DASHBOARD TABS
document.querySelectorAll('[data-tab]').forEach(b => {
  b.onclick = () => {
    $('#productsPanel').hidden = b.dataset.tab !== 'products';
    $('#ordersPanel').hidden = b.dataset.tab !== 'orders';
  };
});

// START APPLICATION
boot();
