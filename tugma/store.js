/* TUGMA store: the customer side. Every list on this page is an API call (see core.js). */
"use strict";
const ST = {page: 0, per: 12, q: "", cat: "", sort: "", total: 0, items: [], code: "", cart: ls.get("cart", {}), cpage: 0, tab: "cart"};
const codeOf = i => String.fromCharCode(65 + Math.floor(i / 4)) + (i % 4 + 1);
const pages = () => Math.max(1, Math.ceil(ST.total / ST.per));

/* ---------- LED helpers ---------- */
function ledSay(text, ms = 2200) { const s = $("#ledSub"); s.textContent = text; clearTimeout(ledSay.t); ledSay.t = setTimeout(updateSub, ms); }
function updateSub() { $("#ledSub").textContent = ST.total ? `ПОЛКА ${ST.page + 1}/${pages()} · ${ST.total} ТОВ.` : "НЕТ ТОВАРОВ"; $("#pageLbl").textContent = `${ST.page + 1}/${pages()}`; }
function countTo(el, to) {
  const w = String(to).length; if (reduce) { el.textContent = String(to).padStart(w, "0"); return; }
  const t0 = performance.now(); (function f(t) { const k = Math.min(1, (t - t0) / 1300); el.textContent = String(Math.round(to * k)).padStart(w, "0"); if (k < 1) requestAnimationFrame(f); })(t0);
}

/* ---------- shelves (GET /products, /products/search, /products/category/:slug) ---------- */
async function loadShelf(dir = 0) {
  const o = {limit: ST.per, skip: ST.page * ST.per}; if (ST.sort) { const [b, ord] = ST.sort.split(":"); o.sortBy = b; o.order = ord; }
  if (!ST.items.length) $("#shelves").innerHTML = Array.from({length: 8}, () => `<div class="skel"></div>`).join("");
  const r = ST.q ? await API.search(ST.q, o) : ST.cat ? await API.byCategory(ST.cat, o) : await API.products(o);
  if (r.status !== 200) { ledSay("ОШИБКА СВЯЗИ"); return; }
  ST.total = r.data.total; ST.items = r.data.products; paintShelf(dir); updateSub();
}
function slotHtml(p, i) {
  const ims = (p.images || []).filter(Boolean), out = p.stock <= 0;
  return `<div class="slot restock" data-id="${p.id}" data-code="${codeOf(i)}" style="--i:${i}">
    <button class="open" aria-label="${codeOf(i)}: ${esc(p.title)}, ${money(finalPrice(p))}. Подробнее"></button>
    <span class="box"><img class="b1${ims[1] ? " has2" : ""}" src="${esc(imgSrc(ims[0] || p.thumbnail))}" alt="" loading="lazy">${ims[1] ? `<img class="b2" src="${esc(imgSrc(ims[1]))}" alt="" loading="lazy">` : ""}
      ${p.discountPercentage >= 1 ? `<span class="disc">−${Math.round(p.discountPercentage)}%</span>` : ""}${ims.length > 1 ? `<span class="angn" title="Фото с разных сторон">↻${ims.length}</span>` : ""}${out ? `<span class="soldout">ЗАКОНЧИЛСЯ</span>` : ""}</span>
    <span class="coil" aria-hidden="true"></span>
    <span class="tagrow"><b>${codeOf(i)}</b><span>${money(finalPrice(p))}${p.discountPercentage >= 1 ? `<s>${money(p.price)}</s>` : ""}</span></span>
    <span class="nm">${esc(p.title)}</span>
    <button class="add" data-add="${p.id}" ${out ? "disabled" : ""} aria-label="Добавить ${esc(p.title)} в корзину">${out ? "Нет в наличии" : "+ В корзину"}</button></div>`;
}
function paintShelf(dir) {
  const el = $("#shelves");
  const html = ST.items.length ? ST.items.map(slotHtml).join("") : `<div class="empty-shelf">ПУСТО · ПОПРОБУЙТЕ ДРУГОЙ ЗАПРОС</div>`;
  if (dir && !reduce) {
    el.classList.add(dir > 0 ? "go-up" : "go-down");
    setTimeout(() => { el.innerHTML = html.replaceAll(" restock", ""); el.classList.remove("go-up", "go-down"); restart(el, dir > 0 ? "in-up" : "in-down"); }, 280);
  } else el.innerHTML = reduce ? html.replaceAll(" restock", "") : html;
}

