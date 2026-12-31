
const SUPABASE_URL = 'https://aujjhgfmmddqzuzfpsez.supabase.co';
const KEY = 'sb_publishable_1j8R2rqUhAcQF4ltdD_ezg_eUZXYRUv';

let db;
let all = [];
let selectedFiles = [];
let currentImages = [];
let previewUrls = [];

const $ = s => document.querySelector(s);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;',
  '"': '&quot;', "'": '&#39;'
}[c]));

function showDash(loggedIn) {
  $('#login').hidden = loggedIn;
  $('#dash').hidden = !loggedIn;
}

function status(message) {
  const el = $('#saveMsg');
  if (el) el.textContent = message;
}

function galleryMessage(message) {
  const el = $('#galleryMsg');
  if (el) el.textContent = message;
}

// Release temporary preview URLs
function clearPreviewUrls() {
  previewUrls.forEach(url => URL.revokeObjectURL(url));
  previewUrls = [];
}

// Use existing HTML gallery elements.
// Never create duplicate IDs.
function setupGallery() {
  const required = [
    'extraImages',
    'imagePreview',
    'galleryMsg'
  ];

  const missing = required.filter(
    id => !document.getElementById(id)
  );

  if (missing.length) {
    console.error('Missing gallery elements:', missing);
    return false;
  }

  return true;
}

// Verify authenticated user is a store admin
async function verifyAdmin() {
  const { data, error } = await db.rpc('is_store_admin');

  if (error) throw error;

  if (data !== true) {
    throw new Error('This account is not authorised as a store admin.');
  }

  return true;
}

async function boot() {
  try {
    if (!window.supabase) {
      throw new Error('Supabase library not loaded.');
    }

    db = window.supabase.createClient(SUPABASE_URL, KEY);

    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (!data.session) {
      showDash(false);
      return;
    }

    await verifyAdmin();

    showDash(true);
    setupGallery();
    await load();

  } catch (e) {
    showDash(false);

    const msg = $('#loginMsg');
    if (msg) msg.textContent = e.message;

    if (db) await db.auth.signOut();
  }
}

// LOGIN
$('#loginForm').addEventListener('submit', async e => {
  e.preventDefault();

  const form = new FormData(e.currentTarget);
  const button = e.currentTarget.querySelector('[type="submit"]');

  button.disabled = true;
  $('#loginMsg').textContent = 'Signing in...';

  try {
    const { data, error } = await db.auth.signInWithPassword({
      email: form.get('email'),
      password: form.get('password')
    });

    if (error) throw error;
    if (!data.session) throw new Error('Login session not found.');

    await verifyAdmin();

    $('#loginMsg').textContent = '';
    showDash(true);
    setupGallery();
    await load();

  } catch (e) {
    await db.auth.signOut();
    showDash(false);
    $('#loginMsg').textContent = 'Login failed: ' + e.message;

  } finally {
    button.disabled = false;
  }
});

// LOGOUT
$('#logout').onclick = async () => {
  const { error } = await db.auth.signOut();

  if (error) {
    alert(error.message);
    return;
  }

  showDash(false);
  $('#loginMsg').textContent = '';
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

    const productBox = $('#productList');

    if (productBox) {
      productBox.innerHTML = all.map(p => `
        <div class="rowitem">
          <img src="${esc(p.image_url)}" alt="">
          <span>
            <b>${esc(p.name)}</b><br>
            MRP ₹${esc(p.mrp)} · Price ₹${esc(p.price)}
          </span>
          <button type="button" data-edit="${esc(p.id)}">
            Edit
          </button>
        </div>
      `).join('') || '<p>No products found.</p>';
    }

    await loadOrders();

  } catch (e) {
    const box = $('#productList');
    if (box) box.textContent = 'Product error: ' + e.message;
  }
}

// LOAD ORDERS
async function loadOrders() {
  const box = $('#orderList');
  if (!box) return;

  const { data, error } = await db
    .from('orders')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) {
    box.textContent = 'Orders: ' + error.message;
    return;
  }

  box.innerHTML = (data || []).map(order => `
    <div class="orderitem">
      <pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(
        JSON.stringify(order, null, 2)
      )}</pre>
    </div>
  `).join('') || '<p>No orders yet.</p>';
}

// EDIT PRODUCT
function edit(p = {}) {
  const form = $('#productForm');
  form.reset();

  [
    'id', 'name', 'category', 'pack_size',
    'image_url', 'mrp', 'price', 'stock'
  ].forEach(key => {
    if (form.elements[key]) {
      form.elements[key].value = p[key] ?? '';
    }
  });

  if (form.elements.active) {
    form.elements.active.checked = p.active !== false;
  }

  clearPreviewUrls();
  selectedFiles = [];
  currentImages = [];

  $('#extraImages').value = '';
  $('#imagePreview').innerHTML = '';
  $('#galleryMsg').textContent = '';

  status('');
  $('#modal').hidden = false;

  if (p.id) {
    loadGallery(p.id);
  } else {
    $('#existingImages').textContent =
      'Save product first to add extra photos.';
  }
}

$('#add').onclick = () => edit();

$('#close').onclick = () => {
  clearPreviewUrls();
  selectedFiles = [];
  $('#modal').hidden = true;
};

$('#productList').addEventListener('click', e => {
  const button = e.target.closest('[data-edit]');
  if (!button) return;

  const product = all.find(
    p => String(p.id) === button.dataset.edit
  );

  if (product) edit(product);
});

