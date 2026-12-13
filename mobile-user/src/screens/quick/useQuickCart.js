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

// The applied coupon is shared by every screen's cart (cart → checkout), like the web's stored
// active coupon; it is cleared after an order is placed.
let activeCoupon = "";
export const clearQuickCoupon = () => {
  activeCoupon = "";
};

export default function useQuickCart() {
  const { isAuthenticated } = useAuth();
  const { location } = useAppLocation();
  const [items, setItems] = useState([]);
  const [bill, setBill] = useState({});
  const [loading, setLoading] = useState(isAuthenticated);
  const [busyKey, setBusyKey] = useState(null);
  const [coupon, setCouponState] = useState(activeCoupon);
  const setCoupon = useCallback((c) => {
    activeCoupon = c;
    setCouponState(c);
  }, []);

  const apply = useCallback((res) => {
    const r = res?.result || {};
    if (Array.isArray(r.items)) setItems(r.items);
    setBill(r);
    return r;
  }, []);

  const reload = useCallback(
    async (couponCode = coupon) => {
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
    [isAuthenticated, location, apply, coupon],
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

  // Every cart call carries the active coupon so the returned bill stays discounted (web
  // withActiveCouponParams).
  const coords = () => {
    const lat = Number(location?.latitude);
    const lng = Number(location?.longitude);
    return { ...(Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : {}), ...(coupon ? { couponCode: coupon } : {}) };
  };

  // Applies a code by re-pricing the cart with it; the server reports couponError when it does
  // not qualify, and the code is dropped again.
  const applyCoupon = async (code) => {
    const c = String(code || "").trim().toUpperCase();
    const r = await reload(c);
    if (!c) {
      setCoupon("");
      return { ok: true };
    }
    if (!r || r.couponError || !Number(r.discount)) {
      setCoupon("");
      await reload("");
      return { ok: false, message: r?.couponError || "This coupon can't be applied to your cart." };
    }
    setCoupon(c);
    return { ok: true };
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
      return run(key, () =>
        quick.removeFromCart(pidOf(line), { variantKey: keyOf(line), variantName: line.variantName || "", ...(coupon ? { couponCode: coupon } : {}) }),
      );
    }
    return run(key, () =>
      quick.updateCart({ productId: pidOf(line), quantity, variantKey: keyOf(line), variantName: line.variantName || "", ...coords() }),
    );
  };

  const clear = () => run("clear", () => quick.clearCart());

  const count = items.reduce((n, l) => n + (l.quantity || 0), 0);
  const total = Number(bill.total ?? bill.subtotal ?? items.reduce((n, l) => n + Number(l.price || 0) * (l.quantity || 0), 0));

  return { items, bill, coupon, applyCoupon, loading, busyKey, count, total, reload, lineFor, qtyOf, add, setQty, clear, pidOf, keyOf };
}
