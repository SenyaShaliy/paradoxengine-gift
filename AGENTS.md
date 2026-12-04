<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Shop rules (prices, gift validation and claiming, purchase transition) are pure functions in `src/lib/shop-rules.ts`, tested in `src/test/shop-rules.test.ts`; UI and server only call them. Why: one testable rule set.
- The shop is a trial (in-memory `ShopProvider` state, nothing charged) unless `BOT_TOKEN`, `ADMIN_KEY` and `MINI_APP_LINK` are set on the web service; then `src/lib/shop.server.ts` (via `/api/public/shop/$action` and `/api/public/telegram/webhook`) takes Telegram Stars. Why: the build stays harmless without a bot.
- Live requests are trusted only by Telegram's signed launch data (`verifyInitData`); the webhook checks `webhookSecret()`, mirrored in `server/setup-bot.mjs`. Only a `successful_payment` update creates an item. Why: the client can be forged.
- `shop.server.ts` applies `shop-rules.ts`; `server/server.mjs` only stores (`/api/internal/shop/*`, ADMIN_KEY) and settles races atomically (`src/test/owner-server.test.ts`). Gifts reach the client only through `giftForViewer`. Why: it hides an anonymous sender.
- The header shows only the connected wallet's real TON balance (`ton-balance.ts`); never made-up balances.
- Seka-Room items come from `seka-catalog.json`, generated from the owner's Getgems collections via tonapi.io; never hand-edit it: the chain is the source of truth.
- `@tonconnect/ui` is browser-only: load it in an effect through the single `loadTonConnect()` instance.
- The TON Connect manifest is served by `/api/public/tonconnect-manifest` from `publicOrigin(request)` (`src/lib/public-origin.ts`), which honours `X-Forwarded-Proto`. Why: wallets fetch it without sign-in, the URL must match the serving domain, and behind the owner's Nginx the app sees plain http.
- `/` has two tabs, collection cards and one-of-one NFTs (`singleItems()`, edition 1), chosen by the optional `view` search param so plain links to `/` need no search; each collection opens at `/collection/$collectionId`, whose `series` search param uses a hand-written `validateSearch`. Why: `@tanstack/zod-adapter` types do not infer with zod 4.
- The owner runs their own infrastructure: no Lovable Cloud, Lovable sign-in or AI Gateway. Stored data lives on the owner's server (`server/server.mjs`, dependency-free Node, JSON file, admin routes behind the `ADMIN_KEY` bearer key); the app reaches it at `OWNER_API_URL` in `src/lib/owner-server.ts` (empty = not connected, built-in catalog only). Why: the owner's explicit requirement. Ignore `src/integrations/supabase/*`; nothing imports it.
- Read the catalog in components through `useCatalog()` (built-in collections + those loaded by the root route loader from the owner's server) and pass it to `findItem`, `collectionSummary`, `singleItems`; never read `ITEMS`/`COLLECTIONS` directly in UI. Why: collections added at `/admin` exist only in that merged catalog.
- `/admin` reads a collection from TonAPI in the browser and groups it with `buildEditions()` in `src/lib/collection-import.ts` (tested in `src/test/collection-import.test.ts`); the server only validates and stores the result, and the app re-validates what it loads with `parseRemoteCollections`. The admin key is typed per session and never stored in the browser. Why: one tested import rule, and server data is rendered as links and images.
- Owner-set Stars prices (`/api/prices`) are applied by `buildCatalog(collections, prices)` for display and invoice alike; the rarity table is only the fallback.
- The app is dark-only; `:root` and `.dark` share one palette, and rarity colour reaches components through `data-rarity` → `--rarity`.
- Collection and series source links live with their catalog definitions; NFT links stay on-chain item metadata.
- Defender editions come from `scripts/import-defenders.py` → `src/lib/defenders-catalog.json` (grouped by on-chain image, asset-pointer images).
- NFT usernames are not catalog rows: `usernameItem(handle)` in `src/lib/catalog.ts` builds a one-of-one item (id `username:<handle>`, kind `username`) from the typed name, and `findItem` resolves those ids. Validation, length tiers, reserved names and `activateUsername` live in `shop-rules.ts`. Why: any free name can be bought, so the list cannot be enumerated.
- The brand name string is "ParadoxEngine Gift" in route `head()` titles, the header and the TON Connect manifest; change all of them together.
- Anything pinned to a screen edge (`AppShell` header and nav, item sheet, toasts, pages without `AppShell`) is offset by `--tg-top` / `--tg-bottom` from `src/styles.css` (0 in a browser). Why: a full-screen Mini App draws Telegram's buttons over the page.
- Bot cards: `sendCard` (`shop.server.ts`) uploads the item picture itself, falling back to text. Why: Telegram cannot reach the owner's server.
- Telegram Bot API calls go to `TELEGRAM_API_URL` when set (a relay).
- Own (off-chain) items are the `OPENING` list in `catalog.ts` with the owner's explicit prices and editions (`opening-catalog.test.ts`); `edition: null` = unlimited.
- Animated artwork is CSS only: `effects` → `.fx-*` layers in `ItemArt`. Why: no video to host.
- GRAM: display-only, `gramPrice` from Stars; rate stored under `GRAM_RATE_KEY`.
- «Перенести в TON» only records a request (`transferError`); the owner sends the NFT, marks it at `/admin`.
