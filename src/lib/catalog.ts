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
import genesisCore from "@/assets/items/genesis-core.webp";
import genesisHourglass from "@/assets/items/genesis-hourglass.webp";
import genesisCrystal from "@/assets/items/genesis-crystal.webp";
import genesisCache from "@/assets/items/genesis-cache.webp";
import giftMobius from "@/assets/items/gift-mobius.webp";
import giftCat from "@/assets/items/gift-cat.webp";
import giftKlein from "@/assets/items/gift-klein.webp";
import giftPenrose from "@/assets/items/gift-penrose.webp";
import giftKey from "@/assets/items/gift-key.webp";
import giftSingularity from "@/assets/items/gift-singularity.webp";
import stickerParky from "@/assets/items/sticker-parky.webp";
import emojiGlyphs from "@/assets/items/emoji-glyphs.webp";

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
  /** Living effects ItemArt draws over the picture (`.fx-*` in styles.css). */
  effects?: ItemEffect[];
}

export type ItemEffect = "orbit" | "sparks" | "pulse" | "holo";

export interface CollectionDef {
  id: CollectionId;
  title: string;
  blurb: string;
  getgemsUrl?: string;
}

/** Built-in collections; the full list a visitor sees is `buildCatalog(...)`. */
export const COLLECTIONS: CollectionDef[] = [
  {
    id: "genesis",
    title: "Genesis Core",
    blurb: "Лимитированные артефакты в честь открытия ParadoxEngine Gift — больше не повторятся",
  },
  {
    id: "warehouse",
    title: "Склад подарков",
    blurb: "Невозможные предметы на каждый день: от ленты Мёбиуса до карманной сингулярности",
  },
  { id: "seka", title: "Seka-Room", blurb: "Фишки, комбинации карт и кубки чемпионов" },
  {
    id: "defenders",
    title: "Защитники",
    blurb: "Бойцы родов войск с шевронами, девизами и оружием",
    getgemsUrl: "https://getgems.io/collection/EQDkOBHZfCRveplFeRXwY9-4Eamze4lDfBSELLz9I9gphxlO",
  },
  { id: "couriers", title: "TON Couriers", blurb: "Почтовые кибер-голуби" },
  { id: "stickers", title: "Стикеры", blurb: "Стикеры с дроном Парки и светящиеся эмодзи Engine Glyphs" },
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

const RARITIES: Rarity[] = ["Mythic", "Legendary", "Epic", "Rare", "Uncommon", "Common"];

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
];

interface OpeningSpec {
  id: string;
  collection: CollectionId;
  name: string;
  description: string;
  image: string;
  rarity: Rarity;
  /** null = not numbered: sold without an edition limit. */
  edition: number | null;
  priceStars: number;
  priceTon: number | null;
  kind: "nft" | "pack";
  type: string;
  effects: ItemEffect[];
}