// LOAD EXISTING GALLERY
async function loadGallery(productId) {
  const box = $('#existingImages');
  if (!box) return;

  box.textContent = 'Loading photos...';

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
        alt="Product photo"
        style="width:90px;height:90px;object-fit:contain">
      <br>
      <button type="button" data-delete-image="${esc(img.id)}">
        Delete
      </button>
    </div>
  `).join('') || '<p>No extra photos yet.</p>';
}

// IMAGE PREVIEW
$('#modal').addEventListener('change', e => {
  if (e.target.id !== 'extraImages') return;

  const files = Array.from(e.target.files || []);

  if (files.length + currentImages.length > 5) {
    alert('Maximum 5 additional photos allowed.');
    e.target.value = '';
    selectedFiles = [];
    return;
  }

  const allowedTypes = [
    'image/jpeg',
    'image/png',
    'image/webp'
  ];

  for (const file of files) {
    if (!allowedTypes.includes(file.type)) {
      alert('Only JPG, PNG and WebP images are allowed.');
      e.target.value = '';
      selectedFiles = [];
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Each image must be under 5 MB.');
      e.target.value = '';
      selectedFiles = [];
      return;
    }
  }

  clearPreviewUrls();
  selectedFiles = files;

  const preview = $('#imagePreview');
  preview.innerHTML = '';

  files.forEach(file => {
    const img = document.createElement('img');
    const url = URL.createObjectURL(file);

    previewUrls.push(url);
    img.src = url;
    img.alt = file.name;
    img.style.cssText =
      'width:90px;height:90px;object-fit:contain;margin:5px';

    preview.appendChild(img);
  });
});

// UPLOAD PHOTOS
async function uploadPhotos(productId) {
  const files = [...selectedFiles];

  for (const file of files) {
    galleryMessage('Uploading ' + file.name + '...');

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

    const path =
      `${productId}/${Date.now()}_${Math.random().toString(36).slice(2)}_${safeName}`;

    const { error: uploadError } = await db.storage
      .from('product-images')
      .upload(path, file, {
        cacheControl: '3600',
        upsert: false,
        contentType: file.type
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
        display_order: currentImages.length
      });

    if (insertError) {
      await db.storage.from('product-images').remove([path]);
      throw insertError;
    }

    currentImages.push({
      product_id: productId,
      image_url: urlData.publicUrl
    });
  }

  selectedFiles = [];
  clearPreviewUrls();

  $('#extraImages').value = '';
  $('#imagePreview').innerHTML = '';

  galleryMessage('Photos uploaded successfully!');

  await loadGallery(productId);
}

// SAVE PRODUCT
$('#productForm').addEventListener('submit', async e => {
  e.preventDefault();

  const form = e.currentTarget;
  const values = new FormData(form);
  const id = values.get('id');

  const mrp = Number(values.get('mrp'));
  const price = Number(values.get('price'));

  if (!values.get('name') || !values.get('category')) {
    status('Please enter product name and category.');
    return;
  }

  if (!Number.isFinite(mrp) || !Number.isFinite(price) ||
      mrp <= 0 || price <= 0 || price > mrp) {
    status('Please enter valid MRP and selling price.');
    return;
  }

  const product = {
    name: values.get('name'),
    category: values.get('category'),
    pack_size: values.get('pack_size'),
    image_url: values.get('image_url'),
    mrp,
    price,
    active: form.elements.active
      ? form.elements.active.checked
      : true
  };

  if (form.elements.stock) {
    const stock = Number(values.get('stock') || 0);

    if (!Number.isInteger(stock) || stock < 0) {
      status('Stock must be a non-negative whole number.');
      return;
    }

    product.stock = stock;
  }

  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  status('Saving product...');

  try {
    let productId = id;

    if (id) {
      const { error } = await db
        .from('products')
        .update(product)
        .eq('id', id);

      if (error) throw error;

    } else {
      const { data, error } = await db
        .from('products')
        .insert(product)
        .select('id')
        .single();

      if (error) throw error;
      productId = data.id;
    }

    if (selectedFiles.length) {
      await uploadPhotos(productId);
    }

    status('Product saved successfully!');
    await load();

    setTimeout(() => {
      clearPreviewUrls();
      $('#modal').hidden = true;
    }, 1000);

  } catch (e) {
    status('Error: ' + e.message);

  } finally {
    button.disabled = false;
  }
});

// DELETE GALLERY PHOTO
$('#modal').addEventListener('click', async e => {
  const button = e.target.closest('[data-delete-image]');
  if (!button) return;

  if (!confirm('Delete this photo?')) return;

  const img = currentImages.find(
    x => String(x.id) === button.dataset.deleteImage
  );

  if (!img) return;

  button.disabled = true;

  try {
    const url = new URL(img.image_url);
    const marker = '/storage/v1/object/public/product-images/';
    const index = url.pathname.indexOf(marker);

    if (index < 0) {
      throw new Error('Image storage path not recognised.');
    }

    const path = decodeURIComponent(
      url.pathname.slice(index + marker.length)
    );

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

  } catch (e) {
    alert('Delete failed: ' + e.message);
    button.disabled = false;
  }
});

// TABS
document.querySelectorAll('[data-tab]').forEach(button => {
  button.onclick = () => {
    $('#productsPanel').hidden =
      button.dataset.tab !== 'products';

    $('#ordersPanel').hidden =
      button.dataset.tab !== 'orders';
  };
});

// START
boot();
