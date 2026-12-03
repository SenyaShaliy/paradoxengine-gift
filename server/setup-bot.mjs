// Tells Telegram where to send the bot's events (paid invoices, /start).
// Run once after the storefront is started with BOT_TOKEN, and again if the address changes:
//   BOT_TOKEN=<токен> node setup-bot.mjs https://адрес-вашего-магазина
import { createHash } from "node:crypto";

const token = process.env.BOT_TOKEN ?? "";
const origin = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!token || !origin.startsWith("https://")) {
  console.error("Нужны BOT_TOKEN в окружении и https-адрес магазина первым аргументом.");
  process.exit(1);
}

// TELEGRAM_API_URL: address of a relay when the server cannot reach Telegram directly;
// the same variable is read by the storefront (src/lib/shop.server.ts).
const api = (process.env.TELEGRAM_API_URL || "https://api.telegram.org").replace(/\/+$/, "");

async function call(method, params) {
  const response = await fetch(`${api}/bot${token}/${method}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(params),
  });
  return response.json();
}

try {
  await call("getMe", {});
} catch {
  console.error(`Нет связи с ${api}. Если сервер не достаёт до Telegram, укажите TELEGRAM_API_URL в настройках.`);
  process.exit(1);
}

// The same derivation as webhookSecret() in src/lib/telegram-auth.ts.
const secret = createHash("sha256").update(`telegram-webhook:${token}`).digest("base64url");
const set = await call("setWebhook", {
  url: `${origin}/api/public/telegram/webhook`,
  secret_token: secret,
  allowed_updates: ["message", "pre_checkout_query"],
});
if (!set.ok) {
  console.error(`Telegram отказал: ${set.description}`);
  process.exit(1);
}
const me = await call("getMe", {});
console.log(`Готово: бот @${me.result?.username} присылает события на ${origin}/api/public/telegram/webhook`);
