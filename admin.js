
const SUPABASE_URL = 'https://aujjhgfmmddqzuzfpsez.supabase.co';
const KEY = 'sb_publishable_1j8R2rqUhAcQF4ltdD_ezg_eUZXYRUv';

let db = null;
let all = [];
let selectedFiles = [];
let currentImages = [];

const $ = s => document.querySelector(s);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;',
  '"': '&quot;', "'": '&#39;'
}[c]));

function message(t) {
  $('#loginMsg').textContent = t;
}

function showDash(v) {
  $('#login').hidden = v;
  $('#dash').hidden = !v;
}

// CREATE UPLOAD CONTROLS
function setupGallery() {
  if ($('#extraImages')) return;

  const form = $('#productForm');
  const saveButton = form.querySelector('[type="submit"]');

  const section = document.createElement('div');
  section.id = 'gallerySection';

  section.innerHTML = `
    <hr>
    <h3>Product Photo Gallery</h3>
    <p>Select up to 5 additional product photos.</p>

    <input
      id="extraImages"
      type="file"
      accept="image/*"
      multiple
    >

    <div id="imagePreview"
      style="display:flex;flex-wrap:wrap;gap:10px;margin:15px 0">
    </div>

    <h4>Existing Photos</h4>
    <div id="existingImages"></div>
    <p id="galleryMsg"></p>
  `;

  form.insertBefore(section, saveButton);
}

// DATABASE CONNECTION
async function boot() {
  try {
    db = supabase.createClient(SUPABASE_URL, KEY);

    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      showDash(true);
      setupGallery();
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

    if (!data.session) throw new Error('Login session nahi mili.');

    message('');
    showDash(true);
    setupGallery();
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
        <img src="${esc(p.image_url)}" alt="">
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
      ? esc(r.error.message)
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

// LOAD PRODUCT GALLERY
async function loadGallery(productId) {
  currentImages = [];

  const box = $('#existingImages');
  box.innerHTML = 'Loading photos...';

  const { data, error } = await db
    .from('product_images')
    .select('*')
    .eq('product_id', productId)
    .order('display_order');

  if (error) {
    box.textContent = 'Gallery error: ' + error.message;
    return;
  }

  currentImages = data || [];

  box.innerHTML = currentImages.map(img => `
    <div style="display:inline-block;margin:8px;text-align:center">
      <img src="${esc(img.image_url)}"
        style="width:85px;height:85px;object-fit:contain;background:#f5f5f5">
      <br>
      <button type="button" data-delete-image="${img.id}">
        Delete
      </button>
    </div>
  `).join('') || 'No additional photos yet.';
}

// EDIT PRODUCT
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

  selectedFiles = [];

  $('#saveMsg').textContent = '';
  $('#galleryMsg').textContent = '';
  $('#imagePreview').innerHTML = '';

  $('#modal').hidden = false;

  if (p.id) {
    loadGallery(p.id);
  } else {
    $('#existingImages').textContent =
      'Save the product first to add photos.';
  }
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

// SELECT AND PREVIEW IMAGES
document.addEventListener('change', e => {
  if (e.target.id !== 'extraImages') return;

  const files = Array.from(e.target.files || []);

  if (files.length > 5) {
    alert('Maximum 5 additional photos select karein.');
    e.target.value = '';
    selectedFiles = [];
    return;
  }

  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      alert('Sirf image files allowed hain.');
      e.target.value = '';
      selectedFiles = [];
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Har photo maximum 5 MB ki honi chahiye.');
      e.target.value = '';
      selectedFiles = [];
      return;
    }
  }

  selectedFiles = files;

  $('#imagePreview').innerHTML = '';

  files.forEach(file => {
    const url = URL.createObjectURL(file);

    const img = document.createElement('img');
    img.src = url;
    img.alt = file.name;
    img.style.cssText =
      'width:85px;height:85px;object-fit:contain;background:#f5f5f5';

    $('#imagePreview').appendChild(img);
  });
});

// UPLOAD PHOTOS
async function uploadPhotos(productId) {
  const status = $('#galleryMsg');
  let order = currentImages.length;

  for (const file of selectedFiles) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `${productId}/${Date.now()}_${Math.random().toString(36).slice(2)}_${safeName}`;

    status.textContent = 'Uploading ' + file.name + '...';

    const { error: uploadError } = await db.storage
      .from('product-images')
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = db.storage
      .from('product-images')
      .getPublicUrl(path);

    const { error: insertError } = await db
      .from('product_images')
      .insert({
        product_id: productId,
        image_url: urlData.publicUrl,
        display_order: order++
      });

    if (insertError) {
      await db.storage.from('product-images').remove([path]);
      throw insertError;
    }
  }

  selectedFiles = [];
  $('#extraImages').value = '';
  $('#imagePreview').innerHTML = '';

  status.textContent = 'Photos uploaded successfully!';

  await loadGallery(productId);
}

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

  const btn = f.querySelector('[type="submit"]');
  btn.disabled = true;
  $('#saveMsg').textContent = 'Saving product...';

  try {
    let productId = id;

    if (id) {
      const { error } = await db
        .from('products')
        .update(p)
        .eq('id', id);

      if (error) throw error;
    } else {
      const { data, error } = await db
        .from('products')
        .insert(p)
        .select('id')
        .single();

      if (error) throw error;
      productId = data.id;
    }

    if (selectedFiles.length) {
      await uploadPhotos(productId);
    }

    $('#saveMsg').textContent = 'Product saved successfully!';

    await load();

    setTimeout(() => {
      $('#modal').hidden = true;
    }, 800);

  } catch (error) {
    $('#saveMsg').textContent = 'Error: ' + error.message;
  } finally {
    btn.disabled = false;
  }
};

// DELETE GALLERY PHOTO
$('#modal').addEventListener('click', async e => {
  const b = e.target.closest('[data-delete-image]');
  if (!b) return;

  if (!confirm('Is photo ko delete karna hai?')) return;

  const img = currentImages.find(x => x.id === b.dataset.deleteImage);
  if (!img) return;

  try {
    const url = new URL(img.image_url);
    const marker = '/storage/v1/object/public/product-images/';
    const pos = url.pathname.indexOf(marker);

    if (pos < 0) throw new Error('Image storage path nahi mila.');

    const path = decodeURIComponent(url.pathname.slice(pos + marker.length));

    const { error: removeError } = await db.storage
      .from('product-images')
      .remove([path]);

    if (removeError) throw removeError;

    const { error } = await db
      .from('product_images')
      .delete()
      .eq('id', img.id);

    if (error) throw error;

    await loadGallery(img.product_id);

  } catch (error) {
    alert('Delete failed: ' + error.message);
  }
});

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

// START
boot();
