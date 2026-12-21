// Food cart, ported from Frontend/src/modules/Food/context/CartContext.jsx.
// Signed-in customers: the cart lives on the server (/food/cart) and every change returns the
// whole repriced cart. Guests: a local cart with the same quantity limits, dropped at login.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import {
  addFoodCartItem,
  clearFoodCart,
  getFoodCart,
  removeFoodCartItem,
  setFoodCartCoupon,
  updateFoodCartItem,
} from "../api/foodCart";
import { toast } from "../components/ui/Toast";
import useLatest from "../hooks/useLatest";
import { getCartSubtotal, getLineAddonUnitTotal } from "../lib/cartTotals";
import { buildCartLineId } from "../lib/foodVariants";
import { clampQuantity, getInitialQuantity, getQuantityLimits } from "../lib/orderQuantity";
import { KEYS, store } from "../storage";
import { useAuth } from "./AuthContext";

export { buildCartLineId };

export function normalizeCartData(rawCart) {
  if (!Array.isArray(rawCart)) return [];
  return rawCart
    .filter((item) => item && typeof item === "object")
    .map((item, index) => {
      const parsedQuantity = Number(item.quantity);
      const parsedPrice = Number(item.price);
      const restaurant =
        typeof item.restaurant === "string"
          ? item.restaurant
          : typeof item.restaurant?.name === "string"
            ? item.restaurant.name
            : typeof item.sourceName === "string"
              ? item.sourceName
              : "";
      const restaurantId =
        item.restaurantId ||
        item.restaurant_id ||
        item.restaurant?._id ||
        item.restaurant?.restaurantId ||
        item.sourceId ||
        null;
      const image = item.image || item.imageUrl || item.product?.imageUrl || item.product?.image || "";
      const baseItemId =
        item.itemId ||
        item.productId ||
        item.foodId ||
        item.baseItemId ||
        item.menuItemId ||
        item.id ||
        item._id ||
        `cart-item-${index}`;
      const variantId = item.variantId || item.variant?._id || item.variant?.id || "";
      const variantName =
        typeof item.variantName === "string"
          ? item.variantName
          : typeof item.variant?.name === "string"
            ? item.variant.name
            : "";
      const parsedVariantPrice = Number(item.variantPrice ?? item.variant?.price ?? item.price);
      const lineItemId = String(
        item.lineItemId || item.cartLineId || item.id || buildCartLineId(baseItemId, variantId),
      );
      return {
        ...item,
        id: lineItemId,
        lineItemId,
        itemId: String(baseItemId),
        productId: String(baseItemId),
        variantId: variantId ? String(variantId) : "",
        variantName,
        variantPrice: Number.isFinite(parsedVariantPrice) ? parsedVariantPrice : 0,
        name: item.name || item.product?.name || "Item",
        orderType: "food",
        sourceId: String(item.sourceId || restaurantId || ""),
        sourceName: item.sourceName || restaurant,
        quantity:
          Number.isFinite(parsedQuantity) && parsedQuantity > 0
            ? Math.floor(parsedQuantity)
            : getInitialQuantity(item),
        minOrderQuantity: Number(item.minOrderQuantity) > 0 ? Number(item.minOrderQuantity) : 1,
        maxOrderQuantity: Number(item.maxOrderQuantity) > 0 ? Number(item.maxOrderQuantity) : 0,
        addons: Array.isArray(item.addons) ? item.addons : [],
        addonUnitTotal:
          item.addonUnitTotal != null ? Number(item.addonUnitTotal) || 0 : getLineAddonUnitTotal(item),
        price: Number.isFinite(parsedPrice) ? parsedPrice : 0,
        otherPrice: Number(item.otherPrice) || 0,
        restaurant,
        restaurantId,
        image,
        imageUrl: image,
      };
    });
}

const variantKey = (value) => {
  const raw = String(value || "").trim();
  return !raw || raw === "base" ? "" : raw;
};

// Callers pass a server line id, "<itemId>::<variantId|base>" or a plain item id.
function findCartEntry(items, itemId, variantId = "") {
  const id = String(itemId || "");
  const wanted = variantKey(variantId);
  const direct = items.find((i) => i.id === id);
  if (direct) return direct;
  const sep = id.indexOf("::");
  const baseId = sep > 0 ? id.slice(0, sep) : id;
  const variant = sep > 0 ? variantKey(id.slice(sep + 2)) : wanted;
  return items.find((i) => i.itemId === baseId && variantKey(i.variantId) === variant) || null;
}

const normalizeName = (name) => (name ? String(name).trim().toLowerCase() : "");

