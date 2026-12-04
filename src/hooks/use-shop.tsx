import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useNavigate } from "@tanstack/react-router";
import type { TonConnectUI } from "@tonconnect/ui";
import { toast } from "sonner";

import { useCatalog } from "@/hooks/use-catalog";
import { findItem } from "@/lib/catalog";
import {
  activateUsername,
  applyPurchase,
  giftMessageText,
  giftTokenFromStartParam,
  reservedSold,
  type Currency,
  type Gift,
  type GiftDetails,
  type ShopSnapshot,
  type ShopState,
} from "@/lib/shop-rules";
import { fetchTonBalance } from "@/lib/ton-balance";

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        /** Signed launch data; empty outside Telegram. */
        initData?: string;
        initDataUnsafe?: { user?: { first_name?: string }; start_param?: string };
        openInvoice?: (url: string, callback: (status: string) => void) => void;
        openTelegramLink?: (url: string) => void;
        HapticFeedback?: { notificationOccurred: (type: "success" | "error") => void };
      };
    };
  }
}

/**
 * loading — the server has not answered yet; trial — no bot connected, purchases charge nothing;
 * live — a Telegram user with real Stars payments; guest — the bot works, but the shop is open
 * outside Telegram; down — the server did not answer.
 */
export type ShopMode = "loading" | "trial" | "live" | "guest" | "down";

type PurchaseOutcome = { ok: true; gift: Gift } | { ok: false; error: string };
type ActionOutcome = { ok: true } | { ok: false; error: string };

const SHOP_API = "/api/public/shop";

async function shopFetch<T>(path: string, initData: string, body?: unknown): Promise<T> {
  const response = await fetch(`${SHOP_API}/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(initData ? { Authorization: `tma ${initData}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!response.ok || data === null) throw new Error(data?.error ?? "Магазин временно недоступен");
  return data;
}

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : "Магазин временно недоступен";

// Without a connected bot, purchases are trial ones and charge nothing.
const INITIAL_STATE: ShopState = {
  sold: reservedSold(),
  gifts: [],
  activeHandle: null,
};

interface ShopContextValue {
  mode: ShopMode;
  state: ShopState;
  userName: string;
  walletAddress: string | null;
  /** Real balance of the connected wallet in TON; null while unknown or not connected. */
  tonBalance: number | null;
  connectWallet: () => void;
  disconnectWallet: () => void;
  purchase: (input: {
    itemId: string;
    currency: Currency;
    gift: GiftDetails | null;
  }) => Promise<PurchaseOutcome>;
  markOpened: (giftId: string) => void;
  /** Makes an owned NFT username the user's active name. */
  setActiveUsername: (giftId: string) => Promise<ActionOutcome>;
  /** Asks the shop to send the item as an NFT to the connected wallet. */
  requestTransfer: (giftId: string) => Promise<ActionOutcome>;
  /** Opens Telegram's chat picker with the gift link, for the sender to forward. */
  shareGift: (gift: Gift) => void;
}

const ShopContext = createContext<ShopContextValue | null>(null);

// One TON Connect instance per page: a second one fails to register its widget.
let tonConnectPromise: Promise<{
  ui: TonConnectUI;
  toFriendly: (raw: string) => string;
}> | null = null;

function loadTonConnect() {
  tonConnectPromise ??= import("@tonconnect/ui").then((mod) => ({
    ui: new mod.TonConnectUI({
      manifestUrl: `${window.location.origin}/api/public/tonconnect-manifest`,
      language: "ru",
    }),
    toFriendly: (raw: string) => mod.toUserFriendlyAddress(raw),
  }));
  return tonConnectPromise;
}

