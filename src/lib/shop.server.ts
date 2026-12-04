// The live shop: Telegram Stars payments, gift delivery and the buyer's shelf. Runs only where
// BOT_TOKEN, ADMIN_KEY and MINI_APP_LINK are set (the owner's server); elsewhere the shop is a trial.
// Data is kept by the owner's storage program (server/server.mjs); the rules come from shop-rules.ts.
import { z } from "zod";

import { buildCatalog, findItem, type Catalog, type Item } from "./catalog";
import { fetchRemoteCatalog } from "./collection-import";
import { publicOrigin } from "./public-origin";
import {
  activateUsername,
  applyPurchase,
  claimError,
  giftCardText,
  giftForViewer,
  giftLink,
  purchaseCardText,
  reservedSold,
  type ShopSnapshot,
  type StoredGift,
} from "./shop-rules";
import { TON_ADDRESS, transferError } from "./shop-rules";
import { sameText, verifyInitData, webhookSecret, type TelegramUser } from "./telegram-auth";

interface BotConfig {
  token: string;
  adminKey: string;
  /** Direct link of the Mini App, e.g. https://t.me/MyBot/shop */
  appLink: string;
  storageUrl: string;
}

function botConfig(): BotConfig | null {
  const token = process.env["BOT_TOKEN"];
  const adminKey = process.env["ADMIN_KEY"];
  const appLink = process.env["MINI_APP_LINK"];
  if (!token || !adminKey || !appLink) return null;
  return {
    token,
    adminKey,
    appLink: appLink.replace(/\/+$/, ""),
    storageUrl: (process.env["STORAGE_URL"] ?? "http://127.0.0.1:8787").replace(/\/+$/, ""),
  };
}

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "no-store" } });
const fail = (status: number, error: string) => json({ error }, status);

