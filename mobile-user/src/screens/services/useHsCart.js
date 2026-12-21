// Home Services cart (web CartContext + cartService). It lives on the server; every screen shares
// this one copy, refetched when a screen comes back into view and after each change.
import { useFocusEffect } from "expo-router";
import { useCallback, useState, useSyncExternalStore } from "react";
import hs, { buildCartItem, buildVariantCartItem, itemId } from "../../api/homeservice";
import { errorMessage } from "../../components/kit";
import { setServicesCartCount } from "../../components/shell/servicesCartCount";
import { toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";

let state = { items: [], ready: false };
const listeners = new Set();
const publish = (items, ready = true) => {
  state = { items, ready };
  setServicesCartCount(items.length);
  listeners.forEach((fn) => fn());
};
const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const load = async () => {
  const res = await hs.getCart();
  publish(Array.isArray(res?.data) ? res.data : []);
};

const serviceIdOf = (line) => String(line?.serviceId?._id || line?.serviceId?.id || line?.serviceId || "");
const titleOf = (line) => line.card?.title || line.title;

export default function useHsCart() {
  const { isAuthenticated } = useAuth();
  const { items, ready } = useSyncExternalStore(subscribe, () => state);
  const [busyId, setBusyId] = useState(null);

  const reload = useCallback(() => {
    if (isAuthenticated) return load().catch(() => publish(state.items));
    publish([]);
    return Promise.resolve();
  }, [isAuthenticated]);

  useFocusEffect(useCallback(() => { reload(); }, [reload]));

  // Runs a change, refreshes the cart and says whether it worked; a second tap waits its turn.
  const change = useCallback(async (key, fn) => {
    setBusyId(key);
    try {
      await fn();
      await load();
      return true;
    } catch (err) {
      toast.error(errorMessage(err, "Could not update your cart."));
      return false;
    } finally {
      setBusyId(null);
    }
  }, []);

  const linesFor = (serviceId) => items.filter((l) => serviceIdOf(l) === String(serviceId));
  const lineNamed = (serviceId, title) => linesFor(serviceId).find((l) => titleOf(l) === title);
  const setCount = (line, count, key = itemId(line)) =>
    change(key, () => (count <= 0 ? hs.removeCartItem(itemId(line)) : hs.updateCartItem(itemId(line), count)));

  return {
    items,
    loading: isAuthenticated && !ready,
    busyId,
    count: items.length,
    total: items.reduce((n, l) => n + (Number(l.price) || 0), 0),
    originalTotal: items.reduce((n, l) => n + (l.originalPrice ? l.originalPrice * (l.serviceCount || 1) : Number(l.price) || 0), 0),
    reload,
    linesFor,
    lineNamed,
    quantityOf: (serviceId) => linesFor(serviceId).reduce((n, l) => n + (Number(l.serviceCount) || 1), 0),
    add: (service, category, brand) => change(String(service.id || service._id), () => hs.addToCart(buildCartItem(service, category, brand))),
    addLine: (key, line) => change(key, () => hs.addToCart(line)),
    addVariant: (service, category, variant) => change(String(variant._id || variant.id), () => hs.addToCart(buildVariantCartItem(service, category, variant))),
    setCount,
    /** − and + of a service card: the last line of that service changes, as on the web. */
    step: (service, by) => {
      const line = linesFor(service.id || service._id).at(-1);
      return line ? setCount(line, (line.serviceCount || 1) + by, String(service.id || service._id)) : null;
    },
    /** A package and loose options of the same service cannot be booked together. */
    removeService: (serviceId) => change(String(serviceId), () => hs.removeCartService(serviceId)),
  };
}
