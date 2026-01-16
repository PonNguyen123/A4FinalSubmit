import { store } from "./storage.js";

/* =========================
   Vietnam bounds (rough)
========================= */
const VN_BOUNDS = {
  west: 102.0,
  south: 8.2,
  east: 110.5,
  north: 23.6
};

const RECENT_KEY = "pn_recent_searches";
const SAVED_KEY = "pn_saved_places";

let map, userMarker, shipperMarker;
let blueRoute, redRoute, yellowTraffic;
let places = [];
let preferredType = null;

const elSearch = document.querySelector("#mapSearch");
const elSuggest = document.querySelector("#mapSuggest");
const elRouteMeta = document.querySelector("#routeMeta");
const elSavedList = document.querySelector("#savedList");

/* =========================
   Small helpers
========================= */
function openModal(id) {
  document.querySelector("#" + id).classList.remove("hidden");
}
function closeModal(id) {
  document.querySelector("#" + id).classList.add("hidden");
}
document.querySelectorAll("[data-close]").forEach((b) => {
  b.addEventListener("click", () => closeModal(b.dataset.close));
});

function haversine(a, b) {
  const R = 6371e3;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const x =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

function formatMin(sec) {
  return Math.max(1, Math.round(sec / 60));
}

/* =========================
   GPS (robust + fallback)
   - Saves last good GPS
   - If GPS fails: uses last GPS or HCM center
   - Sets a flag so UI can warn user
========================= */
async function getGPS() {
  const last = store.get("pn_last_gps", null);

  const tryGeo = () =>
    new Promise((resolve, reject) => {
      if (!navigator.geolocation) return reject(new Error("NO_GEO"));
      navigator.geolocation.getCurrentPosition(
        (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
        (err) => reject(err),
        {
          enableHighAccuracy: true,
          timeout: 20000,
          maximumAge: 15000
        }
      );
    });

  try {
    const loc = await tryGeo();
    store.set("pn_last_gps", loc);
    store.set("pn_gps_error", false);
    return loc;
  } catch {
    // fallback so map still works
    const fallback = last || { lat: 10.776, lng: 106.700 }; // HCM center
    store.set("pn_gps_error", true);
    return fallback;
  }
}

function showGpsWarningIfNeeded() {
  const hadErr = store.get("pn_gps_error", false);
  if (!hadErr) return;

  elRouteMeta.innerHTML = `
    <b>GPS đang bị lỗi / bị chặn</b><br/>
    <span class="muted">
      Hãy chạy web bằng <b>HTTPS</b> (GitHub Pages) hoặc <b>localhost</b> và cho phép Location.
      App đang dùng vị trí dự phòng (demo).
    </span>
  `;
}

/* =========================
   Data
========================= */
async function loadPlaces() {
  const res = await fetch("data/places.json");
  places = await res.json();
}

/* =========================
   Markers & routes
========================= */
function setUserMarker(latlng) {
  if (!userMarker) {
    userMarker = L.marker(latlng, { title: "Bạn đang ở đây" }).addTo(map);
  } else {
    userMarker.setLatLng(latlng);
  }
}

function setShipperMarker(latlng) {
  if (!shipperMarker) {
    shipperMarker = L.marker(latlng, { title: "Shipper (demo)" }).addTo(map);
  } else {
    shipperMarker.setLatLng(latlng);
  }
}

function clearRoutes() {
  if (blueRoute) {
    map.removeLayer(blueRoute);
    blueRoute = null;
  }
  if (redRoute) {
    map.removeLayer(redRoute);
    redRoute = null;
  }
  if (yellowTraffic) {
    map.removeLayer(yellowTraffic);
    yellowTraffic = null;
  }
}

function drawPlaceMarkers() {
  places.forEach((p) => {
    const emoji = p.type === "store" ? "🛍️" : p.type === "vet" ? "🏥" : "🏠";
    const m = L.marker([p.lat, p.lng], { title: p.name }).addTo(map);

    m.bindPopup(
      `<b>${emoji} ${p.name}</b><br/>
       <small>${p.address}</small><br/>
       <button data-save="${p.id}"
         style="margin-top:6px;padding:6px 10px;border-radius:10px;border:1px solid #c9b08b;background:#fff;font-weight:800">
         Lưu địa điểm
       </button>`
    );

    m.on("popupopen", () => {
      const btn = document.querySelector(`[data-save="${p.id}"]`);
      if (!btn) return;

      btn.onclick = () => {
        store.pushUnique(SAVED_KEY, p, 80, "id");
        btn.textContent = "Đã lưu ✓";
        btn.disabled = true;
      };
    });
  });
}

/* =========================
   Suggestions UI
========================= */
function showSuggest(items) {
  if (!items.length) {
    elSuggest.classList.remove("on");
    elSuggest.innerHTML = "";
    return;
  }

  elSuggest.classList.add("on");
  elSuggest.innerHTML = items
    .map(
      (i) => `
      <div class="item" data-sel="${i.key}">
        ${i.title}
        <small>${i.subtitle}</small>
      </div>
    `
    )
    .join("");

  elSuggest.querySelectorAll(".item").forEach((div) => {
    div.addEventListener("click", async () => {
      const key = div.dataset.sel;
      const picked = items.find((x) => x.key === key);
      if (!picked) return;

      elSearch.value = picked.title;
      elSuggest.classList.remove("on");

      await routeToDestination(picked.latlng, picked.subtitle, picked.title);
      store.pushUnique(RECENT_KEY, { q: picked.title, latlng: picked.latlng }, 12, "q");
    });
  });
}

function suggestFromLocal(q) {
  const s = q.toLowerCase().trim();
  if (!s) return [];

  const matchedPlaces = places
    .filter((p) =>
      (p.name + " " + p.city + " " + p.address).toLowerCase().includes(s)
    )
    .slice(0, 6)
    .map((p) => ({
      key: "place-" + p.id,
      title: p.name,
      subtitle: `${p.address} • ${p.city} • ${p.type.toUpperCase()}`,
      latlng: { lat: p.lat, lng: p.lng }
    }));

  const recent = store
    .get(RECENT_KEY, [])
    .filter((r) => (r.q || "").toLowerCase().includes(s))
    .slice(0, 4)
    .map((r) => ({
      key: "recent-" + r.q,
      title: r.q,
      subtitle: "Gần đây bạn đã tìm",
      latlng: r.latlng
    }));

  return [...recent, ...matchedPlaces].slice(0, 8);
}

async function suggestFromVNGeocode(q) {
  // Vietnam-only Nominatim bounded
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "json");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "6");
  url.searchParams.set("countrycodes", "vn");
  url.searchParams.set("bounded", "1");
  url.searchParams.set(
    "viewbox",
    `${VN_BOUNDS.west},${VN_BOUNDS.north},${VN_BOUNDS.east},${VN_BOUNDS.south}`
  );

  const res = await fetch(url.toString(), {
    headers: { Accept: "application/json" }
  });
  const data = await res.json();

  return data.map((d, idx) => ({
    key: "geo-" + idx,
    title: d.display_name.split(",").slice(0, 2).join(", "),
    subtitle: d.display_name,
    latlng: { lat: parseFloat(d.lat), lng: parseFloat(d.lon) }
  }));
}

