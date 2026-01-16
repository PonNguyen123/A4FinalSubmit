import { store } from "./storage.js";

const KEY_PREFS = "pn_prefs";

const elGuide = document.querySelector("#introGuideText");
const glowFrame = document.querySelector("#glowFrame");

let prefs = store.get(KEY_PREFS, { pet: null, placeType: null });

function save() {
  store.set(KEY_PREFS, prefs);
}

function setGuide() {
  const petTxt = prefs.pet ? (prefs.pet === "cat" ? "Mèo" : prefs.pet === "dog" ? "Chó" : "Khác") : "—";
  const typeTxt = prefs.placeType ? (prefs.placeType === "store" ? "Food Stores" : prefs.placeType === "vet" ? "Veterinary" : "Hub") : "—";

  elGuide.innerHTML = `
    Bạn chọn: <b>${petTxt}</b> • Ưu tiên: <b>${typeTxt}</b><br/>
    <span class="muted">Tip:</span> Vào <b>Bản đồ</b> → bật GPS → tìm nơi đến → app sẽ tự nối tuyến & tìm điểm gần nhất theo ưu tiên.
  `;
}

function highlight(step) {
  glowFrame.classList.add("on");
  setTimeout(() => glowFrame.classList.remove("on"), 700);

  // small hint progression text
  if (step === 1) elGuide.innerHTML = `Chọn loại pet trước nhé. Sau đó chọn mục ưu tiên trên bản đồ.`;
  if (step === 2) elGuide.innerHTML = `Tốt! Giờ chọn mục ưu tiên (Store / Vet / Hub).`;
  if (step === 3) setGuide();
}

export function getPrefs() {
  return store.get(KEY_PREFS, prefs);
}

export function setActiveGlowStep(step) {
  highlight(step);
}

export async function initIntro() {
  // Falling icons generator
  const layer = document.querySelector("#fall-layer");
  setInterval(() => {
    const span = document.createElement("span");
    span.className = "fall";
    span.textContent = Math.random() < 0.5 ? "🐱" : "🐶";
    span.style.left = Math.floor(Math.random() * 100) + "vw";
    span.style.animationDuration = (6 + Math.random() * 7).toFixed(2) + "s";
    span.style.fontSize = (14 + Math.random() * 18).toFixed(0) + "px";
    layer.appendChild(span);
    setTimeout(() => span.remove(), 14000);
  }, 380);

  const petBtns = Array.from(document.querySelectorAll('[data-pet]'));
  const typeBtns = Array.from(document.querySelectorAll('[data-type]'));

  function syncActive() {
    petBtns.forEach(b => b.classList.toggle("active", b.dataset.pet === prefs.pet));
    typeBtns.forEach(b => b.classList.toggle("active", b.dataset.type === prefs.placeType));
    setGuide();
  }

  petBtns.forEach(btn => btn.addEventListener("click", () => {
    prefs.pet = btn.dataset.pet;
    save();
    syncActive();
    highlight(2);
  }));

  typeBtns.forEach(btn => btn.addEventListener("click", () => {
    prefs.placeType = btn.dataset.type;
    save();
    syncActive();
    highlight(3);
  }));

  syncActive();

  // Initial glow
  highlight(1);
}