/* ---------- categories (GET /products/categories) ---------- */
async function loadCats() {
  const r = await API.categories(); if (r.status !== 200) return;
  const list = r.data, counts = {}; S.products.forEach(p => counts[p.category] = (counts[p.category] || 0) + 1);
  $("#cats").innerHTML = `<button class="lab ${!ST.cat ? "on" : ""}" data-cat="">Все<small>${S.products.length}</small></button>` +
    list.map(c => `<button class="lab ${ST.cat === c.slug ? "on" : ""}" data-cat="${esc(c.slug)}">${esc(catName(c.slug))}${counts[c.slug] ? `<small>${counts[c.slug]}</small>` : ""}</button>`).join("");
  countTo($('[data-count="cats"]'), list.length);
}

/* ---------- dispensing (cart) ---------- */
function saveCart() { ls.set("cart", ST.cart); const n = Object.values(ST.cart).reduce((a, b) => a + b, 0); $("#trayN").textContent = n; paintTray(); }
function paintTray() {
  const ids = Object.keys(ST.cart).slice(-7);
  $("#trayItems").innerHTML = ids.map((id, i) => { const p = S.products.find(x => x.id === +id); return p ? `<img src="${esc(imgSrc(p.thumbnail || p.images?.[0]))}" alt="" style="--r:${(i % 2 ? 1 : -1) * (4 + i * 2)}deg">` : ""; }).join("");
}
function dispense(id, qty = 1, fromEl) {
  const p = S.products.find(x => x.id === +id); if (!p) return;
  if (p.stock <= 0) { ledSay("ТОВАР ЗАКОНЧИЛСЯ"); return; }
  ST.cart[p.id] = Math.min((ST.cart[p.id] || 0) + qty, p.stock);
  const slot = fromEl || $(`.slot[data-id="${p.id}"]`);
  const done = () => { saveCart(); restart($("#tray"), "gulp"); restart($("#trayBtn"), "bump"); };
  ledSay("В КОРЗИНЕ: " + p.title.toUpperCase().slice(0, 22));
  if (!slot || reduce) { done(); return; }
  if (slot.classList.contains("slot")) restart(slot, "spin");
  const img = slot.querySelector("img") || slot, a = img.getBoundingClientRect(), b = $("#tray").getBoundingClientRect();
  const f = document.createElement("img"); f.className = "faller"; f.src = imgSrc(p.thumbnail || p.images?.[0]); f.alt = ""; f.style.width = a.width + "px"; f.style.height = a.height + "px"; document.body.append(f);
  const tx = b.left + 30 + Math.random() * Math.max(10, b.width * .4), ty = b.top + b.height - a.height * .55;
  f.animate([
    {transform: `translate(${a.left}px,${a.top}px) scale(1)`},
    {transform: `translate(${a.left}px,${a.top + 10}px) scale(1.06)`, offset: .25},
    {transform: `translate(${(a.left + tx) / 2}px,${(a.top + ty) / 2}px) scale(.8) rotate(12deg)`, offset: .62},
    {transform: `translate(${tx}px,${ty}px) scale(.45) rotate(-8deg)`, offset: .9},
    {transform: `translate(${tx}px,${ty - 14}px) scale(.45) rotate(4deg)`, offset: .95},
    {transform: `translate(${tx}px,${ty}px) scale(.45) rotate(0)`, opacity: .2}
  ], {duration: 1100, easing: "cubic-bezier(.45,0,.75,.6)"}).onfinish = () => { f.remove(); done(); };
}

