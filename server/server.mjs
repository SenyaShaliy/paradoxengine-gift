// ParadoxEngine Gift — the owner's own server. Stores the collections added in the app's
// "Управление коллекциями" form and serves them to the storefront, and keeps the shop's
// orders, paid gifts and chosen names for the storefront's bot (the /api/internal/shop routes).
// No dependencies: Node.js 18+ is enough.  Start:  ADMIN_KEY=<long secret> node server.mjs
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";

const PORT = Number(process.env.PORT ?? 8787);
const ADMIN_KEY = process.env.ADMIN_KEY ?? "";
const DATA_FILE = resolve(process.env.DATA_FILE ?? "./data/collections.json");
// The address the app is opened from, e.g. https://gift.example.com ("*" allows any site to read).
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? "*";
// Orders, paid gifts and chosen names; lives next to the catalog file.
const SHOP_FILE = resolve(process.env.SHOP_FILE ?? `${dirname(DATA_FILE)}/shop.json`);
// Prices in Stars set in the app's form, by item id; they replace the app's built-in prices.
const PRICES_FILE = resolve(process.env.PRICES_FILE ?? `${dirname(DATA_FILE)}/prices.json`);
const MAX_PRICES = 5000;
const MAX_PRICE = 100_000;
const MAX_BODY = 2 * 1024 * 1024;
const MAX_COLLECTIONS = 100;

if (ADMIN_KEY.length < 16) {
  console.error("Задайте ADMIN_KEY — секретный ключ администратора не короче 16 символов.");
  process.exit(1);
}

const digest = (text) => createHash("sha256").update(text).digest();
const adminDigest = digest(ADMIN_KEY);

async function readCollections() {
  try {
    const parsed = JSON.parse(await readFile(DATA_FILE, "utf8"));
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    if (error.code === "ENOENT") return [];
    throw error;
  }
}

// Writes go through a queue and a temp file, so a crash never leaves half a catalog on disk.
let queue = Promise.resolve();
function updateCollections(change) {
  const run = queue.then(async () => {
    const next = change(await readCollections());
    await mkdir(dirname(DATA_FILE), { recursive: true });
    await writeFile(`${DATA_FILE}.tmp`, JSON.stringify(next, null, 2));
    await rename(`${DATA_FILE}.tmp`, DATA_FILE);
  });
  queue = run.catch(() => {});
  return run;
}

