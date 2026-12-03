import { Link, useNavigate } from "@tanstack/react-router";
import { ArrowLeft, ExternalLink, Gift as GiftIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useShop } from "@/hooks/use-shop";
import { availabilityLabel, type Item } from "@/lib/catalog";
import {
  giftMessageText,
  NOTE_MAX,
  priceFor,
  remainingOf,
  validateGift,
  type Currency,
  type Gift,
} from "@/lib/shop-rules";
import { cn } from "@/lib/utils";
import { ItemArt, RarityBadge, StarsAmount, TonAmount } from "./bits";

type Step = "details" | "gift" | "sent";

export function ItemSheet({ item, onClose }: { item: Item | null; onClose: () => void }) {
  const { state, purchase } = useShop();
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>("details");
  const [currency, setCurrency] = useState<Currency>("stars");
  const [recipient, setRecipient] = useState("");
  const [note, setNote] = useState("");
  const [anonymous, setAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentGift, setSentGift] = useState<Gift | null>(null);

  // A fresh flow for every item that gets opened.
  const itemId = item?.id;
  useEffect(() => {
    setStep("details");
    setCurrency("stars");
    setRecipient("");
    setNote("");
    setAnonymous(false);
    setError(null);
    setSentGift(null);
  }, [itemId]);

  if (!item) return <Drawer open={false} />;

  const remaining = remainingOf(item, state.sold);
  const soldOut = remaining === 0;
  const price = priceFor(item, currency) ?? item.priceStars;
  const priceNode =
    currency === "stars" ? (
      <StarsAmount value={price} className="text-primary-foreground" />
    ) : (
      <TonAmount value={price} className="text-primary-foreground" />
    );

  function buyForMyself() {
    if (!item) return;
    const result = purchase({ itemId: item.id, currency, gift: null });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    onClose();
    void navigate({ to: "/gift/$giftId", params: { giftId: result.gift.id } });
  }

  function sendGift() {
    if (!item) return;
    const details = { recipient, note, anonymous };
    const invalid = validateGift(details);
    if (invalid) {
      setError(invalid);
      return;
    }
    const result = purchase({ itemId: item.id, currency, gift: details });
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setError(null);
    setSentGift(result.gift);
    setStep("sent");
  }

  return (
    <Drawer open onOpenChange={(open) => !open && onClose()}>
      <DrawerContent data-rarity={item.rarity}>
        <div className="mx-auto w-full max-w-md overflow-y-auto px-4 pb-[calc(1.5rem_+_var(--tg-bottom))]" style={{ maxHeight: "calc(85vh - var(--tg-top))" }}>
          {step === "details" && (
            <>
              <div className="relative mx-auto mt-2 w-56">
                <ItemArt
                  item={item}
                  alt={item.name}
                  eager
                  className="glow-rarity animate-float w-full rounded-3xl"
                />
              </div>
              <DrawerHeader className="px-0 text-center">
                <div className="flex justify-center">
                  <RarityBadge rarity={item.rarity} />
                </div>
                <DrawerTitle className="font-display text-xl">{item.name}</DrawerTitle>
                <DrawerDescription>{item.description}</DrawerDescription>
              </DrawerHeader>

              <p
                className={cn(
                  "text-center text-sm font-semibold",
                  soldOut ? "text-destructive" : "text-rarity",
                )}
              >
                {availabilityLabel(item, remaining)}
              </p>

              {item.attributes.length > 0 && (
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
                  {item.attributes.map((attr) => (
                    <div key={attr.label} className="rounded-xl border bg-card px-3 py-2">
                      <dt className="text-xs text-muted-foreground">{attr.label}</dt>
                      <dd className="font-medium">{attr.value}</dd>
                    </div>
                  ))}
                </dl>
              )}

              {item.getgemsUrl && (
                <a
                  href={item.getgemsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline"
                >
                  <ExternalLink className="size-3.5" aria-hidden />
                  Оригинал на Getgems
                </a>
              )}

              <CurrencyPicker item={item} currency={currency} onChange={setCurrency} />

              <div className="mt-4 grid grid-cols-2 gap-3">
                <Button size="lg" variant="secondary" disabled={soldOut} onClick={() => setStep("gift")}>
                  <GiftIcon aria-hidden />
                  Подарить
                </Button>
                <Button
                  size="lg"
                  disabled={soldOut}
                  onClick={buyForMyself}
                  className="bg-gradient-primary shadow-neon"
                >
                  Купить себе
                </Button>
              </div>
              <p className="mt-3 text-center text-xs text-muted-foreground">
                Пробная покупка: оплата пока не подключена, деньги не списываются.
              </p>
            </>
          )}

          {step === "gift" && (
            <>
              <DrawerHeader className="px-0">
                <button
                  type="button"
                  onClick={() => setStep("details")}
                  className="mb-1 inline-flex items-center gap-1 self-start text-sm text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="size-4" aria-hidden />
                  Назад
                </button>
                <DrawerTitle className="font-display text-xl">Подарить «{item.name}»</DrawerTitle>
                <DrawerDescription>
                  Получателю придёт сообщение с кнопкой «Открыть 🎁».
                </DrawerDescription>
              </DrawerHeader>

              <form
                className="space-y-4"
                onSubmit={(event) => {
                  event.preventDefault();
                  sendGift();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="gift-recipient">Кому</Label>
                  <Input
                    id="gift-recipient"
                    value={recipient}
                    onChange={(e) => {
                      setRecipient(e.target.value);
                      setError(null);
                    }}
                    placeholder="@username"
                    autoComplete="off"
                  />
                </div>
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="gift-note">Записка</Label>
                    <span
                      className={cn(
                        "text-xs",
                        note.length > NOTE_MAX ? "text-destructive" : "text-muted-foreground",
                      )}
                    >
                      {note.length} / {NOTE_MAX}
                    </span>
                  </div>
                  <Textarea
                    id="gift-note"
                    value={note}
                    onChange={(e) => {
                      setNote(e.target.value);
                      setError(null);
                    }}
                    maxLength={NOTE_MAX}
                    rows={3}
                    placeholder="Поздравление или пара тёплых слов"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <Checkbox
                    id="gift-anonymous"
                    checked={anonymous}
                    onCheckedChange={(checked) => setAnonymous(checked === true)}
                  />
                  <Label htmlFor="gift-anonymous">Подарить анонимно</Label>
                </div>

                <CurrencyPicker item={item} currency={currency} onChange={setCurrency} />

                {error && (
                  <p role="alert" className="text-sm text-destructive">
                    {error}
                  </p>
                )}

                <Button type="submit" size="lg" className="w-full bg-gradient-primary shadow-neon">
                  Подарить · {priceNode}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Пробная покупка: оплата пока не подключена, деньги не списываются.
                </p>
              </form>
            </>
          )}

          {step === "sent" && sentGift && (
            <>
              <DrawerHeader className="px-0 text-center">
                <DrawerTitle className="font-display text-xl">Пробный подарок оформлен</DrawerTitle>
                <DrawerDescription>
                  Так сообщение увидит @{sentGift.recipient}. Отправка в Telegram заработает после
                  подключения бота.
                </DrawerDescription>
              </DrawerHeader>
              <div className="rounded-2xl rounded-bl-sm border bg-card p-4">
                <p className="font-semibold">
                  {giftMessageText(sentGift.senderName, sentGift.anonymous)}
                </p>
                {sentGift.note && (
                  <p className="mt-1 text-sm text-muted-foreground">«{sentGift.note}»</p>
                )}
                <Button asChild className="mt-3 w-full bg-gradient-primary shadow-neon">
                  <Link to="/gift/$giftId" params={{ giftId: sentGift.id }} onClick={onClose}>
                    Открыть 🎁
                  </Link>
                </Button>
              </div>
              <Button variant="ghost" className="mt-3 w-full" onClick={onClose}>
                Вернуться на витрину
              </Button>
            </>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function CurrencyPicker({
  item,
  currency,
  onChange,
}: {
  item: Item;
  currency: Currency;
  onChange: (currency: Currency) => void;
}) {
  const option =
    "flex flex-col items-center gap-0.5 rounded-xl border bg-card px-3 py-2 text-sm aria-pressed:border-primary aria-pressed:bg-accent";
  return (
    <div className="mt-4">
      <p className="mb-1.5 text-xs text-muted-foreground">Способ оплаты</p>
      <div className={cn("grid gap-2", item.priceTon !== null ? "grid-cols-2" : "grid-cols-1")}>
        <button
          type="button"
          aria-pressed={currency === "stars"}
          onClick={() => onChange("stars")}
          className={option}
        >
          <span className="text-xs text-muted-foreground">Telegram Stars</span>
          <StarsAmount value={item.priceStars} />
        </button>
        {item.priceTon !== null && (
          <button
            type="button"
            aria-pressed={currency === "ton"}
            onClick={() => onChange("ton")}
            className={option}
          >
            <span className="text-xs text-muted-foreground">TON-кошелёк</span>
            <TonAmount value={item.priceTon} />
          </button>
        )}
      </div>
    </div>
  );
}
