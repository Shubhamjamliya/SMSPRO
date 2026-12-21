// Grocery state shared by every /quick screen (web CartContext + WishlistContext, signed-in path).
// The server owns the cart and returns the priced bill with each change; quantities change on
// screen at once and are put right by the answer.
import { router, usePathname } from "expo-router";
import { ShoppingBag } from "lucide-react-native";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import quick, { priceOf, variantKeyOf } from "../api/quick";
import { Dialog, Text, toast } from "../components/ui";
import useLatest from "../hooks/useLatest";
import { BRAND, idOf, mapProduct, productIdOf, sellerIdOf, shopState } from "../screens/quick/lib";
import { tw } from "../theme/tokens";
import { useAuth } from "./AuthContext";
import { useAppLocation } from "./LocationContext";

const QuickContext = createContext(null);
export const useQuick = () => useContext(QuickContext);

const QTY_DELAY_MS = 350;
const variantOf = (line) => String(line?.variantKey || line?.variantId || variantKeyOf(line?.selectedVariant) || "");
export const lineKeyOf = (line) => `${productIdOf(line)}:${variantOf(line)}`;
const storeNameOf = (p) => p?.storeName || p?.seller?.shopName || p?.seller?.name || p?.sellerId?.shopName || "";
const wishKey = (productId, variantId) => `${productId}:${variantId || ""}`;

function SellerConflictDialog({ conflict, busy, onClose, onConfirm }) {
  const name = (text) => <Text style={{ fontSize: 14, fontWeight: "600", color: tw.slate700 }}>{text}</Text>;
  return (
    <Dialog visible onClose={onClose} dismissable={!busy} style={{ maxWidth: 384, borderRadius: 28, borderWidth: 0, backgroundColor: "#ffffff" }}>
      <View style={{ width: 48, height: 48, borderRadius: 24, alignSelf: "center", alignItems: "center", justifyContent: "center", backgroundColor: "#fffbeb", marginBottom: 16 }}>
        <ShoppingBag size={22} color="#e17100" />
      </View>
      <Text heading style={{ fontSize: 18, lineHeight: 28, fontWeight: "700", textAlign: "center", color: tw.slate900 }}>Another seller&apos;s items in cart</Text>
      <Text style={{ marginTop: 8, fontSize: 14, lineHeight: 20, textAlign: "center", color: tw.slate500 }}>
        Your cart already has products from {name(conflict.cartName || "another seller")}. Clear the cart to add items from{" "}
        {name(conflict.productName || "this seller")}, or cancel to keep your current cart.
      </Text>
      <View style={{ flexDirection: "row", gap: 12, marginTop: 24 }}>
        {[
          ["Cancel", onClose, { borderWidth: 2, borderColor: tw.slate200 }, tw.slate700],
          [busy ? "Clearing..." : "Clear cart & add", onConfirm, { backgroundColor: BRAND }, "#ffffff"],
        ].map(([title, onPress, box, color]) => (
          <Pressable
            key={title}
            accessibilityRole="button"
            disabled={busy}
            onPress={onPress}
            style={[{ flex: 1, height: 46, borderRadius: 24, alignItems: "center", justifyContent: "center", opacity: busy ? 0.6 : 1 }, box]}
          >
            <Text style={{ fontSize: 14, fontWeight: "700", color }}>{title}</Text>
          </Pressable>
        ))}
      </View>
    </Dialog>
  );
}

