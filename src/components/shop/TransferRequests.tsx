import { useMutation } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { useCatalog } from "@/hooks/use-catalog";
import { findItem } from "@/lib/catalog";
import { loadTransferRequests, markTransferDone, type TransferRequest } from "@/lib/collection-import";
import { OWNER_API_URL } from "@/lib/owner-server";

/** Buyers who asked for their item as an NFT: the owner sends it from the wallet and marks it here. */
export function TransferRequests({ adminKey }: { adminKey: string }) {
  const catalog = useCatalog();
  const [requests, setRequests] = useState<TransferRequest[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useMutation({
    mutationFn: () => loadTransferRequests(adminKey),
    onSuccess: (list) => {
      setError(null);
      setRequests(list);
    },
    onError: (e) => setError(e.message),
  });
  const done = useMutation({
    mutationFn: (id: string) => markTransferDone(id, adminKey),
    onSuccess: (_, id) => {
      toast.success("Отмечено как отправленное");
      setRequests((list) => list?.filter((r) => r.id !== id) ?? null);
    },
    onError: (e) => setError(e.message),
  });

  return (
    <section aria-labelledby="transfers" className="mt-8">
      <h2 id="transfers" className="font-display text-lg font-bold tracking-tight">
        Заявки на перенос в TON
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Покупатель просит прислать купленный NFT на свой кошелёк. Отправьте NFT со своего кошелька на
        указанный адрес и нажмите «Отправлено».
      </p>
      <div className="mt-3 rounded-3xl border bg-card p-4 sm:p-5">
        <Button
          type="button"
          variant="secondary"
          disabled={!OWNER_API_URL || !adminKey || load.isPending}
          onClick={() => load.mutate()}
        >
          {load.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {adminKey ? "Показать заявки" : "Введите ключ администратора выше"}
        </Button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-destructive">
            {error}
          </p>
        )}
        {requests?.length === 0 && <p className="mt-3 text-sm text-muted-foreground">Новых заявок нет.</p>}
        {requests && requests.length > 0 && (
          <ul className="mt-3 divide-y border-t">
            {requests.map((r) => (
              <li key={r.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">
                    {findItem(catalog, r.itemId)?.name ?? r.itemId}
                    {r.serial !== null && ` · №${r.serial}`}
                  </p>
                  <p className="mt-0.5 text-xs break-all text-ton select-all">{r.address}</p>
                </div>
                <Button size="sm" disabled={done.isPending} onClick={() => done.mutate(r.id)}>
                  Отправлено
                </Button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