/* =========================
   Routing (OSRM)
========================= */
async function osrmRoute(from, to) {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const res = await fetch(url);
  const data = await res.json();
  if (!data.routes?.length) throw new Error("No route");
  const r = data.routes[0];
  return {
    distanceM: r.distance,
    durationS: r.duration,
    geojson: r.geometry
  };
}

function drawTrafficSegment(lineCoords) {
  // fake jam segment in middle
  if (lineCoords.length < 30) return null;

  const start = Math.floor(lineCoords.length * (0.35 + Math.random() * 0.1));
  const end = Math.min(
    lineCoords.length - 1,
    start + Math.floor(lineCoords.length * (0.18 + Math.random() * 0.08))
  );
  const seg = lineCoords.slice(start, end);

  return L.polyline(seg, { weight: 12, opacity: 0.7, color: "#ffd76a" });
}

function findNearestPlace(user, type) {
  const candidates = places.filter((p) => p.type === type);
  if (!candidates.length) return null;

  let best = candidates[0];
  let bestD = haversine(user, { lat: best.lat, lng: best.lng });

  for (const p of candidates.slice(1)) {
    const d = haversine(user, { lat: p.lat, lng: p.lng });
    if (d < bestD) {
      best = p;
      bestD = d;
    }
  }
  return best;
}

