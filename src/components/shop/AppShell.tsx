import { Link, useLocation } from "@tanstack/react-router";
import { BadgeCheck, Gift, Store, Wallet } from "lucide-react";
import type { ReactNode } from "react";

import { useShop } from "@/hooks/use-shop";
import { TonAmount } from "./bits";

function shortAddress(address: string) {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { state, walletAddress, tonBalance, connectWallet, disconnectWallet } = useShop();
  const pathname = useLocation({ select: (location) => location.pathname });
  const inShop = pathname === "/" || pathname.startsWith("/collection/");

  return (
    <div className="mx-auto flex min-h-screen w-full max-w-5xl flex-col px-4 pb-[calc(6rem_+_var(--tg-bottom))]">
      <header className="sticky top-0 z-30 -mx-4 border-b bg-background/80 px-4 pb-3 pt-[calc(0.75rem_+_var(--tg-top))] backdrop-blur-md">
        <div className="mb-2.5 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <Link
            to="/"
            className="truncate font-display text-sm font-bold tracking-tight"
          >
            <span className="bg-gradient-primary bg-clip-text text-transparent">ParadoxEngine</span>{" "}
            Gift
          </Link>
          {state.activeHandle && (
            <Link
              to="/profile"
              title="Ваше NFT-имя"
              className="inline-flex max-w-[45vw] items-center gap-1 text-xs font-semibold text-primary"
            >
              <BadgeCheck className="size-4 shrink-0" aria-hidden />
              <span className="truncate">@{state.activeHandle}</span>
            </Link>
          )}
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
          <div className="flex min-w-0 items-center gap-2">
            {walletAddress ? (
              <div
                className="flex min-w-0 items-center gap-2 rounded-full border bg-card px-3 py-1.5 text-sm"
                aria-label="Баланс кошелька"
              >
                {tonBalance === null ? (
                  <span className="text-muted-foreground">Баланс…</span>
                ) : (
                  <TonAmount value={tonBalance} />
                )}
              </div>
            ) : (
              <span className="truncate text-xs text-muted-foreground">
                Подключите кошелёк TON
              </span>
            )}
          </div>
          {walletAddress ? (
            <button
              type="button"
              onClick={disconnectWallet}
              title="Отключить кошелёк"
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-ton/50 bg-card px-3 py-1.5 text-sm font-semibold text-ton"
            >
              <Wallet className="size-4" aria-hidden />
              {shortAddress(walletAddress)}
            </button>
          ) : (
            <button
              type="button"
              onClick={connectWallet}
              aria-label="Подключить кошелёк"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-gradient-primary px-3 py-1.5 text-sm font-semibold text-primary-foreground shadow-neon"
            >
              <Wallet className="size-4" aria-hidden />
              <span className="sm:hidden">Кошелёк</span>
              <span className="hidden sm:inline">Подключить кошелёк</span>
            </button>
          )}
        </div>
      </header>

      <main className="flex-1 pt-5">{children}</main>

      <nav
        aria-label="Разделы"
        className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 backdrop-blur-md"
      >
        <div className="mx-auto grid max-w-md grid-cols-2 pb-(--tg-bottom)">
          <Link
            to="/"
            aria-current={inShop ? "page" : undefined}
            className={`flex flex-col items-center gap-1 py-2.5 text-xs font-medium ${inShop ? "text-primary" : "text-muted-foreground"}`}
          >
            <Store className="size-5" aria-hidden />
            Витрина
          </Link>
          <Link
            to="/profile"
            className="flex flex-col items-center gap-1 py-2.5 text-xs font-medium text-muted-foreground data-[status=active]:text-primary"
          >
            <Gift className="size-5" aria-hidden />
            Мои подарки
          </Link>
        </div>
      </nav>
    </div>
  );
}