async function storage<T>(config: BotConfig, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${config.storageUrl}/api/internal/shop/${path}`, {
    method,
    headers: { Authorization: `Bearer ${config.adminKey}`, "Content-Type": "application/json" },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok && response.status !== 404) throw new Error(`storage ${path}: ${response.status}`);
  return (await response.json()) as T;
}

interface TelegramReply {
  ok: boolean;
  result?: unknown;
  description?: string;
}

async function telegram(config: BotConfig, method: string, params: object | FormData): Promise<TelegramReply> {
  // TELEGRAM_API_URL: a relay to Telegram for servers that cannot reach it directly
  // (also used for checks against a stand-in); unset or empty = Telegram itself.
  const api = (process.env["TELEGRAM_API_URL"] || "https://api.telegram.org").replace(/\/+$/, "");
  const response = await fetch(`${api}/bot${config.token}/${method}`, {
    method: "POST",
    // A form carries a picture; fetch sets its own multipart header for it.
    ...(params instanceof FormData
      ? { body: params }
      : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(params) }),
    signal: AbortSignal.timeout(params instanceof FormData ? 15000 : 8000),
  });
  const reply = (await response.json()) as TelegramReply;
  if (!reply.ok) console.error(`Telegram ${method} failed: ${reply.description ?? response.status}`);
  return reply;
}

const PHOTO_MAX_BYTES = 5_000_000;

/** The item's picture, read by this server itself: Telegram cannot always reach the shop to fetch it. */
async function itemPhoto(item: Item | null, request: Request): Promise<Blob | null> {
  if (!item?.image) return null;
  try {
    const response = await fetch(new URL(item.image, request.url), { signal: AbortSignal.timeout(6000) });
    if (!response.ok || !(response.headers.get("content-type") ?? "").startsWith("image/")) return null;
    const photo = await response.blob();
    return photo.size > 0 && photo.size <= PHOTO_MAX_BYTES ? photo : null;
  } catch {
    return null;
  }
}

/** A bot message with the item's picture; plain text when the picture cannot be sent. */
async function sendCard(
  config: BotConfig,
  request: Request,
  card: { chatId: number; item: Item | null; text: string; button: Record<string, unknown> },
): Promise<boolean> {
  const markup = { inline_keyboard: [[card.button]] };
  const photo = await itemPhoto(card.item, request);
  if (photo) {
    try {
      const form = new FormData();
      form.set("chat_id", String(card.chatId));
      form.set("caption", card.text.slice(0, 1024));
      form.set("reply_markup", JSON.stringify(markup));
      form.set("photo", photo, "gift.webp");
      if ((await telegram(config, "sendPhoto", form)).ok) return true;
    } catch (error) {
      console.error(error);
    }
  }
  const sent = await telegram(config, "sendMessage", { chat_id: card.chatId, text: card.text, reply_markup: markup });
  return sent.ok;
}

async function viewer(request: Request, config: BotConfig): Promise<TelegramUser | null> {
  const header = request.headers.get("authorization") ?? "";
  if (!header.startsWith("tma ")) return null;
  return verifyInitData(header.slice(4), config.token, Date.now());
}

async function serverCatalog(config: BotConfig): Promise<Catalog> {
  // The invoice amount is taken from here, never from the client.
  const remote = await fetchRemoteCatalog(config.storageUrl);
  return buildCatalog(remote.collections, remote.prices);
}

interface StoredState {
  sold: Record<string, number>;
  gifts: StoredGift[];
  activeHandle: string | null;
  orderGiftId: string | null;
}

function loadState(config: BotConfig, user: TelegramUser | null, order?: string): Promise<StoredState> {
  const query = new URLSearchParams();
  if (user) query.set("user", String(user.id));
  if (user?.username) query.set("username", user.username);
  if (order) query.set("order", order);
  return storage<StoredState>(config, "GET", `state?${query.toString()}`);
}

export async function shopSnapshot(request: Request): Promise<Response> {
  const config = botConfig();
  if (!config) return json({ mode: "trial" } satisfies ShopSnapshot);
  try {
    const user = await viewer(request, config);
    const order = new URL(request.url).searchParams.get("order") ?? undefined;
    const state = await loadState(config, user, user ? order : undefined);
    const sold = { ...state.sold, ...reservedSold() };
    if (!user) return json({ mode: "guest", sold } satisfies ShopSnapshot);
    return json({
      mode: "live",
      sold,
      gifts: state.gifts.map((gift) => giftForViewer(gift, user.id, config.appLink)),
      activeHandle: state.activeHandle,
      userName: user.firstName,
      orderGiftId: state.orderGiftId,
    } satisfies ShopSnapshot);
  } catch (error) {
    console.error(error);
    return fail(502, "Магазин временно недоступен");
  }
}

const invoiceInput = z.object({
  itemId: z.string().min(1).max(120),
  gift: z
    .object({ recipient: z.string().max(64), note: z.string().max(400), anonymous: z.boolean() })
    .nullable(),
});
const claimInput = z.object({ token: z.string().regex(/^[A-Za-z0-9_-]{16,48}$/) });
const giftInput = z.object({ giftId: z.string().min(1).max(64) });
const transferInput = z.object({ giftId: z.string().length(36), address: z.string().regex(TON_ADDRESS) });

export async function shopAction(action: string, request: Request): Promise<Response> {
  const config = botConfig();
  if (!config) return fail(503, "Оплата ещё не подключена");
  const user = await viewer(request, config);
  if (!user) return fail(401, "Откройте магазин в Telegram");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail(400, "Неверный запрос");
  }

  try {
    if (action === "invoice") {
      const input = invoiceInput.safeParse(body);
      if (!input.success) return fail(400, "Неверный запрос");
      const item = findItem(await serverCatalog(config), input.data.itemId);
      if (!item) return fail(404, "Предмет не найден");
      const state = await loadState(config, null);
      // The same rules as a trial purchase decide whether this one may start.
      const check = applyPurchase(
        { sold: { ...state.sold, ...reservedSold() }, gifts: [], activeHandle: null },
        { item, currency: "stars", senderName: user.firstName, giftId: "check", gift: input.data.gift },
      );
      if (!check.ok) return fail(409, check.error);
      const order = await storage<{ id: string }>(config, "POST", "orders", {
        userId: user.id,
        userName: user.firstName,
        itemId: item.id,
        edition: item.edition,
        priceStars: item.priceStars,
        gift: input.data.gift
          ? { recipient: check.gift.recipient, note: check.gift.note, anonymous: check.gift.anonymous }
          : null,
      });
      const invoice = await telegram(config, "createInvoiceLink", {
        title: item.name.slice(0, 32),
        description: (item.description || item.name).slice(0, 255),
        payload: order.id,
        provider_token: "",
        currency: "XTR",
        prices: [{ label: item.name.slice(0, 32), amount: item.priceStars }],
      });
      if (!invoice.ok || typeof invoice.result !== "string") return fail(502, "Telegram не выставил счёт");
      return json({ link: invoice.result, orderId: order.id });
    }

    if (action === "claim") {
      const input = claimInput.safeParse(body);
      if (!input.success) return fail(400, "Неверная ссылка на подарок");
      const found = await storage<{ gift?: StoredGift }>(config, "GET", `gifts/by-token/${input.data.token}`);
      if (!found.gift) return fail(404, "Подарок не найден");
      const refusal = claimError(found.gift, user);
      if (refusal) return fail(403, refusal);
      const claimed = await storage<{ ok: boolean }>(config, "POST", "claim", {
        token: input.data.token,
        userId: user.id,
      });
      if (!claimed.ok) return fail(409, "Этот подарок уже получен");
      return json({ giftId: found.gift.id });
    }

    if (action === "opened") {
      const input = giftInput.safeParse(body);
      if (!input.success) return fail(400, "Неверный запрос");
      await storage(config, "POST", `gifts/${input.data.giftId}`, { userId: user.id, opened: true });
      return json({ ok: true });
    }

    if (action === "active-username") {
      const input = giftInput.safeParse(body);
      if (!input.success) return fail(400, "Неверный запрос");
      const state = await loadState(config, user);
      const gifts = state.gifts.map((gift) => giftForViewer(gift, user.id, config.appLink));
      const result = activateUsername({ sold: {}, gifts, activeHandle: null }, input.data.giftId);
      if (!result.ok) return fail(403, result.error);
      await storage(config, "POST", "active-handle", { userId: user.id, handle: result.state.activeHandle });
      return json({ ok: true });
    }

    if (action === "transfer") {
      const input = transferInput.safeParse(body);
      if (!input.success) return fail(400, "Подключите TON-кошелёк");
      const [state, catalog] = await Promise.all([loadState(config, user), serverCatalog(config)]);
      const record = state.gifts.find((g) => g.id === input.data.giftId);
      const gift = record && giftForViewer(record, user.id, config.appLink);
      const error = transferError(gift, gift && findItem(catalog, gift.itemId)?.kind);
      if (error) return fail(403, error);
      const saved = await storage<{ ok: boolean }>(config, "POST", "withdraw", {
        userId: user.id, giftId: input.data.giftId, address: input.data.address,
      });
      return saved.ok ? json({ ok: true }) : fail(409, "Заявка на перенос уже отправлена");
    }

    return fail(404, "Неизвестное действие");
  } catch (error) {
    console.error(error);
    return fail(502, "Магазин временно недоступен");
  }
}

const updateInput = z.object({
  pre_checkout_query: z
    .object({ id: z.string(), from: z.object({ id: z.number() }), invoice_payload: z.string() })
    .optional(),
  message: z
    .object({
      chat: z.object({ id: z.number(), type: z.string() }),
      from: z.object({ id: z.number() }).optional(),
      text: z.string().optional(),
      successful_payment: z
        .object({ currency: z.string(), invoice_payload: z.string(), telegram_payment_charge_id: z.string() })
        .optional(),
    })
    .optional(),
});

interface StoredOrder {
  userId: number;
  itemId: string;
  edition: number | null;
}

type Completion =
  | { ok: true; gift: StoredGift; recipientId: number | null; fresh: boolean }
  | { ok: false; reason: string };

/** Telegram calls this for every bot event: payment questions, paid invoices and /start. */
export async function telegramWebhook(request: Request): Promise<Response> {
  const config = botConfig();
  if (!config) return new Response("not configured", { status: 503 });
  const sent = request.headers.get("x-telegram-bot-api-secret-token") ?? "";
  if (!sameText(sent, await webhookSecret(config.token))) return new Response("unauthorized", { status: 401 });

  const update = updateInput.safeParse(await request.json().catch(() => null));
  if (!update.success) return json({ ok: true });
  const { pre_checkout_query: query, message } = update.data;

  if (query) {
    const found = await storage<{ order?: StoredOrder }>(config, "GET", `orders/${encodeURIComponent(query.invoice_payload)}`);
    const order = found.order;
    let error: string | null = null;
    if (!order || order.userId !== query.from.id) error = "Счёт устарел — оформите покупку заново";
    else if (order.edition !== null) {
      const state = await loadState(config, null);
      if ((state.sold[order.itemId] ?? 0) >= order.edition) error = "Этот предмет уже распродан";
    }
    await telegram(config, "answerPreCheckoutQuery", {
      pre_checkout_query_id: query.id,
      ok: error === null,
      ...(error === null ? {} : { error_message: error }),
    });
    return json({ ok: true });
  }

  const payment = message?.successful_payment;
  if (message && payment) {
    const buyerId = message.from?.id ?? message.chat.id;
    // Throws when storage is down: Telegram then repeats the update, and completing twice is safe.
    const done = await storage<Completion>(
      config,
      "POST",
      `orders/${encodeURIComponent(payment.invoice_payload)}/complete`,
      { chargeId: payment.telegram_payment_charge_id },
    );
    if (!done.ok) {
      await telegram(config, "refundStarPayment", {
        user_id: buyerId,
        telegram_payment_charge_id: payment.telegram_payment_charge_id,
      });
      await telegram(config, "sendMessage", {
        chat_id: buyerId,
        text: "Покупка не состоялась: предмет закончился раньше оплаты. Звёзды возвращены.",
      });
      return json({ ok: true });
    }
    const { gift } = done;
    if (!done.fresh) return json({ ok: true });
    const item = await serverCatalog(config)
      .then((catalog) => findItem(catalog, gift.itemId) ?? null)
      .catch(() => null);
    if (gift.token !== null && gift.recipient !== null) {
      const link = giftLink(config.appLink, gift.token);
      let byBot = false;
      if (done.recipientId !== null) {
        byBot = await sendCard(config, request, {
          chatId: done.recipientId,
          item,
          text: giftCardText(gift, item),
          button: { text: "Открыть 🎁", url: link },
        });
        if (byBot) await storage(config, "POST", `gifts/${gift.id}`, { delivered: true });
      }
      await telegram(config, "sendMessage", {
        chat_id: buyerId,
        text: byBot
          ? `Подарок оплачен и отправлен @${gift.recipient}.`
          : `Подарок оплачен. Перешлите эту ссылку @${gift.recipient}:\n${link}`,
      });
    } else {
      await sendCard(config, request, {
        chatId: buyerId,
        item,
        text: purchaseCardText(item, gift.serial),
        button: { text: "Открыть полку", web_app: { url: `${publicOrigin(request)}/profile` } },
      });
    }
    return json({ ok: true });
  }

  if (message?.chat.type === "private" && message.text?.startsWith("/start")) {
    await telegram(config, "sendMessage", {
      chat_id: message.chat.id,
      text: "ParadoxEngine Gift — NFT, стикеры, подарки и NFT-имена.",
      reply_markup: {
        inline_keyboard: [[{ text: "Открыть магазин", web_app: { url: publicOrigin(request) } }]],
      },
    });
  }
  return json({ ok: true });
}