/** ParadoxEngine Gift's own launch line-up; prices and editions are the owner's. */
const OPENING: OpeningSpec[] = [
  {
    id: "genesis-core",
    collection: "genesis",
    name: "Paradox Genesis — Сердце Двигателя",
    description: "Парящее ядро Двигателя Парадоксов: кольца вращаются, энергия не иссякает.",
    image: genesisCore,
    rarity: "Mythic",
    edition: 25,
    priceStars: 500,
    priceTon: 5,
    kind: "nft",
    type: "Артефакт открытия",
    effects: ["pulse", "orbit"],
  },
  {
    id: "genesis-hourglass",
    collection: "genesis",
    name: "Quantum Hourglass — Квантовые часы",
    description: "Песочные часы, в которых частицы света текут снизу вверх — вопреки гравитации.",
    image: genesisHourglass,
    rarity: "Legendary",
    edition: 50,
    priceStars: 250,
    priceTon: 2.5,
    kind: "nft",
    type: "Артефакт открытия",
    effects: ["sparks"],
  },
  {
    id: "genesis-crystal",
    collection: "genesis",
    name: "Hyper-Crystal — Осколок Сингулярности",
    description: "Тёмный кристалл, в сердце которого горит точка сингулярности.",
    image: genesisCrystal,
    rarity: "Epic",
    edition: 100,
    priceStars: 100,
    priceTon: 1,
    kind: "nft",
    type: "Артефакт открытия",
    effects: ["pulse", "holo"],
  },
  {
    id: "genesis-cache",
    collection: "genesis",
    name: "Founder's Cache — Кейс Первопроходца",
    description: "Герметичный титановый кейс с золотой голографической печатью запуска.",
    image: genesisCache,
    rarity: "Rare",
    edition: 250,
    priceStars: 50,
    priceTon: 0.5,
    kind: "nft",
    type: "Артефакт открытия",
    effects: ["holo"],
  },
  {
    id: "gift-mobius",
    collection: "warehouse",
    name: "Лента Мёбиуса",
    description: "Кольцо с одной стороной: свет бежит по нему бесконечно и всегда возвращается.",
    image: giftMobius,
    rarity: "Common",
    edition: null,
    priceStars: 15,
    priceTon: null,
    kind: "nft",
    type: "Подарок",
    effects: ["orbit"],
  },
  {
    id: "gift-cat",
    collection: "warehouse",
    name: "Кот Шрёдингера",
    description: "Голографический кот в коробке: он одновременно здесь и не здесь, пока не откроете.",
    image: giftCat,
    rarity: "Common",
    edition: null,
    priceStars: 25,
    priceTon: null,
    kind: "nft",
    type: "Подарок",
    effects: ["sparks"],
  },
  {
    id: "gift-klein",
    collection: "warehouse",
    name: "Бутылка Клейна",
    description: "Сосуд без внутренней и внешней стороны — неоновая жидкость течёт сквозь саму себя.",
    image: giftKlein,
    rarity: "Common",
    edition: null,
    priceStars: 35,
    priceTon: null,
    kind: "nft",
    type: "Подарок",
    effects: ["sparks"],
  },
  {
    id: "gift-penrose",
    collection: "warehouse",
    name: "Треугольник Пенроуза",
    description: "Невозможная фигура из титана и света — глаз верит, разум спорит.",
    image: giftPenrose,
    rarity: "Rare",
    edition: null,
    priceStars: 75,
    priceTon: null,
    kind: "nft",
    type: "Подарок",
    effects: ["pulse"],
  },
  {
    id: "gift-key",
    collection: "warehouse",
    name: "Cipher Key — Ключ шифра",
    description: "Квантовый ключ из парящих голографических сегментов.",
    image: giftKey,
    rarity: "Epic",
    edition: null,
    priceStars: 120,
    priceTon: null,
    kind: "nft",
    type: "Подарок",
    effects: ["holo"],
  },
  {
    id: "gift-singularity",
    collection: "warehouse",
    name: "Pocket Singularity — Карманная сингулярность",
    description: "Микро-чёрная дыра в магнитной ловушке. Держите подальше от носков.",
    image: giftSingularity,
    rarity: "Legendary",
    edition: null,
    priceStars: 300,
    priceTon: null,
    kind: "nft",
    type: "Подарок",
    effects: ["pulse", "orbit"],
  },
  {
    id: "pack-parky",
    collection: "stickers",
    name: "Стикерпак «Дрон Парки: Quantum Pulse»",
    description: "Эмоции дрона Парки для переписки. После оплаты бот пришлёт ссылку на пак.",
    image: stickerParky,
    rarity: "Uncommon",
    edition: null,
    priceStars: 75,
    priceTon: null,
    kind: "pack",
    type: "Стикерпак",
    effects: ["pulse"],
  },
  {
    id: "pack-glyphs",
    collection: "stickers",
    name: "Эмодзи «Engine Glyphs»",
    description: "Светящиеся значки для сообщений и статуса. После оплаты бот пришлёт ссылку на набор.",
    image: emojiGlyphs,
    rarity: "Uncommon",
    edition: null,
    priceStars: 75,
    priceTon: null,
    kind: "pack",
    type: "Набор эмодзи",
    effects: ["sparks"],
  },
];

const opening: Item[] = OPENING.map(({ type, ...spec }) => ({
  ...spec,
  series: null,
  imageFull: spec.image,
  attributes: [{ label: "Тип", value: type }],
  getgemsUrl: null,
}));

export const ITEMS: Item[] = [...opening, ...seka, ...defenders, ...samples];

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
  return item.kind === "pack" ? "Ссылку на набор пришлёт бот" : "Без ограничения тиража";
}
