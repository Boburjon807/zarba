/* ZARBA core: shared by the storefront (index.html) and the admin panel (admin.html).
 * Helpers, state, data layer (Claude artifact db / own Node server / read-only demo), modals, photo-angle viewer. */
"use strict";
const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const money = n => "$" + (Number(n) || 0).toLocaleString("en-US", {minimumFractionDigits: 2, maximumFractionDigits: 2});
const final = p => Math.round(p.price * (1 - (p.discountPercentage || 0) / 100) * 100) / 100;
const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
const fine = matchMedia("(hover:hover) and (pointer:fine)").matches;
const ls = {get(k, d) { try { const v = localStorage.getItem("zarba:" + k); return v ? JSON.parse(v) : d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("zarba:" + k, JSON.stringify(v)); } catch {} }};
const CATS = {clothing:["Одежда","m/mh01-gray_main"], bags:["Сумки и рюкзаки","m/mb02-blue-0"], watches:["Часы","m/mg01-bk-0"], football:["Футбол","football-0"], basketball:["Баскетбол","basketball-0"], volleyball:["Волейбол","volleyball-0"], tennis:["Теннис","racket-1"], running:["Бег","sneaker-0"], fitness:["Фитнес","kettlebell-1"],
  boxing:["Единоборства","glove-0"], cycling:["Велоспорт","bike-1"], swimming:["Плавание","goggles-1"], yoga:["Йога","mat-2"], outdoor:["Туризм","backpack-2"], winter:["Зимний спорт","snowboard-1"]};
const catName = s => CATS[s]?.[0] || s;
const STATUS = {new: "Новый", shipped: "В пути", delivered: "Доставлен", cancelled: "Отменён"};
const imgSrc = u => { const s = String(u || ""); return (s.startsWith("img/") || s.startsWith("/_blob/") || s.startsWith("/uploads/") || s.startsWith("https://")) ? s : "img/cone-0.webp"; };
const TYPES = ["football","basketball","volleyball","tennisball","racket","sneaker","jersey","shorts","cap","glove","dumbbell","kettlebell","plate","jumprope","tub","mat","bottle","helmet","goggles","backpack","bike","stopwatch","cone","punchbag","snowboard","beanie"];
const NV = {football:3, basketball:3, volleyball:3, tennisball:3};
const GALLERY = TYPES.flatMap(t => Array.from({length: NV[t] || 4}, (_, v) => `img/${t}-${v}.webp`));

/* logo */
const LOGO = `<svg viewBox="0 0 48 48" aria-hidden="true"><g class="speed" stroke="var(--track)" stroke-width="3" stroke-linecap="round"><line x1="2" y1="16" x2="10" y2="16"/><line x1="0" y1="24" x2="8" y2="24"/><line x1="3" y1="32" x2="9" y2="32"/></g>
<path d="M14 8 H44 L26 34 H40 L36 42 H6 L24 16 H10 Z" fill="var(--track)"/><path class="bolt" d="M30 14 L24 25 H29 L25 35 L35 21 H30 L33 14 Z" fill="var(--volt)" stroke="#0a0c0f" stroke-width="1.5" stroke-linejoin="round"/></svg>`;
function paintLogos(root = document) { $$("[data-logo]", root).forEach(el => el.innerHTML = LOGO + `<span><span class="word">ZARBA</span>${el.dataset.sub ? `<small>${esc(el.dataset.sub)}</small>` : ""}</span>`); }
paintLogos();

/* state */
const S = {products: new Map(), carts: [], orders: [], myOrders: [], db: null, user: null, uid: null, canEdit: false, mode: "loading", loaded: false, boarded: false,
  q: "", cat: "all", sort: "pop", onlyDisc: false, inStock: false, page: 1, per: 24, animate: true, showFavs: false,
  cart: ls.get("cart", {}), favs: new Set(ls.get("favs", [])), drawerTab: "cart",
  view: "dash", aq: "", acat: "all", astatus: "all", asort: ["id", 1], apage: 1, sel: new Set()};
