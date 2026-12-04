import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useShop } from "@/hooks/use-shop";
import { useGramRate } from "@/hooks/use-catalog";
import { availabilityLabel, usernameItem, type Item } from "@/lib/catalog";
import {
  HANDLE_MAX,
  HANDLE_MIN,
  HANDLE_TIERS,
  gramPrice,
  normalizeHandle,
  PRICE_BY_RARITY,
  remainingOf,
  validateHandle,
} from "@/lib/shop-rules";
import { GramAmount, ItemArt, RarityBadge, StarsAmount } from "./bits";

const EXAMPLES = ["seka_boss", "legend", "cyber_courier", "defender"];

function lengthRange(index: number): string {
  const tier = HANDLE_TIERS[index];
  if (!tier) return "";
  const from = (HANDLE_TIERS[index - 1]?.maxLength ?? HANDLE_MIN - 1) + 1;
  return from === tier.maxLength ? `${from}` : `${from}–${tier.maxLength}`;
}

/** The buyer types any name; a free one becomes a one-of-one NFT priced by its length. */
export function UsernameClaim({ onOpen }: { onOpen: (item: Item) => void }) {
  const { state } = useShop();
  const gramRate = useGramRate();
  const [raw, setRaw] = useState("");

  const handle = normalizeHandle(raw);
  const error = handle ? validateHandle(handle) : null;
  const item = handle && !error ? usernameItem(handle) : null;
  const remaining = item ? remainingOf(item, state.sold) : null;
  const taken = remaining === 0;

  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <section className="rounded-2xl border bg-card p-4">
        <Label htmlFor="username-input">Желаемое имя</Label>
        <div className="relative mt-1.5">
          <span
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 font-semibold text-muted-foreground"
          >
            @
          </span>
          <Input
            id="username-input"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
            placeholder="ваше_имя"
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            maxLength={HANDLE_MAX + 1}
            aria-describedby="username-status"
            className="h-11 pl-8"
          />
        </div>

        <div id="username-status" aria-live="polite" className="mt-3">
          {!handle && (
            <p className="text-sm text-muted-foreground">
              От {HANDLE_MIN} до {HANDLE_MAX} символов: латинские буквы, цифры и знак _.
            </p>
          )}
          {error && <p className="text-sm text-destructive">{error}</p>}
          {item && (
            <div
              data-rarity={item.rarity}
              className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3"
            >
              <ItemArt item={item} className="w-24 rounded-xl" />
              <div className="min-w-0">
                <RarityBadge rarity={item.rarity} />
                <p className="mt-1 truncate font-semibold">{item.name}</p>
                <p className={taken ? "text-xs text-destructive" : "text-xs text-rarity"}>
                  {availabilityLabel(item, remaining)}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <StarsAmount value={item.priceStars} />
                  <GramAmount value={gramPrice(item.priceStars, gramRate)} />
                </div>
              </div>
            </div>
          )}
        </div>

        <Button
          size="lg"
          disabled={!item || taken}
          onClick={() => item && onOpen(item)}
          className="mt-4 w-full bg-gradient-primary shadow-neon"
        >
          Выбрать это имя
        </Button>

        <div className="mt-4">
          <p className="text-xs text-muted-foreground">Например</p>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setRaw(example)}
                className="rounded-full border bg-background/60 px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
              >
                @{example}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="rounded-2xl border bg-card p-4">
        <h2 className="font-display text-base font-semibold">Цена зависит от длины</h2>
        <p className="mt-1 text-xs text-muted-foreground">Чем короче имя, тем оно редче.</p>
        <ul className="mt-3 space-y-2">
          {HANDLE_TIERS.map((tier, index) => {
            const price = PRICE_BY_RARITY[tier.rarity];
            return (
              <li
                key={tier.rarity}
                data-rarity={tier.rarity}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border bg-background/50 px-3 py-2 text-sm"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="font-medium">{lengthRange(index)} симв.</span>
                  <RarityBadge rarity={tier.rarity} />
                </div>
                <div className="flex shrink-0 flex-col items-end gap-0.5 sm:flex-row sm:gap-3">
                  <StarsAmount value={price.stars} />
                  <GramAmount value={gramPrice(price.stars, gramRate)} />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
