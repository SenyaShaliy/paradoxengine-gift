import { useMutation } from "@tanstack/react-query";
import { ExternalLink, Loader2, Wallet } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useShop } from "@/hooks/use-shop";
import type { Item } from "@/lib/catalog";
import type { Gift } from "@/lib/shop-rules";

/** The owner of an item asks for it as an NFT in their wallet; the shop sends it and marks it done. */
export function MintDialog({
  item,
  gift,
  onOpenChange,
}: {
  item: Item | null;
  gift: Gift | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { mode, walletAddress, connectWallet, requestTransfer } = useShop();
  const request = useMutation({
    mutationFn: (giftId: string) => requestTransfer(giftId),
    onSuccess: (result) => {
      if (result.ok) toast.success("Заявка на перенос отправлена");
      else toast.error(result.error);
    },
  });

  return (
    <Dialog open={item !== null && gift !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display">Перенести в TON</DialogTitle>
          <DialogDescription>
            {item ? `«${item.name}» придёт как NFT на ваш кошелёк и будет виден на Getgems.` : ""}
          </DialogDescription>
        </DialogHeader>
        <ol className="space-y-3 text-sm">
          <li className="rounded-xl border bg-card p-3">
            <p className="font-semibold">1. Кошелёк</p>
            {walletAddress ? (
              <p className="mt-1 break-all text-ton">{walletAddress}</p>
            ) : (
              <Button className="mt-2" onClick={connectWallet}>
                <Wallet aria-hidden />
                Подключить кошелёк
              </Button>
            )}
          </li>
          <li className="rounded-xl border bg-card p-3">
            <p className="font-semibold">2. Перенос NFT</p>
            {gift?.transfer === "done" ? (
              <p className="mt-1 text-ton">NFT отправлен на ваш кошелёк 💎</p>
            ) : gift?.transfer === "requested" ? (
              <p className="mt-1 text-muted-foreground">
                Заявка принята. NFT придёт на кошелёк, который вы указали в заявке.
              </p>
            ) : mode !== "live" ? (
              <p className="mt-1 text-muted-foreground">
                Перенос работает для купленных предметов в магазине, открытом в Telegram.
              </p>
            ) : (
              <Button
                className="mt-2 bg-gradient-primary shadow-neon"
                disabled={!walletAddress || request.isPending}
                onClick={() => gift && request.mutate(gift.id)}
              >
                {request.isPending && <Loader2 className="animate-spin" aria-hidden />}
                Отправить заявку
              </Button>
            )}
          </li>
        </ol>
        {item?.getgemsUrl && (
          <a
            href={item.getgemsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline"
          >
            <ExternalLink className="size-4" aria-hidden />
            Посмотреть оригинал на Getgems
          </a>
        )}
      </DialogContent>
    </Dialog>
  );
}
