import { useMutation } from "@tanstack/react-query";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { CircleAlert, CircleCheck, ExternalLink, Loader2, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { AppShell } from "@/components/shop/AppShell";
import { ItemArt, RarityBadge } from "@/components/shop/bits";
import { PriceEditor } from "@/components/shop/PriceEditor";
import { TransferRequests } from "@/components/shop/TransferRequests";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCatalog } from "@/hooks/use-catalog";
import { buildCatalog, catalogContracts } from "@/lib/catalog";
import {
  BLURB_MAX,
  deleteRemoteCollection,
  fetchChainCollection,
  parseContractInput,
  saveRemoteCollection,
  TITLE_MAX,
  toRemoteCollection,
  validateCollectionForm,
  type ChainCollection,
} from "@/lib/collection-import";
import { OWNER_API_URL } from "@/lib/owner-server";

export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Управление коллекциями — ParadoxEngine Gift" },
      { name: "description", content: "Добавление коллекций Getgems в каталог ParadoxEngine Gift." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Управление коллекциями — ParadoxEngine Gift" },
      { property: "og:description", content: "Добавление коллекций Getgems в каталог ParadoxEngine Gift." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Admin,
});

const PREVIEW_COUNT = 8;
const panel = "rounded-3xl border bg-card p-4 sm:p-5";

