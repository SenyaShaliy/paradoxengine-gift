// Pure shop rules: prices, gift validation and the purchase state transition.
// No React and no browser APIs here, so the rules stay unit-testable.

export type Rarity = "Mythic" | "Legendary" | "Epic" | "Rare" | "Uncommon" | "Common";
export type Currency = "stars" | "ton";

export const NOTE_MAX = 140;

export const RARITY_LABEL: Record<Rarity, string> = {
  Mythic: "Mythic",
  Legendary: "Legendary",
  Epic: "Epic",
  Rare: "Rare",
  Uncommon: "Uncommon",
  Common: "Common",
};

/** Placeholder prices per rarity until the owner supplies real ones. */
export const PRICE_BY_RARITY: Record<Rarity, { stars: number; ton: number }> = {
  Mythic: { stars: 15000, ton: 50 },
  Legendary: { stars: 2500, ton: 8 },
  Epic: { stars: 900, ton: 3 },
  Rare: { stars: 350, ton: 1.2 },
  Uncommon: { stars: 150, ton: 0.5 },
  Common: { stars: 25, ton: 0.1 },
};

export interface PricedItem {
  id: string;
  /** Total edition size; null means unlimited (sticker pack access). */
  edition: number | null;
  priceStars: number;
  /** null when the item is sold for Stars only. */
  priceTon: number | null;
}

export interface Gift {
  id: string;
  itemId: string;
  /** Serial number inside the edition; null for unlimited items. */
  serial: number | null;
  direction: "mine" | "sent";
  senderName: string;
  /** Recipient username without @; null when bought for oneself. */
  recipient: string | null;
  note: string;
  anonymous: boolean;
  currency: Currency;
  opened: boolean;
  /** How a paid gift reaches its recipient; null for trial purchases and for one's own items. */
  delivery: GiftDelivery | null;
  /** Moving the item to the owner's TON wallet: asked for, or already sent by the shop. */
  transfer: TransferStatus;
}

export interface ShopState {
  /** Units sold per item id. */
  sold: Record<string, number>;
  gifts: Gift[];
  /** NFT username shown as the owner's name; null until one is chosen. */
  activeHandle: string | null;
}

export interface GiftDetails {
  recipient: string;
  note: string;
  anonymous: boolean;
}

export function normalizeRecipient(raw: string): string {
  return raw.trim().replace(/^@+/, "");
}

export function validateGift(details: Pick<GiftDetails, "recipient" | "note">): string | null {
  const recipient = normalizeRecipient(details.recipient);
  if (!recipient) return "Укажите получателя";
  if (!/^[A-Za-z][A-Za-z0-9_]{4,31}$/.test(recipient)) {
    return "Введите имя пользователя Telegram, например @durov";
  }
  if (details.note.length > NOTE_MAX) return `Записка не длиннее ${NOTE_MAX} символов`;
  return null;
}

/** Prices in Stars the owner set at /admin, by item id; they replace the rarity table. */
export type StarsPrices = Record<string, number>;
export const STARS_PRICE_MAX = 100_000;
/** Stored on the owner's server; the cap keeps the file small. */
export const STARS_PRICES_LIMIT = 5000;
const PRICE_ID = /^[A-Za-z0-9_-]{1,120}$/;

function validStarsPrice(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= STARS_PRICE_MAX;
}

/** What the owner typed in a price field: a whole number of Stars, or null when it is not one. */
export function parseStarsPrice(raw: string): number | null {
  const text = raw.replace(/\s/g, "");
  if (!/^\d{1,7}$/.test(text)) return null;
  const value = Number(text);
  return validStarsPrice(value) ? value : null;
}

/** Whatever the server sent, keep only well-formed prices. */
export function parseStarsPrices(value: unknown): StarsPrices {
  const prices: StarsPrices = {};
  if (typeof value !== "object" || value === null || Array.isArray(value)) return prices;
  for (const [id, price] of Object.entries(value)) {
    if (PRICE_ID.test(id) && validStarsPrice(price)) prices[id] = price;
  }
  return prices;
}

