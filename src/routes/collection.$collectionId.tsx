import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronLeft, ExternalLink } from "lucide-react";
import { useState } from "react";

import { AppShell } from "@/components/shop/AppShell";
import { ItemCard } from "@/components/shop/ItemCard";
import { ItemSheet } from "@/components/shop/ItemSheet";
import { UsernameClaim } from "@/components/shop/UsernameClaim";
import { Button } from "@/components/ui/button";
import { useShop } from "@/hooks/use-shop";
import { useCatalog } from "@/hooks/use-catalog";
import { buildCatalog, collectionSummary, SEKA_SERIES, type Item } from "@/lib/catalog";
import { parseRemoteCatalog } from "@/lib/collection-import";
import { remainingOf } from "@/lib/shop-rules";

// Hand-written instead of the zod adapter: its types do not infer with zod 4.
function validateSearch(search: Record<string, unknown>): { series: string } {
  const series = search["series"];
  return { series: typeof series === "string" ? series : "all" };
}

export const Route = createFileRoute("/collection/$collectionId")({
  validateSearch,
  head: ({ params, matches }) => {
    // The root route loads the collections added on the owner's server.
    const remote = parseRemoteCatalog(matches[0]?.loaderData);
    const catalog = buildCatalog(remote.collections, remote.prices);
    const collection = catalog.collections.find((c) => c.id === params.collectionId);
    if (!collection) return { meta: [{ title: "ParadoxEngine Gift" }, { name: "robots", content: "noindex" }] };
    const title = `${collection.title} — ParadoxEngine Gift`;
    const cover = collectionSummary(catalog, collection.id).cover[0]?.imageFull;
    return {
      meta: [
        { title },
        { name: "description", content: collection.blurb },
        { property: "og:title", content: title },
        { property: "og:description", content: collection.blurb },
        { property: "og:type", content: "website" },
        { name: "twitter:card", content: "summary_large_image" },
        ...(cover?.startsWith("https://")
          ? [
              { property: "og:image", content: cover },
              { name: "twitter:image", content: cover },
            ]
          : []),
      ],
    };
  },
  component: CollectionPage,
});

const chip =
  "shrink-0 rounded-full border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors";
const chipOn = "border-transparent bg-gradient-primary text-primary-foreground shadow-neon";
const chipOff = "bg-card text-muted-foreground hover:text-foreground";

function CollectionPage() {
  const search = Route.useSearch();
  const { collectionId } = Route.useParams();
  const { state } = useShop();
  const [selected, setSelected] = useState<Item | null>(null);

  const catalog = useCatalog();
  const collection = catalog.collections.find((c) => c.id === collectionId);
  if (!collection)
    return (
      <AppShell>
        <h1 className="font-display text-2xl font-bold tracking-tight">Коллекция не найдена</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Возможно, её убрали из каталога или ссылка устарела.
        </p>
        <Button asChild className="mt-4 bg-gradient-primary shadow-neon">
          <Link to="/">Все коллекции</Link>
        </Button>
      </AppShell>
    );
  const series =
    collection.id === "seka" && SEKA_SERIES.some((s) => s.id === search.series)
      ? search.series
      : "all";
  const items = catalog.items.filter(
    (item) => item.collection === collection.id && (series === "all" || item.series === series),
  );
  const sourceUrl =
    collection.id === "seka"
      ? SEKA_SERIES.find((s) => s.id === series)?.getgemsUrl
      : collection.getgemsUrl;

  return (
    <AppShell>
      <Link
        to="/"
        className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Все коллекции
      </Link>
      <h1 className="mt-2 font-display text-2xl font-bold tracking-tight sm:text-3xl">
        {collection.title}
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">{collection.blurb}</p>

      <nav aria-label="Коллекции" className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1">
        {catalog.collections.map((c) => (
          <Link
            key={c.id}
            to="/collection/$collectionId"
            params={{ collectionId: c.id }}
            search={{ series: "all" }}
            className={`${chip} ${c.id === collection.id ? chipOn : chipOff}`}
            aria-current={c.id === collection.id ? "page" : undefined}
            // Keep the chosen tab visible in the scrolling row on phones.
            ref={
              c.id === collection.id
                ? (el) => el?.scrollIntoView({ inline: "center", block: "nearest" })
                : undefined
            }
          >
            {c.title}
          </Link>
        ))}
      </nav>

      {collection.id === "seka" && (
        <nav
          aria-label="Серии Seka-Room"
          className="-mx-4 mt-2 flex gap-2 overflow-x-auto px-4 pb-1"
        >
          {[{ id: "all", title: "Все" }, ...SEKA_SERIES].map((s) => (
            <Link
              key={s.id}
              to="/collection/$collectionId"
              params={{ collectionId: "seka" }}
              search={{ series: s.id }}
              className={`${chip} py-1 text-xs ${s.id === series ? "border-primary text-foreground" : chipOff}`}
              aria-current={s.id === series ? "page" : undefined}
            >
              {s.title}
            </Link>
          ))}
        </nav>
      )}

      {sourceUrl && (
        <Button asChild variant="link" size="sm" className="mt-2 h-auto px-0">
          <a href={sourceUrl} target="_blank" rel="noreferrer">
            <ExternalLink aria-hidden />
            Коллекция на Getgems
          </a>
        </Button>
      )}

      {collection.id === "usernames" ? (
        <UsernameClaim onOpen={setSelected} />
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {items.map((item, index) => (
            <ItemCard
              key={item.id}
              item={item}
              remaining={remainingOf(item, state.sold)}
              priority={index < 4}
              onOpen={() => setSelected(item)}
            />
          ))}
        </div>
      )}

      <ItemSheet item={selected} onClose={() => setSelected(null)} />
    </AppShell>
  );
}
