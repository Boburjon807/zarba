/* ZARBA storefront: the client side of the marketplace. Needs core.js. */
"use strict";
const MQ = ["Худи", "Куртки", "Леггинсы", "Шорты", "Футболки", "Рюкзаки", "Часы", "Фитбол", "Йога", "Бег"];
$("#marq").innerHTML = [0, 1].map(() => MQ.map((w, i) => `<span>${i % 2 ? `<b>${w}</b>` : w} ✦</span>`).join("")).join("");
/* start sequence (once per visit) */
(function startSeq() {
  let seen = false; try { seen = sessionStorage.getItem("zarba:start") === "1"; sessionStorage.setItem("zarba:start", "1"); } catch {}
  if (reduce || seen || location.hash.startsWith("#admin")) return;
  const st = $("#start"); st.hidden = false;
  const end = () => { st.classList.add("out"); setTimeout(() => st.remove(), 560); };
  const t = setTimeout(end, 1750); st.onclick = () => { clearTimeout(t); end(); };
})();

/* cursor follower + kinetic skew + track progress */
if (fine && !reduce) {
  const c = $("#cur"); c.hidden = false; let x = innerWidth / 2, y = innerHeight / 2, cx = x, cy = y;
  addEventListener("pointermove", e => { x = e.clientX; y = e.clientY; const over = e.target.closest?.(".bib,.lb-row,.sport,.tag"); c.classList.toggle("big", !!over); c.textContent = over ? "СМОТРЕТЬ" : ""; });
  addEventListener("pointerdown", () => c.classList.add("press")); addEventListener("pointerup", () => c.classList.remove("press"));
  (function loop() { cx += (x - cx) * .2; cy += (y - cy) * .2; c.style.transform = `translate(${cx}px,${cy}px)`; requestAnimationFrame(loop); })();
}
let lastY = scrollY, skew = 0;
function onScroll() {
  const h = document.documentElement.scrollHeight - innerHeight; const k = h > 0 ? Math.min(1, scrollY / h) : 0;
  $("#runner").style.left = (k * 100) + "%"; $("#doneLine").style.width = (k * 100) + "%";
}
addEventListener("scroll", onScroll, {passive: true});
if (!reduce) (function kin() {
  const dy = scrollY - lastY; lastY = scrollY; skew += (Math.max(-12, Math.min(12, -dy * .35)) - skew) * .15;
  if (Math.abs(skew) > .05) document.documentElement.style.setProperty("--skew", skew.toFixed(2) + "deg");
  requestAnimationFrame(kin);
})();

/* scoreboard digits */
function board(key, val) {
  const el = $(`[data-board="${key}"]`); if (!el) return; const s = String(val).padStart(3, "0");
  if (el.childElementCount !== s.length) el.innerHTML = [...s].map(() => `<span class="dg">0</span>`).join("");
  [...s].forEach((ch, i) => { const d = el.children[i]; if (d.textContent !== ch) { const delay = S.boarded ? 0 : i * 140 + 200; setTimeout(() => { d.textContent = ch; if (!reduce) restart(d, "flip"); }, delay); } });
}

/* routing: store views; the admin panel lives in admin.js (loaded on demand inside Claude, or as admin.html elsewhere) */
function route() {
  const h = location.hash.slice(1);
  if (h.startsWith("admin")) { openAdmin(h); return; }
  $("#store").hidden = false; const a = $("#admin"); if (a) a.hidden = true; closeLayers(); S.animate = true; renderStore();
}
function openAdmin(h) {
  if (!window.claude) { location.href = "admin.html#" + h; return; }
  $("#store").hidden = true; closeLayers();
  if (window.ZR_ADMIN) { window.ZR_ADMIN.route(h); return; }
  const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "admin.css"; document.head.append(l);
  const sc = document.createElement("script"); sc.src = "admin.js"; sc.onload = () => window.ZR_ADMIN?.route(location.hash.slice(1)); sc.onerror = () => toast("Не удалось открыть админ-панель", true); document.body.append(sc);
}
addEventListener("hashchange", route);

