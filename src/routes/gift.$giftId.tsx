import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";

import giftBox from "@/assets/items/gift-box.webp";
import { ItemArt, RarityBadge } from "@/components/shop/bits";
import { MintDialog } from "@/components/shop/MintDialog";
import { Button } from "@/components/ui/button";
import { useShop } from "@/hooks/use-shop";
import { useCatalog } from "@/hooks/use-catalog";
import { findItem, ownershipLabel, type Item } from "@/lib/catalog";
import { giftMessageText } from "@/lib/shop-rules";

export const Route = createFileRoute("/gift/$giftId")({
  head: () => ({
    meta: [
      { title: "Вам подарок 🎁 — ParadoxEngine Gift" },
      { name: "description", content: "Откройте подарок и посмотрите, что внутри." },
      { property: "og:title", content: "Вам подарок 🎁" },
      { property: "og:description", content: "Откройте подарок и посмотрите, что внутри." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Unboxing,
});

type Phase = "closed" | "opening" | "revealed";

function Unboxing() {
  const { giftId } = Route.useParams();
  const { state, markOpened } = useShop();
  const catalog = useCatalog();
  const gift = state.gifts.find((g) => g.id === giftId);
  const item = gift ? findItem(catalog, gift.itemId) : undefined;

  const [phase, setPhase] = useState<Phase>(gift?.opened ? "revealed" : "closed");
  const [minting, setMinting] = useState<Item | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  if (!gift || !item) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-6 text-center">
        <h1 className="font-display text-2xl font-bold">Подарок не найден</h1>
        <p className="mt-2 max-w-sm text-sm text-muted-foreground">
          Его нет на вашей полке. Пробные подарки хранятся только до перезагрузки страницы.
        </p>
        <Button asChild className="mt-5 bg-gradient-primary shadow-neon">
          <Link to="/">
            На витрину
          </Link>
        </Button>
      </div>
    );
  }

  const isPreview = gift.direction === "sent";
  // A gift someone gave me arrives with its recipient set; my own purchase has none.
  const title =
    isPreview || gift.recipient !== null
      ? giftMessageText(gift.senderName, gift.anonymous)
      : "Ваша покупка готова!";

  function open() {
    if (!gift) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reveal = () => {
      setPhase("revealed");
      // A sent gift is only previewed here; it belongs to the recipient.
      if (!isPreview) markOpened(gift.id);
    };
    if (reduced) {
      reveal();
      return;
    }
    setPhase("opening");
    timer.current = window.setTimeout(reveal, 1100);
  }

  return (
    <div
      data-rarity={item.rarity}
      className="relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-6 pt-[calc(2.5rem_+_var(--tg-top))] pb-[calc(2.5rem_+_var(--tg-bottom))] text-center"
    >
      {isPreview && (
        <p className="absolute top-[calc(1rem_+_var(--tg-top))] rounded-full border bg-card px-3 py-1 text-xs text-muted-foreground">
          Предпросмотр: так подарок увидит @{gift.recipient}
        </p>
      )}

      {phase !== "revealed" ? (
        <>
          <h1 className="font-display text-2xl font-bold">{title}</h1>
          {gift.note && <p className="mt-2 max-w-sm text-muted-foreground">«{gift.note}»</p>}
          <img
            src={giftBox}
            alt="Подарочная коробка"
            width={640}
            height={640}
            fetchPriority="high"
            className={`mt-6 size-64 mix-blend-screen ${phase === "opening" ? "animate-shake" : "animate-float"}`}
          />
          <Button
            size="lg"
            onClick={open}
            disabled={phase === "opening"}
            className="mt-6 bg-gradient-primary px-10 shadow-neon"
          >
            Открыть 🎁
          </Button>
        </>
      ) : (
        <>
          <div
            aria-hidden
            className="animate-rays pointer-events-none absolute top-1/2 left-1/2 -z-10 size-[70rem] -translate-x-1/2 -translate-y-1/2 opacity-25"
            style={{
              background:
                "repeating-conic-gradient(from 0deg, var(--rarity) 0deg 8deg, transparent 8deg 24deg)",
              maskImage: "radial-gradient(circle, black 0%, transparent 60%)",
            }}
          />
          <div className="animate-reveal">
            <ItemArt
              item={item}
              alt={item.name}
              eager
              className="glow-rarity mx-auto w-64 rounded-3xl"
            />
          </div>
          <div className="mt-6 flex justify-center">
            <RarityBadge rarity={item.rarity} />
          </div>
          <h1 className="mt-2 font-display text-2xl font-bold">{item.name}</h1>
          <p className="mt-1 text-sm font-semibold text-rarity">
            {ownershipLabel(item, gift.serial)}
          </p>
          {gift.note && (
            <p className="mt-3 max-w-sm rounded-2xl border bg-card px-4 py-3 text-sm">
              «{gift.note}»
              {!gift.anonymous && (
                <span className="mt-1 block text-xs text-muted-foreground">
                  — {gift.senderName}
                </span>
              )}
            </p>
          )}
          {item.attributes.length > 0 && (
            <dl className="mt-4 grid w-full max-w-sm grid-cols-2 gap-2 text-left text-sm">
              {item.attributes.map((attr) => (
                <div key={attr.label} className="rounded-xl border bg-card px-3 py-2">
                  <dt className="text-xs text-muted-foreground">{attr.label}</dt>
                  <dd className="font-medium">{attr.value}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="mt-6 flex w-full max-w-sm flex-col gap-2">
            {isPreview ? (
              <Button asChild size="lg" className="bg-gradient-primary shadow-neon">
                <Link to="/">
                  Вернуться на витрину
                </Link>
              </Button>
            ) : (
              <>
                <Button asChild size="lg" className="bg-gradient-primary shadow-neon">
                  <Link to="/profile">На полку подарков</Link>
                </Button>
                {item.kind !== "pack" && (
                  <Button size="lg" variant="secondary" onClick={() => setMinting(item)}>
                    Перенести в TON
                  </Button>
                )}
              </>
            )}
          </div>
        </>
      )}

      {phase === "opening" && (
        <div
          aria-hidden
          className="animate-flash pointer-events-none fixed inset-0 z-50 bg-foreground [animation-delay:0.5s] opacity-0"
        />
      )}

      <MintDialog item={minting} gift={gift ?? null} onOpenChange={(o) => !o && setMinting(null)} />
    </div>
  );
}
