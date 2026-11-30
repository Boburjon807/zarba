/* TUGMA service panel (admin). Separate code from the store; needs core.js.
 * Entry is locked by a long access code: only its SHA-256 hash is stored, 5 wrong tries lock the panel for 60 s,
 * a session ends after 30 minutes without activity. In Claude, writes are additionally limited to the owner/editors by the database rules. */
"use strict";
const STANDALONE = !document.getElementById("store");
const DEFAULT_HASH = "952607fedd5d16708b92df071f593afb8e552385946006ba0b5a7bc8701e52bf";
const A = {view: "dash", page: 0, per: 15, q: "", cat: "", sort: "id:asc", sel: new Set(), unlocked: false, apiPath: "/products?limit=10&skip=10"};
const normCode = s => String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
async function sha256(s) { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join(""); }
async function codeHash() {
  if (S.mode === "artifact") { try { const d = await S.db.doc("settings/admin").get(); if (d.exists && d.data().hash) return d.data().hash; } catch {} }
  return ls.get("codeHash", DEFAULT_HASH);
}
function session() { try { return +sessionStorage.getItem("tugma:adm") > Date.now(); } catch { return false; } }
function touch() { try { sessionStorage.setItem("tugma:adm", String(Date.now() + 30 * 60 * 1000)); } catch {} }
function lockout() { return ls.get("lock", {n: 0, until: 0}); }

const ADMIN_HTML = `
  <div class="lock" id="lock">
    <div class="lock-card">
      <div class="lock-led led-t" id="lockLed">СЕРВИСНЫЙ РЕЖИМ</div>
      <h1>Вход для персонала</h1>
      <p>Введите код доступа. После 5 ошибок вход блокируется на минуту.</p>
      <form id="lockForm" autocomplete="off">
        <label class="sr" for="code">Код доступа</label>
        <input id="code" class="code" type="password" placeholder="TG-XXXX-XXXX-XXXX-XXXX" autocomplete="current-password" spellcheck="false">
        <div class="row"><label class="show"><input type="checkbox" id="showCode"> Показать код</label><button class="btn red" id="unlockBtn">Открыть</button></div>
      </form>
      <a class="back" href="\${STANDALONE ? "index.html" : "#"}">← Вернуться в магазин</a>
    </div>
  </div>
  <div class="svc" id="svc" hidden>
    <aside class="side">
      <div class="side-brand"><span class="logo-btn" aria-hidden="true"><i></i></span><div><b>TUGMA</b><small>сервисный режим</small></div></div>
      <a class="nav-a" href="#admin" data-view="dash">Обзор</a>
      <a class="nav-a" href="#admin-products" data-view="products">Товары</a>
      <a class="nav-a" href="#admin-carts" data-view="carts">Корзины</a>
      <a class="nav-a" href="#admin-orders" data-view="orders">Заказы</a>
      <a class="nav-a" href="#admin-api" data-view="api">API-консоль</a>
      <a class="nav-a" href="#admin-settings" data-view="settings">Код доступа</a>
      <div class="sp"></div>
      <div class="who" id="who"></div>
      <button class="btn sm ghost" id="logout">Выйти</button>
      <a class="nav-a" href="\${STANDALONE ? "index.html" : "#"}">← В магазин</a>
    </aside>
    <section class="main" id="aMain"></section>
  </div>`;
(function mount() {
  let a = $("#admin"); if (!a) { a = document.createElement("div"); a.id = "admin"; document.body.prepend(a); }
  a.innerHTML = ADMIN_HTML.replaceAll("${STANDALONE ? \"index.html\" : \"#\"}", STANDALONE ? (window.TG_ROOT ? window.TG_ROOT : "index.html") : "#");
})();

