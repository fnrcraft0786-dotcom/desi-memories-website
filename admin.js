
const URL='https://aujjhgfmmddqzuzfpsez.supabase.co';
const KEY='sb_publishable_1j8R2rqUhAcQF4ltdD_ezg_eUZXYRUv';

let db,all=[];
const $=s=>document.querySelector(s);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

function showDash(v){
  $('#login').hidden=v;
  $('#dash').hidden=!v;
}

async function boot(){
  db=window.supabase.createClient(URL,KEY);
  const {data,error}=await db.auth.getSession();
  if(error){
    $('#loginMsg').textContent=error.message;
    return;
  }
  if(data.session){
    showDash(true);
    load();
  }else{
    showDash(false);
  }
}

$('#loginForm').onsubmit=async e=>{
  e.preventDefault();
  const f=new FormData(e.currentTarget);
  const {error}=await db.auth.signInWithPassword({
    email:f.get('email'),
    password:f.get('password')
  });
  if(error){
    $('#loginMsg').textContent=error.message;
  }else{
    showDash(true);
    load();
  }
};

$('#logout').onclick=async()=>{
  await db.auth.signOut();
  showDash(false);
};

async function load(){
  const {data,error}=await db.from('products').select('*').order('name');
  if(error){
    $('#productList').textContent=error.message;
    return;
  }

  all=data||[];

  $('#productList').innerHTML=all.map(p=>`
    <div class="rowitem">
      <img src="${esc(p.image_url)}">
      <span>
        <b>${esc(p.name)}</b><br>
        MRP ₹${p.mrp} · Price ₹${p.price} · Stock ${p.stock}
      </span>
      <button data-edit="${p.id}">Edit</button>
    </div>
  `).join('');

  const r=await db.from('orders').select('*').order('created_at',{ascending:false});

  $('#orderList').innerHTML=r.error
    ?r.error.message
    :(r.data||[]).map(o=>`
      <div class="orderitem">
        <span>
          <b>${esc(o.customer_name)}</b><br>
          ${esc(o.phone)} · ₹${o.total_amount}<br>
          ${esc(o.order_status)} / ${esc(o.payment_status)}
        </span>
        <select data-status="${o.id}">
          <option ${o.order_status==='New'?'selected':''}>New</option>
          <option ${o.order_status==='Processing'?'selected':''}>Processing</option>
          <option ${o.order_status==='Shipped'?'selected':''}>Shipped</option>
          <option ${o.order_status==='Delivered'?'selected':''}>Delivered</option>
          <option ${o.order_status==='Cancelled'?'selected':''}>Cancelled</option>
        </select>
      </div>
    `).join('')||'No orders yet.';
}

function edit(p={}){
  const f=$('#productForm');
  f.reset();
  for(const k of ['id','name','category','pack_size','image_url','mrp','price','stock']){
    f.elements[k].value=p[k]??'';
  }
  f.elements.active.checked=p.active!==false;
  $('#modal').hidden=false;
}

$('#add').onclick=()=>edit();
$('#close').onclick=()=>$('#modal').hidden=true;

$('#productList').onclick=e=>{
  const b=e.target.closest('[data-edit]');
  if(b)edit(all.find(p=>p.id===b.dataset.edit));
};

$('#productForm').onsubmit=async e=>{
  e.preventDefault();
  const f=e.currentTarget;
  const d=new FormData(f);
  const id=d.get('id');

  const p={
    name:d.get('name'),
    category:d.get('category'),
    pack_size:d.get('pack_size'),
    image_url:d.get('image_url'),
    mrp:+d.get('mrp'),
    price:+d.get('price'),
    stock:+d.get('stock'),
    active:f.elements.active.checked
  };

  const q=id
    ?db.from('products').update(p).eq('id',id)
    :db.from('products').insert(p);

  const {error}=await q;

  if(error){
    $('#saveMsg').textContent=error.message;
  }else{
    $('#modal').hidden=true;
    load();
  }
};

$('#orderList').onchange=async e=>{
  const s=e.target.closest('[data-status]');
  if(!s)return;

  const {error}=await db.from('orders')
    .update({order_status:s.value})
    .eq('id',s.dataset.status);

  if(error)alert(error.message);
};

document.querySelectorAll('[data-tab]').forEach(b=>{
  b.onclick=()=>{
    $('#productsPanel').hidden=b.dataset.tab!=='products';
    $('#ordersPanel').hidden=b.dataset.tab!=='orders';
  };
});

boot();
