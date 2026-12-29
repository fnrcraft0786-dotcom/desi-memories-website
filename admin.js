
const SUPABASE_URL = 'https://aujjhgfmmddqzuzfpsez.supabase.co';
const KEY = 'sb_publishable_1j8R2rqUhAcQF4ltdD_ezg_eUZXYRUv';

let db;
let all = [];
let selectedFiles = [];
let currentImages = [];

const $ = s => document.querySelector(s);

const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;',
  '"': '&quot;', "'": '&#39;'
}[c]));

function showDash(loggedIn) {
  $('#login').hidden = loggedIn;
  $('#dash').hidden = !loggedIn;
}

function setupGallery() {
  const form = $('#productForm');
  if (!form) return;

  // Ensure gallery elements exist even if HTML is older.
  let section = $('#gallerySection');

  if (!section) {
    section = document.createElement('section');
    section.id = 'gallerySection';
    section.innerHTML = `
      <hr>
      <h3>Product Photo Gallery</h3>
      <p>Select up to 5 additional photos (maximum 5 MB each).</p>
      <input id="extraImages" type="file" accept="image/*" multiple>
      <div id="imagePreview"></div>
      <h4>Existing Photos</h4>
      <div id="existingImages"></div>
      <p id="galleryMsg"></p>
    `;

    form.appendChild(section);
  }

  // Repair missing individual elements too.
  if (!$('#existingImages')) {
    const box = document.createElement('div');
    box.id = 'existingImages';
    section.appendChild(box);
  }

  if (!$('#imagePreview')) {
    const box = document.createElement('div');
    box.id = 'imagePreview';
    section.appendChild(box);
  }

  if (!$('#galleryMsg')) {
    const p = document.createElement('p');
    p.id = 'galleryMsg';
    section.appendChild(p);
  }

  if (!$('#extraImages')) {
    const input = document.createElement('input');
    input.id = 'extraImages';
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = true;
    section.appendChild(input);
  }
}

function status(message) {
  const el = $('#saveMsg');
  if (el) el.textContent = message;
}

async function boot() {
  try {
    if (!window.supabase) {
      throw new Error('Supabase library not loaded.');
    }

    db = window.supabase.createClient(SUPABASE_URL, KEY);

    const { data, error } = await db.auth.getSession();
    if (error) throw error;

    if (data.session) {
      showDash(true);
      setupGallery();
      await load();
    } else {
      showDash(false);
    }
  } catch (e) {
    showDash(false);
    const msg = $('#loginMsg');
    if (msg) msg.textContent = e.message;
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

    $('#loginMsg').textContent = '';
    showDash(true);
    setupGallery();
    await load();

  } catch (e) {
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

// ORDERS: display records without assuming unknown column names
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

  selectedFiles = [];
  currentImages = [];

  if ($('#extraImages')) $('#extraImages').value = '';
  if ($('#imagePreview')) $('#imagePreview').innerHTML = '';
  if ($('#galleryMsg')) $('#galleryMsg').textContent = '';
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
  setupGallery();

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

  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      alert('Please select image files only.');
      e.target.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      alert('Each image must be under 5 MB.');
      e.target.value = '';
      return;
    }
  }

  selectedFiles = files;

  const preview = $('#imagePreview');
  preview.innerHTML = '';

  files.forEach(file => {
    const img = document.createElement('img');
    img.src = URL.createObjectURL(file);
    img.alt = file.name;
    img.style.cssText =
      'width:90px;height:90px;object-fit:contain;margin:5px';

    preview.appendChild(img);
  });
});

// UPLOAD PHOTOS
async function uploadPhotos(productId) {
  const msg = $('#galleryMsg');

  for (const file of selectedFiles) {
    msg.textContent = 'Uploading ' + file.name + '...';

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');

    const path =
      `${productId}/${Date.now()}_${Math.random().toString(36).slice(2)}_${safeName}`;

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
        display_order: currentImages.length
      });

    if (insertError) {
      await db.storage.from('product-images').remove([path]);
      throw insertError;
    }

    currentImages.length++;
  }

  selectedFiles = [];
  $('#extraImages').value = '';
  $('#imagePreview').innerHTML = '';

  msg.textContent = 'Photos uploaded successfully!';

  await loadGallery(productId);
}

// SAVE PRODUCT
$('#productForm').addEventListener('submit', async e => {
  e.preventDefault();

  const form = e.currentTarget;
  const values = new FormData(form);
  const id = values.get('id');

  const product = {
    name: values.get('name'),
    category: values.get('category'),
    pack_size: values.get('pack_size'),
    image_url: values.get('image_url'),
    mrp: Number(values.get('mrp')),
    price: Number(values.get('price')),
    active: form.elements.active
      ? form.elements.active.checked
      : true
  };

  // Include stock only if the form has a stock field.
  if (form.elements.stock) {
    product.stock = Number(values.get('stock') || 0);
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