export function ShopProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<ShopState>(INITIAL_STATE);
  const stateRef = useRef(state);
  stateRef.current = state;
  const catalog = useCatalog();
  const catalogRef = useRef(catalog);
  catalogRef.current = catalog;
  const nextGiftId = useRef(1);

  const [mode, setMode] = useState<ShopMode>("loading");
  const initDataRef = useRef("");
  const navigate = useNavigate();
  const navigateRef = useRef(navigate);
  navigateRef.current = navigate;

  const [userName, setUserName] = useState("Гость");
  const [walletAddress, setWalletAddress] = useState<string | null>(null);
  const tonRef = useRef<TonConnectUI | null>(null);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    if (tg) {
      tg.ready();
      tg.expand();
      const name = tg.initDataUnsafe?.user?.first_name;
      if (name) setUserName(name);
    }
  }, []);

  /** Takes the shop as the server sees it; returns the gift made by the order asked about. */
  const refresh = useCallback(async (orderId?: string): Promise<Gift | null> => {
    const snapshot = await shopFetch<ShopSnapshot>(
      orderId ? `state?order=${encodeURIComponent(orderId)}` : "state",
      initDataRef.current,
    );
    setMode(snapshot.mode);
    if (snapshot.mode === "trial") return null;
    const next: ShopState =
      snapshot.mode === "live"
        ? { sold: snapshot.sold, gifts: snapshot.gifts, activeHandle: snapshot.activeHandle }
        : { sold: snapshot.sold, gifts: [], activeHandle: null };
    stateRef.current = next;
    setState(next);
    if (snapshot.mode !== "live") return null;
    setUserName(snapshot.userName);
    return snapshot.gifts.find((gift) => gift.id === snapshot.orderGiftId) ?? null;
  }, []);

  useEffect(() => {
    const tg = window.Telegram?.WebApp;
    initDataRef.current = tg?.initData ?? "";
    let cancelled = false;
    void (async () => {
      try {
        await refresh();
        // A gift link opens the Mini App with the gift's token: hand the gift over and unpack it.
        const token = giftTokenFromStartParam(tg?.initDataUnsafe?.start_param);
        if (!token || cancelled || !initDataRef.current) return;
        const claimed = await shopFetch<{ giftId: string }>("claim", initDataRef.current, { token });
        await refresh();
        if (!cancelled) void navigateRef.current({ to: "/gift/$giftId", params: { giftId: claimed.giftId } });
      } catch (error) {
        if (cancelled) return;
        setMode((current) => (current === "loading" ? "down" : current));
        toast.error(messageOf(error));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | undefined;
    loadTonConnect()
      .then(({ ui, toFriendly }) => {
        if (cancelled) return;
        tonRef.current = ui;
        const sync = (raw: string | undefined) =>
          setWalletAddress(raw ? toFriendly(raw) : null);
        sync(ui.wallet?.account.address);
        unsubscribe = ui.onStatusChange((wallet) => sync(wallet?.account.address));
      })
      .catch((error: unknown) => console.error("TON Connect failed to load", error));
    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  const [tonBalance, setTonBalance] = useState<number | null>(null);
  useEffect(() => {
    setTonBalance(null);
    if (!walletAddress) return;
    const controller = new AbortController();
    fetchTonBalance(walletAddress, controller.signal)
      .then(setTonBalance)
      .catch(() => undefined);
    return () => controller.abort();
  }, [walletAddress]);

  const connectWallet = useCallback(() => {
    const ui = tonRef.current;
    if (!ui) {
      toast.error("Кошелёк ещё загружается, попробуйте через пару секунд");
      return;
    }
    void ui.openModal();
  }, []);

  const disconnectWallet = useCallback(() => {
    void tonRef.current?.disconnect();
  }, []);

  const purchase = useCallback<ShopContextValue["purchase"]>(
    async ({ itemId, currency, gift }) => {
      const haptic = (type: "success" | "error") =>
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred(type);
      const item = findItem(catalogRef.current, itemId);
      if (!item) return { ok: false, error: "Предмет не найден" };

      if (mode === "trial") {
        const result = applyPurchase(stateRef.current, {
          item,
          currency,
          gift,
          senderName: userName,
          giftId: `g${nextGiftId.current}`,
        });
        if (!result.ok) {
          haptic("error");
          return result;
        }
        nextGiftId.current += 1;
        stateRef.current = result.state;
        setState(result.state);
        haptic("success");
        return { ok: true, gift: result.gift };
      }

      if (mode !== "live") return { ok: false, error: "Чтобы купить, откройте магазин в Telegram" };
      if (currency !== "stars") return { ok: false, error: "Оплата TON пока не подключена — выберите звёзды" };
      const openInvoice = window.Telegram?.WebApp?.openInvoice;
      if (!openInvoice) return { ok: false, error: "Обновите Telegram, чтобы платить звёздами" };
      try {
        const invoice = await shopFetch<{ link: string; orderId: string }>("invoice", initDataRef.current, {
          itemId,
          gift,
        });
        const status = await new Promise<string>((resolve) => openInvoice(invoice.link, resolve));
        if (status !== "paid") {
          return { ok: false, error: status === "cancelled" ? "Оплата отменена" : "Оплата не прошла" };
        }
        // Telegram tells the server about the payment separately; wait until the item is recorded.
        for (let attempt = 0; attempt < 20; attempt++) {
          const bought = await refresh(invoice.orderId);
          if (bought) {
            haptic("success");
            return { ok: true, gift: bought };
          }
          await new Promise((resolve) => window.setTimeout(resolve, 700));
        }
        return { ok: false, error: "Оплата принята, предмет появится на полке через минуту" };
      } catch (error) {
        haptic("error");
        return { ok: false, error: messageOf(error) };
      }
    },
    [mode, userName, refresh],
  );

  const markOpened = useCallback(
    (giftId: string) => {
      setState((prev) => ({
        ...prev,
        gifts: prev.gifts.map((g) => (g.id === giftId ? { ...g, opened: true } : g)),
      }));
      if (mode === "live") {
        shopFetch("opened", initDataRef.current, { giftId }).catch((error: unknown) =>
          toast.error(messageOf(error)),
        );
      }
    },
    [mode],
  );

  const setActiveUsername = useCallback<ShopContextValue["setActiveUsername"]>(
    async (giftId) => {
      const result = activateUsername(stateRef.current, giftId);
      if (!result.ok) return result;
      if (mode === "live") {
        try {
          await shopFetch("active-username", initDataRef.current, { giftId });
        } catch (error) {
          return { ok: false, error: messageOf(error) };
        }
      }
      stateRef.current = result.state;
      setState(result.state);
      return { ok: true };
    },
    [mode],
  );

  const requestTransfer = useCallback<ShopContextValue["requestTransfer"]>(
    async (giftId) => {
      if (mode !== "live") return { ok: false, error: "Перенос работает в магазине, открытом в Telegram" };
      if (!walletAddress) return { ok: false, error: "Подключите TON-кошелёк" };
      try {
        await shopFetch("transfer", initDataRef.current, { giftId, address: walletAddress });
      } catch (error) {
        return { ok: false, error: messageOf(error) };
      }
      setState((prev) => ({
        ...prev,
        gifts: prev.gifts.map((g) => (g.id === giftId ? { ...g, transfer: "requested" } : g)),
      }));
      return { ok: true };
    },
    [mode, walletAddress],
  );

  const shareGift = useCallback((gift: Gift) => {
    if (!gift.delivery) return;
    const text = [giftMessageText(gift.senderName, gift.anonymous), gift.note && `«${gift.note}»`]
      .filter(Boolean)
      .join("\n");
    const url = `https://t.me/share/url?url=${encodeURIComponent(gift.delivery.link)}&text=${encodeURIComponent(text)}`;
    const tg = window.Telegram?.WebApp;
    if (tg?.openTelegramLink) tg.openTelegramLink(url);
    else window.open(url, "_blank", "noopener");
  }, []);

  const value = useMemo(
    () => ({
      mode,
      state,
      userName,
      walletAddress,
      tonBalance,
      connectWallet,
      disconnectWallet,
      purchase,
      markOpened,
      setActiveUsername,
      requestTransfer,
      shareGift,
    }),
    [mode, state, userName, walletAddress, tonBalance, connectWallet, disconnectWallet, purchase, markOpened, setActiveUsername, requestTransfer, shareGift],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopContextValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop must be used inside ShopProvider");
  return value;
}