/* ---------- lock screen ---------- */
async function tryUnlock(e) {
  e.preventDefault(); const lk = lockout(), led = $("#lockLed"), inp = $("#code");
  if (lk.until > Date.now()) { led.textContent = `БЛОКИРОВКА · ${Math.ceil((lk.until - Date.now()) / 1000)} С`; restart($(".lock-card"), "shake"); return; }
  const ok = (await sha256(normCode(inp.value))) === (await codeHash());
  if (!ok) {
    lk.n++; if (lk.n >= 5) { lk.until = Date.now() + 60000; lk.n = 0; } ls.set("lock", lk);
    led.textContent = lk.until > Date.now() ? "БЛОКИРОВКА · 60 С" : `НЕВЕРНЫЙ КОД · ОСТАЛОСЬ ${5 - lk.n}`; restart($(".lock-card"), "shake"); inp.select(); return;
  }
  ls.set("lock", {n: 0, until: 0}); touch(); inp.value = ""; led.textContent = "ДОСТУП РАЗРЕШЁН"; restart($(".lock-card"), "granted");
  setTimeout(() => showPanel(), reduce ? 0 : 650);
}
function showLock() { A.unlocked = false; $("#lock").hidden = false; $("#svc").hidden = true; setTimeout(() => $("#code")?.focus(), 50); }
function showPanel() { A.unlocked = true; $("#lock").hidden = true; $("#svc").hidden = false; render(true); }
$("#lockForm").addEventListener("submit", tryUnlock);
$("#showCode").addEventListener("change", e => { $("#code").type = e.target.checked ? "text" : "password"; });
$("#logout").addEventListener("click", () => { try { sessionStorage.removeItem("tugma:adm"); } catch {} showLock(); });
["click", "keydown"].forEach(ev => addEventListener(ev, () => { if (A.unlocked) touch(); }));
setInterval(() => { if (A.unlocked && !session()) { showLock(); toast("Сессия закончилась, введите код снова"); } }, 15000);

