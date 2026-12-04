import type { PointerEvent } from "react";

import type { Item } from "@/lib/catalog";
import { useGramRate } from "@/hooks/use-catalog";
import { editionLabel, gramPrice } from "@/lib/shop-rules";
import { GramAmount, ItemArt, RarityBadge, StarsAmount, TonAmount } from "./bits";

export function tilt(event: PointerEvent<HTMLElement>) {
  if (event.pointerType !== "mouse") return;
  const el = event.currentTarget;
  const rect = el.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width - 0.5;
  const y = (event.clientY - rect.top) / rect.height - 0.5;
  el.style.setProperty("--ry", `${(x * 12).toFixed(1)}deg`);
  el.style.setProperty("--rx", `${(-y * 12).toFixed(1)}deg`);
}

export function resetTilt(event: PointerEvent<HTMLElement>) {
  event.currentTarget.style.removeProperty("--rx");
  event.currentTarget.style.removeProperty("--ry");
}

export function ItemCard({
  item,
  remaining,
  priority,
  onOpen,
}: {
  item: Item;
  remaining: number | null;
  priority: boolean;
  onOpen: () => void;
}) {
  const gramRate = useGramRate();
  const soldOut = remaining === 0;
  return (
    <button
      type="button"
      data-rarity={item.rarity}
      onClick={onOpen}
      onPointerMove={tilt}
      onPointerLeave={resetTilt}
      className="card-3d group flex flex-col rounded-2xl bg-card p-2.5 text-left focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div className="relative">
        <ItemArt item={item} eager={priority} className="animate-float w-full rounded-xl" />
        <RarityBadge rarity={item.rarity} className="absolute top-2 left-2" />
      </div>
      <div className="flex flex-1 flex-col gap-1 px-1 pt-3 pb-1">
        <h3 className="line-clamp-2 text-sm leading-tight font-semibold">{item.name}</h3>
        <p className={soldOut ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>
          {editionLabel(remaining, item.edition)}
        </p>
        <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-2 text-sm">
          <StarsAmount value={item.priceStars} />
          <GramAmount value={gramPrice(item.priceStars, gramRate)} />
          {item.priceTon !== null && <TonAmount value={item.priceTon} />}
        </div>
      </div>
    </button>
  );
}
