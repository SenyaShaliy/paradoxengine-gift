// Proof of who opened the Mini App: Telegram signs the launch data with the bot's token.
// Web Crypto only, so the same check runs on the owner's Node server and in tests.

export interface TelegramUser {
  id: number;
  firstName: string;
  /** Without @; null when the user has no username. */
  username: string | null;
}

const encoder = new TextEncoder();

async function hmac(key: Uint8Array<ArrayBuffer>, data: string): Promise<Uint8Array<ArrayBuffer>> {
  const cryptoKey = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, encoder.encode(data)));
}

function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** The user from Telegram.WebApp.initData; null when the signature is wrong or the data is old. */
export async function verifyInitData(
  initData: string,
  botToken: string,
  nowMs: number,
  maxAgeSeconds = 24 * 60 * 60,
): Promise<TelegramUser | null> {
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !botToken) return null;
  params.delete("hash");
  const check = [...params.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");
  const secret = await hmac(encoder.encode("WebAppData"), botToken);
  const expected = [...(await hmac(secret, check))].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  if (!sameText(expected, hash)) return null;

  const authDate = Number(params.get("auth_date"));
  if (!Number.isFinite(authDate) || nowMs / 1000 - authDate > maxAgeSeconds) return null;

  try {
    const user: unknown = JSON.parse(params.get("user") ?? "");
    if (typeof user !== "object" || user === null) return null;
    const { id, first_name, username } = user as Record<string, unknown>;
    if (typeof id !== "number" || !Number.isSafeInteger(id)) return null;
    return {
      id,
      firstName: typeof first_name === "string" && first_name ? first_name : "Гость",
      username: typeof username === "string" && username ? username : null,
    };
  } catch {
    return null;
  }
}

/** Secret Telegram sends with every update, derived from the token so there is one secret to keep. */
export async function webhookSecret(botToken: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(`telegram-webhook:${botToken}`)));
  return btoa(String.fromCharCode(...digest)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
}

export { sameText };
