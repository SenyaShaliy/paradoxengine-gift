// ParadoxEngine Gift — the owner's own server. Stores the collections added in the app's
// "Управление коллекциями" form and serves them to the storefront.
// No dependencies: Node.js 18+ is enough.  Start:  ADMIN_KEY=<long secret> node server.mjs
import { createHash, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, resolve } from "node:path";

const PORT = Number(process.env.PORT ?? 8787);
const ADMIN_KEY = process.env.ADMIN_KEY ?? "";
const DATA_FILE = resolve(process.env.DATA_FILE ?? "./data/collections.json");
// The address the app is opened from, e.g. https://gift.example.com ("*" allows any site to read).
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN ?? "*";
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
    const { pathname } = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "OPTIONS") return send(response, 204);

    if (request.method === "GET" && pathname === "/api/collections")
      return send(response, 200, await readCollections());
    if (request.method === "GET" && pathname === "/api/health") return send(response, 200, { ok: true });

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