/* ---------- product door (GET /products/:id) ---------- */
async function openProduct(id, code) {
  const r = await API.product(id); if (r.status !== 200) { ledSay("ТОВАР НЕ НАЙДЕН"); return; }
  const p = r.data, m = $("#modal"); let qty = 1;
  const st = p.stock <= 0 ? ["out", "Нет в наличии"] : p.stock < 6 ? ["low", `Осталось ${p.stock}`] : ["ok", `В наличии: ${p.stock}`];
  m.innerHTML = `<button class="x" data-close aria-label="Закрыть">✕</button><div class="pd"><div class="pd-vis">${angleViewer(p)}</div>
    <div class="pd-info">${code ? `<span class="pd-code">ЯЧЕЙКА ${esc(code)}</span>` : ""}
      <span class="lbl">${esc(catName(p.category))}${p.brand ? " · " + esc(p.brand) : ""}</span><h2>${esc(p.title)}</h2>
      <div class="row"><span class="stars">${stars(p.rating)}</span><b>${(+p.rating || 0).toFixed(2)}</b><span class="pill ${st[0]}">${st[1]}</span></div>
      <div class="pd-price"><b>${money(finalPrice(p))}</b>${p.discountPercentage >= 1 ? `<s>${money(p.price)}</s><span class="save">−${Math.round(p.discountPercentage)}%</span>` : ""}</div>
      <p style="margin:0">${esc(p.description)}</p>
      <div class="row"><div class="qty"><button data-q="-1" aria-label="Меньше">−</button><span id="pq">1</span><button data-q="1" aria-label="Больше">+</button></div>
        <button class="btn red" data-buy ${p.stock <= 0 ? "disabled" : ""}>В корзину</button></div>
      <dl class="specs"><dt>Артикул</dt><dd class="mono">${esc(p.sku)}</dd><dt>Вес</dt><dd>${esc(p.weight)}</dd>
        <dt>Размеры</dt><dd>${esc(p.dimensions?.width)} × ${esc(p.dimensions?.height)} × ${esc(p.dimensions?.depth)}</dd>
        <dt>Гарантия</dt><dd>${esc(p.warrantyInformation)}</dd><dt>Доставка</dt><dd>${esc(p.shippingInformation)}</dd><dt>Возврат</dt><dd>${esc(p.returnPolicy)}</dd>
        <dt>Мин. заказ</dt><dd>${esc(p.minimumOrderQuantity)} шт.</dd><dt>Штрихкод</dt><dd class="mono">${esc(p.meta?.barcode || "—")}</dd></dl>
      <div class="tags">${(p.tags || []).map(t => `<span>#${esc(t)}</span>`).join("")}</div>
      <b>Отзывы</b>${(p.reviews || []).map(v => `<div class="rev"><header><span>${esc(v.reviewerName)} <span class="stars">${stars(v.rating)}</span></span><time>${new Date(v.date).toLocaleDateString("ru-RU")}</time></header>${esc(v.comment)}</div>`).join("") || `<span class="lbl">Пока нет отзывов</span>`}
    </div></div>`;
  initViewer(m);
  m.onclick = e => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.close !== undefined) closeLayers();
    else if (b.dataset.ang) viewer.pick?.(+b.dataset.ang);
    else if (b.dataset.angplay !== undefined) viewer.toggle?.();
    else if (b.dataset.q) { qty = Math.max(1, Math.min(p.stock || 1, qty + +b.dataset.q)); $("#pq").textContent = qty; }
    else if (b.dataset.buy !== undefined) { const from = m.querySelector(".ang-stage img.on"); const rect = from?.getBoundingClientRect(); closeLayers(); const ghost = rect ? Object.assign(document.createElement("div"), {}) : null;
      if (ghost) { ghost.style.cssText = `position:fixed;left:${rect.left}px;top:${rect.top}px;width:${rect.width}px;height:${rect.height}px`; ghost.innerHTML = `<img src="${esc(from.src)}" alt="" style="width:100%;height:100%;opacity:0">`; document.body.append(ghost); setTimeout(() => ghost.remove(), 50); }
      dispense(p.id, qty, ghost || undefined); } };
  showLayer(m, true);
}

/* ---------- tray sheet: cart + checkout (POST /carts/add) ---------- */
const lines = () => Object.entries(ST.cart).map(([id, q]) => ({p: S.products.find(x => x.id === +id), q})).filter(l => l.p);
function receiptHtml(o) {
  return `<div class="receipt print slip"><h4>TUGMA · ЧЕК ${esc(o.id)}</h4><div class="ln"><span>${new Date(o.date).toLocaleString("ru-RU")}</span><span>#${esc(o.cartId ?? "")}</span></div><hr>
    ${(o.items || []).map(i => `<div class="ln"><span>${esc(i.title)} ×${esc(i.quantity)}</span><span>${money(i.discountedTotal ?? i.total)}</span></div>`).join("")}<hr>
    <div class="ln"><span>Без скидки</span><span>${money(o.total)}</span></div><div class="ln tot"><span>ИТОГО</span><span>${money(o.discountedTotal)}</span></div><hr><div class="ln"><span>${esc(o.name || "")}</span><span>${esc(o.phone || "")}</span></div></div>`;
}
function renderSheet(extra = "") {
  const L = lines(), sub = L.reduce((a, l) => a + l.p.price * l.q, 0), tot = L.reduce((a, l) => a + finalPrice(l.p) * l.q, 0);
  let body, foot = "";
  if (ST.tab === "cart") {
    body = extra || (L.length ? L.map(l => `<div class="line"><img src="${esc(imgSrc(l.p.thumbnail || l.p.images?.[0]))}" alt=""><div style="min-width:0"><b>${esc(l.p.title)}</b><small>${money(finalPrice(l.p))} / шт.</small></div>
      <div class="line-side"><div class="qty"><button data-lq="-1" data-id="${l.p.id}" aria-label="Меньше">−</button><span>${l.q}</span><button data-lq="1" data-id="${l.p.id}" aria-label="Больше">+</button></div><button class="rm" data-rm="${l.p.id}">Убрать</button></div></div>`).join("")
      : `<div class="empty"><b>КОРЗИНА ПУСТА</b><span>Нажмите «+ В корзину» под любым товаром.</span></div>`);
    if (L.length && !extra) foot = `<div class="sum"><span>Товары</span><span>${money(sub)}</span></div><div class="sum"><span>Скидка</span><span>−${money(sub - tot)}</span></div><div class="sum total"><span>Итого</span><span>${money(tot)}</span></div>
      <form class="checkout" id="checkout"><input class="field" id="coName" required placeholder="Имя" autocomplete="name" aria-label="Имя"><input class="field" id="coPhone" required placeholder="+998 90 123 45 67" autocomplete="tel" aria-label="Телефон"><button class="btn red">Оплатить</button></form>`;
  } else body = S.myOrders.length ? [...S.myOrders].reverse().map(receiptHtml).join("") : `<div class="empty"><b>ЧЕКОВ НЕТ</b><span>Здесь появятся ваши покупки.</span></div>`;
  $("#sheet").innerHTML = `<div class="sh-head"><h2>🛒 Корзина</h2><div class="tabs"><button data-tab="cart" class="${ST.tab === "cart" ? "on" : ""}">Товары</button><button data-tab="orders" class="${ST.tab === "orders" ? "on" : ""}">Мои чеки</button></div><button class="x" style="position:static" data-close aria-label="Закрыть">✕</button></div>
    <div class="sh-body">${body}</div>${foot ? `<div class="sh-foot">${foot}</div>` : ""}`;
  const f = $("#checkout"); if (f) f.onsubmit = checkout;
}
function openSheet(tab = "cart") { ST.tab = tab; renderSheet(); showLayer($("#sheet")); }
async function checkout(e) {
  e.preventDefault(); const L = lines(); if (!L.length) return; const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Печать чека…";
  const r = await API.addCart(1, L.map(l => ({id: l.p.id, quantity: l.q})));
  if (r.status !== 200 && r.status !== 201) { btn.disabled = false; btn.textContent = "Оплатить"; toast("Не удалось оформить: " + (r.data?.message || r.status), true); return; }
  const c = r.data, order = {id: "TG" + Date.now().toString(36).toUpperCase(), cartId: c.id, date: new Date().toISOString(), name: $("#coName").value.trim().slice(0, 60), phone: $("#coPhone").value.trim().slice(0, 30),
    items: c.products, total: c.total, discountedTotal: c.discountedTotal};
  try { await saveOrder(order); } catch { toast("Чек напечатан, но не сохранился в истории", true); }
  ST.cart = {}; saveCart(); coins(); renderSheet(receiptHtml(order) + `<p class="lbl" style="text-align:center">Ответ API: POST /carts/add → ${r.status}</p>`);
}

/* ---------- receipts from GET /carts ---------- */
async function loadReceipts() {
  const r = await API.carts({limit: 6, skip: ST.cpage * 6}); if (r.status !== 200) return;
  const {carts, total} = r.data; $("#cPage").textContent = `${ST.cpage + 1}/${Math.max(1, Math.ceil(total / 6))}`;
  countTo($('[data-count="carts"]'), total);
  $("#receiptList").innerHTML = carts.map((c, i) => `<div class="receipt print" style="--i:${i}" data-cart="${c.id}" role="button" tabindex="0" aria-label="Чек ${c.id}"><h4>ЧЕК №${c.id}</h4><div class="ln"><span>Покупатель</span><span>#${c.userId}</span></div><hr>
    ${c.products.slice(0, 4).map(p => `<div class="ln"><span>${esc(p.title)} ×${p.quantity}</span><span>${money(p.discountedTotal)}</span></div>`).join("")}${c.products.length > 4 ? `<div class="ln"><span>и ещё ${c.products.length - 4}…</span><span></span></div>` : ""}<hr>
    <div class="ln"><span>Товаров</span><span>${c.totalQuantity}</span></div><div class="ln tot"><span>ИТОГО</span><span>${money(c.discountedTotal)}</span></div></div>`).join("");
}
async function openCart(id) {
  const r = await API.cart(id); if (r.status !== 200) return; const c = r.data, m = $("#modal");
  m.innerHTML = `<button class="x" data-close aria-label="Закрыть">✕</button><div class="api-out"><h2>Чек №${c.id}</h2><div class="api-meta"><b class="ok">GET /carts/${c.id} → ${r.status}</b><span>${r.ms} ms</span></div>
    ${receiptHtml({id: "#" + c.id, cartId: "user " + c.userId, date: new Date().toISOString(), items: c.products, total: c.total, discountedTotal: c.discountedTotal})}</div>`;
  m.onclick = e => { if (e.target.closest("[data-close]")) closeLayers(); }; showLayer(m);
}

/* ---------- API section ---------- */
const EPS = [["/products", "все товары (по 30)"], ["/products/1", "один товар"], ["/products/search?q=phone", "поиск"], ["/products?limit=10&skip=10", "пагинация"], ["/products/categories", "категории"], ["/carts", "корзины"]];
const hl = json => esc(json).replace(/(&quot;(?:\\.|[^&\\]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (m, s, c, b, n) => s ? (c ? `<span class="k">${s}</span>${c}` : `<span class="s">${s}</span>`) : b ? `<span class="b">${b}</span>` : `<span class="n">${n}</span>`);
function paintEps() { $("#eps").innerHTML = EPS.map(([p, d]) => `<button class="ep" data-ep="${esc(p)}"><code><b>GET</b> ${S.mode === "live" ? "https://dummyjson.com" : ""}${esc(p)}</code><span>${d}</span></button>`).join(""); }
async function runEp(path) {
  const r = await API.req("GET", path), json = JSON.stringify(r.data, null, 2), m = $("#modal");
  m.innerHTML = `<button class="x" data-close aria-label="Закрыть">✕</button><div class="api-out"><h2>GET ${esc(path)}</h2><div class="api-meta"><b class="${r.status === 200 ? "ok" : "bad"}">${r.status}</b><span>${r.ms} ms</span><span>${(new Blob([json]).size / 1024).toFixed(1)} KB</span><span>источник: ${esc(API.base())}</span></div>
    <pre class="json">${hl(json.length > 100000 ? json.slice(0, 100000) + "\n…" : json)}</pre></div>`;
  m.onclick = e => { if (e.target.closest("[data-close]")) closeLayers(); }; showLayer(m);
}

/* ---------- keypad + LED input ---------- */
function pressKey(k) {
  const led = $("#led"), btn = $(`.key[data-k="${k}"]`); if (btn) restart(btn, "press");
  if (k === "del") { led.value = led.value.slice(0, -1); onLed(); return; }
  if (k === "ok") { submitLed(); return; }
  if (/^[ABC]$/.test(k)) led.value = k; else if (/^[1-4]$/.test(k)) led.value = (/^[ABC]$/.test(led.value) ? led.value : "") + k;
  const c = led.value.toUpperCase(), s = $(`.slot[data-code="${c}"]`);
  $$(".slot.hl").forEach(x => x.classList.remove("hl")); if (s) { s.classList.add("hl"); ledSay(`${c}: ${money(finalPrice(ST.items[[...$$(".slot")].indexOf(s)] || {}))} · НАЖМИТЕ ВЫДАТЬ`, 4000); }
}
function submitLed() {
  const v = $("#led").value.trim().toUpperCase(), s = $(`.slot[data-code="${v}"]`);
  if (/^[ABC][1-4]$/.test(v)) { if (s) { dispense(+s.dataset.id, 1, s); $("#led").value = ""; s.classList.remove("hl"); } else ledSay("ЯЧЕЙКА ПУСТА"); return; }
  ST.q = $("#led").value.trim(); ST.page = 0; loadShelf();
}
let qTimer;
function onLed() {
  const v = $("#led").value.trim(); clearTimeout(qTimer); if (/^[ABC][1-4]?$/i.test(v)) return;
  qTimer = setTimeout(() => { if (ST.q === v) return; ST.q = v; ST.page = 0; ST.items = []; loadShelf(); if (v) ledSay("ПОИСК: " + v.toUpperCase()); }, 300);
}

/* ---------- events ---------- */
$("#keypad").addEventListener("click", e => { const b = e.target.closest(".key"); if (b) pressKey(b.dataset.k); });
$("#led").addEventListener("input", onLed);
$("#led").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); submitLed(); } });
$("#sort").addEventListener("change", e => { ST.sort = e.target.value; ST.page = 0; loadShelf(1); });
$("#prev").addEventListener("click", () => { if (ST.page > 0) { ST.page--; loadShelf(-1); } });
$("#next").addEventListener("click", () => { if (ST.page < pages() - 1) { ST.page++; loadShelf(1); } });
$("#cats").addEventListener("click", e => { const b = e.target.closest(".lab"); if (!b) return; ST.cat = b.dataset.cat; ST.q = ""; $("#led").value = ""; $("#q").value = ""; ST.page = 0; $$(".lab").forEach(x => x.classList.toggle("on", x === b)); loadShelf(1); ledSay(ST.cat ? catName(ST.cat).toUpperCase() : "ВСЕ ТОВАРЫ"); });
$("#shelves").addEventListener("click", e => { const s = e.target.closest(".slot"); if (!s) return;
  if (e.target.closest(".add")) { dispense(+s.dataset.id, 1, s); toast("Добавлено в корзину"); } else if (e.target.closest(".open")) openProduct(+s.dataset.id, s.dataset.code); });
$("#q").addEventListener("input", e => { $("#led").value = e.target.value; onLed(); });
$("#q").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); $("#led").value = e.target.value; ST.q = e.target.value.trim(); ST.page = 0; loadShelf(); $("#machine").scrollIntoView({behavior: reduce ? "auto" : "smooth"}); } });
$("#led").addEventListener("input", () => { $("#q").value = $("#led").value; });
$("#tray").addEventListener("click", () => openSheet("cart"));
$("#trayBtn").addEventListener("click", () => openSheet("cart"));
$("#sheet").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.close !== undefined) closeLayers();
  else if (b.dataset.tab) { ST.tab = b.dataset.tab; renderSheet(); }
  else if (b.dataset.lq) { const id = b.dataset.id, p = S.products.find(x => x.id === +id), n = (ST.cart[id] || 0) + +b.dataset.lq; if (n <= 0) delete ST.cart[id]; else ST.cart[id] = Math.min(n, p?.stock || n); saveCart(); renderSheet(); }
  else if (b.dataset.rm) { delete ST.cart[b.dataset.rm]; saveCart(); renderSheet(); } });
$("#cPrev").addEventListener("click", () => { if (ST.cpage > 0) { ST.cpage--; loadReceipts(); } });
$("#cNext").addEventListener("click", () => { ST.cpage++; loadReceipts().then(() => { if (!$("#receiptList").children.length) { ST.cpage--; loadReceipts(); } }); });
$("#receiptList").addEventListener("click", e => { const r = e.target.closest("[data-cart]"); if (r) openCart(+r.dataset.cart); });
$("#receiptList").addEventListener("keydown", e => { const r = e.target.closest("[data-cart]"); if (r && e.key === "Enter") openCart(+r.dataset.cart); });
$("#eps").addEventListener("click", e => { const b = e.target.closest("[data-ep]"); if (b) runEp(b.dataset.ep); });
if (fine) addEventListener("keydown", e => { if (e.target.closest("input,textarea,select") || e.ctrlKey || e.metaKey || $(".modal.show,.sheet.show")) return; const k = e.key.toUpperCase(); if (/^[ABC1-4]$/.test(k)) pressKey(k); else if (k === "ENTER") pressKey("ok"); else if (k === "BACKSPACE") pressKey("del"); });

/* ---------- routing: the service panel is separate code (admin.js / admin.html) ---------- */
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith("admin")) { openAdmin(h); return; }
  $("#store").hidden = false; const a = $("#admin"); if (a) a.hidden = true;
}
function openAdmin(h) {
  if (!window.claude) { location.href = "admin/"; return; }
  $("#store").hidden = true; closeLayers();
  if (window.TG_ADMIN) { window.TG_ADMIN.route(h); return; }
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "admin.css"; document.head.append(l);
  const sc = document.createElement("script"); sc.src = "admin.js"; sc.onload = () => window.TG_ADMIN?.route(location.hash.slice(1)); sc.onerror = () => toast("Не удалось открыть сервисный режим", true); document.body.append(sc);
}
addEventListener("hashchange", route);

/* ---------- start ---------- */
$("#shelves").innerHTML = Array.from({length: 8}, () => `<div class="skel"></div>`).join("");
saveCart();
boot(() => {
  $("#mode").textContent = S.mode === "live" ? "живой API dummyjson.com" : S.mode === "artifact" ? "общая база · Claude" : "локальная копия dummyjson";
  const tick = `ТОВАРОВ: ${S.products.length} · ДАННЫЕ: ${S.mode === "live" ? "DUMMYJSON.COM" : "КОПИЯ DUMMYJSON"} · НАЖМИТЕ «+ В КОРЗИНУ» ПОД ТОВАРОМ ИЛИ ВВЕДИТЕ КОД ЯЧЕЙКИ, НАПРИМЕР B2 · СКИДКИ ДО 20% · `;
  $("#ticker").innerHTML = `<span>${esc(tick)}</span><span>${esc(tick)}</span><span>${esc(tick)}</span><span>${esc(tick)}</span>`;
  countTo($('[data-count="products"]'), S.products.length);
  if (S.mode === "artifact") $("#adminLink").hidden = false;
  paintEps(); loadCats(); loadShelf(); loadReceipts(); route();
  API.onChange(() => { loadShelf(); loadCats(); paintTray(); });
});
