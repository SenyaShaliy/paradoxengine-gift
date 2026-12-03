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
import type { TonConnectUI } from "@tonconnect/ui";
import { toast } from "sonner";

import { useCatalog } from "@/hooks/use-catalog";
import { findItem } from "@/lib/catalog";
import {
  activateUsername,
  applyPurchase,
  reservedSold,
  type Currency,
  type Gift,
  type GiftDetails,
  type ShopState,
} from "@/lib/shop-rules";
import { fetchTonBalance } from "@/lib/ton-balance";

declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void;
        expand: () => void;
        initDataUnsafe?: { user?: { first_name?: string } };
        HapticFeedback?: { notificationOccurred: (type: "success" | "error") => void };
      };
    };
  }
}

// Purchases are trial ones until the Telegram bot takes real Stars and TON payments.
const INITIAL_STATE: ShopState = {
  sold: reservedSold(),
  gifts: [],
  activeHandle: null,
};

interface ShopContextValue {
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
  }) => { ok: true; gift: Gift } | { ok: false; error: string };
  markOpened: (giftId: string) => void;
  /** Makes an owned NFT username the user's active name. */
  setActiveUsername: (giftId: string) => { ok: true } | { ok: false; error: string };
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
    ({ itemId, currency, gift }) => {
      const item = findItem(catalogRef.current, itemId);
      if (!item) return { ok: false, error: "Предмет не найден" };
      const result = applyPurchase(stateRef.current, {
        item,
        currency,
        gift,
        senderName: userName,
        giftId: `g${nextGiftId.current}`,
      });
      if (!result.ok) {
        window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred("error");
        return result;
      }
      nextGiftId.current += 1;
      stateRef.current = result.state;
      setState(result.state);
      window.Telegram?.WebApp?.HapticFeedback?.notificationOccurred("success");
      return { ok: true, gift: result.gift };
    },
    [userName],
  );

  const markOpened = useCallback((giftId: string) => {
    setState((prev) => ({
      ...prev,
      gifts: prev.gifts.map((g) => (g.id === giftId ? { ...g, opened: true } : g)),
    }));
  }, []);

  const setActiveUsername = useCallback<ShopContextValue["setActiveUsername"]>((giftId) => {
    const result = activateUsername(stateRef.current, giftId);
    if (!result.ok) return result;
    stateRef.current = result.state;
    setState(result.state);
    return { ok: true };
  }, []);

  const value = useMemo(
    () => ({
      state,
      userName,
      walletAddress,
      tonBalance,
      connectWallet,
      disconnectWallet,
      purchase,
      markOpened,
      setActiveUsername,
    }),
    [state, userName, walletAddress, tonBalance, connectWallet, disconnectWallet, purchase, markOpened, setActiveUsername],
  );

  return <ShopContext.Provider value={value}>{children}</ShopContext.Provider>;
}

export function useShop(): ShopContextValue {
  const value = useContext(ShopContext);
  if (!value) throw new Error("useShop must be used inside ShopProvider");
  return value;
}