// Web rule: compare restaurant names first (ids come in several formats), ids only when both names are missing.
function restaurantConflict(cart, item) {
  if (cart.length === 0) return null;
  const first = cart[0];
  const firstName = normalizeName(first.restaurant);
  const nextName = normalizeName(item.restaurant);
  const mismatch =
    (firstName && nextName && firstName !== nextName) ||
    (!firstName &&
      !nextName &&
      first.restaurantId &&
      item.restaurantId &&
      String(first.restaurantId) !== String(item.restaurantId));
  if (!mismatch) return null;
  return {
    ok: false,
    error: `Cart already contains items from "${first.restaurant || "another restaurant"}". Please clear cart or complete order first.`,
    code: "RESTAURANT_MISMATCH",
  };
}

const keepOnlyRestaurant = (items, restaurantId, restaurantName) => {
  const target = normalizeName(restaurantName);
  return items.filter((item) => {
    const name = normalizeName(item.restaurant);
    if (target && name) return name === target;
    if (restaurantId && item.restaurantId) return String(item.restaurantId) === String(restaurantId);
    return false;
  });
};

const toAddonInput = (addons) =>
  (Array.isArray(addons) ? addons : [])
    .map((a) => ({ addonId: String(a.addonId || a.id || a._id || ""), quantity: Number(a.quantity) || 1 }))
    .filter((a) => a.addonId);

const failure = (err, fallback = "Cart update failed") => ({
  ok: false,
  code: err?.data?.code,
  error: err?.message || fallback,
});

const EMPTY_META = { couponCode: "", restaurantId: null, restaurantName: "" };
const ANIMATION_CLEAR_MS = 1500;

const CartContext = createContext(null);

