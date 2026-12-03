// Real TON balance of a connected wallet, read in the browser from the public TonAPI.

const NANO_PER_TON = 1_000_000_000;

/** TonAPI reports the balance in nanotons; null when the answer is not a valid balance. */
export function parseTonBalance(payload: unknown): number | null {
  if (typeof payload !== "object" || payload === null) return null;
  const raw = (payload as Record<string, unknown>)["balance"];
  const nano = typeof raw === "string" ? Number(raw) : raw;
  if (typeof nano !== "number" || !Number.isFinite(nano) || nano < 0) return null;
  // Rounded down to 0.01 TON so the header never shows more than the wallet holds.
  return Math.floor(nano / (NANO_PER_TON / 100)) / 100;
}

export async function fetchTonBalance(address: string, signal?: AbortSignal): Promise<number | null> {
  const response = await fetch(
    `https://tonapi.io/v2/accounts/${encodeURIComponent(address)}`,
    signal ? { signal } : {},
  );
  if (!response.ok) return null;
  return parseTonBalance(await response.json());
}