/** The owner's price for this item when there is one; the TON price is left as it was. */
export function withStarsPrice<T extends PricedItem>(item: T, prices: StarsPrices): T {
  const price = Object.hasOwn(prices, item.id) ? prices[item.id] : undefined;
  return price === undefined ? item : { ...item, priceStars: price };
}

export function priceFor(item: PricedItem, currency: Currency): number | null {
  return currency === "stars" ? item.priceStars : item.priceTon;
}

export function remainingOf(item: PricedItem, sold: Record<string, number>): number | null {
  if (item.edition === null) return null;
  return Math.max(0, item.edition - (sold[item.id] ?? 0));
}

export function editionLabel(remaining: number | null, edition: number | null): string {
  if (remaining === null || edition === null) return "Без ограничения тиража";
  if (remaining === 0) return "Распродано";
  return `Осталось ${remaining} из ${edition}`;
}

export function giftMessageText(senderName: string, anonymous: boolean): string {
  return anonymous
    ? "Вам прислали анонимный подарок!"
    : `Вам прислали подарок от ${senderName}!`;
}

/** What the bot's card says about the item itself: its name, rarity and number in the edition. */
export function itemCardLines(
  item: { name: string; rarity: Rarity; edition: number | null },
  serial: number | null,
): string {
  const number = serial !== null && item.edition !== null ? ` · № ${serial} из ${item.edition}` : "";
  return `${item.name}\n${RARITY_LABEL[item.rarity]}${number}`;
}

/** The card the bot sends to a gift's recipient; an anonymous sender is never named. */
export function giftCardText(
  gift: { senderName: string; anonymous: boolean; note: string; serial: number | null },
  item: { name: string; rarity: Rarity; edition: number | null } | null,
): string {
  const parts = [`🎁 ${giftMessageText(gift.senderName, gift.anonymous)}`];
  if (gift.note) parts.push(`«${gift.note}»`);
  if (item) parts.push(`\n${itemCardLines(item, gift.serial)}`);
  return parts.join("\n");
}

/** The card the bot sends to a buyer who bought the item for themselves. */
export function purchaseCardText(
  item: { name: string; rarity: Rarity; edition: number | null } | null,
  serial: number | null,
): string {
  if (!item) return "✅ Покупка оплачена. Предмет уже на вашей полке.";
  return `✅ Покупка оплачена\n\n${itemCardLines(item, serial)}\n\nПредмет уже на вашей полке.`;
}

