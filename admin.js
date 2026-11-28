/* ZARBA admin panel ("Тренерская"): products, orders, carts, API console. Needs core.js. */
"use strict";
const STANDALONE = !document.getElementById("store");
const ADMIN_HTML = `
  <aside class="side">
    <a class="logo" href="#admin" data-logo data-sub="Тренерская · админ"></a>
    <a class="nav-a" href="#admin" data-view="dash">◉ Табло</a>
    <a class="nav-a" href="#admin-products" data-view="products">▤ Товары <span class="n" id="navP"></span></a>
    <a class="nav-a" href="#admin-orders" data-view="orders">▥ Заказы <span class="n" id="navO"></span></a>
    <a class="nav-a" href="#admin-carts" data-view="carts">▦ Корзины <span class="n" id="navC"></span></a>
    <a class="nav-a" href="#admin-api" data-view="api">⌁ API</a>
    <div class="sp"></div>
    <div class="who" id="who">Проверяю права…</div>
    <a class="nav-a" href="${STANDALONE ? "index.html" : "#store"}">← В магазин</a>
  </aside>
  <section class="main" id="adminMain"></section>`;
(function mountAdmin() {
  let a = $("#admin"); if (!a) { a = document.createElement("div"); a.id = "admin"; document.body.prepend(a); }
  a.innerHTML = ADMIN_HTML; paintLogos(a);
})();
/* ================= ADMIN ================= */
let aRaf = 0;
function renderAdmin(anim) { cancelAnimationFrame(aRaf); aRaf = requestAnimationFrame(() => _renderAdmin(anim)); }
const head = (t, s, a = "") => `<div class="ph"><div><h1>${t}</h1><p>${s}</p></div>${a}</div>`;
const mrow = (p, r) => `<div class="mrow">${th(p)}<div style="min-width:0"><b>${esc(p.title)}</b><span class="m">${esc(catName(p.category))}</span></div>${r}</div>`;
function _renderAdmin(anim) {
  if ($("#admin").hidden) return;
  $$(".nav-a[data-view]").forEach(a => a.classList.toggle("on", a.dataset.view === S.view));
  $("#navP").textContent = S.products.size || ""; $("#navO").textContent = S.orders.reduce((a, d) => a + (d.orders || []).length, 0) || ""; $("#navC").textContent = S.carts.length || "";
  $("#who").innerHTML = S.mode === "server" ? (S.canEdit ? "<b>Админ · свой сервер</b><br>можно менять и удалять" : "<b>Свой сервер</b><br>войдите паролем администратора") : S.mode === "demo" ? "<b>Демо-режим</b><br>база недоступна, правки не сохраняются" : S.canEdit ? "<b>Главный тренер</b><br>можно менять, удалять и загружать фото" : "<b>Только просмотр</b><br>менять могут владелец и редакторы";
  const ro = !S.canEdit && S.mode === "server" ? `<form class="ro" id="loginForm" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">🔑 Войдите как администратор, чтобы менять товары: <input class="field" id="tok" type="password" placeholder="Пароль администратора (ADMIN_TOKEN)" style="flex:1;min-width:200px" autocomplete="current-password"><button class="btn track sm">Войти</button></form>` : !S.canEdit ? `<div class="ro">🔒 ${S.mode === "demo" ? "Демо-режим: база недоступна в этом окне, изменения не сохранятся." : "Доступ только на просмотр. Изменять товары могут владелец и редакторы."}</div>` : "";
  const f = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  $("#adminMain").innerHTML = ro + ({dash: aDash, products: aProducts, orders: aOrders, carts: aCarts, api: aApi})[S.view](anim);
  if (f && $("#" + f)?.closest("#adminMain")) { const el = $("#" + f); el.focus(); try { el.setSelectionRange(caret, caret); } catch {} }
  if (S.view === "api") runApi($("#apiPath").value, false);
}
const emptyCat = () => `<div class="panel empty"><div class="big">🏟️</div><h3>Стадион пуст</h3><p>Загрузите стартовый каталог: 300 спортивных товаров.</p>${S.canEdit ? `<button class="btn track" data-restore="all">Загрузить каталог</button>` : ""}</div>`;
function aDash() {
  const ps = all(); if (!ps.length) return head("Табло", "Каталог пуст") + `<div class="progress" id="restoreBar" hidden><i></i></div>` + emptyCat();
  const units = ps.reduce((a, p) => a + (+p.stock || 0), 0), value = ps.reduce((a, p) => a + final(p) * (+p.stock || 0), 0), low = ps.filter(p => p.stock < 6);
  const orders = S.orders.flatMap(d => d.orders || []), revenue = orders.filter(o => o.status !== "cancelled").reduce((a, o) => a + (+o.total || 0), 0);
  const by = {}; ps.forEach(p => by[p.category] = (by[p.category] || 0) + 1); const cats = Object.entries(by).sort((a, b) => b[1] - a[1]), max = cats[0][1];
  const recent = [...ps].sort((a, b) => String(b.meta?.updatedAt).localeCompare(String(a.meta?.updatedAt))).slice(0, 6);
  return head("Табло", "Состояние магазина в реальном времени") + `<div class="kpis">
    <div class="kpi hot" style="--i:0"><span>Товаров</span><b>${ps.length}</b><small>${new Set(ps.map(p => p.brand)).size} брендов</small></div>
    <div class="kpi" style="--i:1"><span>Единиц на складе</span><b>${units.toLocaleString("ru-RU")}</b><small>все виды спорта</small></div>
    <div class="kpi" style="--i:2"><span>Стоимость склада</span><b>${value >= 1e6 ? "$" + (value / 1e6).toFixed(2) + "M" : money(value).replace(/\.\d+$/, "")}</b><small>по ценам со скидкой</small></div>
    <div class="kpi" style="--i:3"><span>Заканчиваются</span><b>${low.length}</b><small>меньше 6 шт.</small></div>
    <div class="kpi" style="--i:4"><span>Заказы</span><b>${orders.length}</b><small>на ${money(revenue)}</small></div></div>
  <div class="panels"><div class="panel"><h2>Товаров по видам спорта</h2><div class="bars">${cats.map(([k, n], i) => `<div class="bar"><span>${esc(catName(k))}</span><div class="track-b"><div class="fill" style="width:${n / max * 100}%;--i:${i}"></div></div><b>${n}</b></div>`).join("")}</div></div>
    <div class="panel" style="display:grid;gap:18px;align-content:start"><div><h2>Скоро закончатся</h2><div class="mini">${low.slice(0, 6).map(p => mrow(p, `<span class="pill ${p.stock <= 0 ? "out" : "low"}">${p.stock} шт.</span>`)).join("") || `<span class="note">Всего хватает</span>`}</div></div>
      <div><h2>Недавно изменены</h2><div class="mini">${recent.map(p => mrow(p, `<span class="mono" style="font-size:10px;color:var(--muted)">${new Date(p.meta?.updatedAt).toLocaleDateString("ru-RU")}</span>`)).join("")}</div></div></div></div>`;
}
function aList() {
  let l = all();
  if (S.aq) { const q = S.aq.toLowerCase(); l = l.filter(p => matchQ(p, q) || String(p.id) === q || String(p.sku).toLowerCase().includes(q)); }
  if (S.acat !== "all") l = l.filter(p => p.category === S.acat);
  if (S.astatus === "low") l = l.filter(p => p.stock > 0 && p.stock < 6); if (S.astatus === "out") l = l.filter(p => p.stock <= 0); if (S.astatus === "disc") l = l.filter(p => p.discountPercentage > 0);
  const [f, dir] = S.asort; return l.sort((a, b) => (f === "title" ? a.title.localeCompare(b.title) : (a[f] ?? 0) - (b[f] ?? 0)) * dir);
}
function aProducts(anim) {
  const ps = all(), acts = S.canEdit ? `<button class="btn ghost" data-restore="missing">↺ Восстановить каталог</button><button class="btn track" data-new>+ Новый товар</button>` : "";
  if (!ps.length) return head("Товары", "Управление каталогом", acts) + `<div class="progress" id="restoreBar" hidden><i></i></div>` + emptyCat();
  const l = aList(), per = 25, pages = Math.max(1, Math.ceil(l.length / per)); if (S.apage > pages) S.apage = pages;
  const rows = l.slice((S.apage - 1) * per, S.apage * per), cats = [...new Set(ps.map(p => p.category))];
  const ar = f => S.asort[0] === f ? (S.asort[1] > 0 ? " ↑" : " ↓") : "", allSel = rows.length && rows.every(p => S.sel.has(p.id));
  return head("Товары", `${ps.length} товаров · правки сразу видны покупателям`, acts) + `<div class="progress" id="restoreBar" hidden><i></i></div>
    <div class="filters"><input class="field" id="aq" type="search" placeholder="Поиск: название, бренд, артикул или ID" value="${esc(S.aq)}">
      <select class="field" id="acat"><option value="all">Все виды спорта</option>${cats.map(c => `<option value="${esc(c)}" ${S.acat === c ? "selected" : ""}>${esc(catName(c))}</option>`).join("")}</select>
      <select class="field" id="astatus"><option value="all">Любой остаток</option><option value="low" ${S.astatus === "low" ? "selected" : ""}>Заканчиваются</option><option value="out" ${S.astatus === "out" ? "selected" : ""}>Нет в наличии</option><option value="disc" ${S.astatus === "disc" ? "selected" : ""}>Со скидкой</option></select></div>
    ${S.sel.size && S.canEdit ? `<div class="bulk"><b>Выбрано: ${S.sel.size}</b><button class="btn sm ghost" data-clearsel style="box-shadow:inset 0 0 0 2px #0a0c0f;color:#0a0c0f">Снять выбор</button><button class="btn sm danger" data-bulkdel>Удалить выбранные</button></div>` : ""}
    <div class="tbl"><table><thead><tr>${S.canEdit ? `<th><input type="checkbox" class="cb" id="selAll" ${allSel ? "checked" : ""} aria-label="Выбрать все"></th>` : ""}<th data-sort="id">ID${ar("id")}</th><th data-sort="title">Товар${ar("title")}</th><th>Вид спорта</th><th data-sort="price">Цена${ar("price")}</th><th data-sort="discountPercentage">Скидка${ar("discountPercentage")}</th><th data-sort="stock">Остаток${ar("stock")}</th><th data-sort="rating">Рейтинг${ar("rating")}</th><th></th></tr></thead>
    <tbody>${rows.map((p, i) => { const [c] = stockInfo(p); return `<tr data-row="${p.id}" class="${anim ? "enter" : ""}" style="--i:${i}">${S.canEdit ? `<td><input type="checkbox" class="cb" data-sel="${p.id}" ${S.sel.has(p.id) ? "checked" : ""} aria-label="Выбрать"></td>` : ""}
      <td class="mono" style="font-size:12px">${p.id}</td><td><div class="cp">${th(p)}<div><b>${esc(p.title)}</b><small>${esc(p.sku)} · ${esc(p.brand)}</small></div></div></td><td>${esc(catName(p.category))}</td>
      <td><b>${money(final(p))}</b>${p.discountPercentage >= 1 ? `<br><s class="note">${money(p.price)}</s>` : ""}</td><td class="mono" style="font-size:12px">${p.discountPercentage ? Math.round(p.discountPercentage) + "%" : "—"}</td>
      <td><span class="pill ${c}">${p.stock} шт.</span></td><td class="mono stars" style="font-size:12px">${rate(p.rating)}</td>
      <td><div class="racts">${S.canEdit ? `<button class="btn sm" data-edit="${p.id}">Изменить</button><button class="btn sm danger" data-del="${p.id}" aria-label="Удалить">✕</button>` : `<button class="btn sm" data-edit="${p.id}">Открыть</button>`}</div></td></tr>`; }).join("") || `<tr><td colspan="9"><div class="empty">Ничего не найдено</div></td></tr>`}</tbody></table></div>
    ${pages > 1 ? `<div class="pager">${Array.from({length: pages}, (_, i) => `<button data-apage="${i + 1}" class="${i + 1 === S.apage ? "on" : ""}">${i + 1}</button>`).join("")}</div>` : ""}`;
}
function aOrders() {
  if (!S.canEdit) return head("Заказы", "Заказы покупателей") + `<div class="panel empty"><div class="big">🔒</div><p>Заказы видят только владелец и редакторы.</p></div>`;
  const rows = S.orders.flatMap(d => (d.orders || []).map(o => ({...o, _doc: d._id}))).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!rows.length) return head("Заказы", "Заказы покупателей") + `<div class="panel empty"><div class="big">🏁</div><h3>Заказов пока нет</h3><p>Оформленный в магазине заказ сразу появится здесь.</p><a class="btn track" href="#store">Открыть магазин</a></div>`;
  return head("Заказы", `${rows.length} заказов · статус меняется у покупателя мгновенно`) + `<div class="tbl"><table><thead><tr><th>Заказ</th><th>Покупатель</th><th>Товары</th><th>Сумма</th><th>Статус</th></tr></thead><tbody>${rows.map((o, i) => `<tr class="enter" style="--i:${i}"><td><b class="mono" style="font-size:12px">#${esc(o.id)}</b><br><span class="note">${new Date(o.date).toLocaleString("ru-RU")}</span></td><td><b>${esc(o.name)}</b><br><span class="note">${esc(o.phone)}<br>${esc(o.address)}</span></td><td>${(o.items || []).map(it => `${esc(it.title)} × ${esc(it.qty)}`).join("<br>")}</td><td><b>${money(o.total)}</b></td><td><select class="field inline" data-status="${esc(o._doc)}|${esc(o.id)}" aria-label="Статус">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${o.status === k ? "selected" : ""}>${v}</option>`).join("")}</select></td></tr>`).join("")}</tbody></table></div>`;
}
function aCarts() {
  if (!S.carts.length) return head("Корзины", "Сохранённые корзины") + `<div class="panel empty"><div class="big">🎒</div><p>Корзин пока нет.</p></div>`;
  return head("Корзины", `${S.carts.length} корзин · как в /carts`) + `<div class="tbl"><table><thead><tr><th>ID</th><th>Пользователь</th><th>Товары</th><th>Кол-во</th><th>Сумма</th><th>Со скидкой</th></tr></thead><tbody>${[...S.carts].sort((a, b) => a.id - b.id).map((c, i) => `<tr class="enter" style="--i:${i}"><td class="mono" style="font-size:12px">${c.id}</td><td class="mono" style="font-size:12px">user #${esc(c.userId)}</td><td>${(c.products || []).map(p => `${esc(p.title)} × ${esc(p.quantity)}`).join("<br>")}</td><td>${c.totalQuantity}</td><td>${money(c.total)}</td><td><b>${money(c.discountedTotal)}</b></td></tr>`).join("")}</tbody></table></div>`;
}

