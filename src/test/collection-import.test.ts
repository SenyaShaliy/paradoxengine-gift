import { describe, expect, it } from "vitest";

import { buildCatalog, catalogContracts, STATIC_CATALOG } from "@/lib/catalog";
import { PRICE_BY_RARITY } from "@/lib/shop-rules";
import {
  buildEditions,
  friendlyAddress,
  parseContractInput,
  parseRemoteCollections,
  rarityOf,
  validateCollectionForm,
  type ChainNft,
  type RemoteCollection,
} from "@/lib/collection-import";

const CONTRACT = "EQDkOBHZfCRveplFeRXwY9-4Eamze4lDfBSELLz9I9gphxlO";

function nft(index: number, image: string, name: string, rarity: string): ChainNft {
  return {
    address: `0:${index.toString(16).padStart(64, "0")}`,
    verified: true,
    metadata: {
      name,
      description: `Боец. Экземпляр ${index} из 3.`,
      image,
      attributes: [
        { trait_type: "Редкость", value: rarity },
        { trait_type: "Номер NFT", value: `${index}/3` },
        { trait_type: "Девиз", value: "Никто, кроме нас" },
      ],
    },
    previews: [{ resolution: "500x500", url: `https://cache.tonapi.io/${image.length}.webp` }],
  };
}

describe("Contract address field", () => {
  it("accepts a contract address", () => {
    expect(parseContractInput(` ${CONTRACT} `)).toBe(CONTRACT);
  });
  it("accepts a Getgems collection link", () => {
    expect(parseContractInput(`https://getgems.io/collection/${CONTRACT}`)).toBe(CONTRACT);
  });
  it("rejects text that is not an address", () => {
    expect(parseContractInput("https://getgems.io/armyrf")).toBeNull();
    expect(parseContractInput("EQshort")).toBeNull();
  });
  it("requires a name and a valid address before adding", () => {
    expect(validateCollectionForm({ title: "", contract: CONTRACT, blurb: "" })).toMatch(/Название/);
    expect(validateCollectionForm({ title: "Курьеры", contract: "abc", blurb: "" })).toMatch(/адрес/);
    expect(validateCollectionForm({ title: "Курьеры", contract: CONTRACT, blurb: "" })).toBeNull();
  });
});

describe("Reading a collection from the chain", () => {
  it("builds the Getgems address of an NFT", () => {
    expect(
      friendlyAddress("0:c4bc124ff41afe5b931432728fe44839f742b9c5850aa73ba1f41d62eb007c52"),
    ).toBe("EQDEvBJP9Br-W5MUMnKP5Eg590K5xYUKpzuh9B1i6wB8Up24");
  });
  it("reads rarity written in Russian or English", () => {
    expect(rarityOf("Редкие")).toBe("Rare");
    expect(rarityOf("Legendary")).toBe("Legendary");
    expect(rarityOf("Мифический")).toBe("Mythic");
    expect(rarityOf(undefined)).toBeNull();
  });
  it("makes one card per artwork with the copies as its edition", () => {
    const result = buildEditions(
      [
        nft(1, "https://s.getgems.io/a.png", "Десантник #1/3", "Редкие"),
        nft(2, "https://s.getgems.io/a.png", "Десантник #2/3", "Редкие"),
        nft(3, "https://s.getgems.io/a.png", "Десантник #3/3", "Редкие"),
        nft(4, "https://s.getgems.io/b.png", "Моряк", "Epic"),
      ],
      CONTRACT,
    );
    expect(result.items.map((i) => [i.name, i.edition, i.rarity])).toEqual([
      ["Десантник", 3, "Rare"],
      ["Моряк", 1, "Epic"],
    ]);
    expect(result.copies).toBe(4);
    expect(result.items[0]?.description).toBe("Боец.");
    expect(result.items[0]?.attributes).toEqual([{ label: "Девиз", value: "Никто, кроме нас" }]);
    expect(result.warnings).toEqual([]);
  });
  it("warns when rarity is missing on-chain", () => {
    const result = buildEditions([nft(1, "https://s.getgems.io/a.png", "Голубь", "")], CONTRACT);
    expect(result.items[0]?.rarity).toBe("Rare");
    expect(result.warnings.join(" ")).toMatch(/редкость/);
  });
});

describe("Collections stored on the owner's server", () => {
  const items = buildEditions([nft(1, "https://s.getgems.io/a.png", "Голубь", "Epic")], CONTRACT).items;
  const remote: RemoteCollection = {
    id: `c-${CONTRACT}`,
    title: "Новые курьеры",
    blurb: "",
    contract: CONTRACT,
    getgemsUrl: `https://getgems.io/collection/${CONTRACT}`,
    items,
  };

  it("drops collections with unsafe links", () => {
    const unsafe = { ...remote, items: [{ ...items[0], image: "javascript:alert(1)" }] };
    expect(parseRemoteCollections([remote, unsafe, "junk"])).toEqual([remote]);
    expect(parseRemoteCollections({ not: "a list" })).toEqual([]);
  });
  it("charges the owner's price for an item that has one", () => {
    const first = remote.items[0]!;
    const catalog = buildCatalog([remote], { [first.id]: 420, "pack-parky": 30 });
    expect(catalog.items.find((i) => i.id === first.id)?.priceStars).toBe(420);
    expect(catalog.items.find((i) => i.id === "pack-parky")?.priceStars).toBe(30);
    expect(buildCatalog([remote]).items.find((i) => i.id === "pack-glyphs")?.priceStars).toBe(75);
  });
  it("shows an added collection before NFT usernames, priced by rarity", () => {
    const catalog = buildCatalog([remote]);
    const ids = catalog.collections.map((c) => c.id);
    expect(ids.indexOf(remote.id)).toBe(ids.length - 2);
    expect(ids.at(-1)).toBe("usernames");
    const item = catalog.items.find((i) => i.collection === remote.id);
    expect(item?.priceStars).toBe(PRICE_BY_RARITY.Epic.stars);
  });
  it("knows which contracts are already in the catalog", () => {
    expect(catalogContracts(STATIC_CATALOG)).toContain(CONTRACT);
  });
});