function Admin() {
  const catalog = useCatalog();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [contract, setContract] = useState("");
  const [blurb, setBlurb] = useState("");
  // The admin key lives only in this field: it is never saved in the browser.
  const [key, setKey] = useState("");
  const [checked, setChecked] = useState<ChainCollection | null>(null);
  const [error, setError] = useState<string | null>(null);

  const check = useMutation({
    mutationFn: fetchChainCollection,
    onSuccess: (chain) => {
      setChecked(chain);
      if (!title.trim() && chain.chainName) setTitle(chain.chainName.slice(0, TITLE_MAX));
    },
    onError: (e) => setError(e.message),
  });

  const save = useMutation({
    mutationFn: (chain: ChainCollection) =>
      saveRemoteCollection(toRemoteCollection({ title, blurb }, chain), key),
    onSuccess: async () => {
      toast.success("Коллекция добавлена в каталог");
      setTitle("");
      setContract("");
      setBlurb("");
      setChecked(null);
      await router.invalidate();
    },
    onError: (e) => setError(e.message),
  });

  const remove = useMutation({
    mutationFn: (id: string) => deleteRemoteCollection(id, key),
    onSuccess: async () => {
      toast.success("Коллекция убрана из каталога");
      await router.invalidate();
    },
    onError: (e) => toast.error(e.message),
  });

  const duplicate = checked !== null && catalogContracts(catalog).includes(checked.contract);
  const added = catalog.collections.filter((c) => c.id.startsWith("c-"));
  const preview = checked
    ? buildCatalog([toRemoteCollection({ title: title.trim() || "Коллекция", blurb: "" }, checked)])
        .items.filter((item) => item.collection === `c-${checked.contract}`)
    : [];

  function onCheck(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setChecked(null);
    if (parseContractInput(contract) === null) {
      setError("Укажите адрес контракта коллекции (начинается с EQ…) или ссылку на неё на Getgems");
      return;
    }
    check.mutate(contract);
  }

  function onAdd() {
    if (!checked) return;
    const problem = validateCollectionForm({ title, contract, blurb });
    if (problem) return setError(problem);
    if (!key) return setError("Введите ключ администратора");
    setError(null);
    save.mutate(checked);
  }

  return (
    <AppShell>
      <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
        Управление <span className="bg-gradient-primary bg-clip-text text-transparent">коллекциями</span>
      </h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Укажите название и адрес контракта на Getgems, проверьте данные из блокчейна и добавьте
        коллекцию в каталог.
      </p>

      {!OWNER_API_URL && (
        <div role="status" className="mt-4 flex gap-3 rounded-2xl border border-stars/40 bg-card p-3 text-sm">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-stars" aria-hidden />
          <p>
            Ваш сервер ещё не подключён. Проверять коллекции уже можно, а сохранять в каталог — после
            установки программы из папки server на ваш сервер.
          </p>
        </div>
      )}

      <form onSubmit={onCheck} className={`${panel} mt-4 grid gap-4`}>
        <div className="grid gap-1.5">
          <Label htmlFor="col-title">Название коллекции</Label>
          <Input
            id="col-title"
            value={title}
            maxLength={TITLE_MAX}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Например, TON Couriers"
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="col-contract">Адрес контракта или ссылка Getgems</Label>
          <Input
            id="col-contract"
            value={contract}
            onChange={(e) => {
              setContract(e.target.value);
              setChecked(null);
            }}
            placeholder="EQ… или https://getgems.io/collection/EQ…"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="col-blurb">Короткое описание (необязательно)</Label>
          <Input
            id="col-blurb"
            value={blurb}
            maxLength={BLURB_MAX}
            onChange={(e) => setBlurb(e.target.value)}
            placeholder="Одна строка под названием на карточке"
          />
        </div>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
        <Button type="submit" disabled={check.isPending} className="bg-gradient-primary shadow-neon">
          {check.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {check.isPending ? "Читаю блокчейн…" : "Проверить данные"}
        </Button>
      </form>

      {checked && (
        <section aria-labelledby="check-result" className={`${panel} mt-4`}>
          <h2 id="check-result" className="flex items-center gap-2 font-display text-lg font-bold">
            <CircleCheck className="size-5 shrink-0 text-rarity" data-rarity="Uncommon" aria-hidden />
            Коллекция найдена
          </h2>
          <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted-foreground">В блокчейне</dt>
            <dd className="font-medium break-words">{checked.chainName || "без названия"}</dd>
            <dt className="text-muted-foreground">Карточек</dt>
            <dd className="font-medium">{checked.items.length}</dd>
            <dt className="text-muted-foreground">Экземпляров</dt>
            <dd className="font-medium">{checked.copies}</dd>
            <dt className="text-muted-foreground">Контракт</dt>
            <dd className="min-w-0">
              <a
                href={`https://getgems.io/collection/${checked.contract}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1 font-medium text-primary"
              >
                <span className="truncate">{checked.contract}</span>
                <ExternalLink className="size-3.5 shrink-0" aria-hidden />
              </a>
            </dd>
          </dl>

          {checked.warnings.length > 0 && (
            <ul className="mt-3 space-y-1 text-sm text-stars">
              {checked.warnings.map((warning) => (
                <li key={warning} className="flex gap-2">
                  <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                  {warning}
                </li>
              ))}
            </ul>
          )}

          <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {preview.slice(0, PREVIEW_COUNT).map((item) => (
              <li key={item.id} data-rarity={item.rarity} className="rounded-2xl border border-rarity/40 p-2">
                <ItemArt item={item} className="w-full rounded-xl" />
                <p className="mt-2 line-clamp-2 text-xs leading-tight font-semibold">{item.name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <RarityBadge rarity={item.rarity} />
                  <span className="text-xs text-muted-foreground">тираж {item.edition}</span>
                </div>
              </li>
            ))}
          </ul>
          {preview.length > PREVIEW_COUNT && (
            <p className="mt-2 text-xs text-muted-foreground">
              Показаны первые {PREVIEW_COUNT} из {preview.length}
            </p>
          )}

          <div className="mt-5 grid gap-3 border-t pt-4">
            {duplicate ? (
              <p role="alert" className="text-sm text-destructive">
                Эта коллекция уже есть в каталоге.
              </p>
            ) : (
              <>
                <div className="grid gap-1.5">
                  <Label htmlFor="admin-key">Ключ администратора</Label>
                  <Input
                    id="admin-key"
                    type="password"
                    autoComplete="off"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="Тот, что задан на вашем сервере"
                  />
                </div>
                <Button
                  type="button"
                  onClick={onAdd}
                  disabled={!OWNER_API_URL || save.isPending}
                  className="bg-gradient-primary shadow-neon"
                >
                  {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
                  Добавить в каталог
                </Button>
              </>
            )}
          </div>
        </section>
      )}

      <section aria-labelledby="added" className="mt-8">
        <h2 id="added" className="font-display text-lg font-bold tracking-tight">
          Добавленные коллекции
        </h2>
        {added.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">
            Пока нет. Встроенные коллекции (Seka-Room, Защитники и другие) здесь не показываются.
          </p>
        ) : (
          <>
            <ul className="mt-3 space-y-2">
              {added.map((c) => (
                <li
                  key={c.id}
                  className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-2xl border bg-card p-3"
                >
                  <div className="min-w-0">
                    <Link
                      to="/collection/$collectionId"
                      params={{ collectionId: c.id }}
                      search={{ series: "all" }}
                      className="block truncate font-semibold"
                    >
                      {c.title}
                    </Link>
                    <p className="truncate text-xs text-muted-foreground">
                      Карточек: {catalog.items.filter((item) => item.collection === c.id).length} ·{" "}
                      {c.id.slice(2)}
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={remove.isPending}
                    onClick={() => {
                      if (!key) return void toast.error("Сначала введите ключ администратора");
                      if (window.confirm(`Убрать «${c.title}» из каталога?`)) remove.mutate(c.id);
                    }}
                  >
                    <Trash2 aria-hidden />
                    Убрать
                  </Button>
                </li>
              ))}
            </ul>
            {!checked && (
              <div className="mt-3 grid gap-1.5 sm:max-w-sm">
                <Label htmlFor="admin-key-remove">Ключ администратора</Label>
                <Input
                  id="admin-key-remove"
                  type="password"
                  autoComplete="off"
                  value={key}
                  onChange={(e) => setKey(e.target.value)}
                />
              </div>
            )}
          </>
        )}
      </section>

      <PriceEditor adminKey={key} onAdminKey={setKey} />
      <TransferRequests adminKey={key} />
    </AppShell>
  );
}
