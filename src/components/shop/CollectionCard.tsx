import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

import { useCatalog } from "@/hooks/use-catalog";
import { collectionSummary, type CollectionId } from "@/lib/catalog";
import { ItemArt, StarsAmount } from "./bits";
import { resetTilt, tilt } from "./ItemCard";

// Back-left, back-right, then the rarest item in front.
const FAN = [
  "left-0 w-[58%] -rotate-12 opacity-80 group-hover:-translate-x-1 group-hover:-rotate-[16deg]",
  "right-0 w-[58%] rotate-12 opacity-80 group-hover:translate-x-1 group-hover:rotate-[16deg]",
  "left-1/2 z-10 w-[66%] -translate-x-1/2 group-hover:scale-105",
];

export function CollectionCard({
  id,
  title,
  blurb,
  priority,
}: {
  id: CollectionId;
  title: string;
  blurb: string;
  priority: boolean;
}) {
  const summary = collectionSummary(useCatalog(), id);
  const [front, ...back] = summary.cover;
  const fan = [...back, ...(front ? [front] : [])];

  return (
    <Link
      to="/collection/$collectionId"
      params={{ collectionId: id }}
      search={{ series: "all" }}
      data-rarity={summary.rarity}
      onPointerMove={tilt}
      onPointerLeave={resetTilt}
      className="card-3d group relative isolate grid min-h-48 grid-cols-[minmax(0,1fr)_42%] gap-3 overflow-hidden rounded-3xl bg-card p-4 focus-visible:outline-2 focus-visible:outline-ring"
    >
      <div
        aria-hidden
        className="absolute inset-0 -z-10"
        style={{
          backgroundImage:
            "radial-gradient(circle at 85% 40%, color-mix(in oklab, var(--rarity) 42%, transparent), transparent 62%), linear-gradient(135deg, color-mix(in oklab, var(--rarity) 14%, var(--card)), var(--background))",
        }}
      />

      <div className="flex min-w-0 flex-col">
        <p className="text-[11px] font-semibold tracking-wider text-rarity uppercase">
          {summary.count > 0
            ? `${summary.count} NFT${summary.copies > 0 ? ` · ${summary.copies} экз.` : ""}`
            : "Имя на выбор"}
        </p>
        <h2 className="mt-1.5 font-display text-lg leading-tight font-bold tracking-tight sm:text-xl">
          {title}
        </h2>
        <p className="mt-1.5 line-clamp-3 text-xs leading-snug text-muted-foreground">{blurb}</p>
        <div className="mt-auto flex items-center justify-between gap-2 pt-3 text-sm">
          {summary.minStars !== null && (
            <span className="inline-flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">от</span>
              <StarsAmount value={summary.minStars} />
            </span>
          )}
          <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-full bg-gradient-primary text-primary-foreground shadow-neon transition-transform group-hover:translate-x-1">
            <ArrowRight className="size-4" aria-hidden />
          </span>
        </div>
      </div>

      <div aria-hidden className="relative">
        {fan.map((item, index) => (
          <div
            key={item.id}
            data-rarity={item.rarity}
            className={`absolute top-1/2 -translate-y-1/2 transition-all duration-300 ${FAN[index + (3 - fan.length)] ?? ""}`}
          >
            <ItemArt
              item={item}
              eager={priority}
              className={`w-full rounded-2xl shadow-neon ${item === front ? "animate-float" : ""}`}
            />
          </div>
        ))}
      </div>
    </Link>
  );
}
