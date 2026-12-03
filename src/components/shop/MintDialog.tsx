import { ExternalLink, Wallet } from "lucide-react";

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

export function MintDialog({
  item,
  onOpenChange,
}: {
  item: Item | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { walletAddress, connectWallet } = useShop();

  return (
    <Dialog open={item !== null} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-display">Перенести в TON</DialogTitle>
          <DialogDescription>
            {item ? `«${item.name}» будет выпущен как NFT на ваш кошелёк и появится на Getgems.` : ""}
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
            <p className="font-semibold">2. Выпуск NFT</p>
            <p className="mt-1 text-muted-foreground">
              Выпуск заработает после подключения смарт-контракта коллекции — это следующий шаг.
            </p>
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
