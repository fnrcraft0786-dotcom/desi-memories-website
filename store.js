
const SUPABASE_URL = 'https://aujjhgfmmddqzuzfpsez.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_1j8R2rqUhAcQF4ltdD_ezg_eUZXYRUv';

let client = null;
let products = [];
let cart = [];
let activeProduct = null;
let galleryImages = [];

const $ = s => document.querySelector(s);

function esc(v) {
  return String(v ?? '').replace(/[&<>"']/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[c]));
}

// STOCK HELPERS
function getStock(product) {
  return Math.max(0, Number(product.stock) || 0);
}

function getCartQty(productId) {
  const item = cart.find(x => String(x.id) === String(productId));
  return item ? item.qty : 0;
}

function updateDetailsAddButton() {
  const button = $('#detailsAdd');
  if (!button || !activeProduct) return;

  const remaining = getStock(activeProduct) -
    getCartQty(activeProduct.id);

  button.disabled = remaining <= 0;
  button.textContent = remaining <= 0
    ? 'Out of Stock'
    : 'Add to cart';

  button.style.opacity = remaining <= 0 ? '0.5' : '1';
}

// GALLERY DESIGN
function setupDetails() {
  if ($('#productDetails')) return;

  const style = document.createElement('style');

  style.textContent = `
    .product {cursor:pointer}
    .product img {transition:transform .3s}
    .product:hover img {transform:scale(1.04)}

    .product button:disabled,
    .details-add:disabled {
      cursor:not-allowed;
      opacity:.5;
    }

    #productDetails {
      position:fixed; inset:0; z-index:1000;
      background:#17251dcc; display:grid;
      place-items:center; padding:16px;
      overflow-y:auto;
    }

    #productDetails[hidden] {display:none}

    .details-box {
      background:#fff; width:min(900px,100%);
      max-height:94vh; overflow:auto;
      border-radius:20px; padding:25px;
      position:relative;
    }

    .details-close {
      position:absolute;right:17px;top:15px;
      border:0;background:#edf3eb;border-radius:50%;
      width:38px;height:38px;font-size:20px;
      cursor:pointer;
    }

    .details-grid {
      display:grid;grid-template-columns:1fr 1fr;
      gap:30px;align-items:start;padding-top:25px;
    }

    .details-main {
      width:100%;height:390px;object-fit:contain;
      background:#f5f7f1;border-radius:15px;
    }

    .details-thumbs {
      display:flex;gap:10px;flex-wrap:wrap;
      margin-top:14px;
    }

    .details-thumbs button {
      padding:3px;border:2px solid transparent;
      background:#f5f7f1;border-radius:9px;
      cursor:pointer;
    }

    .details-thumbs button.selected {
      border-color:#177b4b;
    }

    .details-thumbs img {
      width:65px;height:65px;object-fit:contain;
    }

    .details-info {padding:25px 5px}
    .details-info h2 {font-size:30px;margin:10px 0}
    .details-price {font-size:25px;font-weight:800;color:#177b4b}
    .details-price del {font-size:15px;color:#888;margin-left:8px}
    .details-pack {color:#777;margin:12px 0 25px}

    .details-add {
      width:100%;padding:15px;
      background:#177b4b;color:white;
      border:0;border-radius:10px;
      font-size:15px;font-weight:700;
      cursor:pointer;
    }

    .details-add:hover {background:#105b38}

    @media(max-width:650px) {
      .details-box {padding:15px}
      .details-grid {grid-template-columns:1fr;gap:10px}
      .details-main {height:270px}
      .details-info {padding:10px 3px}
      .details-info h2 {font-size:24px}
    }
  `;

  document.head.appendChild(style);

  const modal = document.createElement('div');
  modal.id = 'productDetails';
  modal.hidden = true;

  modal.innerHTML = `
    <div class="details-box">
      <button class="details-close" id="detailsClose">×</button>

      <div class="details-grid">
        <div>
          <img id="detailsMainImage" class="details-main" alt="Product">
          <div id="detailsThumbs" class="details-thumbs"></div>
        </div>

        <div class="details-info">
          <p class="eyebrow">DESI MEMORIES COLLECTION</p>
          <h2 id="detailsName"></h2>
          <p id="detailsPack" class="details-pack"></p>
          <div id="detailsPrice" class="details-price"></div>
          <p>Everyday Indian goodness, thoughtfully packed for your family.</p>
          <button id="detailsAdd" class="details-add">
            Add to cart
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  $('#detailsClose').onclick = closeDetails;

  modal.addEventListener('click', e => {
    if (e.target === modal) closeDetails();
  });

  $('#detailsThumbs').addEventListener('click', e => {
    const button = e.target.closest('[data-image-index]');
    if (!button) return;

    showMainImage(Number(button.dataset.imageIndex));
  });

  $('#detailsAdd').onclick = () => {
    if (activeProduct) {
      addToCart(activeProduct);
    }
  };
}

function closeDetails() {
  $('#productDetails').hidden = true;
}

function showMainImage(index) {
  const image = galleryImages[index];
  if (!image) return;

  $('#detailsMainImage').src = image;

  document.querySelectorAll('#detailsThumbs button')
    .forEach((button, i) => {
      button.classList.toggle('selected', i === index);
    });
}

// OPEN PRODUCT DETAILS
async function openDetails(product) {
  activeProduct = product;
  galleryImages = [product.image_url].filter(Boolean);

  $('#productDetails').hidden = false;
  $('#detailsName').textContent = product.name;
  $('#detailsPack').textContent = product.pack_size || '';

  $('#detailsPrice').innerHTML =
    `₹${Number(product.price).toFixed(0)}
     <del>₹${Number(product.mrp).toFixed(0)}</del>`;

  $('#detailsMainImage').src = galleryImages[0] || '';
  $('#detailsThumbs').innerHTML = '<p>Loading photos...</p>';

  updateDetailsAddButton();

  try {
    const { data, error } = await client
      .from('product_images')
      .select('image_url,display_order')
      .eq('product_id', product.id)
      .order('display_order');

    if (error) throw error;

    if (data) {
      const extra = data
        .map(x => x.image_url)
        .filter(Boolean);

      galleryImages = [
        ...new Set([...galleryImages, ...extra])
      ];
    }

    $('#detailsThumbs').innerHTML = galleryImages.map(
      (url, i) => `
        <button type="button"
          data-image-index="${i}"
          class="${i === 0 ? 'selected' : ''}">
          <img src="${esc(url)}" alt="Product photo ${i + 1}">
        </button>
      `
    ).join('');

    showMainImage(0);

  } catch (error) {
    $('#detailsThumbs').textContent =
      'Additional photos unavailable.';
    console.error('Gallery error:', error);
  }
}

// LOAD PRODUCTS
async function init() {
  setupDetails();

  if (!window.supabase ||
      SUPABASE_PUBLISHABLE_KEY.startsWith('PASTE_')) {
    $('#products').textContent =
      'Store connection setup is pending.';
    return;
  }

  client = window.supabase.createClient(
    SUPABASE_URL,
    SUPABASE_PUBLISHABLE_KEY
  );

  const { data, error } = await client
    .from('products')
    .select('*')
    .eq('active', true)
    .order('name');

  if (error) {
    $('#products').textContent =
      'Unable to load products. Please try again.';
    console.error(error);
    return;
  }

  products = data || [];
  renderProducts();
  renderCart();
}

// PRODUCT CARDS
function renderProducts() {
  $('#products').innerHTML = products.map(p => {
    const stock = getStock(p);
    const out = stock <= 0;

    return `
      <article class="product" data-product="${esc(p.id)}">
        <img src="${esc(p.image_url)}" alt="${esc(p.name)}">
        <h3>${esc(p.name)}</h3>
        <div class="pack">${esc(p.pack_size)}</div>
        <div class="prices">
          ₹${Number(p.price).toFixed(0)}
          <del>₹${Number(p.mrp).toFixed(0)}</del>
        </div>
        <p>${out ? 'Out of Stock' : 'Available: ' + stock}</p>
        <button data-add="${esc(p.id)}" ${out ? 'disabled' : ''}>
          ${out ? 'Out of Stock' : 'Add to cart'}
        </button>
      </article>
    `;
  }).join('') || '<p>Products will be available soon.</p>';
}

// CART
function addToCart(p) {
  const stock = getStock(p);
  const old = cart.find(x => String(x.id) === String(p.id));
  const currentQty = old ? old.qty : 0;

  if (currentQty >= stock) {
    alert('Sorry! Available stock is only ' + stock);
    updateDetailsAddButton();
    return;
  }

  if (old) {
    old.qty++;
  } else {
    cart.push({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      qty: 1
    });
  }

  renderCart();
  updateDetailsAddButton();
}

function renderCart() {
  $('#cartCount').textContent =
    cart.reduce((n, x) => n + x.qty, 0);

  $('#cartItems').innerHTML = cart.map(x => `
    <div class="cartline">
      <span>${esc(x.name)} × ${x.qty}</span>
      <b>₹${x.price * x.qty}</b>
      <button data-remove="${esc(x.id)}">Remove</button>
    </div>
  `).join('') || '<p>Your cart is empty.</p>';

  $('#cartTotal').textContent = '₹' +
    cart.reduce((n, x) => n + x.price * x.qty, 0);
}

// PRODUCT CLICK EVENTS
$('#products').addEventListener('click', e => {
  const addButton = e.target.closest('[data-add]');

  if (addButton) {
    e.stopPropagation();

    const product = products.find(
      x => String(x.id) === addButton.dataset.add
    );

    if (product) addToCart(product);
    return;
  }

  const card = e.target.closest('[data-product]');
  if (!card) return;

  const product = products.find(
    x => String(x.id) === card.dataset.product
  );

  if (product) openDetails(product);
});

// REMOVE CART ITEM
$('#cartItems').addEventListener('click', e => {
  const button = e.target.closest('[data-remove]');
  if (!button) return;

  cart = cart.filter(
    x => String(x.id) !== button.dataset.remove
  );

  renderCart();
  updateDetailsAddButton();
});

// CART DRAWER
$('#cartOpen').onclick = () => {
  $('#cart').hidden = false;
};

$('#cartClose').onclick = () => {
  $('#cart').hidden = true;
};

// CHECKOUT
$('#checkout').onclick = () => {
  alert(
    'Online checkout is not active yet. ' +
    'Secure order creation and payment setup are required.'
  );
};

init();
