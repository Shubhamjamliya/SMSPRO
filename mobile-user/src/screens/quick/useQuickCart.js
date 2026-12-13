// Groceries cart (web CartContext, authenticated path): the server owns the cart and returns the
// priced bill with every change, so this applies each response instead of recomputing locally.
import { useCallback, useEffect, useState } from "react";
import { toast } from "../../components/ui";
import { errorMessage } from "../../components/kit";
import { useAuth } from "../../context/AuthContext";
import { useAppLocation } from "../../context/LocationContext";
import quick, { priceOf, variantKeyOf } from "../../api/quick";

const pidOf = (line) => String(line?.productId || line?.itemId || line?._id || "");
const keyOf = (line) => String(line?.variantKey || line?.selectedVariant?._id || "");
const sameLine = (line, productId, variantKey) => pidOf(line) === String(productId) && keyOf(line) === String(variantKey || "");

export default function useQuickCart() {
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const [items, setItems] = useState([]);
  const [bill, setBill] = useState({});
  const [loading, setLoading] = useState(isAuthenticated);
  const [busyKey, setBusyKey] = useState(null);

  const apply = useCallback((res) => {
    const r = res?.result || {};
    if (Array.isArray(r.items)) setItems(r.items);
    setBill(r);
    return r;
  }, []);

  const reload = useCallback(
    async (couponCode) => {
      if (!isAuthenticated) {
        setItems([]);
        setBill({});
        setLoading(false);
        return null;
      }
      try {
        return apply(await quick.getCart(location, couponCode));
      } catch {
        return null;
      } finally {
        setLoading(false);
      }
    },
    [isAuthenticated, location, apply],
  );

  useEffect(() => {
    reload();
  }, [reload]);

  const run = useCallback(
    async (key, fn) => {
      setBusyKey(key);
      try {
        apply(await fn());
        return { ok: true };
      } catch (err) {
        const code = err?.response?.data?.code;
        if (code === "SELLER_MISMATCH") return { ok: false, code };
        toast.error(errorMessage(err, "Could not update your cart."));
        reload();
        return { ok: false, code };
      } finally {
        setBusyKey(null);
      }
    },
    [apply, reload],
  );

  const coords = () => {
    const lat = Number(location?.latitude);
    const lng = Number(location?.longitude);
    return Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {};
  };

  const lineFor = (productId, variant) => items.find((l) => sameLine(l, productId, variant ? variantKeyOf(variant) : ""));
  const qtyOf = (productId) => items.filter((l) => pidOf(l) === String(productId)).reduce((n, l) => n + (l.quantity || 0), 0);

  const add = (product, variant) => {
    const base = variant || product;
    return run(`${product._id}:${variantKeyOf(variant)}`, () =>
      quick.addToCart({
        productId: product._id || product.id,
        quantity: 1,
        variantName: variant?.name || "",
        variantKey: variant ? variantKeyOf(variant) : "",
        variantSku: variant?.sku || "",
        price: priceOf(base).price,
        ...coords(),
      }),
    );
  };

  const setQty = (line, quantity) => {
    const key = `${pidOf(line)}:${keyOf(line)}`;
    if (quantity <= 0) {
      return run(key, () => quick.removeFromCart(pidOf(line), { variantKey: keyOf(line), variantName: line.variantName || "" }));
    }
    return run(key, () =>
      quick.updateCart({ productId: pidOf(line), quantity, variantKey: keyOf(line), variantName: line.variantName || "", ...coords() }),
    );
  };

  const clear = () => run("clear", () => quick.clearCart());

  const count = items.reduce((n, l) => n + (l.quantity || 0), 0);
  const total = Number(bill.total ?? bill.subtotal ?? items.reduce((n, l) => n + Number(l.price || 0) * (l.quantity || 0), 0));

  return { items, bill, loading, busyKey, count, total, reload, lineFor, qtyOf, add, setQty, clear, pidOf, keyOf };
}