/* ================= STORE ================= */
function filtered() {
  let l = shop();
  if (S.showFavs) l = l.filter(p => S.favs.has(p.id));
  if (S.cat !== "all") l = l.filter(p => p.category === S.cat);
  if (S.q) { const q = S.q.toLowerCase(); l = l.filter(p => matchQ(p, q)); }
  if (S.onlyDisc) l = l.filter(p => p.discountPercentage > 0);
  if (S.inStock) l = l.filter(p => p.stock > 0);
  const cmp = {pop: (a, b) => b.rating - a.rating, "price-asc": (a, b) => final(a) - final(b), "price-desc": (a, b) => final(b) - final(a), disc: (a, b) => b.discountPercentage - a.discountPercentage, new: (a, b) => String(b.meta?.createdAt).localeCompare(String(a.meta?.createdAt))}[S.sort];
  return l.sort(cmp);
}
let sRaf = 0;
function renderStore() { cancelAnimationFrame(sRaf); sRaf = requestAnimationFrame(() => { if ($("#store").hidden) return; renderHero(); renderSports(); renderGrid(); renderRail(); renderLB(); badges(); onScroll(); }); }
let showList = [], showI = 0, showTimer = 0;
function renderHero() {
  const ps = shop(); if (!ps.length) return;
  board("products", ps.length); board("cats", new Set(ps.map(p => p.category)).size); board("brands", new Set(ps.map(p => p.brand)).size); S.boarded = true;
  showList = ps.filter(p => p.stock > 0 && p.discountPercentage > 0).sort((a, b) => b.discountPercentage - a.discountPercentage).slice(0, 6);
  if (!showTimer && showList.length) { setShow(); if (!reduce) showTimer = setInterval(() => { showI = (showI + 1) % showList.length; setShow(true); }, 3600); }
}
function setShow(anim) {
  const p = showList[showI % showList.length]; if (!p) return; const img = $("#showImg"); img.src = imgSrc(p.thumbnail); img.alt = p.title; if (anim) restart(img, "swap");
  const t = $("#showTag"); t.hidden = false; t.dataset.id = p.id;
  t.innerHTML = `<small>ЛИЧНЫЙ РЕКОРД · −${Math.round(p.discountPercentage)}%</small><b>${esc(p.title)}</b><span class="mono">${money(final(p))}</span>`;
}
function renderSports() {
  const ps = shop(), n = {}; ps.forEach(p => n[p.category] = (n[p.category] || 0) + 1);
  const keys = Object.keys(CATS).filter(k => n[k]).concat(Object.keys(n).filter(k => !CATS[k]));
  $("#sports").innerHTML = `<button class="sport ${S.cat === "all" && !S.showFavs ? "on" : ""}" data-cat="all" style="--i:0"><span class="orb"><img src="img/stopwatch-0.webp" alt=""></span><span>Все</span><small>${ps.length}</small></button>` +
    (S.favs.size ? `<button class="sport ${S.showFavs ? "on" : ""}" data-favs style="--i:1"><span class="orb" style="font-size:40px">♥</span><span>Избранное</span><small>${S.favs.size}</small></button>` : "") +
    keys.map((k, i) => `<button class="sport ${S.cat === k && !S.showFavs ? "on" : ""}" data-cat="${esc(k)}" style="--i:${i + 2}"><span class="orb"><img src="img/${(CATS[k] || [0, "cone-0"])[1]}.webp" alt=""></span><span>${esc(catName(k))}</span><small>${n[k]}</small></button>`).join("");
}
function bibCard(p, i, anim) {
  const [c, t] = stockInfo(p), inC = S.cart[p.id];
  return `<article class="bib${anim ? " in" : ""}" data-id="${p.id}" style="--i:${i}" tabindex="0" aria-label="${esc(p.title)}">
    <i class="pin a"></i><i class="pin b"></i><i class="pin c"></i><i class="pin d"></i>
    <div class="bib-top"><b>${esc(p.brand)}</b><span>${esc(catName(p.category))}</span></div>
    ${p.photos?.length ? `<div class="bib-stage ph"><img src="${esc(imgSrc(p.photos[0]))}" alt="${esc(p.title)}" loading="lazy">${p.photos[1] ? `<img class="alt" src="${esc(imgSrc(p.photos[1]))}" alt="" loading="lazy">` : ""}${p.photos.length > 1 ? `<span class="angn">↻ ${p.photos.length} фото</span>` : ""}` : `<div class="bib-stage"><span class="bib-no">${String(p.id).padStart(3, "0")}</span><img src="${esc(imgSrc(p.thumbnail))}" alt="${esc(p.title)}" loading="lazy" width="320" height="320">`}
      ${p.discountPercentage >= 1 ? `<span class="pr"><small>СКИДКА</small>−${Math.round(p.discountPercentage)}%</span>` : ""}
      <button class="fav ${S.favs.has(p.id) ? "on" : ""}" data-fav="${p.id}" aria-label="В избранное">♥</button>${p.stock <= 0 ? `<span class="sold">Сошёл с дистанции</span>` : ""}</div>
    <h3>${esc(p.title)}</h3>
    <div class="bib-foot"><div class="price"><b>${money(final(p))}</b>${p.discountPercentage >= 1 ? `<s>${money(p.price)}</s>` : `<span class="st ${c}">${t}</span>`}</div>
      <button class="add ${inC ? "in" : ""}" data-add="${p.id}" ${p.stock <= 0 ? "disabled" : ""} aria-label="В сумку">${inC ? "×" + inC : "+"}</button></div></article>`;
}
function renderGrid() {
  const grid = $("#grid");
  if (!S.loaded && !S.products.size) { grid.innerHTML = Array.from({length: 8}, () => `<div class="skel"></div>`).join(""); return; }
  const list = filtered(), total = list.length, pages = Math.max(1, Math.ceil(total / S.per)); if (S.page > pages) S.page = pages;
  const skip = (S.page - 1) * S.per, items = list.slice(skip, skip + S.per);
  $("#count").innerHTML = total ? `УЧАСТНИКИ <b>${skip + 1}–${skip + items.length}</b> ИЗ <b>${total}</b>` : "НИКОГО НА ДИСТАНЦИИ";
  if (!S.products.size) grid.innerHTML = `<div class="empty"><div class="big">⚽</div><h3>Стадион пока пуст</h3><p>Администратор может загрузить каталог в тренерской.</p><a class="btn track" href="#admin-products">Открыть тренерскую</a></div>`;
  else if (!total) grid.innerHTML = `<div class="empty"><div class="big">🏀</div><h3>Ничего не нашли по запросу «${esc(S.q || "фильтры")}»</h3><p>Попробуйте другое слово или сбросьте фильтры.</p><button class="btn" id="resetF">Сбросить фильтры</button></div>`;
  else grid.innerHTML = items.map((p, i) => bibCard(p, i, S.animate && !reduce)).join("");
  S.animate = false;
  const pg = $("#pager");
  if (pages <= 1) pg.innerHTML = "";
  else { const nums = []; for (let i = 1; i <= pages; i++) if (i === 1 || i === pages || Math.abs(i - S.page) <= 1) nums.push(i); else if (nums[nums.length - 1] !== "…") nums.push("…");
    pg.innerHTML = `<button data-page="${S.page - 1}" ${S.page === 1 ? "disabled" : ""} aria-label="Назад">←</button>` + nums.map(n => n === "…" ? `<button disabled>…</button>` : `<button data-page="${n}" class="${n === S.page ? "on" : ""}">${n}</button>`).join("") + `<button data-page="${S.page + 1}" ${S.page === pages ? "disabled" : ""} aria-label="Вперёд">→</button>`; }
  const qs = S.q ? `/products/search?q=${encodeURIComponent(S.q)}&` : S.cat !== "all" ? `/products/category/${S.cat}?` : "/products?";
  $("#apiHint").textContent = `GET ${qs}limit=${S.per}&skip=${skip}`;
}
function renderRail() {
  const deals = shop().filter(p => p.discountPercentage >= 20 && p.stock > 0).sort((a, b) => b.discountPercentage - a.discountPercentage).slice(0, 14);
  $("#rail").innerHTML = deals.map((p, i) => bibCard(p, i, false)).join("") || `<div class="empty" style="color:#fff">Скидки скоро появятся</div>`;
}
function renderLB() {
  const top = shop().filter(p => p.stock > 0).sort((a, b) => b.rating - a.rating || (b.reviews?.length || 0) - (a.reviews?.length || 0)).slice(0, 8);
  $("#lb").innerHTML = top.map((p, i) => `<div class="lb-row" data-id="${p.id}"><span class="lb-pos">${i + 1}</span><img src="${esc(imgSrc(p.thumbnail))}" alt="" loading="lazy"><div style="min-width:0"><b>${esc(p.title)}</b><small>${esc(catName(p.category))} · ${money(final(p))}</small></div><div class="lb-bar"><i style="width:${(p.rating / 5 * 100).toFixed(0)}%;--i:${i}"></i></div><span class="lb-time">${(+p.rating).toFixed(2)}</span></div>`).join("");
}
function badges() { const n = Object.values(S.cart).reduce((a, b) => a + b, 0); $("#cartN").textContent = n; $("#cartN").dataset.n = n; $("#favN").textContent = S.favs.size; $("#favN").dataset.n = S.favs.size; }
function saveCart() { ls.set("cart", S.cart); badges(); }
function addToCart(id, qty = 1, from) {
  const p = S.products.get(id); if (!p || p.stock <= 0) return;
  S.cart[id] = Math.min((S.cart[id] || 0) + qty, p.stock); saveCart();
  if (from && !reduce) shoot(from, p); else restart($("#cartBtn"), "shake");
  toast(`${p.title} — в сумке`); if ($("#drawer").classList.contains("show")) renderDrawer();
}
function shoot(from, p) {
  const a = from.getBoundingClientRect(), b = $("#cartBtn").getBoundingClientRect();
  const el = document.createElement("img"); el.className = "flyer"; el.src = imgSrc(p.thumbnail); el.alt = ""; document.body.append(el);
  const x1 = a.left + a.width / 2, y1 = a.top + a.height / 2, x2 = b.left + b.width / 2, y2 = b.top + b.height / 2;
  el.animate([{transform: `translate(${x1}px,${y1}px) scale(1.6)`}, {transform: `translate(${(x1 + x2) / 2}px,${Math.min(y1, y2) - 200}px) scale(1) rotate(-300deg)`, offset: .5}, {transform: `translate(${x2}px,${y2 - 20}px) scale(.5) rotate(-600deg)`, offset: .9}, {transform: `translate(${x2}px,${y2}px) scale(.2) rotate(-640deg)`, opacity: .2}],
    {duration: 950, easing: "cubic-bezier(.4,0,.4,1)"}).onfinish = () => { el.remove(); restart($("#cartBtn"), "shake");
      const pl = document.createElement("div"); pl.className = "plus1"; pl.textContent = "+1"; pl.style.left = (x2 - 12) + "px"; pl.style.top = (y2 + 18) + "px"; document.body.append(pl); setTimeout(() => pl.remove(), 1000); };
}
function toggleFav(id, btn) {
  S.favs.has(id) ? S.favs.delete(id) : S.favs.add(id); ls.set("favs", [...S.favs]);
  if (btn) { btn.classList.toggle("on", S.favs.has(id)); restart(btn, "pop"); }
  restart($("#favBtn"), "shake"); badges(); renderSports(); if (S.showFavs) { S.animate = true; renderGrid(); }
}

