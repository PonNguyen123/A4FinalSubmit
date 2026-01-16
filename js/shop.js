import { store } from "./storage.js";

let products = [];
let shops = [];

const LOVE_KEY = "pn_love";
const CART_KEY = "pn_cart";
const COMPARE_KEY = "pn_compare";

const elList = document.querySelector("#productList");
const elSearch = document.querySelector("#shopSearch");
const elSuggest = document.querySelector("#shopSuggest");

const elCartCount = document.querySelector("#cartCount");
const elCompareCount = document.querySelector("#compareCount");

const modalCompare = document.querySelector("#modalCompare");
const modalCart = document.querySelector("#modalCart");
const modalShipper = document.querySelector("#modalShipper");

function open(el){ el.classList.remove("hidden"); }
function close(el){ el.classList.add("hidden"); }
document.querySelectorAll("[data-close]").forEach(b=>{
  b.addEventListener("click",()=>document.querySelector("#"+b.dataset.close).classList.add("hidden"));
});

function vnd(n){ return (n||0).toLocaleString("vi-VN") + "đ"; }

async function loadData(){
  products = await (await fetch("data/products.json")).json();
  shops = await (await fetch("data/shops.json")).json();
}

function getShop(shopId){ return shops.find(s=>s.id===shopId); }

function getLove(){ return store.get(LOVE_KEY, []); }
function getCart(){ return store.get(CART_KEY, []); }
function getCompare(){ return store.get(COMPARE_KEY, []); }

function setLove(arr){ store.set(LOVE_KEY, arr); }
function setCart(arr){ store.set(CART_KEY, arr); }
function setCompare(arr){ store.set(COMPARE_KEY, arr); }

function syncCounts(){
  elCartCount.textContent = getCart().reduce((s,i)=>s+(i.qty||1),0);
  elCompareCount.textContent = getCompare().length;
}

function stars(n){
  const full = Math.floor(n);
  const half = (n - full) >= 0.5;
  return "⭐".repeat(full) + (half ? "✨" : "");
}

function render(list){
  const love = new Set(getLove());
  const compare = new Set(getCompare());
  elList.innerHTML = list.map(p=>{
    const sh = getShop(p.shopId);
    return `
      <div class="card">
        <div class="name">${p.name}</div>
        <div class="muted">${p.category} • ${sh?.name || "Shop"} • ${sh?.city || ""}</div>
        <div class="badges">
          <span class="badge">${vnd(p.price)}</span>
          <span class="badge">${stars(p.rating)} ${p.rating.toFixed(1)}</span>
          <span class="badge">Đã bán: ${p.sold}</span>
          ${p.protein ? `<span class="badge">Protein: ${p.protein}%</span>` : ""}
          ${p.kcal ? `<span class="badge">Kcal: ${p.kcal}</span>` : ""}
        </div>
        <div class="muted">Reviews: ${p.reviews?.length || 0}</div>
        <div class="actions">
          <button class="icon-btn ${love.has(p.id)?"loved":""}" data-love="${p.id}">${love.has(p.id)?"💛 Loved":"🤍 Love"}</button>
          <button class="icon-btn" data-compare="${p.id}">${compare.has(p.id)?"✓ Compare":"⇄ Compare"}</button>
          <button class="btn tiny primary" data-add="${p.id}">Thêm giỏ</button>
        </div>
      </div>
    `;
  }).join("");

  // Love
  elList.querySelectorAll("[data-love]").forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.love;
      const arr = getLove();
      const idx = arr.indexOf(id);
      if (idx >= 0) arr.splice(idx,1); else arr.push(id);
      setLove(arr);
      render(list);
      syncCounts();
    };
  });

  // Compare (max 3)
  elList.querySelectorAll("[data-compare]").forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.compare;
      const arr = getCompare();
      const idx = arr.indexOf(id);
      if (idx >= 0) arr.splice(idx,1);
      else {
        if (arr.length >= 3) return alert("So sánh tối đa 3 sản phẩm.");
        arr.push(id);
      }
      setCompare(arr);
      render(list);
      syncCounts();
    };
  });

  // Add cart
  elList.querySelectorAll("[data-add]").forEach(btn=>{
    btn.onclick = ()=>{
      const id = btn.dataset.add;
      const cart = getCart();
      const it = cart.find(x=>x.id===id);
      if (it) it.qty += 1;
      else cart.push({ id, qty: 1 });
      setCart(cart);
      syncCounts();
    };
  });
}

