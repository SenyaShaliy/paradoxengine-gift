import { createFileRoute } from "@tanstack/react-router";

import { publicOrigin } from "@/lib/public-origin";

// TON Connect manifest: wallets fetch it to show the app's name and icon.
// Public by design and holds no private data; built from the public origin so it
// stays correct on any domain, including behind the owner's https proxy.
export const Route = createFileRoute("/api/public/tonconnect-manifest")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const origin = publicOrigin(request);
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