const all = () => [...S.products.values()].sort((a, b) => a.id - b.id);
// storefront shows only products that have real photos; the rest stay in the admin until photos are uploaded
const shop = () => all().filter(p => Array.isArray(p.photos) && p.photos.length);

/* helpers */
const rate = r => "★ " + (Number(r) || 0).toFixed(1);
const stockInfo = p => { const s = +p.stock || 0; return s <= 0 ? ["out", "Нет в наличии"] : s < 6 ? ["low", `Осталось ${s}`] : ["ok", `${s} в наличии`]; };
function toast(m, err) { const t = document.createElement("div"); t.className = "toast" + (err ? " err" : ""); t.textContent = m; $("#toasts").append(t); setTimeout(() => { t.classList.add("bye"); setTimeout(() => t.remove(), 320); }, 2600); }
function restart(el, c) { if (!el) return; el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
const th = p => `<div class="th"><img src="${esc(imgSrc(p.thumbnail))}" alt="" loading="lazy"></div>`;

/* shared layers: overlay, modal, confirm, cart drawer slot, toasts, confetti */
if (!$("#overlay")) document.body.insertAdjacentHTML("beforeend", `<div class="overlay" id="overlay"></div><div class="modal" id="modal" role="dialog" aria-modal="true"></div><div class="modal narrow" id="confirm" role="alertdialog" aria-modal="true"></div><aside class="drawer" id="drawer" aria-label="Спортивная сумка"></aside><div id="toasts" aria-live="polite"></div><canvas id="confetti" hidden></canvas>`);
let qT;
/* layers */
let confirmResolve = null;
function showLayer(el) { $("#overlay").classList.add("show"); el.classList.add("show"); }
function closeLayers() { stopViewer(); $$(".modal.show,.drawer.show").forEach(e => e.classList.remove("show")); $("#overlay").classList.remove("show"); if (confirmResolve) { confirmResolve(false); confirmResolve = null; } }
$("#overlay").addEventListener("click", closeLayers);
addEventListener("keydown", e => { if (e.key === "Escape") closeLayers(); });
function ask(title, text, ok = "Удалить", icon = "🗑️") {
  const c = $("#confirm");
  c.innerHTML = `<div class="confirm"><div class="big">${icon}</div><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="btns"><button class="btn ghost" data-no>Отмена</button><button class="btn danger" data-yes>${esc(ok)}</button></div></div>`;
  $("#overlay").classList.add("show"); c.classList.add("show");
  return new Promise(res => { confirmResolve = res;
    const done = v => { c.classList.remove("show"); if (!$(".modal.show,.drawer.show")) $("#overlay").classList.remove("show"); confirmResolve = null; res(v); };
    c.querySelector("[data-no]").onclick = () => done(false); c.querySelector("[data-yes]").onclick = () => done(true); c.querySelector("[data-yes]").focus(); });
}

/* celebrations */
function confetti() {
  if (reduce) return; const cv = $("#confetti"); cv.hidden = false; const ctx = cv.getContext("2d"); const W = cv.width = innerWidth, H = cv.height = innerHeight;
  const cols = ["#ff4d1a", "#e6ff3a", "#1ed07a", "#3d7bff", "#ffffff"];
  const ps = Array.from({length: 180}, () => ({x: W / 2 + (Math.random() - .5) * 200, y: H / 2, vx: (Math.random() - .5) * 22, vy: -Math.random() * 20 - 4, r: Math.random() * 6, vr: (Math.random() - .5) * .4, s: Math.random() * 8 + 5, c: cols[Math.random() * 5 | 0]}));
  const t0 = performance.now();
  (function f(t) { ctx.clearRect(0, 0, W, H); ps.forEach(p => { p.vy += .5; p.x += p.vx; p.y += p.vy; p.vx *= .985; p.r += p.vr; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = p.c; ctx.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); ctx.restore(); });
    if (t - t0 < 3000) requestAnimationFrame(f); else { ctx.clearRect(0, 0, W, H); cv.hidden = true; } })(t0);
}
function finishLine(time) {
  if (reduce) return; const f = document.createElement("div"); f.className = "finish";
  f.innerHTML = `<div class="tape l"></div><div class="tape r"></div><div class="word">ФИНИШ!<small>Ваше время оформления: ${esc(time)}</small></div>`;
  document.body.append(f); setTimeout(() => f.remove(), 2300);
}

