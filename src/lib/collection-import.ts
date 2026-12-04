// Turning an on-chain Getgems collection into catalog items. Pure functions plus the two
// network calls (TonAPI for the chain, the owner's server for storage); no React here.
import { z } from "zod";

import { OWNER_API_URL } from "./owner-server";
import { parseStarsPrices, type Rarity, type StarsPrices } from "./shop-rules";

export const TITLE_MIN = 2;
export const TITLE_MAX = 40;
export const BLURB_MAX = 120;
/** Safety cap: a collection larger than this is read only up to the cap, with a warning. */
export const MAX_NFTS = 2000;

const remoteItemSchema = z.object({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,80}$/),
  name: z.string().min(1).max(200),
  description: z.string().max(2000),
  image: z.string().startsWith("https://").max(600),
  imageFull: z.string().max(600),
  rarity: z.enum(["Mythic", "Legendary", "Epic", "Rare", "Uncommon", "Common"]),
  edition: z.number().int().min(1),
  attributes: z.array(z.object({ label: z.string().max(100), value: z.string().max(300) })).max(40),
  getgemsUrl: z.string().startsWith("https://getgems.io/").max(300),
});

const remoteCollectionSchema = z.object({
  id: z.string().regex(/^c-[A-Za-z0-9_-]{48}$/),
  title: z.string().min(TITLE_MIN).max(TITLE_MAX),
  blurb: z.string().max(BLURB_MAX),
  contract: z.string().regex(/^[A-Za-z0-9_-]{48}$/),
  getgemsUrl: z.string().startsWith("https://getgems.io/"),
  items: z.array(remoteItemSchema).min(1).max(500),
});

export type RemoteItem = z.infer<typeof remoteItemSchema>;
export type RemoteCollection = z.infer<typeof remoteCollectionSchema>;

/** Whatever the server sent, keep only well-formed collections: its data is rendered as links and images. */
export function parseRemoteCollections(value: unknown): RemoteCollection[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    const parsed = remoteCollectionSchema.safeParse(entry);
    return parsed.success ? [parsed.data] : [];
  });
}

