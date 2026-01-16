import { initIntro, getPrefs, setActiveGlowStep } from "./intro.js";
import { initMap, mapActions } from "./map.js";
import { initShop, shopActions } from "./shop.js";
import { initAccount } from "./account.js";

const views = {
  intro: document.querySelector("#view-intro"),
  map: document.querySelector("#view-map"),
  shop: document.querySelector("#view-shop"),
  account: document.querySelector("#view-account"),
};

const tabs = Array.from(document.querySelectorAll(".tab"));

function go(name) {
  Object.entries(views).forEach(([k, el]) => el.classList.toggle("active", k === name));
  tabs.forEach(t => t.classList.toggle("active", t.dataset.go === name));

  // update pref label on map view
  if (name === "map") {
    const prefs = getPrefs();
    document.querySelector("#prefTypeLabel").textContent =
      prefs.placeType ? (prefs.placeType === "store" ? "Food Stores" : prefs.placeType === "vet" ? "Veterinary" : "Hub") : "—";
    mapActions.applyPreference(prefs);
  }
}

tabs.forEach(t => t.addEventListener("click", () => go(t.dataset.go)));

document.querySelector("#btnStartMap").addEventListener("click", () => go("map"));
document.querySelector("#btnStartShop").addEventListener("click", () => go("shop"));

document.querySelector("#btnQuickHelp").addEventListener("click", () => {
  go("intro");
  setActiveGlowStep(1);
});

await initIntro();
await initMap();
await initShop();
initAccount({ goTo: go, mapActions, shopActions });

go("intro");
