import sekaItems from "./seka-catalog.json";
import defenderItems from "./defenders-catalog.json";
import type { RemoteCollection } from "./collection-import";
import {
  editionLabel,
  handleOfItemId,
  handleRarity,
  PRICE_BY_RARITY,
  pricedUsername,
  withStarsPrice,
  type PricedItem,
  type StarsPrices,
  type Rarity,
} from "./shop-rules";

import courierExpress from "@/assets/items/courier-express.webp";
import courierNight from "@/assets/items/courier-night.webp";
import courierPost from "@/assets/items/courier-post.webp";
import stickerSeka from "@/assets/items/sticker-seka.webp";
import stickerPigeon from "@/assets/items/sticker-pigeon.webp";
import stickerHolo from "@/assets/items/sticker-holo.webp";

/** Built-in ids ("seka", "defenders", …) or "c-<contract>" for collections added on the owner's server. */
export type CollectionId = string;

export interface Attribute {
  label: string;
  value: string;
}

export interface Item extends PricedItem {
  collection: CollectionId;
  /** Sub-collection inside Seka-Room; null elsewhere. */
  series: string | null;
  name: string;
  description: string;
  image: string;
  imageFull: string;
  rarity: Rarity;
  attributes: Attribute[];
  /**
   * "pack" = sticker pack access delivered by the bot; "nft" = collectible;
   * "username" = a one-of-one NFT name with no picture (image is empty, drawn by ItemArt).
   */
  kind: "nft" | "pack" | "username";
  getgemsUrl: string | null;
}

export interface CollectionDef {
  id: CollectionId;
  title: string;
  blurb: string;
  getgemsUrl?: string;
}

/** Built-in collections; the full list a visitor sees is `buildCatalog(...)`. */
export const COLLECTIONS: CollectionDef[] = [
  { id: "seka", title: "Seka-Room", blurb: "Фишки, комбинации карт и кубки чемпионов" },
  {
    id: "defenders",
    title: "Защитники",
    blurb: "Бойцы родов войск с шевронами, девизами и оружием",
    getgemsUrl: "https://getgems.io/collection/EQDkOBHZfCRveplFeRXwY9-4Eamze4lDfBSELLz9I9gphxlO",
  },
  { id: "couriers", title: "TON Couriers", blurb: "Почтовые кибер-голуби" },
  { id: "stickers", title: "Стикеры", blurb: "Стикерпаки за звёзды и коллекционные NFT-стикеры" },
  {
    id: "usernames",
    title: "NFT-имена",
    blurb: "Выберите свободное имя — оно станет вашим NFT. Чем короче имя, тем оно редче",
  },
];

export const SEKA_SERIES: { id: string; title: string; getgemsUrl: string }[] = [
  {
    id: "legends",
    title: "Легенды стола",
    getgemsUrl: "https://getgems.io/collection/EQASl8WQXUVrIQb4qdOHJOmAZ9KBhAWaT-5yHrxd1-OaB8TQ",
  },
  {
    id: "chips",
    title: "Королевские фишки",
    getgemsUrl: "https://getgems.io/collection/EQBcnNqNwqwbq8Ek12TbjaJNqFBiAEIjmVlm63UEPMwzxoMJ",
  },
  { id: "combos", title: "Мастер комбинаций", getgemsUrl: "https://getgems.io/sekagame" },
  {
    id: "cups",
    title: "Кубок легенд",
    getgemsUrl: "https://getgems.io/collection/EQApB_5uo7rWfwonjZeGcLJFBTe0S9g4T0_8COJK89NNE2Ed",
  },
];

const RARITIES: Rarity[] = ["Mythic", "Legendary", "Epic", "Rare", "Uncommon"];

function toRarity(value: string): Rarity {
  return RARITIES.find((r) => r === value) ?? "Rare";
}

// Real on-chain items (TEP-64) read from the owner's Getgems collections.
const seka: Item[] = sekaItems.map((raw) => {
  const rarity = toRarity(raw.rarity);
  const price = PRICE_BY_RARITY[rarity];
  return {
    id: raw.id,
    collection: "seka",
    series: raw.series,
    name: raw.name,
    description: raw.description,
    image: raw.image,
    imageFull: raw.imageFull,
    rarity,
    edition: raw.edition,
    attributes: raw.attributes,
    kind: "nft",
    getgemsUrl: raw.getgemsUrl,
    priceStars: price.stars,
    priceTon: price.ton,
  };
});

