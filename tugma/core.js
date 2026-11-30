/* TUGMA core: shared by the store (index.html) and the service panel (admin.html).
 * One API layer with the same routes as https://dummyjson.com:
 *   live     - real requests to dummyjson.com (GitHub Pages, any normal website)
 *   artifact - inside Claude: same routes answered from the shared artifact database
 *   local    - offline copy in /data (fallback, or ?local in the address)            */
"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const money = n => "$" + (Number(n) || 0).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const finalPrice = p => Math.round((p.price || 0) * (1 - (p.discountPercentage || 0) / 100) * 100) / 100;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
const ls = {
  get(k, d) { try { const v = localStorage.getItem("tugma:" + k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem("tugma:" + k, JSON.stringify(v)); } catch {} }
};
const CAT_RU = {beauty: "Красота", fragrances: "Ароматы", furniture: "Мебель", groceries: "Продукты", "home-decoration": "Декор", "kitchen-accessories": "Кухня", laptops: "Ноутбуки",
  "mens-shirts": "Мужские рубашки", "mens-shoes": "Мужская обувь", "mens-watches": "Мужские часы", "mobile-accessories": "Аксессуары", motorcycle: "Мотоциклы", "skin-care": "Уход за кожей",
  smartphones: "Смартфоны", "sports-accessories": "Спорт", sunglasses: "Очки", tablets: "Планшеты", tops: "Топы", vehicle: "Авто", "womens-bags": "Сумки", "womens-dresses": "Платья",
  "womens-jewellery": "Украшения", "womens-shoes": "Женская обувь", "womens-watches": "Женские часы"};
const catName = s => CAT_RU[s] || String(s || "").replace(/-/g, " ");
const stars = r => { const n = Math.round(Number(r) || 0); return "★".repeat(n) + "☆".repeat(5 - n); };
function toast(msg, err) {
  const t = document.createElement("div"); t.className = "toast" + (err ? " err" : ""); t.textContent = msg; $("#toasts").append(t);
  setTimeout(() => { t.classList.add("bye"); setTimeout(() => t.remove(), 320); }, 2800);
}
function restart(el, c) { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
const qs = o => Object.entries(o).filter(([, v]) => v !== undefined && v !== "" && v !== null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&");

/* ---------- shared layers ---------- */
document.body.insertAdjacentHTML("beforeend", `<div class="overlay" id="overlay"></div><div class="modal" id="modal" role="dialog" aria-modal="true"></div><div class="modal narrow" id="confirm" role="alertdialog" aria-modal="true"></div><div id="toasts" aria-live="polite"></div><canvas id="fx" hidden></canvas>`);
let confirmResolve = null;
function showLayer(el, door) {
  $("#overlay").classList.add("show");
  if (door && !reduce) { el.querySelector(".door")?.remove(); el.insertAdjacentHTML("afterbegin", `<div class="door" aria-hidden="true"><i></i></div>`); setTimeout(() => el.querySelector(".door")?.remove(), 1000); }
  el.classList.add("show");
}
function closeLayers() {
  stopViewer(); $$(".modal.show,.sheet.show").forEach(e => e.classList.remove("show")); $("#overlay").classList.remove("show");
  if (confirmResolve) { confirmResolve(false); confirmResolve = null; }
}
$("#overlay").addEventListener("click", closeLayers);
addEventListener("keydown", e => { if (e.key === "Escape") closeLayers(); });
function ask(title, text, ok = "Удалить") {
  const c = $("#confirm");
  c.innerHTML = `<div class="confirm"><div class="confirm-led">ПОДТВЕРДИТЕ</div><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="row"><button class="btn ghost" data-no>Отмена</button><button class="btn red" data-yes>${esc(ok)}</button></div></div>`;
  $("#overlay").classList.add("show"); c.classList.add("show");
  return new Promise(res => {
    confirmResolve = res;
    const done = v => { c.classList.remove("show"); if (!$(".modal.show,.sheet.show")) $("#overlay").classList.remove("show"); confirmResolve = null; res(v); };
    c.querySelector("[data-no]").onclick = () => done(false); c.querySelector("[data-yes]").onclick = () => done(true); c.querySelector("[data-yes]").focus();
  });
}
/* coin shower */
function coins() {
  if (reduce) return; const cv = $("#fx"); cv.hidden = false; const x = cv.getContext("2d"), W = cv.width = innerWidth, H = cv.height = innerHeight;
  const ps = Array.from({length: 90}, () => ({x: Math.random() * W, y: -Math.random() * H * .6 - 20, vy: Math.random() * 3 + 2, r: Math.random() * 8 + 8, t: Math.random() * 6, vt: Math.random() * .2 + .05}));
  const t0 = performance.now();
  (function f(t) { x.clearRect(0, 0, W, H); ps.forEach(p => { p.vy += .15; p.y += p.vy; p.t += p.vt; const w = Math.abs(Math.cos(p.t)) * p.r;
      x.beginPath(); x.ellipse(p.x, p.y, Math.max(1, w), p.r, 0, 0, 7); x.fillStyle = "#f5b301"; x.fill(); x.lineWidth = 2; x.strokeStyle = "#a86f00"; x.stroke(); });
    if (t - t0 < 2800) requestAnimationFrame(f); else { x.clearRect(0, 0, W, H); cv.hidden = true; } })(t0);
}

/* ---------- photo-angle viewer (real photos of one product from different sides) ---------- */
const viewer = {timer: 0};
function stopViewer() { clearInterval(viewer.timer); viewer.timer = 0; viewer.pick = viewer.toggle = null; }
function angleViewer(p) {
  const ims = (p.images && p.images.length ? p.images : [p.thumbnail]).filter(Boolean), n = ims.length;
  return `<div class="angles"><div class="ang-stage${n < 2 ? " single" : ""}" id="angStage">${ims.map((u, i) => `<img src="${esc(imgSrc(u))}" alt="${esc(p.title)}, фото ${i + 1}" class="${i === 0 ? "on" : ""}" draggable="false">`).join("")}
    <span class="ang-badge">${n > 1 ? `↻ ${n} ракурса · листайте` : "фото"}</span><i class="ang-prog" id="angProg"></i></div>
    ${n > 1 ? `<div class="ang-tabs">${ims.map((u, i) => `<button data-ang="${i}" class="${i === 0 ? "on" : ""}" aria-label="Ракурс ${i + 1}"><img src="${esc(imgSrc(u))}" alt=""></button>`).join("")}<button class="ang-play" data-angplay aria-label="Пауза или воспроизведение">❚❚</button></div>` : ""}</div>`;
}
function initViewer(root) {
  stopViewer(); const st = root.querySelector("#angStage"); if (!st) return;
  const imgs = [...st.querySelectorAll("img")]; if (imgs.length < 2) return;
  let cur = 0, playing = !reduce; const prog = root.querySelector("#angProg");
  const go = (j, dir) => { j = (j + imgs.length) % imgs.length; if (j === cur) return; dir = dir || (j > cur ? 1 : -1);
    imgs.forEach(im => im.classList.remove("in-n", "out-n", "in-p", "out-p")); imgs[cur].classList.remove("on"); imgs[cur].classList.add(dir > 0 ? "out-n" : "out-p");
    imgs[j].classList.add("on", dir > 0 ? "in-n" : "in-p"); cur = j; root.querySelectorAll("[data-ang]").forEach(x => x.classList.toggle("on", +x.dataset.ang === cur)); };
  const play = () => { clearInterval(viewer.timer); if (!playing) return; restart(prog, "run"); viewer.timer = setInterval(() => { go(cur + 1, 1); restart(prog, "run"); }, 2600); };
  viewer.pick = j => { go(j); play(); };
  viewer.toggle = () => { playing = !playing; const b = root.querySelector("[data-angplay]"); if (b) b.textContent = playing ? "❚❚" : "▶"; if (playing) play(); else { clearInterval(viewer.timer); prog.classList.remove("run"); } };
  let x0 = null;
  st.onpointerdown = e => { x0 = e.clientX; };
  st.onpointerup = e => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 30) { go(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); play(); } };
  play();
}

/* ---------- data layer ---------- */
const DJ = "https://dummyjson.com";
const ROOT = window.TG_ROOT || ""; /* "../" when the page lives in a subfolder (admin/) */
const S = {mode: "loading", db: null, user: null, uid: null, canEdit: false, products: [], carts: [], cats: [], imgmap: {}, orders: [], myOrders: [], ready: false};
const imgSrc = u => {
  const s = String(u || "");
  if (S.imgmap[s]) return S.mode === "live" ? s : ROOT + S.imgmap[s];
  if (s.startsWith("img/")) return ROOT + s;
  if (s.startsWith("/_blob/")) return s;
  if (s.startsWith("https://") && S.mode === "live") return s;
  return "data:image/svg+xml;utf8," + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#eee"/></svg>');
};
/* dummyjson-compatible query over an array */
function query(arr, qp, key = "products") {
  let a = [...arr]; const sb = qp.get("sortBy");
  if (sb) { const dir = qp.get("order") === "desc" ? -1 : 1; a.sort((x, y) => (typeof x[sb] === "string" ? String(x[sb]).localeCompare(String(y[sb])) : (x[sb] ?? 0) - (y[sb] ?? 0)) * dir); }
  const total = a.length, limit = qp.has("limit") ? Math.max(0, +qp.get("limit") || 0) : 30, skip = Math.max(0, +qp.get("skip") || 0);
  let items = limit === 0 ? a.slice(skip) : a.slice(skip, skip + limit);
  const sel = qp.get("select"); if (sel) { const f = sel.split(",").map(s => s.trim()); items = items.map(x => Object.fromEntries([["id", x.id], ...f.filter(k => k in x).map(k => [k, x[k]])])); }
  return {[key]: items, total, skip, limit: items.length};
}
const matchQ = (p, q) => [p.title, p.description, p.brand, p.category, catName(p.category), ...(p.tags || [])].join(" ").toLowerCase().includes(String(q).toLowerCase());
const nf = m => [404, {message: m}];
function cartFrom(userId, items) {
  const products = items.map(({id, quantity}) => { const p = S.products.find(x => x.id === +id); if (!p) return null; const total = Math.round(p.price * quantity * 100) / 100;
    return {id: p.id, title: p.title, price: p.price, quantity, total, discountPercentage: p.discountPercentage, discountedTotal: Math.round(total * (1 - p.discountPercentage / 100) * 100) / 100, thumbnail: p.thumbnail}; }).filter(Boolean);
  return {id: Math.max(0, ...S.carts.map(c => c.id)) + 1, products, total: Math.round(products.reduce((a, b) => a + b.total, 0) * 100) / 100, discountedTotal: Math.round(products.reduce((a, b) => a + b.discountedTotal, 0) * 100) / 100,
    userId, totalProducts: products.length, totalQuantity: products.reduce((a, b) => a + b.quantity, 0)};
}
const clean = (b, id, prev = {}) => {
  const p = {...prev, ...b, id}; ["price", "discountPercentage", "rating", "stock", "weight", "minimumOrderQuantity"].forEach(k => { if (k in p) p[k] = Number(p[k]) || 0; });
  p.availabilityStatus = p.stock <= 0 ? "Out of Stock" : p.stock < 6 ? "Low Stock" : "In Stock"; p.meta = {...(prev.meta || {}), ...(p.meta || {}), updatedAt: new Date().toISOString()};
  if (!p.meta.createdAt) p.meta.createdAt = p.meta.updatedAt; if (!p.thumbnail && p.images?.length) p.thumbnail = p.images[0]; return p;
};
/* answers dummyjson routes from S.products / S.carts (artifact + local modes) */
async function localRoute(method, path, body) {
  const u = new URL(path, "https://x.local"), seg = u.pathname.split("/").filter(Boolean).map(decodeURIComponent), qp = u.searchParams, P = S.products;
  if (seg[0] === "products") {
    if (method === "GET") {
      if (!seg[1]) return [200, query(P, qp)];
      if (seg[1] === "search") return [200, query(P.filter(p => matchQ(p, qp.get("q") || "")), qp)];
      if (seg[1] === "categories") { const used = new Set(P.map(p => p.category)); return [200, S.cats.filter(c => used.has(c.slug))]; }
      if (seg[1] === "category-list") return [200, [...new Set(P.map(p => p.category))]];
      if (seg[1] === "category") return [200, query(P.filter(p => p.category === seg[2]), qp)];
      const p = P.find(x => x.id === +seg[1]); return p ? [200, p] : nf(`Product with id '${seg[1]}' not found`);
    }
    if (!S.canEdit) return [403, {message: "Нет прав на изменение каталога"}];
    if (method === "POST" && seg[1] === "add") { const p = clean(body, Math.max(0, ...P.map(x => x.id)) + 1); await saveProduct(p); return [201, p]; }
    const id = +seg[1], prev = P.find(x => x.id === id); if (!prev) return nf(`Product with id '${seg[1]}' not found`);
    if (method === "PUT" || method === "PATCH") { const p = clean(body, id, prev); await saveProduct(p); return [200, p]; }
    if (method === "DELETE") { await dropProduct(id); return [200, {...prev, isDeleted: true, deletedOn: new Date().toISOString()}]; }
  }
  if (seg[0] === "carts") {
    if (method === "POST" && seg[1] === "add") return [201, cartFrom(body.userId, body.products || [])];
    if (!seg[1]) return [200, query(S.carts, qp, "carts")];
    if (seg[1] === "user") return [200, query(S.carts.filter(c => String(c.userId) === seg[2]), qp, "carts")];
    const c = S.carts.find(x => x.id === +seg[1]); return c ? [200, c] : nf(`Cart with id '${seg[1]}' not found`);
  }
  return nf(`Route not found: ${u.pathname}`);
}
async function saveProduct(p) {
  if (S.mode === "artifact") await S.db.doc("products/" + p.id).set(p);
  else { const i = S.products.findIndex(x => x.id === p.id); if (i >= 0) S.products[i] = p; else S.products.push(p); saveOverlay("upd", p); emitChange(); }
}
async function dropProduct(id) {
  if (S.mode === "artifact") await S.db.doc("products/" + id).delete();
  else { S.products = S.products.filter(x => x.id !== id); saveOverlay("del", id); emitChange(); }
}
/* live/local edits are kept in this browser (dummyjson only simulates writes) */
function overlay() { return ls.get("ovl", {upd: {}, del: []}); }
function saveOverlay(kind, v) { const o = overlay(); if (kind === "upd") { o.upd[v.id] = v; o.del = o.del.filter(x => x !== v.id); } else { delete o.upd[v]; if (!o.del.includes(v)) o.del.push(v); } ls.set("ovl", o); }
function applyOverlay(arr) { const o = overlay(); const m = new Map(arr.map(p => [p.id, p])); Object.values(o.upd).forEach(p => m.set(p.id, p)); o.del.forEach(id => m.delete(id)); return [...m.values()].sort((a, b) => a.id - b.id); }

const listeners = new Set();
function emitChange() { listeners.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }
const API = {
  log: [], onLog: null,
  onChange(f) { listeners.add(f); },
  base() { return S.mode === "live" ? DJ : (S.mode === "artifact" ? "база Claude" : "локальная копия"); },
  async req(method, path, body) {
    const t0 = performance.now(); let status, data;
    try {
      if (S.mode === "live" && method === "GET" && !path.startsWith("/products") && !path.startsWith("/carts")) [status, data] = await localRoute(method, path, body);
      else if (S.mode === "live") {
        /* reads go to dummyjson; the local mirror applies this browser's edits on top so the admin sees them */
        if (method === "GET") {
          const r = await fetch(DJ + path); status = r.status; data = await r.json();
          const o = overlay();
          if (status === 200 && (Object.keys(o.upd).length || o.del.length)) [status, data] = await localRoute(method, path, body);
        } else {
          const id = +String(path).split("/")[2];
          if (method === "POST" || id <= 194) { const r = await fetch(DJ + path, {method, headers: {"Content-Type": "application/json"}, body: body ? JSON.stringify(body) : undefined}); status = r.status; await r.json().catch(() => ({})); }
          [status, data] = await localRoute(method, path, body);
        }
      } else [status, data] = await localRoute(method, path, body);
    } catch (e) { status = 0; data = {message: "Нет соединения: " + (e.message || e)}; }
    const entry = {method, path, status, ms: Math.round((performance.now() - t0) * 10) / 10, base: API.base(), at: new Date().toLocaleTimeString("ru-RU")};
    API.log.unshift(entry); API.log.length = Math.min(API.log.length, 60); API.onLog?.(entry);
    return {status, data, ms: entry.ms, method, path};
  },
  products: (o = {}) => API.req("GET", "/products?" + qs(o)),
  product: id => API.req("GET", `/products/${id}`),
  search: (q, o = {}) => API.req("GET", "/products/search?" + qs({q, ...o})),
  categories: () => API.req("GET", "/products/categories"),
  byCategory: (slug, o = {}) => API.req("GET", `/products/category/${encodeURIComponent(slug)}?` + qs(o)),
  carts: (o = {}) => API.req("GET", "/carts?" + qs(o)),
  cart: id => API.req("GET", `/carts/${id}`),
  add: p => API.req("POST", "/products/add", p),
  update: (id, p) => API.req("PUT", `/products/${id}`, p),
  remove: id => API.req("DELETE", `/products/${id}`),
  addCart: (userId, products) => API.req("POST", "/carts/add", {userId, products})
};
async function loadLocal() {
  const get = u => fetch(u).then(r => { if (!r.ok) throw new Error(u); return r.json(); });
  const [p, c, k, m] = await Promise.all([get(ROOT + "data/products.json"), get(ROOT + "data/carts.json"), get(ROOT + "data/categories.json"), get(ROOT + "data/imgmap.json")]);
  S.carts = c; S.cats = k; S.imgmap = m; return p;
}
async function saveOrder(order) {
  S.myOrders = [...S.myOrders, order].slice(-30);
  if (S.mode === "artifact" && S.uid) await S.db.doc("orders/" + S.uid).set({uid: S.uid, orders: S.myOrders, updatedAt: new Date().toISOString()});
  else ls.set("orders", S.myOrders);
}
let ordersSub = null;
function subscribeOrders(onData) {
  if (S.mode !== "artifact") { S.orders = [{_id: "local", orders: ls.get("orders", [])}]; onData?.(); return; }
  if (ordersSub) return; ordersSub = S.db.collection("orders").onSnapshot(s => { S.orders = s.docs.map(d => ({...d.data(), _id: d.id})); onData?.(); }, () => {});
}
async function boot(onReady) {
  const local = await loadLocal();
  const C = window.claude, forceLocal = new URLSearchParams(location.search).has("local");
  if (C) {
    const [db, user] = await Promise.all([C.use("db"), C.use("user")]);
    if (db) {
      S.mode = "artifact"; S.db = db; S.user = user;
      if (user) { S.uid = await user.id(); S.canEdit = await user.canEdit(); }
      let first = true;
      db.collection("products").onSnapshot(snap => {
        const arr = snap.docs.map(d => d.data()).sort((a, b) => a.id - b.id);
        if (!arr.length && !snap.metadata.fromCache) { S.products = local; } else if (arr.length) S.products = arr;
        if (!snap.metadata.fromCache || arr.length) { S.ready = true; if (first) { first = false; onReady(); } else emitChange(); }
      }, () => { S.products = local; S.mode = "local"; S.ready = true; if (first) { first = false; onReady(); } });
      if (S.uid) db.doc("orders/" + S.uid).onSnapshot(s => { S.myOrders = s.exists ? (s.data().orders || []) : []; }, () => {});
      setTimeout(() => { if (first) { first = false; S.products = local; S.ready = true; onReady(); } }, 10000);
      return;
    }
  }
  S.products = applyOverlay(local); S.canEdit = true; S.myOrders = ls.get("orders", []);
  if (!forceLocal && /^https?:$/.test(location.protocol) && !C) {
    try { const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000); const r = await fetch(DJ + "/products?limit=1&select=id", {signal: ctl.signal}); clearTimeout(t); S.mode = r.ok ? "live" : "local"; }
    catch { S.mode = "local"; }
  } else S.mode = "local";
  S.ready = true; onReady();
}