export function QuickProvider({ children }) {
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const pathname = usePathname();
  const [items, setItems] = useState([]);
  const [bill, setBill] = useState({});
  const [loading, setLoading] = useState(isAuthenticated);
  const [coupon, setCoupon] = useState("");
  const [conflict, setConflict] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [wishlist, setWishlist] = useState([]);
  const latestRef = useLatest({ items, coupon, location, isAuthenticated, pathname });
  const timersRef = useRef(new Map());
  const queueRef = useRef(Promise.resolve());
  const pendingRef = useRef(0);

  const params = useCallback(() => {
    const { location: at, coupon: code } = latestRef.current;
    const lat = Number(at?.latitude);
    const lng = Number(at?.longitude);
    return { ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {}), ...(code ? { couponCode: code } : {}) };
  }, [latestRef]);

  const apply = useCallback((res) => {
    const result = res?.result || {};
    // A later change is still on its way: keep what is on screen until its answer arrives.
    if (pendingRef.current === 0 && timersRef.current.size === 0 && Array.isArray(result.items)) setItems(result.items);
    setBill(result);
    return result;
  }, []);

  const reload = useCallback(
    async (code) => {
      if (!latestRef.current.isAuthenticated) {
        setItems([]);
        setBill({});
        setLoading(false);
        return null;
      }
      try {
        return apply(await quick.getCart(latestRef.current.location, code ?? latestRef.current.coupon));
      } catch {
        return null;
      } finally {
        setLoading(false);
      }
    },
    [apply, latestRef],
  );

  useEffect(() => {
    reload();
  }, [reload, isAuthenticated, location?.latitude, location?.longitude]);

  const loadWishlist = useCallback(async () => {
    if (!latestRef.current.isAuthenticated) return setWishlist([]);
    const res = await quick.getWishlist({ idsOnly: true }).catch(() => null);
    if (res) setWishlist(res.result?.products || []);
    return undefined;
  }, [latestRef]);
  useEffect(() => {
    loadWishlist();
  }, [loadWishlist, isAuthenticated]);

  useEffect(() => {
    const timers = timersRef.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const needsLogin = useCallback(() => {
    if (latestRef.current.isAuthenticated) return false;
    router.push({ pathname: "/login", params: { from: latestRef.current.pathname } });
    return true;
  }, [latestRef]);

  // Cart changes reach the server one at a time and in order.
  const send = useCallback(
    (request) => {
      pendingRef.current += 1;
      const run = queueRef.current.then(request);
      queueRef.current = run.catch(() => {});
      return run.then(
        (res) => {
          pendingRef.current -= 1;
          apply(res);
          return { ok: true };
        },
        (err) => {
          pendingRef.current -= 1;
          reload();
          const code = err?.data?.code;
          if (code !== "SELLER_MISMATCH") toast.error(err?.message || "Could not update your cart.");
          return { ok: false, code };
        },
      );
    },
    [apply, reload],
  );

  const findLine = useCallback((productId, variantKey) => {
    const lines = latestRef.current.items;
    if (variantKey != null) return lines.find((l) => productIdOf(l) === String(productId) && variantOf(l) === String(variantKey));
    return lines.find((l) => productIdOf(l) === String(productId));
  }, [latestRef]);

  /** Adds one. `variant` is needed for products sold in sizes; the first one is used without it. */
  const add = useCallback(
    async (product, chosen, cartIsEmpty = false) => {
      if (needsLogin()) return { ok: false };
      const variant = chosen || product.selectedVariant || product.variants?.[0] || null;
      const source = variant || product;
      const shop = shopState(product);
      if (!shop.isOpen) {
        toast.error(shop.message);
        return { ok: false, code: "SHOP_CLOSED" };
      }
      const stock = Number(source.stock ?? product.stock ?? Infinity);
      if (stock <= 0) {
        toast.error("This product is out of stock");
        return { ok: false };
      }
      const variantKey = variant ? variantKeyOf(variant) : "";
      const inCart = latestRef.current.items[0];
      const ask = () => {
        setConflict({ product, variant, cartName: storeNameOf(inCart), productName: storeNameOf(product) });
        return { ok: false, code: "SELLER_MISMATCH" };
      };
      const mine = sellerIdOf(product);
      const theirs = sellerIdOf(inCart);
      if (!cartIsEmpty && mine && theirs && mine !== theirs) return ask();
      const body = {
        productId: productIdOf(product),
        quantity: 1,
        variantName: variant?.name || "",
        variantKey,
        variantSku: variant?.sku || "",
        price: priceOf(source).price,
      };
      setItems((list) =>
        list.some((l) => lineKeyOf(l) === `${body.productId}:${variantKey}`)
          ? list
          : [...list, { ...mapProduct(product), productId: body.productId, variantKey, variantName: body.variantName, price: body.price, quantity: 1 }],
      );
      const result = await send(() => quick.addToCart({ ...body, ...params() }));
      return result.code === "SELLER_MISMATCH" ? ask() : result;
    },
    [latestRef, needsLogin, params, send],
  );

  const setQty = useCallback(
    (line, quantity) => {
      const key = lineKeyOf(line);
      const stock = Number(line.stock ?? Infinity);
      if (quantity > line.quantity && quantity > stock) {
        toast.error(`Only ${stock} items are available in stock.`);
        return;
      }
      setItems((list) => (quantity <= 0 ? list.filter((l) => lineKeyOf(l) !== key) : list.map((l) => (lineKeyOf(l) === key ? { ...l, quantity } : l))));
      clearTimeout(timersRef.current.get(key));
      const id = { variantKey: variantOf(line), variantName: line.variantName || "" };
      const push = () => {
        timersRef.current.delete(key);
        send(() =>
          quantity <= 0
            ? quick.removeFromCart(productIdOf(line), { ...id, ...params() })
            : quick.updateCart({ productId: productIdOf(line), quantity, ...id, ...params() }),
        );
      };
      if (quantity <= 0) push();
      else timersRef.current.set(key, setTimeout(push, QTY_DELAY_MS));
    },
    [params, send],
  );

  const clear = useCallback(async () => {
    const result = await send(() => quick.clearCart());
    if (result.ok) {
      setItems([]);
      setBill({});
      setCoupon("");
    }
    return result;
  }, [send]);

  /** Re-prices the cart with the code; the server says in couponError when it does not qualify. */
  const applyCoupon = useCallback(
    async (text) => {
      const code = String(text || "").trim().toUpperCase();
      const result = await reload(code);
      if (!code) {
        setCoupon("");
        return { ok: true };
      }
      if (!result || result.couponError || !Number(result.discount)) {
        setCoupon("");
        await reload("");
        return { ok: false, message: result?.couponError || "Unable to apply coupon" };
      }
      setCoupon(code);
      return { ok: true };
    },
    [reload],
  );

  const resolveConflict = async () => {
    setClearing(true);
    const { product, variant } = conflict;
    const cleared = await clear();
    setClearing(false);
    setConflict(null);
    if (cleared.ok) {
      add(product, variant, true);
    }
  };

  const wished = useMemo(() => {
    const keys = new Set();
    wishlist.forEach((p) => {
      const productId = productIdOf(p);
      keys.add(wishKey(productId, p.variantId || idOf(p.selectedVariant)));
      keys.add(wishKey(productId, "any"));
    });
    return keys;
  }, [wishlist]);
  const isSaved = useCallback((product, variant) => wished.has(wishKey(productIdOf(product), variant ? idOf(variant) : "any")), [wished]);

  const toggleSaved = useCallback(
    async (product, variant) => {
      if (needsLogin()) return;
      const only = variant || (product.variants?.length === 1 ? product.variants[0] : null);
      const saved = isSaved(product, only);
      const productId = productIdOf(product);
      const variantId = only ? idOf(only) : undefined;
      setWishlist((list) =>
        saved ? list.filter((p) => productIdOf(p) !== productId || (variantId && p.variantId && p.variantId !== variantId)) : [...list, { productId, variantId }],
      );
      try {
        await quick.toggleWishlist({ productId, variantId });
        toast[saved ? "info" : "success"](`${product.name} ${saved ? "removed from" : "added to"} wishlist`);
      } catch (err) {
        toast.error(err?.message || "Could not update your wishlist.");
      }
      loadWishlist();
    },
    [isSaved, loadWishlist, needsLogin],
  );

  const value = useMemo(
    () => ({
      items, bill, coupon, loading, reload, add, setQty, clear, applyCoupon, findLine,
      count: items.reduce((n, l) => n + (Number(l.quantity) || 0), 0),
      subtotal: items.reduce((n, l) => n + Number(l.price || 0) * Number(l.quantity || 0), 0),
      wishlist, loadWishlist, isSaved, toggleSaved,
    }),
    [items, bill, coupon, loading, reload, add, setQty, clear, applyCoupon, findLine, wishlist, loadWishlist, isSaved, toggleSaved],
  );
  return (
    <QuickContext.Provider value={value}>
      {children}
      {conflict ? <SellerConflictDialog conflict={conflict} busy={clearing} onClose={() => setConflict(null)} onConfirm={resolveConflict} /> : null}
    </QuickContext.Provider>
  );
}
