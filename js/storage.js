export const store = {
  get(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
  },
  pushUnique(key, item, max = 10, idKey = "id") {
    const arr = store.get(key, []);
    const exists = arr.some(x => (x?.[idKey] ?? x) === (item?.[idKey] ?? item));
    const next = exists ? arr : [item, ...arr].slice(0, max);
    store.set(key, next);
    return next;
  }
};