/* product modal */
function openProduct(id) {
  const p = S.products.get(id); if (!p) return; let qty = 1, shot = 0; const m = $("#modal"); const [c, t] = stockInfo(p);
  const imgs = (p.images && p.images.length ? p.images : [p.thumbnail]).slice(0, 3);
  const body = () => `<button class="x" data-close aria-label="Закрыть">✕</button><div class="pd">
    <div class="pd-vis">${p.photos?.length ? angleViewer(p) : `<div class="pd-main"><span class="bib-no">${String(p.id).padStart(3, "0")}</span><img id="pdImg" src="${esc(imgSrc(imgs[shot]))}" alt="${esc(p.title)}"></div>
      ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<button data-shot="${i}" class="${i === shot ? "on" : ""}" aria-label="Фото ${i + 1}"><img src="${esc(imgSrc(u))}" alt=""></button>`).join("")}</div>` : ""}`}</div>
    <div class="pd-info"><div class="crumb">${esc(catName(p.category))} / ${esc(p.brand)} / ${esc(p.sku)}</div><h2>${esc(p.title)}</h2>
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap"><b class="stars">${rate(p.rating)}</b><span class="note">${(p.reviews || []).length} отзыва</span><span class="pill ${c}">${t}</span></div>
      <div class="pd-price"><b>${money(final(p))}</b>${p.discountPercentage >= 1 ? `<s>${money(p.price)}</s><span class="save">−${money(p.price - final(p))}</span>` : ""}</div>
      <p style="margin:0">${esc(p.description)}</p>
      <div class="buy"><div class="qty"><button data-q="-1" aria-label="Меньше">−</button><span>${qty}</span><button data-q="1" aria-label="Больше">+</button></div>
        <button class="btn track" data-buy ${p.stock <= 0 ? "disabled" : ""}>В сумку · ${money(final(p) * qty)}</button>
        <button class="ib" data-mfav aria-label="В избранное" style="${S.favs.has(p.id) ? "color:#ff3b3b;border-color:#ff3b3b" : ""}">♥</button></div>
      <div class="sub">Характеристики</div>
      <dl class="specs"><dt>Цвет</dt><dd>${esc(p.color || "—")}</dd><dt>Вес</dt><dd>${esc(p.weight)} кг</dd>${p.sizes?.length ? `<dt>Размеры</dt><dd>${p.sizes.map(esc).join(" · ")}</dd>` : ""}<dt>Габариты</dt><dd>${esc(p.dimensions?.width)} × ${esc(p.dimensions?.height)} × ${esc(p.dimensions?.depth)} см</dd>
        <dt>Гарантия</dt><dd>${esc(p.warrantyInformation)}</dd><dt>Доставка</dt><dd>${esc(p.shippingInformation)}</dd><dt>Возврат</dt><dd>${esc(p.returnPolicy)}</dd></dl>
      <div class="htags">${(p.tags || []).map(x => `<span>#${esc(x)}</span>`).join("")}</div>
      <div class="sub">Отзывы</div>
      <div class="reviews">${(p.reviews || []).map(r => `<div class="review"><header><span>${esc(r.reviewerName)} <span class="stars">${"★".repeat(r.rating)}${"☆".repeat(5 - r.rating)}</span></span><time>${new Date(r.date).toLocaleDateString("ru-RU")}</time></header>${esc(r.comment)}</div>`).join("") || `<span class="note">Пока нет отзывов</span>`}</div>
    </div></div>`;
  m.innerHTML = body(); initViewer(m);
  m.onclick = e => { const b = e.target.closest("button"); if (!b) return;
    if (b.dataset.close !== undefined) closeLayers();
    else if (b.dataset.ang) viewer.pick?.(+b.dataset.ang);
    else if (b.dataset.angplay !== undefined) viewer.toggle?.();
    else if (b.dataset.shot) { shot = +b.dataset.shot; m.innerHTML = body(); restart($("#pdImg"), "swap"); }
    else if (b.dataset.q) { qty = Math.max(1, Math.min(p.stock || 1, qty + +b.dataset.q)); b.parentElement.querySelector("span").textContent = qty; m.querySelector("[data-buy]").textContent = `В сумку · ${money(final(p) * qty)}`; }
    else if (b.dataset.buy !== undefined) { addToCart(p.id, qty, m.querySelector(".ang-stage img.on") || $("#pdImg")); closeLayers(); }
    else if (b.dataset.mfav !== undefined) { toggleFav(p.id); b.style.cssText = S.favs.has(p.id) ? "color:#ff3b3b;border-color:#ff3b3b" : ""; } };
  showLayer(m);
}

/* gym bag drawer */
const lines = () => Object.entries(S.cart).map(([id, q]) => ({p: S.products.get(+id), q, id: +id})).filter(l => l.p);
const ocard = o => `<div class="ocard"><header><b class="mono">#${esc(o.id)}</b><span class="pill ${esc(o.status)}">${esc(STATUS[o.status] || o.status)}</span></header><span class="note">${new Date(o.date).toLocaleString("ru-RU")}</span><div>${(o.items || []).map(i => `${esc(i.title)} × ${esc(i.qty)}`).join("<br>")}</div><b class="mono">Итого: ${money(o.total)}</b></div>`;
let openedAt = 0;
function renderDrawer() {
  const d = $("#drawer"), L = lines(), sub = L.reduce((a, l) => a + l.p.price * l.q, 0), tot = L.reduce((a, l) => a + final(l.p) * l.q, 0); let body, foot = "";
  if (S.drawerTab === "cart") {
    body = L.length ? L.map((l, i) => `<div class="line" style="animation-delay:${i * 60}ms">${th(l.p)}<div style="min-width:0"><b>${esc(l.p.title)}</b><span class="mono" style="font-size:11px;color:var(--muted)">${money(final(l.p))} / шт.</span></div>
      <div class="lside"><div class="qty"><button data-lq="-1" data-id="${l.id}" aria-label="Меньше">−</button><span>${l.q}</span><button data-lq="1" data-id="${l.id}" aria-label="Больше">+</button></div><button class="rm" data-rm="${l.id}">Убрать</button></div></div>`).join("")
      : `<div class="empty"><div class="big">🎒</div><h3>Сумка пустая</h3><p>Соберите экипировку к тренировке.</p></div>`;
    if (L.length) foot = `<div class="sum"><span>ТОВАРЫ</span><span>${money(sub)}</span></div><div class="sum"><span>СКИДКА</span><span style="color:var(--track)">−${money(sub - tot)}</span></div><div class="sum total"><span>Итого</span><span>${money(tot)}</span></div>
      <form id="checkout" style="display:grid;gap:8px"><input class="field" id="coName" required placeholder="Имя и фамилия" autocomplete="name"><input class="field" id="coPhone" required placeholder="Телефон: +998 90 123 45 67" autocomplete="tel"><input class="field" id="coAddr" required placeholder="Адрес доставки" autocomplete="street-address"><button class="btn track" type="submit">Финишировать: оформить заказ</button></form>`;
  } else body = !S.uid ? `<div class="empty"><div class="big">🔐</div><p>Войдите в claude.ai, чтобы видеть свои заказы.</p></div>` : S.myOrders.length ? [...S.myOrders].reverse().map(ocard).join("") : `<div class="empty"><div class="big">🏁</div><p>Заказов пока нет.</p></div>`;
  d.innerHTML = `<div class="dhead"><div class="row"><h2>${S.drawerTab === "cart" ? "Сумка" : "Заказы"}</h2><button class="x" style="position:static" data-close aria-label="Закрыть">✕</button></div>
    <div class="tabs"><button data-tab="cart" class="${S.drawerTab === "cart" ? "on" : ""}">Сумка</button><button data-tab="orders" class="${S.drawerTab === "orders" ? "on" : ""}">Мои заказы</button></div></div><div class="dbody">${body}</div>${foot ? `<div class="dfoot">${foot}</div>` : ""}`;
  const f = $("#checkout"); if (f) f.onsubmit = checkout;
}
function openDrawer(tab = "cart") { S.drawerTab = tab; openedAt = performance.now(); renderDrawer(); showLayer($("#drawer")); }
async function checkout(e) {
  e.preventDefault(); const L = lines(); if (!L.length) return;
  if (!S.db || !S.uid) { toast("Войдите в claude.ai, чтобы оформить заказ: без входа заказы не сохраняются.", true); return; }
  const btn = e.target.querySelector("button"); btn.disabled = true; btn.textContent = "Бежим к финишу…";
  const order = {id: "ZR-" + Date.now().toString(36).toUpperCase(), date: new Date().toISOString(), status: "new", name: $("#coName").value.trim().slice(0, 80), phone: $("#coPhone").value.trim().slice(0, 40), address: $("#coAddr").value.trim().slice(0, 160),
    items: L.map(l => ({id: l.id, title: l.p.title, thumbnail: l.p.thumbnail, qty: l.q, price: final(l.p)})), total: Math.round(L.reduce((a, l) => a + final(l.p) * l.q, 0) * 100) / 100};
  try {
    const next = [...S.myOrders, order].slice(-50);
    await S.db.doc("orders/" + S.uid).set({uid: S.uid, orders: next, updatedAt: order.date});
    S.myOrders = next; S.cart = {}; saveCart(); renderGrid(); renderRail();
    const secs = (performance.now() - openedAt) / 1000; finishLine(`${Math.floor(secs / 60)}:${(secs % 60).toFixed(2).padStart(5, "0")}`); confetti();
    toast(`Заказ ${order.id} оформлен`); S.drawerTab = "orders"; renderDrawer();
  } catch (err) { btn.disabled = false; btn.textContent = "Финишировать: оформить заказ"; toast(err?.code === "invalid_argument" ? "У вас нет прав оформлять заказы здесь." : "Не удалось отправить заказ. Попробуйте ещё раз.", true); }
}

