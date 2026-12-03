import { describe, expect, it } from "vitest";

import {
  activateUsername,
  applyPurchase,
  claimError,
  giftForViewer,
  giftTokenFromStartParam,
  pricedUsername,
  reservedSold,
  validateHandle,
  normalizeHandle,
  editionLabel,
  giftMessageText,
  validateGift,
  type PricedItem,
  type ShopState,
  type StoredGift,
} from "@/lib/shop-rules";

const item: PricedItem = { id: "chip", edition: 25, priceStars: 350, priceTon: 1.2 };
const pack: PricedItem = { id: "pack", edition: null, priceStars: 75, priceTon: null };
const fresh = (): ShopState => ({ sold: {}, gifts: [], activeHandle: null });
const gift = { recipient: "@friend_one", note: "С днём рождения!", anonymous: false };

describe("gift note", () => {
  it("accepts a note of 140 characters", () => {
    expect(validateGift({ recipient: "@friend_one", note: "я".repeat(140) })).toBeNull();
  });

  it("rejects a note of 141 characters", () => {
    expect(validateGift({ recipient: "@friend_one", note: "я".repeat(141) })).not.toBeNull();
  });

  it("requires a recipient", () => {
    expect(validateGift({ recipient: "  ", note: "" })).not.toBeNull();
  });
});

describe("edition counter", () => {
  it("shows what is left of the edition", () => {
    expect(editionLabel(9, 25)).toBe("Осталось 9 из 25");
  });
});

describe("gift message", () => {
  it("names the sender", () => {
    expect(giftMessageText("Анна", false)).toBe("Вам прислали подарок от Анна!");
  });

  it("hides the sender of an anonymous gift", () => {
    expect(giftMessageText("Анна", true)).not.toContain("Анна");
  });
});

describe("purchase", () => {
  it("takes one from the edition and puts the item in my collection", () => {
    const result = applyPurchase(fresh(), { item, currency: "stars", senderName: "Я", giftId: "g1", gift: null });
    if (!result.ok) throw new Error(result.error);
    expect(result.state.sold["chip"]).toBe(1);
    expect(result.gift.direction).toBe("mine");
    expect(result.gift.serial).toBe(1);
  });

  it("records which currency a trial purchase was made in", () => {
    const result = applyPurchase(fresh(), { item, currency: "ton", senderName: "Я", giftId: "g1", gift: null });
    if (!result.ok) throw new Error(result.error);
    expect(result.gift.currency).toBe("ton");
  });

  it("records a gift for the recipient without the @", () => {
    const result = applyPurchase(fresh(), { item, currency: "stars", senderName: "Я", giftId: "g1", gift });
    if (!result.ok) throw new Error(result.error);
    expect(result.gift.direction).toBe("sent");
    expect(result.gift.recipient).toBe("friend_one");
  });

  it("refuses when the edition is sold out", () => {
    const state = { ...fresh(), sold: { chip: 25 } };
    expect(applyPurchase(state, { item, currency: "stars", senderName: "Я", giftId: "g1", gift: null }).ok).toBe(false);
  });

  it("refuses TON for a Stars-only sticker pack", () => {
    expect(applyPurchase(fresh(), { item: pack, currency: "ton", senderName: "Я", giftId: "g1", gift: null }).ok).toBe(false);
  });
});