function showSuggest(items){
  if (!items.length){
    elSuggest.classList.remove("on");
    elSuggest.innerHTML = "";
    return;
  }
  elSuggest.classList.add("on");
  elSuggest.innerHTML = items.map(x=>`
    <div class="item" data-sel="${x}">
      ${x}
      <small>Gợi ý theo dữ liệu shop</small>
    </div>
  `).join("");

  elSuggest.querySelectorAll(".item").forEach(div=>{
    div.onclick = ()=>{
      elSearch.value = div.dataset.sel;
      elSuggest.classList.remove("on");
      applySearch();
    };
  });
}

function applySearch(){
  const q = elSearch.value.trim().toLowerCase();
  if (!q) return render(products);
  const list = products.filter(p =>
    (p.name + " " + p.category).toLowerCase().includes(q)
  );
  render(list);
}

function applyFilter(key){
  const list = [...products];
  if (key === "cheapest") list.sort((a,b)=>a.price-b.price);
  if (key === "bestseller") list.sort((a,b)=>b.sold-a.sold);
  if (key === "highprotein") list.sort((a,b)=>(b.protein||0)-(a.protein||0));
  if (key === "lowkcal") list.sort((a,b)=>(a.kcal||9999)-(b.kcal||9999));
  if (key === "toprated") list.sort((a,b)=>b.rating-a.rating);
  render(list);
}

function renderCompare(){
  const ids = getCompare();
  if (!ids.length){
    document.querySelector("#compareTable").innerHTML = `<div class="muted">Chưa chọn sản phẩm để so sánh.</div>`;
    return;
  }
  const items = ids.map(id=>products.find(p=>p.id===id)).filter(Boolean);
  document.querySelector("#compareTable").innerHTML = `
    <div class="compare">
      <div class="grid">
        ${items.map(p=>{
          const sh = getShop(p.shopId);
          return `
            <div class="box">
              <div><b>${p.name}</b></div>
              <div class="muted">${sh?.name || ""} • ${sh?.city || ""}</div>
              <div style="margin-top:8px">
                <div>Giá: <b>${vnd(p.price)}</b></div>
                <div>Rating: <b>${p.rating.toFixed(1)}</b> ${stars(p.rating)}</div>
                <div>Đã bán: <b>${p.sold}</b></div>
                <div>Protein: <b>${p.protein || 0}%</b></div>
                <div>Kcal: <b>${p.kcal || 0}</b></div>
              </div>
            </div>
          `;
        }).join("")}
      </div>
      <div class="row" style="margin-top:10px">
        <button class="btn" id="btnClearCompare">Xóa so sánh</button>
      </div>
    </div>
  `;
  document.querySelector("#btnClearCompare").onclick = ()=>{
    setCompare([]);
    syncCounts();
    render(products);
    renderCompare();
  };
}