/* store events */
const goCatalog = () => $("#sports").scrollIntoView({behavior: reduce ? "auto" : "smooth", block: "start"});
$("#q").addEventListener("input", e => { clearTimeout(qT); qT = setTimeout(() => { S.q = e.target.value.trim(); S.page = 1; S.animate = true; renderGrid(); }, 180); });
$("#sort").addEventListener("change", e => { S.sort = e.target.value; S.page = 1; S.animate = true; renderGrid(); });
$("#onlyDisc").addEventListener("change", e => { S.onlyDisc = e.target.checked; S.page = 1; S.animate = true; renderGrid(); });
$("#inStock").addEventListener("change", e => { S.inStock = e.target.checked; S.page = 1; S.animate = true; renderGrid(); });
$("#sports").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.favs !== undefined) { S.showFavs = true; S.cat = "all"; } else { S.showFavs = false; S.cat = b.dataset.cat; } S.page = 1; S.animate = true; renderSports(); renderGrid(); });
$("#pager").addEventListener("click", e => { const b = e.target.closest("button[data-page]"); if (!b || b.disabled) return; S.page = +b.dataset.page; S.animate = true; renderGrid(); goCatalog(); });
function cardClick(e) {
  if (e.target.id === "resetF") { S.q = ""; $("#q").value = ""; S.cat = "all"; S.onlyDisc = S.inStock = S.showFavs = false; $("#onlyDisc").checked = $("#inStock").checked = false; S.animate = true; renderStore(); return; }
  const fav = e.target.closest("[data-fav]"); if (fav) { toggleFav(+fav.dataset.fav, fav); return; }
  const add = e.target.closest("[data-add]"); if (add) { const id = +add.dataset.add; addToCart(id, 1, add.closest(".bib").querySelector(".bib-stage img")); add.classList.add("in"); add.textContent = "×" + S.cart[id]; return; }
  const c = e.target.closest(".bib,.lb-row"); if (c) openProduct(+c.dataset.id);
}
["#grid", "#rail", "#lb"].forEach(s => { $(s).addEventListener("click", cardClick); $(s).addEventListener("keydown", e => { if (e.key === "Enter" && e.target.classList.contains("bib")) openProduct(+e.target.dataset.id); }); });
$$("[data-rail]").forEach(b => b.addEventListener("click", () => $("#rail").scrollBy({left: +b.dataset.rail * 540, behavior: reduce ? "auto" : "smooth"})));
$("#showTag").addEventListener("click", () => openProduct(+$("#showTag").dataset.id));
$("#cartBtn").addEventListener("click", () => openDrawer("cart"));
$("#favBtn").addEventListener("click", () => { if (!S.favs.size) { toast("Избранное пусто: нажмите ♥ на товаре"); return; } S.showFavs = true; S.cat = "all"; S.page = 1; S.animate = true; renderSports(); renderGrid(); goCatalog(); });
$("#heroShop").addEventListener("click", goCatalog);
$("#heroDeals").addEventListener("click", () => { S.sort = "disc"; $("#sort").value = "disc"; S.onlyDisc = true; $("#onlyDisc").checked = true; S.page = 1; S.animate = true; renderGrid(); goCatalog(); });
$("#drawer").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.close !== undefined) closeLayers();
  else if (b.dataset.tab) { S.drawerTab = b.dataset.tab; renderDrawer(); }
  else if (b.dataset.lq) { const id = +b.dataset.id, p = S.products.get(id), n = (S.cart[id] || 0) + +b.dataset.lq; if (n <= 0) delete S.cart[id]; else S.cart[id] = Math.min(n, p?.stock || n); saveCart(); renderDrawer(); renderGrid(); }
  else if (b.dataset.rm) { const id = b.dataset.rm; b.closest(".line").classList.add("out"); setTimeout(() => { delete S.cart[id]; saveCart(); renderDrawer(); renderGrid(); }, 330); } });

/* hooks for core.js */
window.ZR_RENDER = () => { if (!$("#store").hidden) renderStore(); else window.ZR_ADMIN?.render(); if ($("#drawer").classList.contains("show")) renderDrawer(); };
window.ZR_ORDERS = () => { if ($("#drawer").classList.contains("show")) renderDrawer(); };
window.ZR_START = route;
renderGrid();
boot();
