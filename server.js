// ZARBA backend: zero-dependency Node.js server (Node 18+).
// Serves the storefront/admin (index.html) and a dummyjson-style REST API under /api.
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN || "zarba-admin";
const ROOT = __dirname, DB_FILE = path.join(ROOT, "data", "db.json"), UPLOADS = path.join(ROOT, "uploads");

function load() {
  if (fs.existsSync(DB_FILE)) return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  const seed = JSON.parse(fs.readFileSync(path.join(ROOT, "catalog.json"), "utf8"));
  return {products: seed.products, carts: seed.carts, orders: {}};
}
let db = load();
let saveTimer = null;
function save() { clearTimeout(saveTimer); saveTimer = setTimeout(() => { fs.mkdirSync(path.dirname(DB_FILE), {recursive: true}); fs.writeFileSync(DB_FILE, JSON.stringify(db)); }, 200); }

const send = (res, status, body, headers = {}) => { res.writeHead(status, {"Content-Type": "application/json; charset=utf-8", "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "Content-Type, X-Admin-Token", "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS", ...headers}); res.end(JSON.stringify(body)); };
const isAdmin = req => req.headers["x-admin-token"] === ADMIN_TOKEN;
const readBody = req => new Promise((ok, bad) => { let d = ""; req.on("data", c => { d += c; if (d.length > 25e6) { bad(new Error("too large")); req.destroy(); } }); req.on("end", () => { try { ok(d ? JSON.parse(d) : {}); } catch (e) { bad(e); } }); });
const match = (p, q) => [p.title, p.description, p.brand, p.category, p.color, ...(p.tags || [])].join(" ").toLowerCase().includes(q.toLowerCase());

function list(arr, key, qp) {
  let a = [...arr]; const sb = qp.get("sortBy");
  if (sb) { const dir = qp.get("order") === "desc" ? -1 : 1; a.sort((x, y) => (typeof x[sb] === "string" ? String(x[sb]).localeCompare(String(y[sb])) : (x[sb] ?? 0) - (y[sb] ?? 0)) * dir); }
  const total = a.length, limit = qp.has("limit") ? Math.max(0, +qp.get("limit") || 0) : 30, skip = Math.max(0, +qp.get("skip") || 0);
  let items = limit === 0 ? a.slice(skip) : a.slice(skip, skip + limit);
  const sel = qp.get("select"); if (sel) { const f = sel.split(",").map(s => s.trim()); items = items.map(x => Object.fromEntries([["id", x.id], ...f.filter(k => k in x).map(k => [k, x[k]])])); }
  return {[key]: items, total, skip, limit: items.length};
}
function cleanProduct(b, id, prev = {}) {
  const p = {...prev, ...b, id};
  p.price = Number(p.price) || 0; p.discountPercentage = Number(p.discountPercentage) || 0; p.stock = Math.max(0, Math.round(Number(p.stock) || 0)); p.rating = Math.min(5, Math.max(0, Number(p.rating) || 0));
  p.title = String(p.title || "Без названия").slice(0, 160); p.availabilityStatus = p.stock <= 0 ? "Out of Stock" : p.stock < 6 ? "Low Stock" : "In Stock";
  p.meta = {...(prev.meta || {}), ...(p.meta || {}), updatedAt: new Date().toISOString()}; if (!p.meta.createdAt) p.meta.createdAt = p.meta.updatedAt;
  return p;
}

async function api(req, res, url) {
  const seg = url.pathname.replace(/^\/api/, "").split("/").filter(Boolean).map(decodeURIComponent), qp = url.searchParams, m = req.method;
  if (m === "OPTIONS") return send(res, 204, {});
  if (seg[0] === "health") return send(res, 200, {ok: true, products: db.products.length});
  if (seg[0] === "auth") return send(res, isAdmin(req) ? 200 : 401, {ok: isAdmin(req)});
  if (seg[0] === "products") {
    const P = db.products;
    if (m === "GET") {
      if (!seg[1]) return send(res, 200, list(P, "products", qp));
      if (seg[1] === "search") return send(res, 200, list(P.filter(p => match(p, qp.get("q") || "")), "products", qp));
      if (seg[1] === "categories") return send(res, 200, [...new Set(P.map(p => p.category))].map(c => ({slug: c, url: `/api/products/category/${c}`})));
      if (seg[1] === "category-list") return send(res, 200, [...new Set(P.map(p => p.category))]);
      if (seg[1] === "category") return send(res, 200, list(P.filter(p => p.category === seg[2]), "products", qp));
      const p = P.find(x => x.id === +seg[1]); return p ? send(res, 200, p) : send(res, 404, {message: `Product with id '${seg[1]}' not found`});
    }
    if (!isAdmin(req)) return send(res, 401, {message: "Admin token required (X-Admin-Token header)"});
    const body = await readBody(req);
    if (m === "POST" && seg[1] === "add") { const id = Math.max(0, ...P.map(p => p.id)) + 1; const p = cleanProduct(body, id); P.push(p); save(); return send(res, 201, p); }
    const id = +seg[1], i = P.findIndex(x => x.id === id);
    if (m === "PUT" || m === "PATCH") { if (!id) return send(res, 400, {message: "Bad id"}); const p = cleanProduct(body, id, i >= 0 ? P[i] : {}); if (i >= 0) P[i] = p; else P.push(p); save(); return send(res, 200, p); }
    if (m === "DELETE") { if (i < 0) return send(res, 404, {message: `Product with id '${id}' not found`}); const [p] = P.splice(i, 1); save(); return send(res, 200, {...p, isDeleted: true, deletedOn: new Date().toISOString()}); }
  }
  if (seg[0] === "carts" && m === "GET") {
    const C = db.carts;
    if (!seg[1]) return send(res, 200, list(C, "carts", qp));
    if (seg[1] === "user") return send(res, 200, list(C.filter(c => String(c.userId) === seg[2]), "carts", qp));
    const c = C.find(x => x.id === +seg[1]); return c ? send(res, 200, c) : send(res, 404, {message: `Cart with id '${seg[1]}' not found`});
  }
  if (seg[0] === "orders") {
    if (m === "GET" && !seg[1]) { if (!isAdmin(req)) return send(res, 401, {message: "Admin token required"}); return send(res, 200, Object.entries(db.orders).map(([uid, d]) => ({_id: uid, ...d}))); }
    const uid = String(seg[1] || "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 64); if (!uid) return send(res, 400, {message: "Bad user id"});
    if (m === "GET") return db.orders[uid] ? send(res, 200, db.orders[uid]) : send(res, 404, {message: "No orders"});
    if (m === "PUT" || m === "PATCH") {
      const body = await readBody(req); const orders = Array.isArray(body.orders) ? body.orders.slice(-50) : [];
      const prev = db.orders[uid]?.orders || [];
      // customers may only add orders; changing status of existing ones needs admin
      const final = isAdmin(req) ? orders : orders.map(o => { const old = prev.find(x => x.id === o.id); return old ? {...o, status: old.status} : {...o, status: "new"}; });
      db.orders[uid] = {uid, orders: final, updatedAt: new Date().toISOString()}; save(); return send(res, 200, db.orders[uid]);
    }
  }
  if (seg[0] === "upload" && m === "POST") {
    if (!isAdmin(req)) return send(res, 401, {message: "Admin token required"});
    const {data} = await readBody(req); const mt = /^data:image\/(png|jpeg|webp);base64,(.+)$/.exec(String(data || ""));
    if (!mt) return send(res, 400, {message: "Send {data: 'data:image/png|jpeg|webp;base64,...'}"});
    fs.mkdirSync(UPLOADS, {recursive: true}); const name = crypto.randomBytes(8).toString("hex") + "." + (mt[1] === "jpeg" ? "jpg" : mt[1]);
    fs.writeFileSync(path.join(UPLOADS, name), Buffer.from(mt[2], "base64")); return send(res, 201, {url: "/uploads/" + name});
  }
  return send(res, 404, {message: `Route not found: ${url.pathname}`});
}

// index.html is written as page content; wrap it in a document shell when serving
const SHELL_TOP = '<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><style>:root{padding-top:env(safe-area-inset-top);padding-bottom:env(safe-area-inset-bottom)}body{margin:0}[hidden]{display:none!important}</style></head><body>';
const TYPES = {".html": "text/html; charset=utf-8", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml"};
http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  try {
    if (url.pathname.startsWith("/api/")) return await api(req, res, url);
    let file = url.pathname === "/" ? "/index.html" : decodeURIComponent(url.pathname);
    const abs = path.normalize(path.join(ROOT, file));
    const allowed = ["index.html", "admin.html", "catalog.json", "core.js", "store.js", "admin.js", "core.css", "store.css", "admin.css"].map(f => path.join(ROOT, f)).includes(abs) || abs.startsWith(path.join(ROOT, "img") + path.sep) || abs.startsWith(UPLOADS + path.sep);
    if (!allowed || !fs.existsSync(abs)) { res.writeHead(404); return res.end("Not found"); }
    if (abs.endsWith("index.html")) { res.writeHead(200, {"Content-Type": TYPES[".html"]}); return res.end(SHELL_TOP + fs.readFileSync(abs, "utf8") + "</body></html>"); }
    res.writeHead(200, {"Content-Type": TYPES[path.extname(abs)] || "application/octet-stream"}); fs.createReadStream(abs).pipe(res);
  } catch (e) { send(res, 500, {message: "Server error", error: String(e.message || e)}); }
}).listen(PORT, () => console.log(`ZARBA running on http://localhost:${PORT}  (admin token: ${ADMIN_TOKEN === "zarba-admin" ? "zarba-admin — set ADMIN_TOKEN!" : "set"})`));