function renderCart(){
  const cart = getCart();
  const rows = cart.map(ci=>{
    const p = products.find(x=>x.id===ci.id);
    if (!p) return "";
    const sh = getShop(p.shopId);
    return { p, sh, qty: ci.qty };
  }).filter(Boolean);

  const el = document.querySelector("#cartList");
  if (!rows.length){
    el.innerHTML = `<div class="list-item">Giỏ hàng đang trống.</div>`;
    document.querySelector("#cartTotal").textContent = "0đ";
    return { total:0, bestShop:null };
  }

  const total = rows.reduce((s,r)=>s + r.p.price * r.qty, 0);

  // best shop suggestion (by subtotal)
  const shopTotals = new Map();
  for (const r of rows){
    const t = shopTotals.get(r.p.shopId) || 0;
    shopTotals.set(r.p.shopId, t + r.p.price * r.qty);
  }
  const bestShopId = [...shopTotals.entries()].sort((a,b)=>b[1]-a[1])[0]?.[0];
  const bestShop = shops.find(s=>s.id===bestShopId) || null;

  el.innerHTML = rows.map(r=>`
    <div class="list-item">
      <div><b>${r.p.name}</b></div>
      <div class="muted">${r.sh?.name || ""} • ${r.sh?.city || ""}</div>
      <div class="row" style="margin-top:8px">
        <span class="badge">${vnd(r.p.price)}</span>
        <span class="badge">x${r.qty}</span>
        <button class="chip" data-minus="${r.p.id}">-</button>
        <button class="chip" data-plus="${r.p.id}">+</button>
        <button class="chip" data-remove="${r.p.id}">Xóa</button>
      </div>
    </div>
  `).join("");

  el.querySelectorAll("[data-minus]").forEach(b=>{
    b.onclick = ()=>{
      const id = b.dataset.minus;
      const cart2 = getCart();
      const it = cart2.find(x=>x.id===id);
      if (!it) return;
      it.qty = Math.max(1, it.qty-1);
      setCart(cart2);
      syncCounts();
      renderCart();
    };
  });
  el.querySelectorAll("[data-plus]").forEach(b=>{
    b.onclick = ()=>{
      const id = b.dataset.plus;
      const cart2 = getCart();
      const it = cart2.find(x=>x.id===id);
      if (!it) return;
      it.qty += 1;
      setCart(cart2);
      syncCounts();
      renderCart();
    };
  });
  el.querySelectorAll("[data-remove]").forEach(b=>{
    b.onclick = ()=>{
      const id = b.dataset.remove;
      const cart2 = getCart().filter(x=>x.id!==id);
      setCart(cart2);
      syncCounts();
      renderCart();
    };
  });

  document.querySelector("#cartTotal").textContent = vnd(total);

  return { total, bestShop };
}

function buildSuggestions(q){
  const s = q.toLowerCase().trim();
  if (!s) return [];
  const names = products
    .map(p=>p.name)
    .filter(name=>name.toLowerCase().includes(s))
    .slice(0,6);
  return names;
}

export const shopActions = {
  // For GO/SHIP to map (app.js will connect this via account init)
  getBestShopForCart(){
    const { bestShop } = renderCart();
    return bestShop;
  }
};

export async function initShop(){
  await loadData();
  render(products);
  syncCounts();

  // Search typing suggestion
  let timer = null;
  elSearch.addEventListener("input", ()=>{
    clearTimeout(timer);
    timer = setTimeout(()=>{
      const sug = buildSuggestions(elSearch.value);
      showSuggest(sug);
    }, 200);
  });
  document.querySelector("#btnShopSearch").onclick = ()=>applySearch();

  document.addEventListener("click",(e)=>{
    const inside = elSuggest.contains(e.target) || e.target === elSearch;
    if (!inside) elSuggest.classList.remove("on");
  });

  // filters
  document.querySelectorAll("[data-filter]").forEach(b=>{
    b.onclick = ()=>applyFilter(b.dataset.filter);
  });

  // compare modal
  document.querySelector("#btnCompare").onclick = ()=>{
    renderCompare();
    open(modalCompare);
  };

  // cart modal
  document.querySelector("#btnOpenCart").onclick = ()=>{
    renderCart();
    open(modalCart);
  };

  // cart actions
  document.querySelector("#btnCartGo").onclick = ()=>{
    close(modalCart);
    // handled by account.js wiring (it can navigate + route)
    window.dispatchEvent(new CustomEvent("pn_cart_go"));
  };

  document.querySelector("#btnCartShip").onclick = ()=>{
    close(modalCart);
    // random shipper info
    const names = ["Anh Minh", "Chị Hạnh", "Anh Tùng", "Chị Vy"];
    document.querySelector("#shipperName").textContent = names[Math.floor(Math.random()*names.length)];
    document.querySelector("#shipperEta").textContent = (4+Math.floor(Math.random()*7)) + " phút";
    open(modalShipper);
  };

  document.querySelector("#btnShowShipperOnMap").onclick = ()=>{
    close(modalShipper);
    window.dispatchEvent(new CustomEvent("pn_cart_ship_show"));
  };
}
