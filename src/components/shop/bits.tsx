import { formatGram } from "@/lib/shop-rules";
import { Gem, Star } from "lucide-react";

import type { Item } from "@/lib/catalog";
import { cn } from "@/lib/utils";
import { formatStars, formatTon, RARITY_LABEL, type Rarity } from "@/lib/shop-rules";

export function RarityBadge({ rarity, className }: { rarity: Rarity; className?: string }) {
  return (
    <span
      data-rarity={rarity}
      className={cn(
        "inline-flex items-center rounded-full border border-rarity/60 bg-background/70 px-2 py-0.5 text-[10px] font-bold tracking-wider text-rarity uppercase backdrop-blur-sm",
        className,
      )}
    >
      {RARITY_LABEL[rarity]}
    </span>
  );
}

export function StarsAmount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold text-stars", className)}>
      <Star className="size-3.5 fill-current" aria-hidden />
      {formatStars(value)}
      <span className="sr-only">звёзд</span>
    </span>
  );
}

export function GramAmount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold text-ton", className)}>
      {formatGram(value)}
      <span className="text-[0.8em] font-medium">GRAM</span>
    </span>
  );
}

export function TonAmount({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1 font-semibold text-ton", className)}>
      <Gem className="size-3.5" aria-hidden />
      {formatTon(value)}
      <span className="text-[0.8em] font-medium">TON</span>
    </span>
  );
}

/**
 * Square artwork of an item. NFT usernames have no picture: the name itself is drawn
 * on a plate lit by the rarity colour, sized to its container.
 */
export function ItemArt({
  item,
  className,
  alt = "",
  eager = false,
}: {
  item: Item;
  className?: string;
  alt?: string;
  eager?: boolean;
}) {
  if (item.kind === "username") {
    // Unbounded is a wide face: shrink long names, then let them wrap.
    const size = Math.max(7, Math.min(15, 120 / item.name.length));
    return (
      <div
        role={alt ? "img" : undefined}
        aria-label={alt || undefined}
        className={cn(
          "@container flex aspect-square items-center justify-center overflow-hidden border border-rarity/40 bg-muted",
          className,
        )}
        style={{
          backgroundImage:
            "radial-gradient(circle at 30% 20%, color-mix(in oklab, var(--rarity) 45%, transparent), transparent 65%), linear-gradient(160deg, color-mix(in oklab, var(--rarity) 18%, var(--card)), var(--background))",
        }}
      >
        <span
          className="px-[6cqw] text-center font-display leading-tight font-bold break-all text-foreground"
          style={{ fontSize: `${size.toFixed(1)}cqw`, textShadow: "0 0 18px var(--rarity)" }}
        >
          {item.name}
        </span>
      </div>
    );
  }
  if (item.effects && item.effects.length > 0) {
    return (
      <div className={cn("relative isolate aspect-square overflow-hidden bg-muted", className)}>
        <img
          src={item.image}
          alt={alt}
          width={500}
          height={500}
          loading={eager ? "eager" : "lazy"}
          className="size-full object-cover"
        />
        {item.effects.map((effect) => (
          <span key={effect} aria-hidden className={`fx fx-${effect}`} />
        ))}
      </div>
    );
  }
  return (
    <img
      src={item.image}
      alt={alt}
      width={500}
      height={500}
      loading={eager ? "eager" : "lazy"}
      className={cn("aspect-square bg-muted object-cover", className)}
    />
  );
}
