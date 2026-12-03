import { createFileRoute } from "@tanstack/react-router";

// TON Connect manifest: wallets fetch it to show the app's name and icon.
// Public by design and holds no private data; built from the request origin so it
// stays correct on the preview, the published site and a custom domain.
export const Route = createFileRoute("/api/public/tonconnect-manifest")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = new URL(request.url).origin;
        return Response.json(
          {
            url: origin,
            name: "ParadoxEngine Gift",
            iconUrl: `${origin}/app-icon.png`,
          },
          { headers: { "access-control-allow-origin": "*" } },
        );
      },
    },
  },
});