describe("NFT usernames", () => {
  const priced = (handle: string): PricedItem => {
    const item = pricedUsername(handle);
    if (!item) throw new Error(`not allowed: ${handle}`);
    return item;
  };
  const rich = fresh;
  const buy = (state: ShopState, handle: string, giftId: string, to: typeof gift | null = null) =>
    applyPurchase(state, { item: priced(handle), currency: "stars", senderName: "Я", giftId, gift: to });

  it("accepts any name of latin letters, digits and _, ignoring @ and case", () => {
    expect(validateHandle(normalizeHandle("@Seka_Boss7"))).toBeNull();
  });

  it("rejects names that are too short, start with a digit or use other characters", () => {
    expect(validateHandle("abc")).not.toBeNull();
    expect(validateHandle("7seka")).not.toBeNull();
    expect(validateHandle("имя_мое")).not.toBeNull();
    expect(pricedUsername("a b c d")).toBeNull();
  });

  it("prices a shorter name higher than a longer one", () => {
    expect(priced("boss").priceStars).toBeGreaterThan(priced("seka_boss").priceStars);
    expect(priced("seka_boss").priceStars).toBeGreaterThan(priced("cyber_courier").priceStars);
  });

  it("sells a name only once", () => {
    const first = buy(rich(), "legend", "g1");
    if (!first.ok) throw new Error(first.error);
    expect(buy(first.state, "legend", "g2").ok).toBe(false);
  });

  it("refuses reserved brand names", () => {
    expect(buy({ ...rich(), sold: reservedSold() }, "paradoxengine", "g1").ok).toBe(false);
  });

  it("lets the owner make a bought name their active name and keeps it after later purchases", () => {
    const bought = buy(rich(), "legend", "g1");
    if (!bought.ok) throw new Error(bought.error);
    const active = activateUsername(bought.state, "g1");
    if (!active.ok) throw new Error(active.error);
    expect(active.state.activeHandle).toBe("legend");
    const later = applyPurchase(active.state, { item, currency: "stars", senderName: "Я", giftId: "g2", gift: null });
    if (!later.ok) throw new Error(later.error);
    expect(later.state.activeHandle).toBe("legend");
  });

  it("does not let the sender activate a name given to a friend, nor a non-name item", () => {
    const sent = buy(rich(), "legend", "g1", gift);
    if (!sent.ok) throw new Error(sent.error);
    expect(activateUsername(sent.state, "g1").ok).toBe(false);
    const chip = applyPurchase(rich(), { item, currency: "stars", senderName: "Я", giftId: "g1", gift: null });
    if (!chip.ok) throw new Error(chip.error);
    expect(activateUsername(chip.state, "g1").ok).toBe(false);
  });
});

describe("paid gifts", () => {
  const stored: StoredGift = {
    id: "gift-1",
    itemId: "chip",
    serial: 3,
    senderId: 100,
    senderName: "Анна",
    ownerId: null,
    recipient: "Friend_One",
    note: "С днём рождения!",
    anonymous: true,
    opened: false,
    token: "abcdefghijklmnop012345",
    delivered: false,
  };
  const link = "https://t.me/ShopBot/app";

  it("hands a gift only to the recipient the sender named, whatever the letter case", () => {
    expect(claimError(stored, { id: 200, username: "friend_one" })).toBeNull();
    expect(claimError(stored, { id: 300, username: "stranger" })).not.toBeNull();
    expect(claimError(stored, { id: 300, username: null })).not.toBeNull();
  });

  it("does not hand over a gift twice, nor back to its sender", () => {
    expect(claimError({ ...stored, ownerId: 200 }, { id: 300, username: "friend_one" })).not.toBeNull();
    expect(claimError(stored, { id: 100, username: "friend_one" })).not.toBeNull();
  });

  it("never shows the recipient who sent an anonymous gift", () => {
    const seen = giftForViewer({ ...stored, ownerId: 200 }, 200, link);
    expect(seen.direction).toBe("mine");
    expect(JSON.stringify(seen)).not.toContain("Анна");
    expect(seen.delivery).toBeNull();
  });

  it("gives the sender the link to forward until the gift is taken", () => {
    const seen = giftForViewer(stored, 100, link);
    expect(seen.direction).toBe("sent");
    expect(seen.delivery).toEqual({ link: `${link}?startapp=gift_${stored.token}`, claimed: false, byBot: false });
  });

  it("reads the gift token from a gift link only", () => {
    expect(giftTokenFromStartParam(`gift_${stored.token}`)).toBe(stored.token);
    expect(giftTokenFromStartParam("promo_2026")).toBeNull();
    expect(giftTokenFromStartParam(undefined)).toBeNull();
  });
});