async function readPrices() {
  try {
    const parsed = JSON.parse(await readFile(PRICES_FILE, "utf8"));
    return typeof parsed === "object" && parsed !== null && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}

// Keeps only whole prices of 1…MAX_PRICE for well-formed item ids; null when anything is malformed.
function cleanPrices(body) {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return null;
  const entries = Object.entries(body);
  if (entries.length < 1 || entries.length > MAX_PRICES) return null;
  const ok = entries.every(
    ([id, price]) => /^[A-Za-z0-9_-]{1,120}$/.test(id) && Number.isInteger(price) && price >= 1 && price <= MAX_PRICE,
  );
  return ok ? entries : null;
}

async function readShop() {
  const empty = { orders: {}, gifts: [], activeHandles: {}, users: {} };
  try {
    return { ...empty, ...JSON.parse(await readFile(SHOP_FILE, "utf8")) };
  } catch (error) {
    if (error.code === "ENOENT") return empty;
    throw error;
  }
}

// One change at a time, through the same queue: two payments can never take the same last copy.
function updateShop(change) {
  const run = queue.then(async () => {
    const shop = await readShop();
    const result = change(shop);
    await mkdir(dirname(SHOP_FILE), { recursive: true });
    await writeFile(`${SHOP_FILE}.tmp`, JSON.stringify(shop));
    await rename(`${SHOP_FILE}.tmp`, SHOP_FILE);
    return result;
  });
  queue = run.catch(() => {});
  return run;
}

const own = (object, key) => (Object.hasOwn(object, key) ? object[key] : undefined);
const userId = (value) => Number.isSafeInteger(value) && value > 0;
const ORDER_TTL = 24 * 60 * 60 * 1000;

// Internal routes for the storefront's bot code. The caller is trusted (it holds ADMIN_KEY) and
// has already applied the shop rules; this part only stores, and decides races atomically.
async function shopApi(request, response, path, query) {
  const body = request.method === "POST" ? JSON.parse((await readBody(request)) || "{}") : {};
  const route = `${request.method} ${path}`;

  if (route === "GET state") {
    const user = Number(query.get("user")) || null;
    const username = (query.get("username") ?? "").toLowerCase();
    let shop = await readShop();
    // Remember who has which username, so the bot can hand a gift to a user it already knows.
    if (user && username && own(shop.users, username) !== user) {
      await updateShop((fresh) => {
        fresh.users[username] = user;
        shop = fresh;
      });
    }
    const sold = Object.create(null);
    for (const gift of shop.gifts) sold[gift.itemId] = (sold[gift.itemId] ?? 0) + 1;
    return send(response, 200, {
      sold,
      gifts: user ? shop.gifts.filter((g) => g.ownerId === user || g.senderId === user) : [],
      activeHandle: user ? (own(shop.activeHandles, String(user)) ?? null) : null,
      orderGiftId: own(shop.orders, query.get("order") ?? "")?.giftId ?? null,
    });
  }

  if (route === "POST orders") {
    const { gift } = body;
    const giftOk =
      gift === null ||
      (typeof gift === "object" && text(gift.recipient, 64, 1) && text(gift.note, 400) && typeof gift.anonymous === "boolean");
    const ok =
      userId(body.userId) && text(body.userName, 200) && text(body.itemId, 120, 1) &&
      (body.edition === null || (Number.isInteger(body.edition) && body.edition >= 1)) &&
      Number.isInteger(body.priceStars) && body.priceStars >= 1 && giftOk;
    if (!ok) return send(response, 400, { error: "invalid order" });
    const id = randomUUID();
    await updateShop((shop) => {
      for (const [key, order] of Object.entries(shop.orders))
        if (!order.giftId && Date.now() - order.createdAt > ORDER_TTL) delete shop.orders[key];
      shop.orders[id] = {
        userId: body.userId, userName: body.userName, itemId: body.itemId, edition: body.edition,
        priceStars: body.priceStars, createdAt: Date.now(),
        gift: gift && { recipient: gift.recipient, note: gift.note, anonymous: gift.anonymous },
      };
    });
    return send(response, 200, { id });
  }

  const orderPath = path.match(/^orders\/([0-9a-f-]{36})(\/complete)?$/);
  if (orderPath && request.method === "GET" && !orderPath[2]) {
    const order = own((await readShop()).orders, orderPath[1]);
    return order ? send(response, 200, { order }) : send(response, 404, { error: "not found" });
  }
  if (orderPath && request.method === "POST" && orderPath[2]) {
    const result = await updateShop((shop) => {
      const order = own(shop.orders, orderPath[1]);
      if (!order) return { ok: false, reason: "not_found" };
      const recipientId = order.gift ? (own(shop.users, order.gift.recipient.toLowerCase()) ?? null) : null;
      if (order.giftId)
        return { ok: true, fresh: false, recipientId, gift: shop.gifts.find((g) => g.id === order.giftId) };
      const sold = shop.gifts.filter((g) => g.itemId === order.itemId).length;
      if (order.edition !== null && sold >= order.edition) return { ok: false, reason: "sold_out" };
      const gift = {
        id: randomUUID(), orderId: orderPath[1], itemId: order.itemId,
        serial: order.edition === null ? null : sold + 1,
        senderId: order.userId, senderName: order.userName,
        ownerId: order.gift ? null : order.userId,
        recipient: order.gift ? order.gift.recipient : null,
        note: order.gift ? order.gift.note : "", anonymous: order.gift ? order.gift.anonymous : false,
        opened: false, token: order.gift ? randomBytes(16).toString("base64url") : null,
        delivered: false, priceStars: order.priceStars,
        chargeId: typeof body.chargeId === "string" ? body.chargeId : "", createdAt: Date.now(),
      };
      shop.gifts.unshift(gift);
      order.giftId = gift.id;
      return { ok: true, fresh: true, recipientId, gift };
    });
    return send(response, 200, result);
  }

  const tokenPath = path.match(/^gifts\/by-token\/([A-Za-z0-9_-]{16,48})$/);
  if (tokenPath && request.method === "GET") {
    const gift = (await readShop()).gifts.find((g) => g.token === tokenPath[1]);
    return gift ? send(response, 200, { gift }) : send(response, 404, { error: "not found" });
  }

  if (route === "POST claim") {
    if (!userId(body.userId) || !text(body.token, 48, 16)) return send(response, 400, { error: "invalid claim" });
    const ok = await updateShop((shop) => {
      const gift = shop.gifts.find((g) => g.token === body.token);
      if (!gift || (gift.ownerId !== null && gift.ownerId !== body.userId)) return false;
      gift.ownerId = body.userId;
      return true;
    });
    return send(response, 200, { ok });
  }

  const giftPath = path.match(/^gifts\/([0-9a-f-]{36})$/);
  if (giftPath && request.method === "POST") {
    const ok = await updateShop((shop) => {
      const gift = shop.gifts.find((g) => g.id === giftPath[1]);
      if (!gift) return false;
      // Only the owner unpacks a gift.
      if (body.opened === true && gift.ownerId === body.userId) gift.opened = true;
      if (body.delivered === true) gift.delivered = true;
      return true;
    });
    return send(response, 200, { ok });
  }

  if (route === "POST withdraw") {
    const valid = userId(body.userId) && text(body.giftId, 36, 36) && text(body.address, 67, 48);
    if (!valid) return send(response, 400, { error: "invalid withdraw" });
    // Only the owner of an unpacked item asks, and only once.
    const ok = await updateShop((shop) => {
      const gift = shop.gifts.find((g) => g.id === body.giftId);
      if (!gift || gift.ownerId !== body.userId || !gift.opened || gift.transfer) return false;
      gift.transfer = { address: body.address, requestedAt: Date.now(), done: false };
      return true;
    });
    return send(response, 200, { ok });
  }

  if (route === "POST active-handle") {
    if (!userId(body.userId) || !text(body.handle, 32, 1)) return send(response, 400, { error: "invalid handle" });
    await updateShop((shop) => {
      shop.activeHandles[String(body.userId)] = body.handle;
    });
    return send(response, 200, { ok: true });
  }

  return send(response, 404, { error: "not found" });
}

const text = (value, max, min = 0) =>
  typeof value === "string" && value.length >= min && value.length <= max;
const ADDRESS = /^[A-Za-z0-9_-]{48}$/;
const RARITIES = ["Mythic", "Legendary", "Epic", "Rare", "Uncommon"];

// Keeps only the known fields; returns null when anything is malformed.
function cleanCollection(body, id) {
  if (typeof body !== "object" || body === null) return null;
  const { title, blurb, contract, getgemsUrl, items } = body;
  if (!text(title, 40, 2) || !text(blurb, 120) || !text(contract, 48) || !ADDRESS.test(contract)) return null;
  if (id !== `c-${contract}`) return null;
  if (!text(getgemsUrl, 300) || !getgemsUrl.startsWith("https://getgems.io/")) return null;
  if (!Array.isArray(items) || items.length < 1 || items.length > 500) return null;
  const cleanItems = [];
  for (const item of items) {
    if (typeof item !== "object" || item === null) return null;
    const ok =
      text(item.id, 80, 1) && /^[A-Za-z0-9_-]+$/.test(item.id) &&
      text(item.name, 200, 1) && text(item.description, 2000) &&
      text(item.image, 600) && item.image.startsWith("https://") && text(item.imageFull, 600) &&
      RARITIES.includes(item.rarity) && Number.isInteger(item.edition) && item.edition >= 1 &&
      text(item.getgemsUrl, 300) && item.getgemsUrl.startsWith("https://getgems.io/") &&
      Array.isArray(item.attributes) && item.attributes.length <= 40 &&
      item.attributes.every((a) => typeof a === "object" && a !== null && text(a.label, 100) && text(a.value, 300));
    if (!ok) return null;
    cleanItems.push({
      id: item.id, name: item.name, description: item.description, image: item.image,
      imageFull: item.imageFull, rarity: item.rarity, edition: item.edition,
      attributes: item.attributes.map((a) => ({ label: a.label, value: a.value })),
      getgemsUrl: item.getgemsUrl,
    });
  }
  return { id, title: title.trim(), blurb: blurb.trim(), contract, getgemsUrl, items: cleanItems };
}

// Wrong keys are limited per address, so the key cannot be guessed by trying.
const failures = new Map();
function blocked(ip) {
  const entry = failures.get(ip);
  return entry !== undefined && entry.until > Date.now() && entry.count >= 10;
}
function noteFailure(ip) {
  const entry = failures.get(ip);
  if (!entry || entry.until < Date.now()) failures.set(ip, { count: 1, until: Date.now() + 60_000 });
  else entry.count++;
  if (failures.size > 10_000) failures.clear();
}

function isAdmin(request) {
  const header = request.headers.authorization ?? "";
  const key = header.startsWith("Bearer ") ? header.slice(7) : "";
  return timingSafeEqual(digest(key), adminDigest);
}

function readBody(request) {
  return new Promise((resolveBody, reject) => {
    const chunks = [];
    let size = 0;
    request.on("data", (chunk) => {
      size += chunk.length;
      if (size > MAX_BODY) {
        reject(new Error("too large"));
        request.destroy();
      } else chunks.push(chunk);
    });
    request.on("end", () => resolveBody(Buffer.concat(chunks).toString("utf8")));
    request.on("error", reject);
  });
}

function send(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Cache-Control": "no-store",
    Vary: "Origin",
  });
  response.end(body === undefined ? "" : JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  try {
    const { pathname, searchParams } = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "OPTIONS") return send(response, 204);

    if (request.method === "GET" && pathname === "/api/collections")
      return send(response, 200, await readCollections());
    if (request.method === "GET" && pathname === "/api/health") return send(response, 200, { ok: true });

    if (pathname.startsWith("/api/internal/shop/")) {
      // No attempt counter here: behind the proxy every caller shares one address, and
      // blocking it would stop the shop itself. The long key is the protection.
      if (!isAdmin(request)) return send(response, 401, { error: "unauthorized" });
      try {
        return await shopApi(request, response, pathname.slice("/api/internal/shop/".length), searchParams);
      } catch (error) {
        if (error instanceof SyntaxError) return send(response, 400, { error: "invalid json" });
        throw error;
      }
    }

    if (request.method === "GET" && pathname === "/api/prices") return send(response, 200, await readPrices());

    if (request.method === "PUT" && pathname === "/api/admin/prices") {
      const ip = request.socket.remoteAddress ?? "";
      if (blocked(ip)) return send(response, 429, { error: "too many attempts" });
      if (!isAdmin(request)) {
        noteFailure(ip);
        return send(response, 401, { error: "unauthorized" });
      }
      let changes = null;
      try {
        changes = cleanPrices(JSON.parse(await readBody(request)));
      } catch {
        changes = null;
      }
      if (!changes) return send(response, 400, { error: "invalid prices" });
      let full = false;
      const run = queue.then(async () => {
        // The given prices are added to the stored ones; the rest stay as they are.
        const next = Object.assign(Object.create(null), await readPrices());
        for (const [id, price] of changes) next[id] = price;
        full = Object.keys(next).length > MAX_PRICES;
        if (full) return;
        await mkdir(dirname(PRICES_FILE), { recursive: true });
        await writeFile(`${PRICES_FILE}.tmp`, JSON.stringify(next));
        await rename(`${PRICES_FILE}.tmp`, PRICES_FILE);
      });
      queue = run.catch(() => {});
      await run;
      return full ? send(response, 400, { error: "too many prices" }) : send(response, 200, { ok: true });
    }

    // Requests to move a bought item to a TON wallet: the owner reads them and marks the sent ones.
    const transfer = pathname.match(/^\/api\/admin\/transfers(?:\/([0-9a-f-]{36}))?$/);
    if (transfer && (transfer[1] ? request.method === "PUT" : request.method === "GET")) {
      const ip = request.socket.remoteAddress ?? "";
      if (blocked(ip)) return send(response, 429, { error: "too many attempts" });
      if (!isAdmin(request)) {
        noteFailure(ip);
        return send(response, 401, { error: "unauthorized" });
      }
      if (!transfer[1]) {
        const pending = (await readShop()).gifts
          .filter((g) => g.transfer && !g.transfer.done)
          .map((g) => ({ id: g.id, itemId: g.itemId, serial: g.serial, address: g.transfer.address }));
        return send(response, 200, pending);
      }
      const ok = await updateShop((shop) => {
        const gift = shop.gifts.find((g) => g.id === transfer[1]);
        if (!gift?.transfer) return false;
        gift.transfer.done = true;
        return true;
      });
      return send(response, ok ? 200 : 404, { ok });
    }

    const admin = pathname.match(/^\/api\/admin\/collections\/(c-[A-Za-z0-9_-]{48})$/);
    if (admin && (request.method === "PUT" || request.method === "DELETE")) {
      const ip = request.socket.remoteAddress ?? "";
      if (blocked(ip)) return send(response, 429, { error: "too many attempts" });
      if (!isAdmin(request)) {
        noteFailure(ip);
        return send(response, 401, { error: "unauthorized" });
      }
      const id = admin[1];
      if (request.method === "DELETE") {
        await updateCollections((list) => list.filter((c) => c.id !== id));
        return send(response, 200, { ok: true });
      }
      let collection = null;
      try {
        collection = cleanCollection(JSON.parse(await readBody(request)), id);
      } catch {
        collection = null;
      }
      if (!collection) return send(response, 400, { error: "invalid collection" });
      let full = false;
      await updateCollections((list) => {
        const rest = list.filter((c) => c.id !== id);
        full = rest.length >= MAX_COLLECTIONS;
        return full ? list : [...rest, collection];
      });
      return full ? send(response, 400, { error: "too many collections" }) : send(response, 200, { ok: true });
    }
    return send(response, 404, { error: "not found" });
  } catch (error) {
    console.error(error);
    return send(response, 500, { error: "server error" });
  }
});

server.listen(PORT, () => console.log(`ParadoxEngine Gift server: порт ${PORT}, данные в ${DATA_FILE}`));
