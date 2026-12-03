import { describe, expect, it } from "vitest";

import {
  COLLECTIONS,
  collectionSummary,
  ITEMS,
  SEKA_SERIES,
  singleItems,
  STATIC_CATALOG,
} from "@/lib/catalog";

describe("Owner-provided Getgems sources", () => {
  it("maps Защитники to the owner's collection contract", () => {
    expect(COLLECTIONS.find((c) => c.id === "defenders")?.getgemsUrl).toBe(
      "https://getgems.io/collection/EQDkOBHZfCRveplFeRXwY9-4Eamze4lDfBSELLz9I9gphxlO",
    );
  });
  it("links every Defender original to the owner's collection contract", () => {
    const defenders = ITEMS.filter((item) => item.collection === "defenders");
    expect(defenders.length).toBeGreaterThan(0);
    for (const item of defenders) {
      expect(item.getgemsUrl).toMatch(
        /^https:\/\/getgems\.io\/collection\/EQDkOBHZfCRveplFeRXwY9-4Eamze4lDfBSELLz9I9gphxlO\/EQ/,
      );
    }
  });
  it("maps Кубок легенд to its collection", () => {
    expect(SEKA_SERIES.find((s) => s.id === "cups")?.getgemsUrl).toBe(
      "https://getgems.io/collection/EQApB_5uo7rWfwonjZeGcLJFBTe0S9g4T0_8COJK89NNE2Ed",
    );
  });
  it("maps Мастер комбинаций to sekagame", () => {
    expect(SEKA_SERIES.find((s) => s.id === "combos")?.getgemsUrl).toBe(
      "https://getgems.io/sekagame",
    );
  });
  it("maps Королевские фишки to its collection", () => {
    expect(SEKA_SERIES.find((s) => s.id === "chips")?.getgemsUrl).toBe(
      "https://getgems.io/collection/EQBcnNqNwqwbq8Ek12TbjaJNqFBiAEIjmVlm63UEPMwzxoMJ",
    );
  });
  it("maps Легенды стола to its collection", () => {
    expect(SEKA_SERIES.find((s) => s.id === "legends")?.getgemsUrl).toBe(
      "https://getgems.io/collection/EQASl8WQXUVrIQb4qdOHJOmAZ9KBhAWaT-5yHrxd1-OaB8TQ",
    );
  });
});

describe("Collection cards on the main screen", () => {
  it("counts the 24 Defender editions and their 600 copies", () => {
    const summary = collectionSummary(STATIC_CATALOG, "defenders");
    expect(summary.count).toBe(24);
    expect(summary.copies).toBe(600);
  });
  it("puts the rarest items on the cover", () => {
    expect(collectionSummary(STATIC_CATALOG, "seka").cover.map((item) => item.rarity)).toEqual([
      "Mythic",
      "Mythic",
      "Mythic",
    ]);
  });
  it("gives every collection a cover", () => {
    for (const collection of COLLECTIONS) {
      expect(collectionSummary(STATIC_CATALOG, collection.id).cover.length).toBeGreaterThan(0);
    }
  });
});

describe("Single NFTs tab", () => {
  it("lists only NFTs issued in one copy", () => {
    const single = singleItems(STATIC_CATALOG);
    expect(single.length).toBeGreaterThan(0);
    expect(single.every((item) => item.edition === 1)).toBe(true);
  });
});
