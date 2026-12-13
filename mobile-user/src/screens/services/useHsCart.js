// Home Services cart (web CartContext + cartService): server-side cart, refetched after each change.
import { useCallback, useEffect, useState } from "react";
import { toast } from "../../components/ui";
import { errorMessage } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import hs, { buildCartItem, buildVariantCartItem, itemId } from "../../api/homeservice";

const serviceIdOf = (line) => String(line?.serviceId?._id || line?.serviceId?.id || line?.serviceId || "");

export default function useHsCart() {
  const { isAuthenticated } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(isAuthenticated);
  const [busyId, setBusyId] = useState(null);

  const reload = useCallback(async () => {
    if (!isAuthenticated) {
      setItems([]);
      setLoading(false);
      return [];
    }
    try {
      const res = await hs.getCart();
      const list = Array.isArray(res?.data) ? res.data : [];
      setItems(list);
      return list;
    } catch {
      return [];
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    reload();
  }, [reload]);

  const guard = useCallback(
    async (key, fn) => {
      setBusyId(key);
      try {
        await fn();
        await reload();
        return true;
      } catch (err) {
        toast.error(errorMessage(err, "Could not update your cart."));
        return false;
      } finally {
        setBusyId(null);
      }
    },
    [reload],
  );

  const lineFor = useCallback((serviceId) => items.find((l) => serviceIdOf(l) === String(serviceId)), [items]);

  const add = (service, category) => guard(service.id, () => hs.addToCart(buildCartItem(service, category)));
  const variantLine = (service, variant) => {
    const title = `${service.title} - ${variant.title}`;
    return items.find((l) => serviceIdOf(l) === String(service.id || service._id) && (l.card?.title || l.title) === title);
  };
  const addVariant = (service, category, variant) =>
    guard(variant._id || variant.id, () => hs.addToCart(buildVariantCartItem(service, category, variant)));
  const setCount = (line, count) =>
    guard(itemId(line), () => (count <= 0 ? hs.removeCartItem(itemId(line)) : hs.updateCartItem(itemId(line), count)));
  const clear = () => guard("clear", () => hs.clearCart());

  const count = items.reduce((n, l) => n + (l.serviceCount || 1), 0);
  const total = items.reduce((n, l) => n + Number(l.unitPrice ?? l.price ?? 0) * (l.serviceCount || 1), 0);

  return { items, loading, busyId, count, total, reload, lineFor, variantLine, add, addVariant, setCount, clear };
}