export function formatTon(value: number): string {
  return value.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

export function formatStars(value: number): string {
  return value.toLocaleString("ru-RU");
}

export type PurchaseResult =
  | { ok: true; state: ShopState; gift: Gift }
  | { ok: false; error: string };

export function applyPurchase(
  state: ShopState,
  input: {
    item: PricedItem;
    currency: Currency;
    senderName: string;
    giftId: string;
    gift: GiftDetails | null;
  },
): PurchaseResult {
  const { item, currency, gift } = input;
  const price = priceFor(item, currency);
  if (price === null) return { ok: false, error: "Этот предмет продаётся только за звёзды" };

  const remaining = remainingOf(item, state.sold);
  if (remaining === 0) {
    return { ok: false, error: isUsernameId(item.id) ? "Это имя уже занято" : "Тираж распродан" };
  }

  if (gift) {
    const error = validateGift(gift);
    if (error) return { ok: false, error };
  }

  // Trial purchase: nothing is charged here. The real charge is the Telegram Stars invoice
  // or the TON transfer, verified on the owner's server once the bot exists.

  const soldBefore = state.sold[item.id] ?? 0;
  const record: Gift = {
    id: input.giftId,
    itemId: item.id,
    serial: item.edition === null ? null : soldBefore + 1,
    direction: gift ? "sent" : "mine",
    senderName: input.senderName,
    recipient: gift ? normalizeRecipient(gift.recipient) : null,
    note: gift ? gift.note.trim() : "",
    anonymous: gift ? gift.anonymous : false,
    currency,
    opened: false,
    delivery: null,
    transfer: "none",
  };

  return {
    ok: true,
    gift: record,
    state: {
      ...state,
      sold: { ...state.sold, [item.id]: soldBefore + 1 },
      gifts: [record, ...state.gifts],
    },
  };
}

// ---- NFT usernames: the buyer types any free name; the price depends on its length. ----

export const HANDLE_MIN = 4;
export const HANDLE_MAX = 32;
const USERNAME_PREFIX = "username:";

/** Shorter names are rarer. Each tier covers lengths up to maxLength. */
export const HANDLE_TIERS: { maxLength: number; rarity: Rarity }[] = [
  { maxLength: 4, rarity: "Mythic" },
  { maxLength: 5, rarity: "Legendary" },
  { maxLength: 7, rarity: "Epic" },
  { maxLength: 10, rarity: "Rare" },
  { maxLength: HANDLE_MAX, rarity: "Uncommon" },
];

/** Names nobody can buy: the brand and service names. */
export const RESERVED_HANDLES = ["paradox", "paradoxengine", "admin", "support", "telegram"];

export function normalizeHandle(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export function validateHandle(handle: string): string | null {
  if (handle.length < HANDLE_MIN) return `Имя не короче ${HANDLE_MIN} символов`;
  if (handle.length > HANDLE_MAX) return `Имя не длиннее ${HANDLE_MAX} символов`;
  if (!/^[a-z0-9_]+$/.test(handle)) return "Только латинские буквы, цифры и знак _";
  if (!/^[a-z]/.test(handle)) return "Имя начинается с буквы";
  return null;
}

export function handleRarity(handle: string): Rarity {
  return HANDLE_TIERS.find((tier) => handle.length <= tier.maxLength)?.rarity ?? "Uncommon";
}

export function usernameItemId(handle: string): string {
  return `${USERNAME_PREFIX}${handle}`;
}

export function isUsernameId(itemId: string): boolean {
  return itemId.startsWith(USERNAME_PREFIX);
}

export function handleOfItemId(itemId: string): string | null {
  return isUsernameId(itemId) ? itemId.slice(USERNAME_PREFIX.length) : null;
}

/** A username is a one-of-one item; null when the name is not allowed. */
export function pricedUsername(handle: string): PricedItem | null {
  if (validateHandle(handle) !== null) return null;
  const price = PRICE_BY_RARITY[handleRarity(handle)];
  return { id: usernameItemId(handle), edition: 1, priceStars: price.stars, priceTon: price.ton };
}

/** Reserved names start out as already sold. */
export function reservedSold(): Record<string, number> {
  return Object.fromEntries(RESERVED_HANDLES.map((handle) => [usernameItemId(handle), 1]));
}

/** Only a username the user owns (bought for themselves) can become their active name. */
export function activateUsername(
  state: ShopState,
  giftId: string,
): { ok: true; state: ShopState } | { ok: false; error: string } {
  const gift = state.gifts.find((g) => g.id === giftId);
  const handle = gift ? handleOfItemId(gift.itemId) : null;
  if (!gift || handle === null) return { ok: false, error: "Это не NFT-имя" };
  if (gift.direction !== "mine") return { ok: false, error: "Это имя принадлежит получателю подарка" };
  return { ok: true, state: { ...state, activeHandle: handle } };
}

// ---- Live shop: gifts as the owner's server stores them, once the Telegram bot is connected. ----

export interface GiftDelivery {
  /** Mini App link that opens the gift for its recipient. */
  link: string;
  /** The recipient has taken the gift. */
  claimed: boolean;
  /** The bot wrote to the recipient itself, so the sender has nothing to forward. */
  byBot: boolean;
}

export interface StoredGift {
  id: string;
  itemId: string;
  serial: number | null;
  /** Telegram id of the buyer. */
  senderId: number;
  senderName: string;
  /** Telegram id of the current owner; null while a gift waits for its recipient. */
  ownerId: number | null;
  recipient: string | null;
  note: string;
  anonymous: boolean;
  opened: boolean;
  /** Secret part of the gift link; null for a purchase made for oneself. */
  token: string | null;
  delivered: boolean;
  /** Set once the owner asks to move the item to a TON wallet. */
  transfer?: { address: string; done: boolean };
}

export function giftLink(miniAppLink: string, token: string): string {
  return `${miniAppLink}?startapp=gift_${token}`;
}

/** The gift token from the Mini App start parameter; null for any other parameter. */
export function giftTokenFromStartParam(param: string | undefined): string | null {
  const match = param?.match(/^gift_([A-Za-z0-9_-]{16,48})$/);
  return match?.[1] ?? null;
}

/** Why this user may not take the gift; null when they may. */
export function claimError(
  gift: Pick<StoredGift, "senderId" | "ownerId" | "recipient">,
  user: { id: number; username: string | null },
): string | null {
  if (gift.ownerId === user.id) return null;
  if (gift.ownerId !== null) return "Этот подарок уже получен";
  if (gift.senderId === user.id) return "Это ваш подарок другу — перешлите ссылку получателю";
  if (gift.recipient === null) return "Это не подарок";
  if (gift.recipient.toLowerCase() !== (user.username ?? "").toLowerCase()) {
    return `Этот подарок предназначен @${gift.recipient}`;
  }
  return null;
}

/** What one user is allowed to see of a stored gift: an anonymous sender stays hidden. */
export function giftForViewer(record: StoredGift, viewerId: number, miniAppLink: string): Gift {
  const isSender = record.senderId === viewerId;
  return {
    id: record.id,
    itemId: record.itemId,
    serial: record.serial,
    direction: record.ownerId === viewerId ? "mine" : "sent",
    senderName: record.anonymous && !isSender ? "" : record.senderName,
    recipient: record.recipient,
    note: record.note,
    anonymous: record.anonymous,
    currency: "stars",
    opened: record.opened,
    transfer: record.transfer ? (record.transfer.done ? "done" : "requested") : "none",
    delivery:
      isSender && record.token !== null
        ? {
            link: giftLink(miniAppLink, record.token),
            claimed: record.ownerId !== null,
            byBot: record.delivered,
          }
        : null,
  };
}

/** The shop as the server reports it to one visitor. */
export type ShopSnapshot =
  | { mode: "trial" }
  | { mode: "guest"; sold: Record<string, number> }
  | {
      mode: "live";
      sold: Record<string, number>;
      gifts: Gift[];
      activeHandle: string | null;
      userName: string;
      /** Gift created by the order asked about; null while its payment is not confirmed. */
      orderGiftId: string | null;
    };

// ---- GRAM: shown next to the Stars price, converted by the rate the owner sets at /admin. ----

/** The rate is kept with the Stars prices under this key, as hundredths of GRAM per 100 Stars. */
export const GRAM_RATE_KEY = "gram-per-100-stars-x100";
export const GRAM_PER_100_STARS_DEFAULT = 1.83;

/** What the owner typed as "100 Stars = … GRAM": 0.01…1000 with up to two decimals, or null. */
export function parseGramRate(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(text)) return null;
  const value = Number(text);
  return value >= 0.01 && value <= 1000 ? value : null;
}

export function gramRateOf(prices: StarsPrices): number {
  const stored = Object.hasOwn(prices, GRAM_RATE_KEY) ? prices[GRAM_RATE_KEY] : undefined;
  return stored === undefined ? GRAM_PER_100_STARS_DEFAULT : stored / 100;
}

/** Price in GRAM of a Stars price, to the hundredth. */
export function gramPrice(stars: number, gramPer100Stars: number): number {
  return Math.round(stars * gramPer100Stars) / 100;
}

export function formatGram(value: number): string {
  return value.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
}

// ---- Moving an item to a TON wallet: the owner of the item asks, the shop sends the NFT. ----

export type TransferStatus = "none" | "requested" | "done";
export const TON_ADDRESS = /^(?:[A-Za-z0-9_-]{48}|-?\d:[0-9a-fA-F]{64})$/;

/** Why this gift cannot be asked out to a wallet; null when it can. */
export function transferError(
  gift: Gift | undefined,
  kind: "nft" | "pack" | "username" | undefined,
): string | null {
  if (!gift || gift.direction !== "mine") return "Этот предмет вам не принадлежит";
  if (!gift.opened) return "Сначала откройте подарок";
  if (kind === undefined || kind === "pack") return "Этот предмет нельзя перенести в TON";
  if (gift.transfer !== "none") return "Заявка на перенос уже отправлена";
  return null;
}