async function routeToDestination(destLatLng, subtitle, title) {
  try {
    const user = await getGPS();
    setUserMarker(user);

    clearRoutes();

    // BLUE route: user -> destination
    const blue = await osrmRoute(user, destLatLng);
    const blueCoords = blue.geojson.coordinates.map(([lng, lat]) => [lat, lng]);

    // Yellow traffic under part
    yellowTraffic = drawTrafficSegment(blueCoords);
    if (yellowTraffic) yellowTraffic.addTo(map);

    blueRoute = L.polyline(blueCoords, { weight: 6, opacity: 0.9, color: "#2f66ff" }).addTo(map);

    // RED route: user -> nearest preferred type
    const nearest = findNearestPlace(user, preferredType || "store");
    if (nearest) {
      const red = await osrmRoute(user, { lat: nearest.lat, lng: nearest.lng });
      const redCoords = red.geojson.coordinates.map(([lng, lat]) => [lat, lng]);
      redRoute = L.polyline(redCoords, { weight: 5, opacity: 0.9, color: "#e03b3b" }).addTo(map);
    }

    const km = (blue.distanceM / 1000).toFixed(1);
    const min = formatMin(blue.durationS);

    const gpsWarn = store.get("pn_gps_error", false)
      ? `<br/><span class="muted">⚠ GPS đang lỗi, app dùng vị trí demo. Hãy chạy HTTPS/localhost.</span>`
      : "";

    elRouteMeta.innerHTML = `
      Điểm đến: <b>${title || "—"}</b><br/>
      <span class="muted">${subtitle || ""}</span><br/>
      Tuyến xanh: <b>${km} km</b> • <b>${min} phút</b>
      ${nearest ? `<br/>Tuyến đỏ (gần nhất ${preferredType || "store"}): <b>${nearest.name}</b>` : ""}
      <br/><span class="muted">Vệt vàng: cảnh báo kẹt xe (demo)</span>
      ${gpsWarn}
    `;

    // Fit bounds
    const group = L.featureGroup([blueRoute, redRoute].filter(Boolean));
    map.fitBounds(group.getBounds().pad(0.2));
  } catch {
    elRouteMeta.textContent =
      "Không lấy được tuyến đường. Hãy thử lại hoặc kiểm tra mạng.";
  }
}

/* =========================
   Saved places
========================= */
function renderSaved() {
  const saved = store.get(SAVED_KEY, []);
  if (!saved.length) {
    elSavedList.innerHTML = `<div class="list-item">Chưa có địa điểm nào được lưu.</div>`;
    return;
  }

  elSavedList.innerHTML = saved
    .map(
      (p) => `
    <div class="list-item">
      <div><b>${p.name}</b></div>
      <div class="muted">${p.address} • ${p.city}</div>
      <div class="row" style="margin-top:8px">
        <button class="btn tiny primary" data-go-saved="${p.id}">Đi tới</button>
      </div>
    </div>
  `
    )
    .join("");

  elSavedList.querySelectorAll("[data-go-saved]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const saved2 = store.get(SAVED_KEY, []);
      const p = saved2.find((x) => x.id === btn.dataset.goSaved);
      if (!p) return;
      closeModal("modalSaved");
      await routeToDestination({ lat: p.lat, lng: p.lng }, p.address, p.name);
    });
  });
}