const matchQ = (p, q) => [p.title, p.description, p.brand, p.category, catName(p.category), p.color, ...(p.tags || [])].join(" ").toLowerCase().includes(q);
/* angle viewer */
const ANGLES = ["Спереди", "Сбоку", "Сзади", "Деталь", "Ракурс 5", "Ракурс 6", "Ракурс 7", "Ракурс 8"];
const viewer = {timer: 0};
const IC_PAUSE = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="1" width="3.5" height="12" fill="currentColor"/><rect x="8.5" y="1" width="3.5" height="12" fill="currentColor"/></svg>`, IC_PLAY = `<svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3 1l10 6-10 6z" fill="currentColor"/></svg>`;
function stopViewer() { clearInterval(viewer.timer); viewer.timer = 0; viewer.pick = viewer.toggle = null; }
function angleViewer(p) {
  const ph = p.photos, n = ph.length;
  return `<div class="angles"><div class="ang-stage${n < 2 ? " single" : ""}" id="angStage">${ph.map((u, i) => `<img src="${esc(imgSrc(u))}" alt="${esc(p.title)}: ${esc((p.photoLabels || [])[i] || ANGLES[i] || "")}" class="${i === 0 ? "on" : ""}" draggable="false">`).join("")}
    <span class="ang-badge">${n > 1 ? `↻ ${n} фото · листайте` : "Фото"}</span><i class="ang-prog" id="angProg"></i></div>
    ${n > 1 ? `<div class="ang-tabs">${ph.map((u, i) => `<button data-ang="${i}" class="${i === 0 ? "on" : ""}"><img src="${esc(imgSrc(u))}" alt="">${esc((p.photoLabels || [])[i] || ANGLES[i] || "Ракурс " + (i + 1))}</button>`).join("")}<button class="play" data-angplay aria-label="Пауза или воспроизведение">${reduce ? IC_PLAY : IC_PAUSE}</button></div>` : ""}</div>`;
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
  viewer.toggle = () => { playing = !playing; const b = root.querySelector("[data-angplay]"); if (b) b.innerHTML = playing ? IC_PAUSE : IC_PLAY; if (playing) play(); else { clearInterval(viewer.timer); prog.classList.remove("run"); } };
  let x0 = null;
  st.onpointerdown = e => { x0 = e.clientX; st.setPointerCapture?.(e.pointerId); };
  st.onpointerup = e => { if (x0 === null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 30) { go(cur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1); play(); } };
  play();
}

