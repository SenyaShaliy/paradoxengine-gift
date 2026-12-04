import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";

import { AppShell } from "@/components/shop/AppShell";
import { CollectionCard } from "@/components/shop/CollectionCard";
import { ItemCard } from "@/components/shop/ItemCard";
import { ItemSheet } from "@/components/shop/ItemSheet";
import { useShop } from "@/hooks/use-shop";
import { useCatalog } from "@/hooks/use-catalog";
import { singleItems, type Item } from "@/lib/catalog";
import { remainingOf } from "@/lib/shop-rules";

// Hand-written instead of the zod adapter: its types do not infer with zod 4.
// `view` stays optional so plain links to "/" open the collections tab.
function validateSearch(search: Record<string, unknown>): { view?: "single" } {
  return search["view"] === "single" ? { view: "single" } : {};
}

export const Route = createFileRoute("/")({
  validateSearch,
  head: () => ({
    meta: [
      { title: "ParadoxEngine Gift — NFT, стикеры, подарки и имена в Telegram" },
      {
        name: "description",
        content:
          "ParadoxEngine Gift: NFT, стикеры, подарки и NFT-имена. Покупайте за Telegram Stars, смотрите цены в GRAM и дарите друзьям.",
      },
      { property: "og:title", content: "ParadoxEngine Gift — NFT, стикеры, подарки и имена в Telegram" },
      {
        property: "og:description",
        content: "NFT, стикеры, подарки и NFT-имена: оплата Telegram Stars, цены также в GRAM. Купить себе или подарить другу.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const tab =
  "flex-1 rounded-full px-3 py-2 text-center text-sm font-semibold whitespace-nowrap transition-colors";
const tabOn = "bg-gradient-primary text-primary-foreground shadow-neon";
const tabOff = "text-muted-foreground hover:text-foreground";

function Index() {
  const { state } = useShop();
  const catalog = useCatalog();
  const single = Route.useSearch().view === "single";
  const [selected, setSelected] = useState<Item | null>(null);

  return (
    <AppShell>
      <p className="text-[11px] font-semibold tracking-[0.2em] text-primary uppercase">
        Витрина подарков
      </p>
      <h1 className="mt-1 font-display text-2xl font-bold tracking-tight sm:text-3xl">
        {single ? "Единичные " : "Выберите "}
        <span className="bg-gradient-primary bg-clip-text text-transparent">
          {single ? "NFT" : "коллекцию"}
        </span>
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {single
          ? "Каждый предмет существует в одном экземпляре — второго такого не будет"
          : "NFT, стикеры и имена — купите себе или подарите другу"}
      </p>

      <nav
        aria-label="Разделы витрины"
        className="mt-4 flex gap-1 rounded-full border bg-card p-1 sm:max-w-sm"
      >
        <Link
          to="/"
          className={`${tab} ${single ? tabOff : tabOn}`}
          aria-current={single ? undefined : "page"}
        >
          Коллекции
        </Link>
        <Link
          to="/"
          search={{ view: "single" }}
          className={`${tab} ${single ? tabOn : tabOff}`}
          aria-current={single ? "page" : undefined}
        >
          Единичные NFT
        </Link>
      </nav>

      {single ? (
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {singleItems(catalog).map((item, index) => (
            <ItemCard
              key={item.id}
              item={item}
              remaining={remainingOf(item, state.sold)}
              priority={index < 4}
              onOpen={() => setSelected(item)}
            />
          ))}
        </div>
      ) : (
        <div className="mt-5 grid gap-4 sm:grid-cols-2">
          {catalog.collections.map((collection, index) => (
            <CollectionCard
              key={collection.id}
              id={collection.id}
              title={collection.title}
              blurb={collection.blurb}
              priority={index < 2}
            />
          ))}
        </div>
      )}

      <ItemSheet item={selected} onClose={() => setSelected(null)} />
    </AppShell>
  );
}