/* ---------- views ---------- */
const head = (t, sub, acts = "") => `<div class="ph"><div><h1>${t}</h1><p>${sub}</p></div><div class="row">${acts}</div></div>`;
const apiNote = r => `<span class="apinote ${r.status >= 200 && r.status < 300 ? "ok" : "bad"}">${esc(r.method)} ${esc(r.path)} → ${r.status} · ${r.ms} ms</span>`;
let rTok = 0;
async function render(anim) {
  if (!A.unlocked || $("#admin").hidden) return;
  $$(".nav-a[data-view]").forEach(a => a.classList.toggle("on", a.dataset.view === A.view));
  $("#who").innerHTML = `<b>${S.mode === "live" ? "Живой API" : S.mode === "artifact" ? "База Claude" : "Локальная копия"}</b><br>${S.mode === "artifact" ? (S.canEdit ? "можно менять каталог" : "только просмотр: менять могут владелец и редакторы") : "правки сохраняются в этом браузере"}`;
  const tok = ++rTok, html = await ({dash: vDash, products: vProducts, carts: vCarts, orders: vOrders, api: vApi, settings: vSettings})[A.view](anim);
  if (tok !== rTok) return;
  const f = document.activeElement?.id, caret = document.activeElement?.selectionStart;
  $("#aMain").innerHTML = html;
  if (f && $("#" + f)?.closest("#aMain")) { const el = $("#" + f); el.focus(); try { el.setSelectionRange(caret, caret); } catch {} }
  if (A.view === "api") paintLog();
}
async function vDash() {
  const [all, cats, carts] = await Promise.all([API.products({limit: 0, select: "title,price,discountPercentage,stock,category,rating,thumbnail,images"}), API.categories(), API.carts({limit: 0})]);
  const ps = all.data.products || [], units = ps.reduce((a, p) => a + (p.stock || 0), 0), value = ps.reduce((a, p) => a + finalPrice(p) * (p.stock || 0), 0), low = ps.filter(p => p.stock < 10);
  const by = {}; ps.forEach(p => by[p.category] = (by[p.category] || 0) + 1); const rows = Object.entries(by).sort((a, b) => b[1] - a[1]), max = rows[0]?.[1] || 1;
  const cs = carts.data.carts || [], rev = cs.reduce((a, c) => a + c.discountedTotal, 0);
  return head("Обзор", `Данные получены через API · ${esc(API.base())}`) + `<div class="kpis">
    <div class="kpi" style="--i:0"><span>Товаров</span><b class="led-t">${all.data.total}</b><small>GET /products</small></div>
    <div class="kpi" style="--i:1"><span>Категорий</span><b class="led-t">${(cats.data || []).length}</b><small>GET /products/categories</small></div>
    <div class="kpi" style="--i:2"><span>Единиц на складе</span><b class="led-t">${units.toLocaleString("ru-RU")}</b><small>сумма stock</small></div>
    <div class="kpi" style="--i:3"><span>Стоимость склада</span><b class="led-t">${value >= 1e6 ? "$" + (value / 1e6).toFixed(2) + "M" : money(value)}</b><small>с учётом скидок</small></div>
    <div class="kpi" style="--i:4"><span>Корзин</span><b class="led-t">${carts.data.total}</b><small>на ${money(rev)}</small></div></div>
    <div class="panels"><div class="panel"><h2>Товары по категориям</h2><div class="bars">${rows.map(([k, n], i) => `<div class="bar"><span>${esc(catName(k))}</span><div class="track"><i style="width:${n / max * 100}%;--i:${i}"></i></div><b>${n}</b></div>`).join("")}</div></div>
      <div class="panel"><h2>Заканчиваются (меньше 10)</h2><div class="mini">${low.slice(0, 10).map(p => `<div class="mrow"><img src="${esc(imgSrc(p.thumbnail || p.images?.[0]))}" alt=""><div><b>${esc(p.title)}</b><small>${esc(catName(p.category))}</small></div><span class="pill ${p.stock <= 0 ? "out" : "low"}">${p.stock} шт.</span></div>`).join("") || "<p>Всего хватает</p>"}</div></div></div>`;
}
async function vProducts(anim) {
  const [sb, ord] = A.sort.split(":"), o = {limit: A.per, skip: A.page * A.per, sortBy: sb, order: ord};
  const r = A.q ? await API.search(A.q, o) : A.cat ? await API.byCategory(A.cat, o) : await API.products(o);
  const cats = (await API.categories()).data || [];
  const {products = [], total = 0} = r.data || {}, pages = Math.max(1, Math.ceil(total / A.per));
  const ar = f => sb === f ? (ord === "asc" ? " ↑" : " ↓") : "", allSel = products.length && products.every(p => A.sel.has(p.id)), ro = S.mode === "artifact" && !S.canEdit;
  return head("Товары", `${total} товаров · ${apiNote(r)}`, ro ? "" : `<button class="btn red" data-new>+ Новый товар</button>`) + `
    <div class="filters"><input class="field" id="aq" type="search" placeholder="Поиск через /products/search?q=…" value="${esc(A.q)}">
      <select class="field" id="acat"><option value="">Все категории</option>${cats.map(c => `<option value="${esc(c.slug)}" ${A.cat === c.slug ? "selected" : ""}>${esc(catName(c.slug))}</option>`).join("")}</select></div>
    ${A.sel.size && !ro ? `<div class="bulk"><b>Выбрано: ${A.sel.size}</b><button class="btn sm ghost" data-clearsel>Снять выбор</button><button class="btn sm red" data-bulkdel>Удалить выбранные</button></div>` : ""}
    <div class="tbl"><table><thead><tr>${ro ? "" : `<th><input type="checkbox" id="selAll" ${allSel ? "checked" : ""} aria-label="Выбрать все"></th>`}<th data-sort="id">ID${ar("id")}</th><th data-sort="title">Товар${ar("title")}</th><th>Категория</th>
      <th data-sort="price">Цена${ar("price")}</th><th data-sort="discountPercentage">Скидка${ar("discountPercentage")}</th><th data-sort="stock">Остаток${ar("stock")}</th><th data-sort="rating">Рейтинг${ar("rating")}</th><th></th></tr></thead>
    <tbody>${products.map((p, i) => `<tr data-row="${p.id}" class="${anim ? "enter" : ""}" style="--i:${i}">${ro ? "" : `<td><input type="checkbox" data-sel="${p.id}" ${A.sel.has(p.id) ? "checked" : ""} aria-label="Выбрать"></td>`}
      <td class="mono">${p.id}</td><td><div class="cp"><img src="${esc(imgSrc(p.thumbnail || p.images?.[0]))}" alt=""><div><b>${esc(p.title)}</b><small>${esc(p.brand || "—")} · ${esc(p.sku || "")}</small></div></div></td>
      <td>${esc(catName(p.category))}</td><td class="mono">${money(p.price)}</td><td class="mono">${p.discountPercentage ? (+p.discountPercentage).toFixed(1) + "%" : "—"}</td>
      <td><span class="pill ${p.stock <= 0 ? "out" : p.stock < 10 ? "low" : "ok"}">${p.stock}</span></td><td class="mono">${(+p.rating || 0).toFixed(2)}</td>
      <td><div class="racts"><button class="btn sm" data-edit="${p.id}">${ro ? "Открыть" : "Изменить"}</button>${ro ? "" : `<button class="btn sm red" data-del="${p.id}" aria-label="Удалить">✕</button>`}</div></td></tr>`).join("") || `<tr><td colspan="9" class="emptyc">Ничего не найдено</td></tr>`}</tbody></table></div>
    <div class="pager"><button class="btn sm" data-pg="-1" ${A.page === 0 ? "disabled" : ""}>←</button><span class="mono">limit=${A.per} · skip=${A.page * A.per} · страница ${A.page + 1}/${pages}</span><button class="btn sm" data-pg="1" ${A.page >= pages - 1 ? "disabled" : ""}>→</button></div>`;
}
async function vCarts() {
  const r = await API.carts({limit: 12, skip: A.page * 12}), {carts = [], total = 0} = r.data || {}, pages = Math.max(1, Math.ceil(total / 12));
  return head("Корзины", `${total} корзин · ${apiNote(r)}`) + `<div class="receipts">${carts.map((c, i) => `<div class="receipt print" style="--i:${i}"><h4>КОРЗИНА №${c.id}</h4><div class="ln"><span>userId</span><span>${c.userId}</span></div><hr>
    ${c.products.map(p => `<div class="ln"><span>${esc(p.title)} ×${p.quantity}</span><span>${money(p.discountedTotal)}</span></div>`).join("")}<hr><div class="ln"><span>total</span><span>${money(c.total)}</span></div><div class="ln tot"><span>discountedTotal</span><span>${money(c.discountedTotal)}</span></div></div>`).join("")}</div>
    <div class="pager"><button class="btn sm" data-pg="-1" ${A.page === 0 ? "disabled" : ""}>←</button><span class="mono">limit=12 · skip=${A.page * 12} · ${A.page + 1}/${pages}</span><button class="btn sm" data-pg="1" ${A.page >= pages - 1 ? "disabled" : ""}>→</button></div>`;
}
async function vOrders() {
  await new Promise(res => subscribeOrders(res));
  const rows = S.orders.flatMap(d => (d.orders || []).map(o => ({...o, _doc: d._id}))).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return head("Заказы", S.mode === "artifact" ? "Заказы всех покупателей из общей базы" : "Заказы, оформленные в этом браузере") +
    (rows.length ? `<div class="tbl"><table><thead><tr><th>Чек</th><th>Покупатель</th><th>Товары</th><th>Сумма</th></tr></thead><tbody>${rows.map((o, i) => `<tr class="enter" style="--i:${i}"><td class="mono">${esc(o.id)}<br><small>${new Date(o.date).toLocaleString("ru-RU")}</small></td><td><b>${esc(o.name)}</b><br><small>${esc(o.phone)}</small></td><td>${(o.items || []).map(it => `${esc(it.title)} ×${esc(it.quantity)}`).join("<br>")}</td><td class="mono"><b>${money(o.discountedTotal)}</b></td></tr>`).join("")}</tbody></table></div>`
      : `<div class="panel emptyc">Заказов пока нет. Оформите покупку в магазине, и она появится здесь.</div>`);
}
const EPS_A = [["GET", "/products"], ["GET", "/products/1"], ["GET", "/products/search?q=phone"], ["GET", "/products?limit=10&skip=10"], ["GET", "/products/categories"], ["GET", "/products/category/smartphones"], ["GET", "/products?limit=5&select=title,price&sortBy=price&order=desc"], ["GET", "/carts"], ["GET", "/carts/1"], ["GET", "/carts/user/33"]];
async function vApi() {
  return head("API-консоль", `Источник: <span class="mono">${esc(API.base())}</span>`) + `<div class="api">
    <div class="eps">${EPS_A.map(([m, p]) => `<button class="ep" data-ep="${esc(p)}"><code><b>${m}</b> ${esc(p)}</code></button>`).join("")}</div>
    <div class="console"><form class="req" id="apiForm"><span class="m">GET</span><input class="field mono" id="apiPath" value="${esc(A.apiPath)}" aria-label="Путь запроса"><button class="btn red">Отправить</button></form>
      <div class="api-meta" id="apiMeta"></div><pre class="json" id="apiOut">Выберите запрос слева или введите свой.</pre>
      <h2 class="sub">Журнал запросов этой сессии</h2><div class="log" id="apiLog"></div></div></div>`;
}
function paintLog() { const el = $("#apiLog"); if (!el) return; el.innerHTML = API.log.slice(0, 25).map(e => `<div class="lg"><span class="mono ${e.status >= 200 && e.status < 300 ? "ok" : "bad"}">${e.status}</span><span class="mono">${esc(e.method)} ${esc(e.path)}</span><small>${e.ms} ms · ${esc(e.at)}</small></div>`).join("") || `<small>Пока пусто</small>`; }
API.onLog = () => { if (A.view === "api") paintLog(); };
async function runApi(path) {
  A.apiPath = path; const r = await API.req("GET", path), json = JSON.stringify(r.data, null, 2);
  const hl2 = s => esc(s).replace(/(&quot;(?:\\.|[^&\\]|&(?!quot;))*?&quot;)(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g, (m, s1, c, b, n) => s1 ? (c ? `<span class="k">${s1}</span>${c}` : `<span class="s">${s1}</span>`) : b ? `<span class="b">${b}</span>` : `<span class="n">${n}</span>`);
  $("#apiOut").innerHTML = hl2(json.length > 120000 ? json.slice(0, 120000) + "\n…" : json); restart($("#apiOut"), "flash");
  $("#apiMeta").innerHTML = `<b class="${r.status === 200 ? "ok" : "bad"}">${r.status}</b><span>${r.ms} ms</span><span>${(new Blob([json]).size / 1024).toFixed(1)} KB</span><span>${S.mode === "live" ? "https://dummyjson.com" : "локально"}${esc(path)}</span>`;
}
async function vSettings() {
  return head("Код доступа", "Смена кода для входа в сервисный режим") + `<form class="panel setform" id="codeForm">
    <label class="lbl">Текущий код<input class="field mono" id="cOld" type="password" required autocomplete="current-password"></label>
    <label class="lbl">Новый код<input class="field mono" id="cNew" type="password" required minlength="12" autocomplete="new-password" placeholder="не короче 12 символов, буквы и цифры"></label>
    <label class="lbl">Новый код ещё раз<input class="field mono" id="cNew2" type="password" required autocomplete="new-password"></label>
    <button class="btn red">Сменить код</button>
    <p class="note">${S.mode === "artifact" ? "Новый код сохраняется в базе и действует для всех администраторов." : "Новый код сохраняется в этом браузере."} Храните его в надёжном месте: восстановить код нельзя.</p></form>`;
}

/* ---------- product editor (POST /products/add, PUT /products/:id) ---------- */
async function openEditor(id) {
  const isNew = id == null, ro = S.mode === "artifact" && !S.canEdit;
  const p = isNew ? {title: "", description: "", category: "smartphones", price: 99.99, discountPercentage: 0, rating: 4.5, stock: 20, tags: [], brand: "", sku: "", weight: 1, dimensions: {width: 10, height: 10, depth: 10},
    warrantyInformation: "1 year warranty", shippingInformation: "Ships in 1-2 business days", returnPolicy: "30 days return policy", minimumOrderQuantity: 1, images: [], reviews: []} : (await API.product(id)).data;
  if (!p || p.message) { toast("Товар не найден", true); return; }
  const cats = (await API.categories()).data || [], m = $("#modal"); let ims = [...(p.images || [])];
  const F = (k, l, type = "text", cls = "", at = "") => { const v = k.includes(".") ? k.split(".").reduce((o, x) => o?.[x], p) : p[k]; return `<label class="lbl ${cls}">${l}<input class="field" id="f_${k.replace(".", "_")}" type="${type}" value="${esc(v ?? "")}" ${at} ${ro ? "disabled" : ""}></label>`; };
  const paintIms = () => { $("#imList").innerHTML = ims.map((u, i) => `<div class="imi"><img src="${esc(imgSrc(u))}" alt=""><div class="row">${ro ? "" : `<button type="button" class="btn sm" data-iml="${i}" aria-label="Левее">←</button><button type="button" class="btn sm" data-imr="${i}" aria-label="Правее">→</button><button type="button" class="btn sm red" data-imx="${i}" aria-label="Убрать">✕</button>`}</div></div>`).join("") || `<small>Фото нет</small>`; };
  m.innerHTML = `<button class="x" data-close aria-label="Закрыть">✕</button><form class="form" id="editForm"><h2>${isNew ? "Новый товар · POST /products/add" : `Товар #${p.id} · PUT /products/${p.id}`}</h2>
    <div class="s4 photos"><div class="lbl">Фото с ракурсами (первое главное)</div><div class="imlist" id="imList"></div>
      ${ro ? "" : `<div class="row"><input class="field" id="imUrl" placeholder="Ссылка на фото https://cdn.dummyjson.com/…" style="flex:1;min-width:200px"><button type="button" class="btn sm" id="imAdd">Добавить ссылку</button>${S.mode === "artifact" ? `<label class="btn sm upl">Загрузить фото<input type="file" id="imFile" accept="image/png,image/jpeg,image/webp" multiple></label>` : ""}</div><small id="imNote"></small>`}</div>
    ${F("title", "Название (title)", "text", "s2", "required maxlength=140")}${F("brand", "Бренд (brand)")}
    <label class="lbl">Категория (category)<select class="field" id="f_category" ${ro ? "disabled" : ""}>${cats.map(c => `<option value="${esc(c.slug)}" ${p.category === c.slug ? "selected" : ""}>${esc(catName(c.slug))}</option>`).join("")}</select></label>
    ${F("price", "Цена (price)", "number", "", 'step="0.01" min="0" required')}${F("discountPercentage", "Скидка % (discountPercentage)", "number", "", 'step="0.01" min="0" max="90"')}${F("stock", "Остаток (stock)", "number", "", 'step="1" min="0" required')}${F("rating", "Рейтинг (rating)", "number", "", 'step="0.01" min="0" max="5"')}
    <label class="lbl s4">Описание (description)<textarea class="field" id="f_description" rows="3" ${ro ? "disabled" : ""}>${esc(p.description)}</textarea></label>
    ${F("sku", "Артикул (sku)")}${F("weight", "Вес (weight)", "number", "", 'step="0.01"')}${F("minimumOrderQuantity", "Мин. заказ", "number", "", 'step="1" min="1"')}<label class="lbl">Теги через запятую<input class="field" id="f_tags" value="${esc((p.tags || []).join(", "))}" ${ro ? "disabled" : ""}></label>
    ${F("dimensions.width", "Ширина", "number", "", 'step="0.01"')}${F("dimensions.height", "Высота", "number", "", 'step="0.01"')}${F("dimensions.depth", "Глубина", "number", "", 'step="0.01"')}${F("warrantyInformation", "Гарантия")}
    ${F("shippingInformation", "Доставка", "text", "s2")}${F("returnPolicy", "Возврат", "text", "s2")}
    <div class="ffoot">${!isNew && !ro ? `<button type="button" class="btn red" data-del="${p.id}" style="margin-right:auto">Удалить · DELETE</button>` : ""}<button type="button" class="btn ghost" data-close>${ro ? "Закрыть" : "Отмена"}</button>${ro ? "" : `<button class="btn red" type="submit">${isNew ? "Создать" : "Сохранить"}</button>`}</div></form>`;
  paintIms();
  m.onclick = async e => { const b = e.target.closest("button"); if (!b) return; const sw = (i, j) => { if (j < 0 || j >= ims.length) return; [ims[i], ims[j]] = [ims[j], ims[i]]; paintIms(); };
    if (b.dataset.close !== undefined) closeLayers(); else if (b.dataset.del) await removeIds([+b.dataset.del]);
    else if (b.dataset.iml) sw(+b.dataset.iml, +b.dataset.iml - 1); else if (b.dataset.imr) sw(+b.dataset.imr, +b.dataset.imr + 1); else if (b.dataset.imx) { ims.splice(+b.dataset.imx, 1); paintIms(); }
    else if (b.id === "imAdd") { const u = $("#imUrl").value.trim(); if (/^https:\/\//.test(u)) { ims.push(u); $("#imUrl").value = ""; paintIms(); } else $("#imNote").textContent = "Нужна ссылка, начинающаяся с https://"; } };
  const fi = $("#imFile");
  if (fi) fi.onchange = async () => { const assets = await window.claude?.use("assets"); if (!assets) { $("#imNote").textContent = "Загрузка доступна владельцу и редакторам"; return; }
    for (const f of fi.files) { $("#imNote").textContent = "Загружаю " + f.name + "…"; try { const r = await assets.upload(f); ims.push(r.url); paintIms(); } catch (err) { $("#imNote").textContent = "Ошибка загрузки: " + (err?.code || err); } } $("#imNote").textContent = "Готово. Нажмите «Сохранить»."; fi.value = ""; };
  $("#editForm").onsubmit = async e => {
    e.preventDefault(); if (ro) return; const v = k => $("#f_" + k).value, n = k => Number(v(k));
    const body = {title: v("title").trim(), brand: v("brand").trim(), category: v("category"), price: n("price"), discountPercentage: n("discountPercentage") || 0, stock: Math.round(n("stock")), rating: n("rating") || 0,
      description: v("description").trim(), sku: v("sku").trim(), weight: n("weight") || 0, minimumOrderQuantity: Math.max(1, Math.round(n("minimumOrderQuantity")) || 1), tags: v("tags").split(",").map(t => t.trim()).filter(Boolean).slice(0, 12),
      dimensions: {width: n("dimensions_width") || 0, height: n("dimensions_height") || 0, depth: n("dimensions_depth") || 0}, warrantyInformation: v("warrantyInformation"), shippingInformation: v("shippingInformation"), returnPolicy: v("returnPolicy"),
      images: ims, thumbnail: ims[0] || p.thumbnail || ""};
    const r = isNew ? await API.add(body) : await API.update(p.id, body);
    if (r.status >= 200 && r.status < 300) { closeLayers(); toast(`${isNew ? "POST /products/add" : "PUT /products/" + p.id} → ${r.status}`); render(); setTimeout(() => restart($(`tr[data-row="${r.data.id}"]`), "flash"), 300); }
    else toast(`Ошибка ${r.status}: ${r.data?.message || ""}`, true);
  };
  showLayer(m, true);
}
async function removeIds(ids) {
  if (!(await ask(ids.length > 1 ? `Удалить ${ids.length} товаров?` : `Удалить товар #${ids[0]}?`, "Товар исчезнет из автомата. Запрос: DELETE /products/:id"))) return;
  closeLayers(); ids.forEach(id => $(`tr[data-row="${id}"]`)?.classList.add("gone")); await new Promise(r => setTimeout(r, reduce ? 0 : 420));
  let ok = 0; for (const id of ids) { const r = await API.remove(id); if (r.status === 200) { ok++; A.sel.delete(id); } else { toast(`DELETE /products/${id} → ${r.status}`, true); break; } }
  if (ok) toast(`Удалено: ${ok} · DELETE → 200`); render();
}

/* ---------- events ---------- */
$("#aMain").addEventListener("click", e => { const b = e.target.closest("button,th[data-sort]"); if (!b) return;
  if (b.dataset.edit) openEditor(+b.dataset.edit); else if (b.dataset.new !== undefined) openEditor(null); else if (b.dataset.del) removeIds([+b.dataset.del]);
  else if (b.dataset.bulkdel !== undefined) removeIds([...A.sel]); else if (b.dataset.clearsel !== undefined) { A.sel.clear(); render(); }
  else if (b.dataset.pg) { A.page = Math.max(0, A.page + +b.dataset.pg); render(true); }
  else if (b.dataset.sort) { const f = b.dataset.sort, [s, o] = A.sort.split(":"); A.sort = s === f ? `${f}:${o === "asc" ? "desc" : "asc"}` : `${f}:asc`; A.page = 0; render(true); }
  else if (b.dataset.ep) { $("#apiPath").value = b.dataset.ep; runApi(b.dataset.ep); } });
let aqT;
$("#aMain").addEventListener("input", e => { if (e.target.id === "aq") { clearTimeout(aqT); aqT = setTimeout(() => { A.q = e.target.value.trim(); A.cat = ""; A.page = 0; render(true); }, 300); } });
$("#aMain").addEventListener("change", e => { const t = e.target;
  if (t.id === "acat") { A.cat = t.value; A.q = ""; A.page = 0; render(true); }
  else if (t.dataset.sel) { const id = +t.dataset.sel; t.checked ? A.sel.add(id) : A.sel.delete(id); render(); }
  else if (t.id === "selAll") { $$("[data-sel]").forEach(c => { const id = +c.dataset.sel; t.checked ? A.sel.add(id) : A.sel.delete(id); }); render(); } });
$("#aMain").addEventListener("submit", async e => { e.preventDefault();
  if (e.target.id === "apiForm") runApi($("#apiPath").value.trim());
  if (e.target.id === "codeForm") {
    const old = normCode($("#cOld").value), nw = $("#cNew").value, nw2 = $("#cNew2").value;
    if ((await sha256(old)) !== (await codeHash())) { toast("Текущий код неверный", true); return; }
    if (nw !== nw2) { toast("Новые коды не совпадают", true); return; }
    const n = normCode(nw); if (n.length < 12 || !/[A-Z]/.test(n) || !/[0-9]/.test(n)) { toast("Код: не короче 12 символов, буквы и цифры", true); return; }
    const h = await sha256(n);
    try { if (S.mode === "artifact") await S.db.doc("settings/admin").set({hash: h, updatedAt: new Date().toISOString()}); else ls.set("codeHash", h); toast("Код доступа изменён"); e.target.reset(); }
    catch { toast("Не удалось сохранить: нужны права редактора", true); }
  } });

/* ---------- routing ---------- */
function adminRoute(h) {
  $("#admin").hidden = false; closeLayers();
  A.view = ({"admin-products": "products", "admin-carts": "carts", "admin-orders": "orders", "admin-api": "api", "admin-settings": "settings"})[h] || "dash"; A.page = 0; A.sel.clear();
  if (session()) { if (!A.unlocked) showPanel(); else render(true); } else showLock();
  scrollTo(0, 0);
}
window.TG_ADMIN = {route: adminRoute};
API.onChange(() => { if (A.unlocked && ["dash", "products"].includes(A.view)) render(); });
if (STANDALONE) boot(() => { adminRoute(location.hash.slice(1)); addEventListener("hashchange", () => adminRoute(location.hash.slice(1))); });