/* editor with own-photo upload */
function openEditor(id) {
  const isNew = id == null;
  const src = isNew ? {id: Math.max(0, ...S.products.keys()) + 1, title: "", description: "", category: "football", price: 49.99, discountPercentage: 0, rating: 4.5, stock: 20, tags: [], brand: "ZARBA", sku: "", weight: 1, dimensions: {width: 20, height: 20, depth: 20},
    warrantyInformation: "1 год гарантии", shippingInformation: "Доставка за 1–2 дня", availabilityStatus: "In Stock", reviews: [], returnPolicy: "Возврат 14 дней", minimumOrderQuantity: 1, meta: {}, thumbnail: "img/football-0.webp", images: ["img/football-0.webp"], color: ""} : S.products.get(id);
  if (!src) return;
  const p = structuredClone(src), ro = !S.canEdit, m = $("#modal"), catOpts = [...new Set([...Object.keys(CATS), ...all().map(x => x.category)])];
  const val = k => k.includes(".") ? k.split(".").reduce((o, kk) => o?.[kk], p) : p[k];
  const F = (k, l, type = "text", cls = "", at = "") => `<label class="lbl ${cls}">${l}<input class="field" id="f_${k.replace(".", "_")}" type="${type}" value="${esc(val(k))}" ${at} ${ro ? "disabled" : ""}></label>`;
  m.innerHTML = `<button class="x" data-close aria-label="Закрыть">✕</button><form class="form" id="editForm"><h2>${isNew ? "Новый товар" : ro ? "Карточка товара" : "Редактирование"} <span class="mono note" style="font-size:12px">#${p.id}</span></h2>
    <div class="photo"><div class="th"><img id="prevImg" src="${esc(imgSrc(p.thumbnail))}" alt="Фото товара"></div><div class="opts">
      ${ro ? "" : `<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center"><label class="btn track sm upl">📷 Загрузить фото с ракурсами<input type="file" id="f_file" accept="image/png,image/jpeg,image/webp" multiple></label><span class="note" id="uplNote">Можно выбрать сразу несколько: спереди, сбоку, сзади, деталь</span></div>`}
      <div class="lbl">Фото с ракурсами · первое будет главным<div class="ph-list" id="phList"></div></div>
      <div class="lbl">Или нарисованная картинка (если фото нет)</div>
      <div class="gallery" id="gal">${GALLERY.map(u => `<button type="button" data-img="${u}" class="${u === p.thumbnail ? "on" : ""}" ${ro ? "disabled" : ""} aria-label="Выбрать фото"><img src="${u}" alt="" loading="lazy"></button>`).join("")}</div></div></div>
    ${F("title", "Название", "text", "s2", "required maxlength=120")}${F("brand", "Бренд", "text", "", "required maxlength=40")}
    <label class="lbl">Вид спорта<select class="field" id="f_category" ${ro ? "disabled" : ""}>${catOpts.map(c => `<option value="${esc(c)}" ${p.category === c ? "selected" : ""}>${esc(catName(c))}</option>`).join("")}</select></label>
    ${F("price", "Цена, $", "number", "", 'step="0.01" min="0" required')}${F("discountPercentage", "Скидка, %", "number", "", 'step="0.01" min="0" max="90"')}${F("stock", "Остаток, шт.", "number", "", 'step="1" min="0" required')}${F("rating", "Рейтинг", "number", "", 'step="0.01" min="0" max="5"')}
    <label class="lbl s4">Описание<textarea class="field" id="f_description" rows="3" maxlength="600" ${ro ? "disabled" : ""}>${esc(p.description)}</textarea></label>
    ${F("sku", "Артикул")}${F("color", "Цвет")}${F("weight", "Вес, кг", "number", "", 'step="0.01" min="0"')}<label class="lbl">Теги через запятую<input class="field" id="f_tags" value="${esc((p.tags || []).join(", "))}" ${ro ? "disabled" : ""}></label>
    ${F("dimensions.width", "Ширина, см", "number", "", 'step="0.01"')}${F("dimensions.height", "Высота, см", "number", "", 'step="0.01"')}${F("dimensions.depth", "Глубина, см", "number", "", 'step="0.01"')}${F("warrantyInformation", "Гарантия")}
    ${F("shippingInformation", "Доставка", "text", "s2")}${F("returnPolicy", "Возврат", "text", "s2")}
    <div class="ffoot">${!isNew && !ro ? `<button type="button" class="btn danger" data-del="${p.id}" style="margin-right:auto">Удалить товар</button>` : ""}<button type="button" class="btn ghost" data-close>${ro ? "Закрыть" : "Отмена"}</button>${ro ? "" : `<button class="btn track" type="submit">${isNew ? "Создать" : "Сохранить"}</button>`}</div></form>`;
  p.photos = Array.isArray(p.photos) ? [...p.photos] : [];
  const renderPh = () => { const l = $("#phList"); if (!l) return; l.innerHTML = p.photos.length ? p.photos.map((u, i) => `<div class="ph-item"><img src="${esc(imgSrc(u))}" alt=""><span>${esc(ANGLES[i] || "Ракурс " + (i + 1))}</span>${ro ? "" : `<div class="ctl"><button type="button" data-phl="${i}" aria-label="Левее">←</button><button type="button" data-phr="${i}" aria-label="Правее">→</button><button type="button" data-phx="${i}" aria-label="Удалить фото">✕</button></div>`}</div>`).join("") : `<span class="note" style="text-transform:none;letter-spacing:0">Фото пока нет</span>`;
    if (p.photos.length) { const im = $("#prevImg"); im.src = imgSrc(p.photos[0]); } };
  const setImg = u => { p.thumbnail = u; const rest = (p.images || []).filter(x => x !== u); p.images = [u, ...rest].slice(0, 3); const im = $("#prevImg"); im.src = imgSrc(u); restart(im, "swap"); $$("#gal button").forEach(b => b.classList.toggle("on", b.dataset.img === u)); };
  m.onclick = async e => { const b = e.target.closest("button"); if (!b) return;
    const sw = (i, j) => { if (j < 0 || j >= p.photos.length) return; [p.photos[i], p.photos[j]] = [p.photos[j], p.photos[i]]; renderPh(); };
    if (b.dataset.close !== undefined) closeLayers(); else if (b.dataset.img) setImg(b.dataset.img); else if (b.dataset.del) await removeProducts([+b.dataset.del]);
    else if (b.dataset.phl) sw(+b.dataset.phl, +b.dataset.phl - 1); else if (b.dataset.phr) sw(+b.dataset.phr, +b.dataset.phr + 1);
    else if (b.dataset.phx) { p.photos.splice(+b.dataset.phx, 1); renderPh(); if (!p.photos.length) $("#prevImg").src = imgSrc(p.thumbnail); } };
  renderPh();
  const fi = $("#f_file");
  if (fi) fi.onchange = async () => {
    const files = [...(fi.files || [])]; if (!files.length) return; const note = $("#uplNote");
    if (files.some(f => f.size > 20 * 1024 * 1024)) { note.textContent = "Один из файлов больше 20 МБ, выберите поменьше"; return; }
    const assets = S.mode === "server" ? {upload: f => S.db.upload(f)} : window.claude ? await window.claude.use("assets") : null;
    if (!assets) { note.textContent = "Загрузка фото доступна владельцу и редакторам в claude.ai"; return; }
    note.textContent = "Загружаю…";
    try { let k = 0; for (const f of files) { note.textContent = `Загружаю ${++k} из ${files.length}…`; const r = await assets.upload(f); p.photos.push(r.url); renderPh(); } note.textContent = "Фото загружены. Расставьте ракурсы стрелками и нажмите «Сохранить»."; fi.value = ""; }
    catch (err) { note.textContent = "Не удалось загрузить фото: " + (err?.code || "ошибка"); }
  };
  $("#editForm").onsubmit = async e => {
    e.preventDefault(); if (ro) return; const v = k => $("#f_" + k).value, n = k => Number(v(k));
    const out = {...p, title: v("title").trim(), brand: v("brand").trim(), category: v("category"), price: n("price"), discountPercentage: n("discountPercentage") || 0, stock: Math.max(0, Math.round(n("stock"))), rating: Math.min(5, Math.max(0, n("rating") || 0)),
      description: v("description").trim(), sku: v("sku").trim() || `ZR-NEW-${p.id}`, color: v("color").trim(), weight: n("weight") || 0, dimensions: {width: n("dimensions_width") || 0, height: n("dimensions_height") || 0, depth: n("dimensions_depth") || 0},
      tags: v("tags").split(",").map(t => t.trim()).filter(Boolean).slice(0, 12), warrantyInformation: v("warrantyInformation"), shippingInformation: v("shippingInformation"), returnPolicy: v("returnPolicy")};
    out.photos = p.photos.slice(0, 8); if (out.photos.length) { out.thumbnail = out.photos[0]; out.images = out.photos.slice(); }
    out.availabilityStatus = out.stock <= 0 ? "Out of Stock" : out.stock < 6 ? "Low Stock" : "In Stock";
    const now = new Date().toISOString(); out.meta = {...(p.meta || {}), updatedAt: now, ...(isNew ? {createdAt: now} : {})};
    const btn = e.submitter || $("#editForm button[type=submit]"); btn.disabled = true; btn.textContent = "Сохраняю…";
    try { if (!S.db) throw {code: "demo"}; await S.db.doc("products/" + out.id).set(out); closeLayers(); toast(isNew ? `«${out.title}» в каталоге` : "Изменения сохранены"); setTimeout(() => restart($(`tr[data-row="${out.id}"]`), "flash"), 150); }
    catch (err) { btn.disabled = false; btn.textContent = "Сохранить"; writeErr(err); }
  };
  showLayer(m);
}
function writeErr(err) {
  if (!S.db) toast("Демо-режим: база недоступна, изменения не сохраняются.", true);
  else if (err?.code === "invalid_argument") toast("Нет прав: менять каталог могут владелец и редакторы.", true);
  else if (err?.code === "quota_exceeded") toast("База заполнена: удалите ненужные товары.", true);
  else toast("Не удалось сохранить. Проверьте соединение и попробуйте снова.", true);
}
async function removeProducts(ids) {
  const one = ids.length === 1 ? S.products.get(ids[0]) : null;
  if (!(await ask(one ? "Удалить товар?" : `Удалить ${ids.length} товаров?`, one ? `«${one.title}» исчезнет из магазина у всех покупателей.` : "Выбранные товары исчезнут из магазина у всех покупателей."))) return;
  if (!S.db) { writeErr(); return; }
  closeLayers(); ids.forEach(id => $(`tr[data-row="${id}"]`)?.classList.add("gone")); await new Promise(r => setTimeout(r, reduce ? 0 : 450));
  let done = 0; for (const id of ids) { try { await S.db.doc("products/" + id).delete(); done++; S.sel.delete(id); } catch (err) { writeErr(err); $(`tr[data-row="${id}"]`)?.classList.remove("gone"); break; } }
  if (done) toast(done === 1 ? "Товар удалён" : `Удалено товаров: ${done}`);
}
async function restoreCatalog(mode, btn) {
  if (!S.db) { writeErr(); return; }
  try {
    if (btn) btn.disabled = true; const data = await (await fetch("catalog.json")).json(); const todo = data.products.filter(p => mode === "all" || !S.products.has(p.id));
    if (!todo.length) { toast("Все стартовые товары уже на месте"); return; }
    if (mode !== "all" && !(await ask(`Вернуть ${todo.length} товаров?`, "Удалённые стартовые товары снова появятся в магазине. Остальные правки сохранятся.", "Вернуть", "↺"))) return;
    const total = todo.length; let i = 0, ok = 0;
    const worker = async () => { while (i < todo.length) { const p = todo[i++]; try { await S.db.doc("products/" + p.id).set(p); ok++; } catch (err) { if (err?.code === "resource_exhausted" || err?.code === "unavailable") { await new Promise(r => setTimeout(r, 900)); todo.push(p); } else throw err; }
      const b = $("#restoreBar"); if (b) { b.hidden = false; b.firstElementChild.style.width = Math.min(100, ok / total * 100) + "%"; } } };
    await Promise.all([worker(), worker(), worker()]); toast(`Вернулось товаров: ${ok}`); confetti();
  } catch (err) { writeErr(err); } finally { if (btn) btn.disabled = false; const b = $("#restoreBar"); if (b) b.hidden = true; }
}
async function setOrderStatus(docId, oid, status) { const d = S.orders.find(x => x._id === docId); if (!d) return; try { await S.db.doc("orders/" + docId).update({orders: (d.orders || []).map(o => o.id === oid ? {...o, status} : o)}); toast(`Заказ #${oid}: ${STATUS[status]}`); } catch (err) { writeErr(err); } }

/* API console */
const EPS = [["/products", "все товары (по 30)"], ["/products/1", "один товар"], ["/products/search?q=мяч", "поиск"], ["/products?limit=10&skip=10", "пагинация"], ["/products/categories", "виды спорта"], ["/products/category/boxing", "товары категории"], ["/products?limit=5&select=title,price&sortBy=price&order=desc", "поля и сортировка"], ["/carts", "корзины"], ["/carts/1", "одна корзина"], ["/carts/user/42", "корзины пользователя"]];
let apiPath = "/products?limit=10&skip=10";
const aApi = () => head("API", "Эндпоинты в стиле dummyjson поверх живой базы магазина") + `<div class="api"><div class="eps">${EPS.map(([p, d]) => `<button class="ep" data-ep="${esc(p)}"><code>${esc(p)}</code><small>${d}</small></button>`).join("")}</div>
  <div class="console"><form class="req" id="apiForm"><span class="m">GET</span><input class="field" id="apiPath" value="${esc(apiPath)}" aria-label="Путь запроса"><button class="btn track">Отправить</button></form><div class="rmeta" id="apiMeta"></div><pre class="json" id="apiOut"></pre>
  <p class="note">Параметры как у dummyjson: limit, skip, select, sortBy, order, q. Ответ строится из той же базы, что видят магазин и тренерская.</p></div></div>`;
function api(path) {
  const u = new URL(path.trim() || "/", "https://zarba.local"), seg = u.pathname.split("/").filter(Boolean).map(decodeURIComponent), qp = u.searchParams, nf = m => ({status: 404, body: {message: m}});
  const list = (arr, key) => { const a = [...arr], sb = qp.get("sortBy"); if (sb) { const dir = qp.get("order") === "desc" ? -1 : 1; a.sort((x, y) => (typeof x[sb] === "string" ? String(x[sb]).localeCompare(String(y[sb])) : (x[sb] ?? 0) - (y[sb] ?? 0)) * dir); }
    const total = a.length, limit = qp.has("limit") ? Math.max(0, +qp.get("limit") || 0) : 30, skip = Math.max(0, +qp.get("skip") || 0); let items = limit === 0 ? a.slice(skip) : a.slice(skip, skip + limit);
    const sel = qp.get("select"); if (sel) { const f = sel.split(",").map(s => s.trim()); items = items.map(x => Object.fromEntries([["id", x.id], ...f.filter(k => k in x).map(k => [k, x[k]])])); }
    return {status: 200, body: {[key]: items, total, skip, limit: items.length}}; };
  if (seg[0] === "products") { const ps = all();
    if (!seg[1]) return list(ps, "products");
    if (seg[1] === "search") { const q = (qp.get("q") || "").toLowerCase(); return list(ps.filter(p => matchQ(p, q)), "products"); }
    if (seg[1] === "categories") return {status: 200, body: [...new Set(ps.map(p => p.category))].map(c => ({slug: c, name: catName(c), url: `/products/category/${c}`}))};
    if (seg[1] === "category-list") return {status: 200, body: [...new Set(ps.map(p => p.category))]};
    if (seg[1] === "category") return list(ps.filter(p => p.category === seg[2]), "products");
    const p = S.products.get(+seg[1]); return p ? {status: 200, body: p} : nf(`Product with id '${seg[1]}' not found`); }
  if (seg[0] === "carts") { const cs = [...S.carts].sort((a, b) => a.id - b.id); if (!seg[1]) return list(cs, "carts"); if (seg[1] === "user") return list(cs.filter(c => String(c.userId) === seg[2]), "carts"); const c = cs.find(x => x.id === +seg[1]); return c ? {status: 200, body: c} : nf(`Cart with id '${seg[1]}' not found`); }
  return nf(`Route not found: ${u.pathname}. Попробуйте /products или /carts`);
}
const hl = json => esc(json).replace(/(&quot;(?:\\.|[^&\\]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (m, s, c, b, n) => s ? (c ? `<span class="k">${s}</span>${c}` : `<span class="s">${s}</span>`) : b ? `<span class="b">${b}</span>` : `<span class="n">${n}</span>`);
function runApi(path, anim = true) {
  apiPath = path; const t0 = performance.now(), r = api(path), ms = (performance.now() - t0).toFixed(1), json = JSON.stringify(r.body, null, 2), out = $("#apiOut"); if (!out) return;
  out.innerHTML = hl(json.length > 120000 ? json.slice(0, 120000) + "\n… (обрезано)" : json); if (anim) restart(out, "anim");
  $("#apiMeta").innerHTML = `<b class="${r.status === 200 ? "ok" : "bad"}">${r.status} ${r.status === 200 ? "OK" : "Not Found"}</b><span>${ms} ms</span><span>${(new Blob([json]).size / 1024).toFixed(1)} KB</span><span>application/json</span>`;
}

/* admin events */
$("#adminMain").addEventListener("click", e => { const b = e.target.closest("button,th[data-sort]"); if (!b) return;
  if (b.dataset.edit) openEditor(+b.dataset.edit); else if (b.dataset.new !== undefined) openEditor(null); else if (b.dataset.del) removeProducts([+b.dataset.del]); else if (b.dataset.bulkdel !== undefined) removeProducts([...S.sel]);
  else if (b.dataset.clearsel !== undefined) { S.sel.clear(); renderAdmin(); } else if (b.dataset.restore) restoreCatalog(b.dataset.restore, b); else if (b.dataset.apage) { S.apage = +b.dataset.apage; renderAdmin(true); }
  else if (b.dataset.sort) { const f = b.dataset.sort; S.asort = S.asort[0] === f ? [f, -S.asort[1]] : [f, 1]; renderAdmin(true); } else if (b.dataset.ep) { $("#apiPath").value = b.dataset.ep; runApi(b.dataset.ep); } });
$("#adminMain").addEventListener("input", e => { if (e.target.id === "aq") { clearTimeout(qT); qT = setTimeout(() => { S.aq = e.target.value.trim(); S.apage = 1; renderAdmin(true); }, 200); } });
$("#adminMain").addEventListener("change", e => { const t = e.target;
  if (t.id === "acat") { S.acat = t.value; S.apage = 1; renderAdmin(true); } else if (t.id === "astatus") { S.astatus = t.value; S.apage = 1; renderAdmin(true); }
  else if (t.dataset.sel) { const id = +t.dataset.sel; t.checked ? S.sel.add(id) : S.sel.delete(id); renderAdmin(); } else if (t.id === "selAll") { $$("[data-sel]").forEach(c => { const id = +c.dataset.sel; t.checked ? S.sel.add(id) : S.sel.delete(id); }); renderAdmin(); }
  else if (t.dataset.status) { const [d, o] = t.dataset.status.split("|"); setOrderStatus(d, o, t.value); } });
$("#adminMain").addEventListener("submit", async e => {
  if (e.target.id === "apiForm") { e.preventDefault(); runApi($("#apiPath").value); }
  if (e.target.id === "loginForm") { e.preventDefault(); const ok = await S.db.login($("#tok").value); if (ok) { S.canEdit = true; subscribeOrders(); toast("Вы вошли как администратор"); renderAdmin(true); } else toast("Неверный пароль администратора", true); }
});

/* routing inside the admin panel */
function adminRoute(h) {
  h = h || "admin"; const a = $("#admin"); a.hidden = false; closeLayers();
  S.view = ({"admin-products": "products", "admin-orders": "orders", "admin-carts": "carts", "admin-api": "api"})[h] || "dash"; S.apage = 1; S.sel.clear(); renderAdmin(true); scrollTo(0, 0);
}
window.ZR_ADMIN = {route: adminRoute, render: () => renderAdmin()};
if (STANDALONE) {
  window.ZR_RENDER = () => renderAdmin();
  window.ZR_START = () => { adminRoute(location.hash.slice(1)); addEventListener("hashchange", () => adminRoute(location.hash.slice(1))); };
  boot();
}
