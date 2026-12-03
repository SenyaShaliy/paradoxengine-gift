import { createFileRoute } from "@tanstack/react-router";

// Telegram delivers bot events here; the handler checks Telegram's secret header first.
export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { telegramWebhook } = await import("@/lib/shop.server");
        return telegramWebhook(request);
      },
    },
  },
});