export function CartProvider({ children }) {
  const { ready: authReady, isAuthenticated, onLogout } = useAuth();
  const [cart, setCart] = useState([]);
  const [meta, setMeta] = useState(EMPTY_META);
  const [cartReady, setCartReady] = useState(false);
  // Changes still on their way to the server, and a counter of the carts it has answered with:
  // checkout waits for the first and reprices on the second.
  const [pending, setPending] = useState(0);
  const [revision, setRevision] = useState(0);
  const [lastAddEvent, setLastAddEvent] = useState(null);
  const [lastRemoveEvent, setLastRemoveEvent] = useState(null);
  const cartRef = useRef(cart);
  const authRef = useLatest(isAuthenticated);
  // Only the answer to the latest request may replace the cart.
  const seqRef = useRef(0);
  const tailRef = useRef(Promise.resolve());
  const timers = useRef(new Set());

  const commit = useCallback((items) => {
    cartRef.current = items;
    setCart(items);
  }, []);

  const later = useCallback((fn) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ANIMATION_CLEAR_MS);
    timers.current.add(t);
  }, []);

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  const applyServerCart = useCallback(
    (res) => {
      const data = res?.data?.cart || {};
      // The server drops or re-clamps lines when a restaurant changes an item; say so.
      (data.removedAddons || []).forEach((entry) =>
        toast.info(
          `${entry?.count > 1 ? `${entry.count} add-ons` : "An add-on"} on ${entry?.name || "an item"} is no longer available and was removed.`,
        ),
      );
      (data.adjustedQuantities || []).forEach((entry) => {
        const name = entry?.name || "An item";
        toast.info(
          entry?.reason === "max_order_quantity"
            ? `${name} is now limited to ${entry.to} per order — quantity updated.`
            : `${name} now requires a minimum of ${entry.to} — quantity updated.`,
        );
      });
      const next = normalizeCartData(data.items);
      commit(next);
      setRevision((n) => n + 1);
      setMeta({
        couponCode: data.couponCode || "",
        restaurantId: data.restaurantId || null,
        restaurantName: data.restaurantName || "",
      });
      return next;
    },
    [commit],
  );

  const refreshCart = useCallback(async () => {
    if (!authRef.current) return cartRef.current;
    const seq = ++seqRef.current;
    try {
      const res = await getFoodCart();
      return seq === seqRef.current ? applyServerCart(res) : cartRef.current;
    } catch {
      return cartRef.current;
    } finally {
      if (seq === seqRef.current) setCartReady(true);
    }
  }, [applyServerCart, authRef]);

  // Server cart when signed in, saved guest cart otherwise.
  useEffect(() => {
    if (!authReady) return undefined;
    if (isAuthenticated) {
      store.remove(KEYS.cart);
      refreshCart();
      return undefined;
    }
    let active = true;
    store.get(KEYS.cart, []).then((saved) => {
      if (!active) return;
      commit(normalizeCartData(saved));
      setCartReady(true);
    });
    return () => {
      active = false;
    };
  }, [authReady, isAuthenticated, refreshCart, commit]);

  useEffect(() => {
    if (!cartReady || !authReady || isAuthenticated) return;
    if (cart.length > 0) store.set(KEYS.cart, cart);
    else store.remove(KEYS.cart);
  }, [cart, cartReady, authReady, isAuthenticated]);

  useEffect(
    () =>
      onLogout(() => {
        seqRef.current += 1;
        commit([]);
        setMeta(EMPTY_META);
        store.remove(KEYS.cart);
      }),
    [onLogout, commit],
  );

  const animateAdd = useCallback(
    (item, sourcePosition) => {
      if (!sourcePosition) return;
      setLastAddEvent({
        product: { id: item.id || item.itemId, name: item.name, imageUrl: item.image || item.imageUrl },
        sourcePosition,
      });
      later(() => setLastAddEvent(null));
    },
    [later],
  );

  const animateRemove = useCallback(
    (item, sourcePosition, info) => {
      if (!sourcePosition || !info) return;
      setLastRemoveEvent({
        product: {
          id: info.id || item?.id,
          name: info.name || item?.name,
          imageUrl: info.imageUrl || info.image || item?.image || item?.imageUrl,
        },
        sourcePosition,
      });
      later(() => setLastRemoveEvent(null));
    },
    [later],
  );

  // Runs one server change; an answer overtaken by a newer change is ignored.
  const mutate = useCallback(
    async (request) => {
      const seq = ++seqRef.current;
      // One at a time, so quick taps reach the server in the order they were made.
      const run = tailRef.current.then(request);
      tailRef.current = run.catch(() => {});
      setPending((n) => n + 1);
      try {
        const res = await run;
        if (seq === seqRef.current) applyServerCart(res);
      } finally {
        setPending((n) => n - 1);
      }
    },
    [applyServerCart],
  );

  // Resolves to {ok: true} or {ok: false, code?: "RESTAURANT_MISMATCH" | "MISSING_RESTAURANT", error}.
  const addToCart = useCallback(
    async (item, sourcePosition = null) => {
      if (!item) return { ok: false, error: "Invalid item" };
      if (authRef.current) {
        try {
          await mutate(() =>
            addFoodCartItem({
              itemId: item.itemId || item.productId || item.foodId || item.id,
              variantId: item.variantId || "",
              quantity: Number(item.quantity) || getInitialQuantity(item),
              addons: toAddonInput(item.addons),
            }),
          );
          animateAdd(item, sourcePosition);
          return { ok: true };
        } catch (err) {
          const out = failure(err);
          if (out.code === "RESTAURANT_MISMATCH" || /another restaurant|already contains/i.test(out.error)) {
            out.code = "RESTAURANT_MISMATCH";
          }
          return out;
        }
      }
      const current = cartRef.current;
      const conflict = restaurantConflict(current, item);
      if (conflict) return conflict;
      if (!item.restaurantId && !item.restaurant) {
        return {
          ok: false,
          error: "Item is missing restaurant information. Please refresh the page.",
          code: "MISSING_RESTAURANT",
        };
      }
      const lineId = item.id || buildCartLineId(item.itemId || item.productId, item.variantId);
      const exists = current.some((i) => i.id === lineId);
      const topUp = Math.max(1, Number(item.quantity) || 1);
      commit(
        normalizeCartData(
          exists
            ? current.map((i) =>
                i.id === lineId ? { ...i, quantity: clampQuantity(i.quantity + topUp, { ...item, ...i }) } : i,
              )
            : [
                ...current,
                {
                  ...item,
                  id: lineId,
                  lineItemId: lineId,
                  quantity: clampQuantity(Number(item.quantity) || getInitialQuantity(item), item),
                },
              ],
        ),
      );
      animateAdd({ ...item, id: lineId }, sourcePosition);
      return { ok: true };
    },
    [authRef, mutate, commit, animateAdd],
  );

  // Below the item's minimum the line is removed; above its maximum the change is refused.
  const updateQuantity = useCallback(
    async (itemId, requested, sourcePosition = null, productInfo = null) => {
      const entry = findCartEntry(cartRef.current, itemId);
      if (!entry) return { ok: false, error: "Cart item not found" };
      let quantity = Number(requested) || 0;
      if (quantity > 0) {
        const limits = getQuantityLimits(entry);
        if (quantity < limits.min) quantity = 0;
        else if (quantity > limits.max) {
          return {
            ok: false,
            code: "MAX_ORDER_QUANTITY",
            error: `You can order at most ${limits.max} of ${entry.name || "this item"}`,
          };
        }
      }
      if (quantity < entry.quantity) animateRemove(entry, sourcePosition, productInfo);
      const next =
        quantity <= 0
          ? cartRef.current.filter((i) => i.id !== entry.id)
          : // lineTotal belongs to the old quantity; without it the total is derived locally.
            cartRef.current.map((i) => (i.id === entry.id ? { ...i, quantity, lineTotal: undefined } : i));
      const removed = quantity <= 0;
      commit(next);
      if (!authRef.current) return { ok: true, removed };
      try {
        await mutate(() =>
          removed ? removeFoodCartItem(entry.id) : updateFoodCartItem(entry.id, { quantity }),
        );
        return { ok: true, removed };
      } catch (err) {
        // The screen already shows the new quantity, so put the server's version back.
        refreshCart();
        return failure(err, "Could not update quantity");
      }
    },
    [authRef, mutate, commit, animateRemove, refreshCart],
  );

  // Extras of one line: the full list of {addonId, quantity}. Server carts only.
  const setLineAddons = useCallback(
    async (lineId, addons) => {
      try {
        await mutate(() => updateFoodCartItem(lineId, { addons }));
        return { ok: true };
      } catch (err) {
        return failure(err, "Could not update this extra");
      }
    },
    [mutate],
  );

  const removeFromCart = useCallback(
    (itemId, sourcePosition = null, productInfo = null) => updateQuantity(itemId, 0, sourcePosition, productInfo),
    [updateQuantity],
  );

  const clearCart = useCallback(async () => {
    if (!authRef.current) {
      commit([]);
      return { ok: true };
    }
    try {
      await mutate(clearFoodCart);
      return { ok: true };
    } catch (err) {
      return failure(err);
    }
  }, [authRef, mutate, commit]);

  // Reorder: replaces the whole cart. Resolves to {ok: true, count}.
  const replaceCart = useCallback(
    async (items) => {
      const next = normalizeCartData(items).filter((i) => i.id && (i.restaurantId || i.restaurant) && i.quantity > 0);
      if (!authRef.current) {
        commit(next);
        return { ok: true, count: next.length };
      }
      const seq = ++seqRef.current;
      try {
        let res = await clearFoodCart();
        for (const item of next) {
          res = await addFoodCartItem({
            itemId: item.itemId,
            variantId: item.variantId,
            quantity: item.quantity,
            addons: toAddonInput(item.addons),
          });
        }
        if (seq === seqRef.current) applyServerCart(res);
        return { ok: true, count: res?.data?.cart?.items?.length || 0 };
      } catch (err) {
        refreshCart();
        return failure(err);
      }
    },
    [authRef, commit, applyServerCart, refreshCart],
  );

  const cleanCartForRestaurant = useCallback(
    async (restaurantId, restaurantName) => {
      const current = cartRef.current;
      const keep = keepOnlyRestaurant(current, restaurantId, restaurantName);
      if (keep.length === current.length) return;
      if (keep.length === 0) await clearCart();
      else await replaceCart(keep);
    },
    [clearCart, replaceCart],
  );

  const setCartCoupon = useCallback(
    async (code = "") => {
      if (!authRef.current) {
        setMeta((m) => ({ ...m, couponCode: String(code || "").trim().toUpperCase() }));
        return { ok: true };
      }
      try {
        await mutate(() => setFoodCartCoupon(code));
        return { ok: true };
      } catch (err) {
        return failure(err);
      }
    },
    [authRef, mutate],
  );

  const value = useMemo(() => {
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    return {
      ready: cartReady,
      syncing: pending > 0,
      revision,
      cart,
      items: cart.map((item) => ({
        product: { id: item.id, name: item.name, imageUrl: item.image },
        quantity: item.quantity,
      })),
      itemCount,
      total: getCartSubtotal(cart),
      couponCode: meta.couponCode,
      restaurantId: meta.restaurantId || cart[0]?.restaurantId || null,
      restaurantName: meta.restaurantName || cart[0]?.restaurant || "",
      lastAddEvent,
      lastRemoveEvent,
      addToCart,
      removeFromCart,
      updateQuantity,
      setLineAddons,
      getCartCount: () => itemCount,
      isInCart: (itemId, variantId = "") => Boolean(findCartEntry(cart, itemId, variantId)),
      getCartItem: (itemId, variantId = "") => findCartEntry(cart, itemId, variantId),
      clearCart,
      replaceCart,
      cleanCartForRestaurant,
      setCartCoupon,
      refreshCart,
    };
  }, [
    cart,
    cartReady,
    pending,
    revision,
    meta,
    lastAddEvent,
    lastRemoveEvent,
    addToCart,
    removeFromCart,
    updateQuantity,
    setLineAddons,
    clearCart,
    replaceCart,
    cleanCartForRestaurant,
    setCartCoupon,
    refreshCart,
  ]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside CartProvider");
  return ctx;
}