const defenderImages = import.meta.glob<{ url: string }>("../assets/defenders/*.asset.json", {
  eager: true,
  import: "default",
});

const defenders: Item[] = defenderItems.map((raw) => {
  const rarity = toRarity(raw.rarity);
  const price = PRICE_BY_RARITY[rarity];
  const image = defenderImages[`../assets/defenders/${raw.id}.webp.asset.json`];
  if (!image) throw new Error(`Missing Defender image: ${raw.id}`);
  return {
    ...raw,
    collection: "defenders",
    series: null,
    image: image.url,
    imageFull: image.url,
    rarity,
    kind: "nft",
    priceStars: price.stars,
    priceTon: price.ton,
  };
});

function sample(
  id: string,
  collection: CollectionId,
  name: string,
  description: string,
  image: string,
  rarity: Rarity,
  edition: number,
  attributes: Attribute[],
): Item {
  const price = PRICE_BY_RARITY[rarity];
  return {
    id,
    collection,
    series: null,
    name,
    description,
    image,
    imageFull: image,
    rarity,
    edition,
    attributes,
    kind: "nft",
    getgemsUrl: null,
    priceStars: price.stars,
    priceTon: price.ton,
  };
}

// Sample items for collections that are not on Getgems yet.
const samples: Item[] = [
  sample(
    "courier-post",
    "couriers",
    "Почтмейстер",
    "Золотой кибер-голубь со свитком — глава почтовой службы.",
    courierPost,
    "Legendary",
    5,
    [
      { label: "Модель", value: "Почтмейстер" },
      { label: "Груз", value: "Свиток с печатью" },
    ],
  ),
  sample(
    "courier-night",
    "couriers",
    "Ночной курьер",
    "Бесшумный чёрный кибер-голубь для ночных доставок.",
    courierNight,
    "Epic",
    10,
    [
      { label: "Модель", value: "Стелс" },
      { label: "Груз", value: "Курьерская сумка" },
    ],
  ),
  sample(
    "courier-express",
    "couriers",
    "Голубь-экспресс",
    "Хромированный кибер-голубь со светящимся конвертом.",
    courierExpress,
    "Rare",
    25,
    [
      { label: "Модель", value: "Экспресс" },
      { label: "Груз", value: "Конверт" },
    ],
  ),
  sample(
    "sticker-holo",
    "stickers",
    "Голографический туз",
    "Коллекционный NFT-стикер с радужной фольгой.",
    stickerHolo,
    "Epic",
    10,
    [{ label: "Тип", value: "NFT-стикер" }],
  ),
  {
    id: "pack-seka",
    collection: "stickers",
    series: null,
    name: "Стикерпак «Seka-эмоции»",
    description: "Доступ к стикерпаку. После оплаты бот пришлёт ссылку на пак.",
    image: stickerSeka,
    imageFull: stickerSeka,
    rarity: "Uncommon",
    edition: null,
    attributes: [{ label: "Тип", value: "Стикерпак" }],
    kind: "pack",
    getgemsUrl: null,
    priceStars: 75,
    priceTon: null,
  },
  {
    id: "pack-pigeon",
    collection: "stickers",
    series: null,
    name: "Стикерпак «Кибер-голуби»",
    description: "Доступ к стикерпаку. После оплаты бот пришлёт ссылку на пак.",
    image: stickerPigeon,
    imageFull: stickerPigeon,
    rarity: "Uncommon",
    edition: null,
    attributes: [{ label: "Тип", value: "Стикерпак" }],
    kind: "pack",
    getgemsUrl: null,
    priceStars: 75,
    priceTon: null,
  },
];

export const ITEMS: Item[] = [...seka, ...defenders, ...samples];

/** Everything a visitor can browse: built-in collections plus the ones added on the owner's server. */
export interface Catalog {
  collections: CollectionDef[];
  items: Item[];
}