/** Accepts a contract address or a Getgems link that contains one. */
export function parseContractInput(raw: string): string | null {
  const text = raw.trim();
  const rawForm = text.match(/^-?\d+:[0-9a-fA-F]{64}$/);
  if (rawForm) return text.toLowerCase();
  const friendly = text.match(/(?:^|\/)([EUk0]Q[A-Za-z0-9_-]{46})(?:$|[/?#])/);
  return friendly?.[1] ?? null;
}

export function validateCollectionForm(
  form: { title: string; contract: string; blurb: string },
): string | null {
  const title = form.title.trim();
  if (title.length < TITLE_MIN) return `Название не короче ${TITLE_MIN} символов`;
  if (title.length > TITLE_MAX) return `Название не длиннее ${TITLE_MAX} символов`;
  if (form.blurb.trim().length > BLURB_MAX) return `Описание не длиннее ${BLURB_MAX} символов`;
  if (parseContractInput(form.contract) === null)
    return "Укажите адрес контракта коллекции (начинается с EQ…) или ссылку на неё на Getgems";
  return null;
}

function crc16(bytes: Uint8Array): number {
  let crc = 0;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}

/** Raw "0:hex" address → the bounceable base64url form Getgems uses in its links. */
export function friendlyAddress(raw: string): string {
  const [workchain = "0", account = ""] = raw.split(":");
  const payload = new Uint8Array(36);
  payload[0] = 0x11;
  payload[1] = Number(workchain) & 0xff;
  for (let i = 0; i < 32; i++) payload[2 + i] = parseInt(account.slice(i * 2, i * 2 + 2), 16);
  const crc = crc16(payload.subarray(0, 34));
  payload[34] = crc >> 8;
  payload[35] = crc & 0xff;
  return btoa(String.fromCharCode(...payload))
    .replaceAll("+", "-")
    .replaceAll("/", "_");
}

/** The fields of a TonAPI NFT item this app reads. */
export interface ChainNft {
  address: string;
  verified?: boolean | undefined;
  metadata?:
    | {
        name?: string | undefined;
        description?: string | undefined;
        image?: string | undefined;
        attributes?: { trait_type?: unknown; value?: unknown }[] | undefined;
      }
    | undefined;
  previews?: { resolution: string; url: string }[] | undefined;
}

const RARITY_WORDS: [RegExp, Rarity][] = [
  [/^(mythic|миф)/, "Mythic"],
  [/^(legend|леген)/, "Legendary"],
  [/^(epic|эпи)/, "Epic"],
  [/^(rare|редк)/, "Rare"],
  [/^(uncommon|common|необыч|обыч)/, "Uncommon"],
];
const RARITY_TRAITS = ["редкость", "rarity"];
const EDITION_TRAITS = ["тираж", "edition", "supply"];
const SERIAL_TRAITS = ["номер", "номер nft", "number", "serial"];

export function rarityOf(value: string | undefined): Rarity | null {
  const word = value?.trim().toLowerCase() ?? "";
  return RARITY_WORDS.find(([pattern]) => pattern.test(word))?.[1] ?? null;
}

export interface ImportResult {
  items: RemoteItem[];
  copies: number;
  warnings: string[];
}

/**
 * One card per artwork: copies of the same picture form one edition, as in the built-in
 * collections. Names, attributes and supply come from the chain; prices do not.
 */
export function buildEditions(nfts: ChainNft[], contract: string): ImportResult {
  const warnings: string[] = [];
  const groups = new Map<string, ChainNft[]>();
  let skipped = 0;
  for (const nft of nfts) {
    const image = nft.metadata?.image;
    if (!image || !nft.metadata?.name) skipped++;
    else groups.set(image, [...(groups.get(image) ?? []), nft]);
  }
  if (skipped > 0) warnings.push(`Пропущено NFT без названия или картинки: ${skipped}`);
  if (nfts.some((nft) => nft.verified === false))
    warnings.push("TonAPI не подтверждает, что все NFT принадлежат этой коллекции");

  const items: RemoteItem[] = [];
  let noRarity = 0;
  let supplyMismatch = 0;
  for (const copies of groups.values()) {
    const first = copies[0];
    const meta = first?.metadata;
    if (!first || !meta?.name || !meta.image) continue;
    const traits = (meta.attributes ?? []).flatMap((a) =>
      typeof a.trait_type === "string" && (typeof a.value === "string" || typeof a.value === "number")
        ? [{ label: a.trait_type, value: String(a.value) }]
        : [],
    );
    const trait = (names: string[]) =>
      traits.find((t) => names.includes(t.label.trim().toLowerCase()))?.value;

    const preview = first.previews?.find((p) => p.resolution === "500x500")?.url;
    const image = preview ?? meta.image;
    if (!image.startsWith("https://")) {
      skipped++;
      continue;
    }
    const rarity = rarityOf(trait(RARITY_TRAITS));
    if (rarity === null) noRarity++;
    const declared = Number(trait(EDITION_TRAITS)?.match(/\d+/)?.[0]);
    const edition = Number.isInteger(declared) && declared > 0 ? declared : copies.length;
    if (edition !== copies.length) supplyMismatch++;

    items.push({
      id: `c-${contract}-${items.length + 1}`.slice(0, 80),
      name: meta.name.replace(/\s+#\d+(\/\d+)?$/, "").slice(0, 200),
      description: (meta.description ?? "").replace(/\s*Экземпляр \d+ из \d+\.$/, "").slice(0, 2000),
      image,
      imageFull: meta.image,
      rarity: rarity ?? "Rare",
      edition,
      attributes: traits
        .filter(
          (t) =>
            ![...RARITY_TRAITS, ...EDITION_TRAITS, ...SERIAL_TRAITS].includes(
              t.label.trim().toLowerCase(),
            ),
        )
        .slice(0, 40),
      getgemsUrl: `https://getgems.io/collection/${contract}/${friendlyAddress(first.address)}`,
    });
  }
  if (noRarity > 0)
    warnings.push(`У ${noRarity} предметов редкость не указана в блокчейне — поставлена «Rare»`);
  if (supplyMismatch > 0)
    warnings.push(
      `У ${supplyMismatch} предметов заявленный тираж не совпадает с числом выпущенных экземпляров`,
    );
  return { items, copies: items.reduce((sum, item) => sum + item.edition, 0), warnings };
}

export interface ChainCollection extends ImportResult {
  /** Canonical friendly address of the collection. */
  contract: string;
  chainName: string;
  chainDescription: string;
}

const TONAPI = "https://tonapi.io/v2/nfts/collections";

async function tonapi(path: string): Promise<unknown> {
  const response = await fetch(`${TONAPI}/${path}`);
  if (response.status === 404 || response.status === 400)
    throw new Error("Коллекция с таким адресом не найдена в блокчейне TON");
  if (response.status === 429) throw new Error("TonAPI просит подождать — повторите через минуту");
  if (!response.ok) throw new Error("TonAPI сейчас недоступен — повторите позже");
  return response.json();
}

const chainCollectionSchema = z.object({
  address: z.string(),
  metadata: z.object({ name: z.string().optional(), description: z.string().optional() }).optional(),
});
const chainItemsSchema = z.object({ nft_items: z.array(z.custom<ChainNft>((v) => typeof v === "object" && v !== null && typeof (v as ChainNft).address === "string")) });

/** Reads the collection from the chain (through TonAPI) straight from the browser. */
export async function fetchChainCollection(input: string): Promise<ChainCollection> {
  const address = parseContractInput(input);
  if (address === null) throw new Error("Неверный адрес контракта");
  const head = chainCollectionSchema.parse(await tonapi(address));
  const contract = friendlyAddress(head.address);

  const nfts: ChainNft[] = [];
  for (let offset = 0; offset < MAX_NFTS; offset += 100) {
    // TonAPI allows about one request per second without a key.
    if (offset > 0) await new Promise((resolve) => setTimeout(resolve, 1100));
    const batch = chainItemsSchema.parse(await tonapi(`${address}/items?limit=100&offset=${offset}`));
    nfts.push(...batch.nft_items);
    if (batch.nft_items.length < 100) break;
  }
  if (nfts.length === 0) throw new Error("В этой коллекции пока нет ни одного NFT");

  const result = buildEditions(nfts, contract);
  if (nfts.length >= MAX_NFTS)
    result.warnings.push(`Коллекция больше ${MAX_NFTS} NFT — прочитаны только первые ${MAX_NFTS}`);
  if (result.items.length === 0) throw new Error("В коллекции не нашлось NFT с названием и картинкой");
  return {
    ...result,
    contract,
    chainName: head.metadata?.name ?? "",
    chainDescription: head.metadata?.description ?? "",
  };
}

export function toRemoteCollection(
  form: { title: string; blurb: string },
  chain: ChainCollection,
): RemoteCollection {
  return {
    id: `c-${chain.contract}`,
    title: form.title.trim(),
    blurb: form.blurb.trim(),
    contract: chain.contract,
    getgemsUrl: `https://getgems.io/collection/${chain.contract}`,
    items: chain.items,
  };
}

/** What the owner keeps on their server: added collections and the prices they set. */
export interface RemoteCatalog {
  collections: RemoteCollection[];
  prices: StarsPrices;
}

export function parseRemoteCatalog(value: unknown): RemoteCatalog {
  const data = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
  return {
    collections: parseRemoteCollections(data["collections"]),
    prices: parseStarsPrices(data["prices"]),
  };
}

/** Reads both lists from the owner's server at `base`; a part that does not answer stays empty. */
export async function fetchRemoteCatalog(base: string): Promise<RemoteCatalog> {
  const read = async (path: string): Promise<unknown> => {
    try {
      const response = await fetch(`${base}/api/${path}`, { signal: AbortSignal.timeout(4000) });
      return response.ok ? await response.json() : null;
    } catch {
      return null;
    }
  };
  const [collections, prices] = await Promise.all([read("collections"), read("prices")]);
  return parseRemoteCatalog({ collections, prices });
}

/** Empty when the owner's server is not connected. */
export async function loadRemoteCatalog(): Promise<RemoteCatalog> {
  return OWNER_API_URL ? fetchRemoteCatalog(OWNER_API_URL) : { collections: [], prices: {} };
}

async function adminRequest(method: "GET" | "PUT" | "DELETE", path: string, key: string, body?: unknown) {
  if (!OWNER_API_URL) throw new Error("Сервер ещё не подключён");
  let response: Response;
  try {
    response = await fetch(`${OWNER_API_URL}/api/admin/${path}`, {
      method,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new Error("Сервер не отвечает — проверьте, что он запущен");
  }
  if (response.status === 401) throw new Error("Неверный ключ администратора");
  if (response.status === 429) throw new Error("Слишком много попыток — подождите минуту");
  if (!response.ok) throw new Error("Сервер отклонил запрос");
  return response;
}

export function saveRemoteCollection(collection: RemoteCollection, key: string) {
  return adminRequest("PUT", `collections/${encodeURIComponent(collection.id)}`, key, collection);
}

export function deleteRemoteCollection(id: string, key: string) {
  return adminRequest("DELETE", `collections/${encodeURIComponent(id)}`, key);
}

/** Sets the Stars price of the given items; the other prices stay as they are. */
export function saveStarsPrices(prices: StarsPrices, key: string) {
  return adminRequest("PUT", "prices", key, prices);
}

/** A buyer's request to receive a bought item as an NFT in their TON wallet. */
export interface TransferRequest {
  id: string;
  itemId: string;
  serial: number | null;
  address: string;
}

const transferRequestsSchema = z.array(
  z.object({ id: z.string(), itemId: z.string(), serial: z.number().nullable(), address: z.string() }),
);

export async function loadTransferRequests(key: string): Promise<TransferRequest[]> {
  const response = await adminRequest("GET", "transfers", key);
  return transferRequestsSchema.parse(await response.json());
}

/** The owner has sent the NFT from their wallet. */
export function markTransferDone(id: string, key: string) {
  return adminRequest("PUT", `transfers/${encodeURIComponent(id)}`, key);
}
