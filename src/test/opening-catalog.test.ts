import { describe, expect, it } from "vitest";

import { ownershipLabel, STATIC_CATALOG } from "@/lib/catalog";

const item = (id: string) => STATIC_CATALOG.items.find((i) => i.id === id)!;

describe("Opening line-up", () => {
  it("sells Genesis Core at the owner's prices and editions", () => {
    const genesis = STATIC_CATALOG.items
      .filter((i) => i.collection === "genesis")
      .map((i) => [i.id, i.rarity, i.edition, i.priceStars, i.priceTon]);
    expect(genesis).toEqual([
      ["genesis-core", "Mythic", 25, 500, 5],
      ["genesis-hourglass", "Legendary", 50, 250, 2.5],
      ["genesis-crystal", "Epic", 100, 100, 1],
      ["genesis-cache", "Rare", 250, 50, 0.5],
    ]);
  });
  it("sells warehouse gifts for Stars only, without an edition limit", () => {
    const gifts = STATIC_CATALOG.items.filter((i) => i.collection === "warehouse");
    expect(gifts.map((i) => i.priceStars)).toEqual([15, 25, 35, 75, 120, 300]);
    expect(gifts.every((i) => i.edition === null && i.priceTon === null)).toBe(true);
  });
  it("promises a bot link only for packs", () => {
    expect(ownershipLabel(item("pack-parky"), null)).toBe("Ссылку на набор пришлёт бот");
    expect(ownershipLabel(item("gift-cat"), null)).toBe("Без ограничения тиража");
  });
});