export function buildCatalog(remote: RemoteCollection[], prices: StarsPrices = {}): Catalog {
  const builtIn = new Set(COLLECTIONS.map((c) => c.id));
  const added = remote.filter((c) => !builtIn.has(c.id));
  return {
    // NFT usernames stay last: they are a service, not a collection of pictures.
    collections: [
      ...COLLECTIONS.filter((c) => c.id !== "usernames"),
      ...added.map((c) => ({ id: c.id, title: c.title, blurb: c.blurb, getgemsUrl: c.getgemsUrl })),
      ...COLLECTIONS.filter((c) => c.id === "usernames"),
    ],
    items: [
      ...ITEMS,
      ...added.flatMap((c) =>
        c.items.map((raw): Item => {
          const price = PRICE_BY_RARITY[raw.rarity];
          return {
            ...raw,
            collection: c.id,
            series: null,
            kind: "nft",
            priceStars: price.stars,
            priceTon: price.ton,
          };
        }),
      ),
    ].map((item) => withStarsPrice(item, prices)),
  };
}

export const STATIC_CATALOG = buildCatalog([]);

/** One-of-one NFTs: the "Единичные NFT" tab of the home screen. */
export function singleItems(catalog: Catalog): Item[] {
  return catalog.items.filter((item) => item.edition === 1);
}

/** Contract addresses already in the catalog, so the same collection is not added twice. */
export function catalogContracts(catalog: Catalog): string[] {
  const urls = [...catalog.collections, ...SEKA_SERIES].map((c) => c.getgemsUrl ?? "");
  return urls.flatMap((url) => url.match(/\/collection\/([A-Za-z0-9_-]{48})/)?.[1] ?? []);
}

/** NFT usernames are not listed: the item is built from the name the buyer typed. */
export function usernameItem(handle: string): Item | null {
  const priced = pricedUsername(handle);
  if (!priced) return null;
  return {
    ...priced,
    collection: "usernames",
    series: null,
    name: `@${handle}`,
    description:
      "Уникальное NFT-имя в ParadoxEngine Gift. Сделайте его основным в профиле, подарите другу или перенесите в TON.",
    image: "",
    imageFull: "",
    rarity: handleRarity(handle),
    attributes: [
      { label: "Тип", value: "NFT-имя" },
      { label: "Длина", value: `${handle.length} симв.` },
    ],
    kind: "username",
    getgemsUrl: null,
  };
}

export function findItem(catalog: Catalog, id: string): Item | undefined {
  const listed = catalog.items.find((item) => item.id === id);
  if (listed) return listed;
  const handle = handleOfItemId(id);
  return handle === null ? undefined : (usernameItem(handle) ?? undefined);
}

export interface CollectionSummary {
  /** Up to three rarest items, shown fanned on the collection card. */
  cover: Item[];
  count: number;
  /** Numbered copies across all editions; sticker packs have none. */
  copies: number;
  minStars: number | null;
  rarity: Rarity;
}

/** Everything a collection card shows is derived from the items, so a new collection needs no extra data. */
export function collectionSummary(catalog: Catalog, id: CollectionId): CollectionSummary {
  const items =
    id === "usernames"
      ? ["alex", "crypto", "yourname"].flatMap((handle) => usernameItem(handle) ?? [])
      : catalog.items.filter((item) => item.collection === id);
  const ranked = [...items].sort(
    (a, b) => RARITIES.indexOf(a.rarity) - RARITIES.indexOf(b.rarity),
  );
  const listed = id === "usernames" ? [] : items;
  return {
    cover: ranked.slice(0, 3),
    count: listed.length,
    copies: listed.reduce((sum, item) => sum + (item.edition ?? 0), 0),
    minStars: items.length > 0 ? Math.min(...items.map((item) => item.priceStars)) : null,
    rarity: ranked[0]?.rarity ?? "Epic",
  };
}

/** Availability line under an item: usernames are one-of-one, so no edition counter. */
export function availabilityLabel(item: Item, remaining: number | null): string {
  if (item.kind === "username") return remaining === 0 ? "Имя занято" : "Имя свободно";
  return editionLabel(remaining, item.edition);
}

/** What the owner holds: a numbered copy, a username or a sticker pack link. */
export function ownershipLabel(item: Item, serial: number | null): string {
  if (item.kind === "username") return "NFT-имя · единственный экземпляр";
  if (serial !== null && item.edition !== null) return `№ ${serial} из ${item.edition}`;
  return "Ссылку на стикерпак пришлёт бот";
}
