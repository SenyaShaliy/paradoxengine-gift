import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Runs the owner's storage program (server/server.mjs) and checks what it alone decides.
const PORT = 18787;
const KEY = "test-admin-key-0123456789";
const dir = mkdtempSync(join(tmpdir(), "paradox-shop-"));
let server: ChildProcess;

async function call(method: "GET" | "POST", path: string, body?: unknown, key = KEY) {
  const response = await fetch(`http://127.0.0.1:${PORT}/api/internal/shop/${path}`, {
    method,
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  return { status: response.status, data: (await response.json()) as Record<string, any> };
}

const order = (userId: number, gift: unknown = null) =>
  call("POST", "orders", { userId, userName: "Анна", itemId: "cup", edition: 1, priceStars: 150, gift });

beforeAll(async () => {
  server = spawn(process.execPath, ["server/server.mjs"], {
    env: { ...process.env, PORT: String(PORT), ADMIN_KEY: KEY, DATA_FILE: join(dir, "collections.json") },
    stdio: "ignore",
  });
  for (let attempt = 0; attempt < 50; attempt++) {
    try {
      if ((await fetch(`http://127.0.0.1:${PORT}/api/health`)).ok) return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error("server did not start");
});

afterAll(() => {
  server.kill();
  rmSync(dir, { recursive: true, force: true });
});

describe("owner's shop storage", () => {
  it("refuses callers without the key", async () => {
    expect((await call("GET", "state", undefined, "wrong-key")).status).toBe(401);
  });

  it("sells the last copy once even when two payments arrive together, and repeats safely", async () => {
    const first = (await order(100)).data["id"] as string;
    const second = (await order(200)).data["id"] as string;
    const [a, b] = await Promise.all([
      call("POST", `orders/${first}/complete`, { chargeId: "c1" }),
      call("POST", `orders/${second}/complete`, { chargeId: "c2" }),
    ]);
    expect([a.data["ok"], b.data["ok"]].sort()).toEqual([false, true]);
    const winner = a.data["ok"] ? first : second;
    const again = await call("POST", `orders/${winner}/complete`, { chargeId: "c1" });
    expect(again.data["ok"]).toBe(true);
    expect(again.data["fresh"]).toBe(false);
    expect((await call("GET", "state")).data["sold"]).toEqual({ cup: 1 });
  });

  it("gives a gift to one person only and lets only its owner unpack it", async () => {
    const created = await call("POST", "orders", {
      userId: 100, userName: "Анна", itemId: "chip", edition: 25, priceStars: 350,
      gift: { recipient: "friend_one", note: "", anonymous: false },
    });
    const done = await call("POST", `orders/${created.data["id"]}/complete`, { chargeId: "c3" });
    const gift = done.data["gift"] as { id: string; token: string; ownerId: number | null };
    expect(gift.ownerId).toBeNull();

    expect((await call("POST", "claim", { token: gift.token, userId: 300 })).data["ok"]).toBe(true);
    expect((await call("POST", "claim", { token: gift.token, userId: 400 })).data["ok"]).toBe(false);

    await call("POST", `gifts/${gift.id}`, { userId: 400, opened: true });
    await call("POST", `gifts/${gift.id}`, { userId: 300, opened: false });
    const before = await call("GET", "state?user=300");
    expect(before.data["gifts"][0].opened).toBe(false);
    await call("POST", `gifts/${gift.id}`, { userId: 300, opened: true });
    const after = await call("GET", "state?user=300");
    expect(after.data["gifts"][0].opened).toBe(true);
  });

  it("stores prices only for the admin key and adds them to the earlier ones", async () => {
    const prices = (body: unknown, key = KEY) =>
      fetch(`http://127.0.0.1:${PORT}/api/admin/prices`, {
        method: "PUT",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }).then((response) => response.status);
    const stored = () => fetch(`http://127.0.0.1:${PORT}/api/prices`).then((response) => response.json());

    expect(await prices({ cup: 300 }, "wrong-key")).toBe(401);
    expect(await prices({ cup: 0 })).toBe(400);
    expect(await prices({ cup: 12.5 })).toBe(400);
    expect(await stored()).toEqual({});
    expect(await prices({ cup: 300, chip: 50 })).toBe(200);
    expect(await prices({ chip: 75 })).toBe(200);
    expect(await stored()).toEqual({ cup: 300, chip: 75 });
  });

  it("tells the bot which user a known username belongs to", async () => {
    await call("GET", "state?user=555&username=Friend_Two");
    const created = await call("POST", "orders", {
      userId: 100, userName: "Анна", itemId: "chip", edition: 25, priceStars: 350,
      gift: { recipient: "friend_two", note: "", anonymous: true },
    });
    const done = await call("POST", `orders/${created.data["id"]}/complete`, { chargeId: "c4" });
    expect(done.data["recipientId"]).toBe(555);
  });
  it("takes one transfer request from the owner of an unpacked item and shows it to the admin only", async () => {
    const created = await call("POST", "orders", {
      userId: 700, userName: "Анна", itemId: "core", edition: 25, priceStars: 500, gift: null,
    });
    const done = await call("POST", `orders/${created.data["id"]}/complete`, { chargeId: "c-transfer" });
    const giftId = done.data["gift"].id as string;
    const address = "UQByhUkzzqdVSGC46heMo0zCrHeoHTAiKcgODpxNwnGiziHE";
    await call("POST", `gifts/${giftId}`, { userId: 700, opened: true });

    expect((await call("POST", "withdraw", { userId: 701, giftId, address })).data["ok"]).toBe(false);
    expect((await call("POST", "withdraw", { userId: 700, giftId, address })).data["ok"]).toBe(true);
    expect((await call("POST", "withdraw", { userId: 700, giftId, address })).data["ok"]).toBe(false);

    const admin = (key: string, method = "GET", path = "") =>
      fetch(`http://127.0.0.1:${PORT}/api/admin/transfers${path}`, { method, headers: { Authorization: `Bearer ${key}` } });
    expect((await admin("wrong")).status).toBe(401);
    expect(await (await admin(KEY)).json()).toEqual([{ id: giftId, itemId: "core", serial: 1, address }]);
    expect((await admin(KEY, "PUT", `/${giftId}`)).status).toBe(200);
    expect(await (await admin(KEY)).json()).toEqual([]);
  });
});
