import { store } from "./storage.js";

const PLAN_KEY = "pn_plan";
const USER_KEY = "pn_user";

export function initAccount({ goTo, mapActions }) {
  const plans = Array.from(document.querySelectorAll(".plan"));
  const status = document.querySelector("#loginStatus");

  function syncPlan(){
    const plan = store.get(PLAN_KEY, "standard");
    plans.forEach(p=>p.classList.toggle("active", p.dataset.plan===plan));
  }

  plans.forEach(btn=>{
    btn.onclick = ()=>{
      store.set(PLAN_KEY, btn.dataset.plan);
      syncPlan();
      status.textContent = `Gói hiện tại: ${btn.dataset.plan.toUpperCase()}`;
    };
  });

  syncPlan();

  document.querySelector("#btnLogin").onclick = ()=>{
    const email = document.querySelector("#loginEmail").value.trim();
    const pass = document.querySelector("#loginPass").value.trim();
    if (!email || !pass) return alert("Nhập email + mật khẩu (demo).");
    store.set(USER_KEY, { email, ts: Date.now() });
    status.textContent = `Đã đăng nhập: ${email}`;
  };

  document.querySelector("#btnLogout").onclick = ()=>{
    store.set(USER_KEY, null);
    status.textContent = "Đã đăng xuất.";
  };

  // Cart flow -> Map
  window.addEventListener("pn_cart_go", async ()=>{
    goTo("map");
    // route to best shop (if any)
    // shop.js will compute best shop, but we keep it simple by dispatching another event with shop data if you want later.
    // For now: just use stored last shop from cart (fallback)
    try {
      const shops = await (await fetch("data/shops.json")).json();
      const cart = store.get("pn_cart", []);
      if (!cart.length) return alert("Giỏ hàng trống.");
      const products = await (await fetch("data/products.json")).json();
      const first = products.find(p=>p.id===cart[0].id);
      const shop = shops.find(s=>s.id===first.shopId) || shops[0];
      await mapActions.routeToShop(shop);
    } catch {
      alert("Không thể mở tuyến đến shop.");
    }
  });

  window.addEventListener("pn_cart_ship_show", async ()=>{
    goTo("map");
    // show shipper near user on map (demo)
    try{
      const pos = await new Promise((resolve,reject)=>{
        navigator.geolocation.getCurrentPosition(
          p => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
          reject,
          { enableHighAccuracy:true, timeout:12000 }
        );
      });
      mapActions.showShipperOnMap(pos);
    } catch {
      alert("Không lấy được GPS để hiển thị shipper.");
    }
  });
}