/* ================= DATA ================= */
let ordersSub = null;
function subscribeOrders() { if (ordersSub || !S.db) return; ordersSub = S.db.collection("orders").onSnapshot(s => { S.orders = s.docs.map(d => ({...d.data(), _id: d.id})); rerender(); }, () => {}); }
/* REST adapter: same interface as the artifact db, backed by server.js (/api) */
async function serverDb() {
  try { const r = await fetch("api/health"); if (!r.ok) return null; await r.json(); } catch { return null; }
  let token = ls.get("token", ""), uid = ls.get("uid", null);
  if (!uid) { uid = "u" + Math.random().toString(36).slice(2, 12); ls.set("uid", uid); }
  const hdr = () => ({"Content-Type": "application/json", ...(token ? {"X-Admin-Token": token} : {})});
  const req = async (method, url, body) => { const r = await fetch(url, {method, headers: hdr(), body: body ? JSON.stringify(body) : undefined});
    if (r.status === 401) throw {code: "invalid_argument"}; if (r.status === 404) return null; if (!r.ok) throw {code: "unavailable"}; return r.json(); };
  const subs = new Set(), refresh = () => subs.forEach(f => f());
  const poll = fn => { subs.add(fn); fn(); const t = setInterval(fn, 6000); return () => { clearInterval(t); subs.delete(fn); }; };
  const COL = {products: async () => (await req("GET", "api/products?limit=0"))?.products || [], carts: async () => (await req("GET", "api/carts?limit=0"))?.carts || [], orders: async () => (await req("GET", "api/orders")) || []};
  return {
    uid,
    collection(name) { return {onSnapshot(next) { return poll(async () => { try { const arr = await COL[name](); next({docs: arr.map(x => ({id: String(x.id ?? x._id), exists: true, data: () => x})), metadata: {fromCache: false}}); } catch {} }); }}; },
    doc(path) { const [col, id] = path.split("/"), base = col === "products" ? "api/products/" : "api/orders/"; return {
      async set(data) { await req("PUT", base + id, data); refresh(); },
      async update(data) { await req("PATCH", base + id, data); refresh(); },
      async delete() { await req("DELETE", base + id); refresh(); },
      onSnapshot(next) { return poll(async () => { try { const d = await req("GET", base + id); next({exists: !!d, data: () => d}); } catch {} }); } }; },
    async checkAdmin() { if (!token) return false; try { return (await fetch("api/auth", {headers: {"X-Admin-Token": token}})).ok; } catch { return false; } },
    async login(t) { try { const r = await fetch("api/auth", {headers: {"X-Admin-Token": t}}); if (r.ok) { token = t; ls.set("token", t); return true; } } catch {} return false; },
    async upload(file) { const data = await new Promise((ok, bad) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = bad; fr.readAsDataURL(file); }); return req("POST", "api/upload", {data}); }
  };
}
function rerender() { (window.ZR_RENDER || (() => {}))(); }
function net(m) { const n = $("#net"); if (!n) return; n.hidden = !m; n.innerHTML = m || ""; }
async function fallback(reason) {
  S.mode = "demo";
  try { const d = await (await fetch("catalog.json")).json(); S.products = new Map(d.products.map(p => [p.id, p])); S.carts = d.carts; S.loaded = true; net(`<b>Демо-режим.</b> ${esc(reason)} Показан стартовый каталог, заказы и правки не сохраняются.`); }
  catch { net("<b>Каталог недоступен.</b> Проверьте соединение и обновите страницу."); }
  rerender();
}
async function boot() {
  window.ZR_START?.();
  const C = window.claude; let [db, user] = C ? await Promise.all([C.use("db"), C.use("user")]) : [null, null];
  if (!db && !C) { const srv = await serverDb(); if (srv) { db = srv; S.mode = "server"; S.uid = srv.uid; S.canEdit = await srv.checkAdmin(); } }
  S.db = db; S.user = user; if (user) { S.uid = await user.id(); S.canEdit = await user.canEdit(); }
  if (!db) { fallback(C ? "База данных доступна после входа в claude.ai." : "Сервер не запущен: это статическая копия сайта (например, GitHub Pages)."); return; }
  if (S.mode !== "server") S.mode = "live";
  const timer = setTimeout(() => { if (!S.loaded) net("<b>База пока не отвечает.</b> Товары появятся, как только соединение восстановится."); }, 10000);
  db.collection("products").onSnapshot(snap => { S.products = new Map(snap.docs.map(d => { const x = d.data(); return [Number(x.id ?? d.id), x]; })); if (!snap.metadata.fromCache) { S.loaded = true; clearTimeout(timer); net(""); } rerender(); },
    err => { clearTimeout(timer); if (!S.products.size) fallback("База недоступна (" + err.code + ")."); else net("<b>Связь с базой прервана.</b> Показаны последние данные."); });
  db.collection("carts").onSnapshot(s => { S.carts = s.docs.map(d => d.data()); rerender(); }, () => {});
  if (S.canEdit) subscribeOrders();
  if (S.uid) db.doc("orders/" + S.uid).onSnapshot(s => { S.myOrders = s.exists ? (s.data().orders || []) : []; window.ZR_ORDERS?.(); }, () => {});
}
