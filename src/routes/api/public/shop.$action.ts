import { createFileRoute } from "@tanstack/react-router";

// The live shop for the Mini App. Public by address, so every handler proves the caller
// itself: actions need Telegram's signed launch data, and without it only sold counts are shown.
export const Route = createFileRoute("/api/public/shop/$action")({
  server: {
    handlers: {
      GET: async ({ request, params }) => {
        if (params.action !== "state") return new Response("not found", { status: 404 });
        const { shopSnapshot } = await import("@/lib/shop.server");
        return shopSnapshot(request);
      },
      POST: async ({ request, params }) => {
        const { shopAction } = await import("@/lib/shop.server");
        return shopAction(params.action, request);
      },
    },
  },
});
