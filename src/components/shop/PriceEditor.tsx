import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { Loader2, Star } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { ItemArt, RarityBadge } from "@/components/shop/bits";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCatalog, useGramRate } from "@/hooks/use-catalog";
import { saveStarsPrices } from "@/lib/collection-import";
import { OWNER_API_URL } from "@/lib/owner-server";
import {
  formatGram,
  GRAM_RATE_KEY,
  gramPrice,
  parseGramRate,
  parseStarsPrice,
  RARITY_LABEL,
  STARS_PRICE_MAX,
  type Rarity,
  type StarsPrices,
} from "@/lib/shop-rules";

const RARITY_ORDER: Rarity[] = ["Mythic", "Legendary", "Epic", "Rare", "Uncommon", "Common"];
const priceField = "h-9 w-24 shrink-0 text-right tabular-nums";

/** The owner types a price in Stars for each card; saved prices replace the built-in ones. */
export function PriceEditor({ adminKey, onAdminKey }: { adminKey: string; onAdminKey: (key: string) => void }) {
  const catalog = useCatalog();
  const router = useRouter();
  const collections = catalog.collections.filter((c) => catalog.items.some((item) => item.collection === c.id));
  const [collectionId, setCollectionId] = useState(collections[0]?.id ?? "");
  // Only the fields the owner touched, as typed; the rest show the current price.
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  // "100 Stars = … GRAM": every GRAM price follows the Stars price by this rate.
  const savedRate = useGramRate();
  const [rateDraft, setRateDraft] = useState<string | null>(null);
  const typedRate = rateDraft === null ? savedRate : parseGramRate(rateDraft);
  const rate = typedRate ?? savedRate;
  const rateChanged = rateDraft !== null && typedRate !== savedRate;

  const items = catalog.items.filter((item) => item.collection === collectionId);
  const rarities = RARITY_ORDER.filter((rarity) => items.some((item) => item.rarity === rarity));
  const changed = items.filter((item) => {
    const typed = draft[item.id];
    return typed !== undefined && parseStarsPrice(typed) !== item.priceStars;
  });

  const changesCount = changed.length + (rateChanged ? 1 : 0);

  const save = useMutation({
    mutationFn: (prices: StarsPrices) => saveStarsPrices(prices, adminKey),
    onSuccess: async () => {
      toast.success("Цены сохранены");
      await router.invalidate();
      setDraft({});
      setRateDraft(null);
    },
    onError: (e) => setError(e.message),
  });

  function onSave() {
    const prices: StarsPrices = {};
    for (const item of changed) {
      const price = parseStarsPrice(draft[item.id] ?? "");
      if (price === null)
        return setError(
          `«${item.name}»: цена — целое число от 1 до ${STARS_PRICE_MAX.toLocaleString("ru-RU")}`,
        );
      prices[item.id] = price;
    }
    if (rateChanged) {
      if (typedRate === null) return setError("Курс — число от 0,01 до 1000, не больше двух знаков после запятой");
      prices[GRAM_RATE_KEY] = Math.round(typedRate * 100);
    }
    if (!adminKey) return setError("Введите ключ администратора");
    setError(null);
    save.mutate(prices);
  }

  return (
    <section aria-labelledby="prices" className="mt-8">
      <h2 id="prices" className="font-display text-lg font-bold tracking-tight">
        Цены в Stars и GRAM
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Выберите коллекцию и укажите цену каждой карточки. Счёт выставляется в Stars; цена в GRAM считается по курсу сама.
      </p>

      <div className="mt-3 rounded-3xl border bg-card p-4 sm:p-5">
        <div className="mb-4 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 border-b pb-4">
          <Label htmlFor="gram-rate" className="min-w-0">
            Курс: 100 ⭐ = … GRAM
          </Label>
          <Input
            id="gram-rate"
            inputMode="decimal"
            className={priceField}
            value={rateDraft ?? String(savedRate)}
            onChange={(e) => setRateDraft(e.target.value)}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="price-collection">Коллекция</Label>
          <select
            id="price-collection"
            value={collectionId}
            onChange={(e) => {
              setCollectionId(e.target.value);
              setDraft({});
              setError(null);
            }}
            className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {collections.map((c) => (
              <option key={c.id} value={c.id}>
                {c.title}
              </option>
            ))}
          </select>
        </div>

        {items.length > 1 && (
          <fieldset className="mt-4">
            <legend className="text-sm font-medium">Одна цена на всю редкость</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {rarities.map((rarity) => (
                <div key={rarity} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                  <Label htmlFor={`price-rarity-${rarity}`} className="min-w-0 truncate font-normal">
                    {RARITY_LABEL[rarity]} · {items.filter((item) => item.rarity === rarity).length} шт.
                  </Label>
                  <Input
                    id={`price-rarity-${rarity}`}
                    key={`${collectionId}-${rarity}`}
                    inputMode="numeric"
                    placeholder="—"
                    className={priceField}
                    onChange={(e) => {
                      const typed = e.target.value;
                      setDraft((current) => {
                        const next = { ...current };
                        for (const item of items) {
                          if (item.rarity !== rarity) continue;
                          if (typed === "") delete next[item.id];
                          else next[item.id] = typed;
                        }
                        return next;
                      });
                    }}
                  />
                </div>
              ))}
            </div>
          </fieldset>
        )}

        <ul className="mt-4 divide-y border-t">
          {items.map((item) => (
            <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5">
              <ItemArt item={item} className="size-11 shrink-0 rounded-lg" />
              <div className="min-w-0">
                <Label htmlFor={`price-${item.id}`} className="block truncate text-sm font-semibold">
                  {item.name}
                </Label>
                <div className="mt-1 flex items-center gap-1.5">
                  <RarityBadge rarity={item.rarity} />
                  {item.edition !== null && (
                    <span className="text-xs text-muted-foreground">тираж {item.edition}</span>
                  )}
                  <span className="text-xs text-ton">
                    {formatGram(gramPrice(parseStarsPrice(draft[item.id] ?? "") ?? item.priceStars, rate))} GRAM
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <Star className="size-3.5 shrink-0 fill-current text-stars" aria-hidden />
                <Input
                  id={`price-${item.id}`}
                  inputMode="numeric"
                  className={priceField}
                  value={draft[item.id] ?? String(item.priceStars)}
                  onChange={(e) => setDraft((current) => ({ ...current, [item.id]: e.target.value }))}
                />
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-4 grid gap-3 border-t pt-4">
          <div className="grid gap-1.5 sm:max-w-sm">
            <Label htmlFor="admin-key-prices">Ключ администратора</Label>
            <Input
              id="admin-key-prices"
              type="password"
              autoComplete="off"
              value={adminKey}
              onChange={(e) => onAdminKey(e.target.value)}
              placeholder="Тот, что задан на вашем сервере"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <Button
            type="button"
            onClick={onSave}
            disabled={!OWNER_API_URL || save.isPending || changesCount === 0}
            className="bg-gradient-primary shadow-neon"
          >
            {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
            {changesCount === 0 ? "Изменений нет" : `Сохранить цены (${changesCount})`}
          </Button>
        </div>
      </div>
    </section>
  );
}