/* =========================
   Buttons + Fullscreen (fixed)
========================= */
function setupButtons() {
  const mapEl = document.querySelector("#map");
  const btnFull = document.querySelector("#btnFull");
  const btnBack = document.querySelector("#btnBack");

  // zoom
  document.querySelector("#btnZoomIn").onclick = () => map.zoomIn();
  document.querySelector("#btnZoomOut").onclick = () => map.zoomOut();

  // fullscreen
  btnFull.onclick = () => {
    mapEl.classList.add("fullscreen");
    btnBack.classList.remove("hidden");
    btnFull.classList.add("hidden");
    setTimeout(() => map.invalidateSize(), 250);
  };

  btnBack.onclick = () => {
    mapEl.classList.remove("fullscreen");
    btnBack.classList.add("hidden");
    btnFull.classList.remove("hidden");
    setTimeout(() => map.invalidateSize(), 250);
  };

  // ESC exit fullscreen (desktop)
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && mapEl.classList.contains("fullscreen")) btnBack.click();
  });

  // target GPS
  document.querySelector("#btnTarget").onclick = async () => {
    const user = await getGPS();
    setUserMarker(user);
    map.setView(user, 15);
    showGpsWarningIfNeeded();
  };

  // emergency to nearest vet
  document.querySelector("#btnEmergency").onclick = async () => {
    preferredType = "vet";
    const user = await getGPS();
    setUserMarker(user);

    const nearestVet = findNearestPlace(user, "vet");
    if (!nearestVet) return alert("Không có dữ liệu thú y.");

    await routeToDestination(
      { lat: nearestVet.lat, lng: nearestVet.lng },
      nearestVet.address,
      "🚨 " + nearestVet.name
    );
  };

  // saved places
  document.querySelector("#btnSavedPlaces").onclick = () => {
    renderSaved();
    openModal("modalSaved");
  };
}

/* =========================
   Search setup
========================= */
function setupSearch() {
  let timer = null;

  elSearch.addEventListener("input", async () => {
    clearTimeout(timer);
    const q = elSearch.value.trim();
    if (!q) {
      showSuggest([]);
      return;
    }

    timer = setTimeout(async () => {
      const local = suggestFromLocal(q);
      let geo = [];
      try {
        geo = await suggestFromVNGeocode(q);
      } catch {
        // ignore
      }
      showSuggest([...local, ...geo].slice(0, 8));
    }, 250);
  });

  document.querySelector("#btnMapSearch").addEventListener("click", async () => {
    const q = elSearch.value.trim();
    if (!q) return;

    try {
      const geo = await suggestFromVNGeocode(q);
      showSuggest(geo);
    } catch {
      showSuggest(suggestFromLocal(q));
    }
  });

  // click outside closes suggest
  document.addEventListener("click", (e) => {
    const inside = elSuggest.contains(e.target) || e.target === elSearch;
    if (!inside) elSuggest.classList.remove("on");
  });
}

/* =========================
   Exposed actions for other modules
========================= */
export const mapActions = {
  applyPreference(prefs) {
    preferredType = prefs?.placeType || preferredType;
  },

  async routeToShop(shop) {
    await routeToDestination(
      { lat: shop.lat, lng: shop.lng },
      shop.address,
      "🛍️ " + shop.name
    );
  },

  showShipperOnMap(userLatLng) {
    const ship = {
      lat: userLatLng.lat + (Math.random() * 0.01 - 0.005),
      lng: userLatLng.lng + (Math.random() * 0.01 - 0.005)
    };
    setShipperMarker(ship);
    map.setView(ship, 15);
  }
};

/* =========================
   Init
========================= */
export async function initMap() {
  await loadPlaces();

  map = L.map("map", { zoomControl: false }).setView([10.776, 106.700], 12);

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: "&copy; OpenStreetMap"
  }).addTo(map);

  drawPlaceMarkers();
  setupButtons();
  setupSearch();

  // initial GPS attempt
  const user = await getGPS();
  setUserMarker(user);
  map.setView(user, 14);

  showGpsWarningIfNeeded();
}
