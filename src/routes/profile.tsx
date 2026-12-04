import { createFileRoute, Link } from "@tanstack/react-router";
import { BadgeCheck } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import giftBox from "@/assets/items/gift-box.webp";
import { AppShell } from "@/components/shop/AppShell";
import { ItemArt, RarityBadge } from "@/components/shop/bits";
import { MintDialog } from "@/components/shop/MintDialog";
import { Button } from "@/components/ui/button";
import { useShop } from "@/hooks/use-shop";
import { useCatalog } from "@/hooks/use-catalog";
import { findItem, ownershipLabel } from "@/lib/catalog";
import { handleOfItemId } from "@/lib/shop-rules";

export const Route = createFileRoute("/profile")({
  head: () => ({
    meta: [
      { title: "Мои подарки — ParadoxEngine Gift" },
      { name: "description", content: "Ваши подарки, NFT и имена в ParadoxEngine Gift." },
      { property: "og:title", content: "Мои подарки — ParadoxEngine Gift" },
      { property: "og:description", content: "Ваши подарки, NFT и имена в ParadoxEngine Gift." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Profile,
});

function Profile() {
  const { state, userName, setActiveUsername, shareGift } = useShop();
  const catalog = useCatalog();
  const [mintingId, setMintingId] = useState<string | null>(null);
  const minting = state.gifts.find((g) => g.id === mintingId) ?? null;

  const mine = state.gifts.filter((g) => g.direction === "mine");
  const sent = state.gifts.filter((g) => g.direction === "sent");

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">Мои подарки</h1>
      <p className="mt-1 text-sm text-muted-foreground">Полка коллекционера · {userName}</p>
      {state.activeHandle && (
        <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full border border-primary/50 bg-card px-3 py-1 text-sm font-semibold">
          <BadgeCheck className="size-4 shrink-0 text-primary" aria-hidden />
          <span className="truncate">Ваше имя: @{state.activeHandle}</span>
        </p>
      )}

      {mine.length === 0 ? (
        <div className="mt-6 rounded-2xl border border-dashed bg-card/50 p-8 text-center">
          <img
            src={giftBox}
            alt=""
            width={640}
            height={640}
            className="mx-auto size-28 mix-blend-screen"
          />
          <p className="mt-2 font-semibold">Полка пока пуста</p>
          <p className="mt-1 text-sm text-muted-foreground">
            Купите предмет на витрине — он появится здесь.
          </p>
          <Button asChild className="mt-4 bg-gradient-primary shadow-neon">
            <Link to="/">
              На витрину
            </Link>
          </Button>
        </div>
      ) : (
        <ul className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {mine.map((gift) => {
            const item = findItem(catalog, gift.itemId);
            if (!item) return null;
            return (
              <li
                key={gift.id}
                data-rarity={item.rarity}
                className="card-3d flex flex-col rounded-2xl bg-card p-2.5"
              >
                {gift.opened ? (
                  <>
                    <div className="relative">
                      <ItemArt item={item} className="w-full rounded-xl" />
                      <RarityBadge rarity={item.rarity} className="absolute top-2 left-2" />
                    </div>
                    <h2 className="mt-3 px-1 text-sm leading-tight font-semibold">{item.name}</h2>
                    <p className="px-1 text-xs text-muted-foreground">
                      {ownershipLabel(item, gift.serial)}
                    </p>
                    {item.kind === "username" &&
                      (handleOfItemId(item.id) === state.activeHandle ? (
                        <p className="mt-3 inline-flex items-center justify-center gap-1.5 rounded-md border border-primary/50 px-2 py-1.5 text-xs font-semibold text-primary">
                          <BadgeCheck className="size-4" aria-hidden />
                          Основное имя
                        </p>
                      ) : (
                        <Button
                          size="sm"
                          className="mt-3 bg-gradient-primary"
                          onClick={() => {
                            void setActiveUsername(gift.id).then((result) => {
                              if (result.ok) toast.success(`Теперь ваше имя — ${item.name}`);
                              else toast.error(result.error);
                            });
                          }}
                        >
                          Сделать основным
                        </Button>
                      ))}
                    {item.kind !== "pack" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        className={item.kind === "username" ? "mt-2" : "mt-3"}
                        onClick={() => setMintingId(gift.id)}
                      >
                        {gift.transfer === "none" ? "Перенести в TON" : gift.transfer === "done" ? "В кошельке 💎" : "Заявка отправлена"}
                      </Button>
                    )}
                  </>
                ) : (
                  <>
                    <img
                      src={giftBox}
                      alt=""
                      width={640}
                      height={640}
                      loading="lazy"
                      className="aspect-square w-full rounded-xl object-cover mix-blend-screen"
                    />
                    <h2 className="mt-3 px-1 text-sm font-semibold">Нераспакованный подарок</h2>
                    <Button asChild size="sm" className="mt-3 bg-gradient-primary">
                      <Link to="/gift/$giftId" params={{ giftId: gift.id }}>
                        Открыть 🎁
                      </Link>
                    </Button>
                  </>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {sent.length > 0 && (
        <section className="mt-8">
          <h2 className="font-display text-lg font-semibold">Отправленные</h2>
          <ul className="mt-3 space-y-2">
            {sent.map((gift) => {
              const item = findItem(catalog, gift.itemId);
              if (!item) return null;
              return (
                <li
                  key={gift.id}
                  className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-2.5"
                >
                  <ItemArt item={item} className="size-14 shrink-0 rounded-xl" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{item.name}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      для @{gift.recipient}
                      {gift.anonymous ? " · анонимно" : ""}
                    </p>
                    {gift.delivery && (
                      <p className="truncate text-xs text-muted-foreground">
                        {gift.delivery.claimed
                          ? "Получен"
                          : gift.delivery.byBot
                            ? "Отправлен ботом, ждёт открытия"
                            : "Ждёт пересылки"}
                      </p>
                    )}
                  </div>
                  {gift.delivery && !gift.delivery.claimed && (
                    <Button size="sm" variant="secondary" className="shrink-0" onClick={() => shareGift(gift)}>
                      Переслать
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <MintDialog
        gift={minting}
        item={minting ? (findItem(catalog, minting.itemId) ?? null) : null}
        onOpenChange={(open) => !open && setMintingId(null)}
      />
    </AppShell>
  );
}
