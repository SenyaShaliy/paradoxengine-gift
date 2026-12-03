// Pure shop rules: prices, gift validation and the purchase state transition.
// No React and no browser APIs here, so the rules stay unit-testable.

export type Rarity = "Mythic" | "Legendary" | "Epic" | "Rare" | "Uncommon";
export type Currency = "stars" | "ton";

export const NOTE_MAX = 140;

export const RARITY_LABEL: Record<Rarity, string> = {
  Mythic: "Mythic",
  Legendary: "Legendary",
  Epic: "Epic",
  Rare: "Rare",
  Uncommon: "Uncommon",
};

/** Placeholder prices per rarity until the owner supplies real ones. */
export const PRICE_BY_RARITY: Record<Rarity, { stars: number; ton: number }> = {
  Mythic: { stars: 15000, ton: 50 },
  Legendary: { stars: 2500, ton: 8 },
  Epic: { stars: 900, ton: 3 },
  Rare: { stars: 350, ton: 1.2 },
  Uncommon: { stars: 150, ton: 0.5 },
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
}

export interface ShopState {
  balances: Record<Currency, number>;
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

  if (state.balances[currency] < price) {
    return {
      ok: false,
      error: currency === "stars" ? "Недостаточно звёзд" : "Недостаточно TON",
    };
  }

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
  };

  return {
    ok: true,
    gift: record,
    state: {
      ...state,
      // Round to avoid float drift on TON amounts such as 1.2.
      balances: {
        ...state.balances,
        [currency]: Math.round((state.balances[currency] - price) * 100) / 100,
      },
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
