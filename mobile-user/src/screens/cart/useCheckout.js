// Checkout data for the Food cart (Cart.jsx): delivery address, restaurant, extras, coupons,
// delivery speed and the server-side price. The server prices its own copy of the cart
// (`useCart: true`), so no line items are sent from the app.
import { useFocusEffect } from "expo-router";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  calculateOrder,
  getAddonsByRestaurantId,
  getCouponsByItemIdPublic,
  getOrders,
  getPublicDeliverySpeedOptions,
  getPublicFeeSummary,
  getRestaurantById,
  getRestaurants,
  getWallet,
} from "../../api";
import { toast } from "../../components/ui";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import { getCartSubtotal, getLineUnitPrice } from "../../lib/cartTotals";
import { DEFAULT_FEE_SETTINGS, RUPEE, formatFullAddress, getAddressId, toCartCoupon, toSpeedOptions } from "./cartUtils";

const PRICING_DELAY_MS = 280;

export function useDeliveryAddress() {
  const { getDefaultAddress, setDefaultAddress, addresses, userProfile } = useProfile();
  const { location, storedLocation, loading, zoneId, setSavedLocation, deliveryAddressMode } = useAppLocation();
  const [selectedId, setSelectedId] = useState(null);
  const isCurrent = deliveryAddressMode === "current";

  const saved = getDefaultAddress();
  const activeId = isCurrent ? null : selectedId || getAddressId(saved);
  const selected = addresses.find((a) => getAddressId(a) && getAddressId(a) === activeId);

  const currentAddress = useMemo(() => {
    const loc = location?.latitude && location?.longitude ? location : storedLocation;
    const formattedAddress = loc?.formattedAddress || loc?.address || "";
    if (!loc?.latitude || !loc?.longitude || !formattedAddress || formattedAddress === "Select location") return null;
    return {
      label: "Home",
      formattedAddress,
      address: formattedAddress,
      street: loc.street || loc.address || loc.area || "Current Location",
      additionalDetails: loc.area || "",
      city: loc.city || loc.area || "Current City",
      state: loc.state || loc.city || "Current State",
      zipCode: loc.postalCode || loc.zipCode || "",
      phone: userProfile?.phone || "",
      location: { type: "Point", coordinates: [loc.longitude, loc.latitude] },
    };
  }, [location, storedLocation, userProfile?.phone]);

  const address = (isCurrent ? currentAddress || selected || saved : selected || saved || currentAddress) || null;

  const selectAddress = useCallback(
    async (next) => {
      const label = next.label || "Saved";
      const [longitude, latitude] = next.location?.coordinates || [];
      if (!latitude || !longitude) {
        toast.error(`Invalid coordinates for ${label} address`);
        return;
      }
      const id = getAddressId(next);
      if (id) {
        setSelectedId(id);
        setDefaultAddress(id);
      }
      const line = `${next.street}, ${next.city}`;
      const full = `${next.additionalDetails ? `${next.additionalDetails}, ` : ""}${line}, ${next.state}${next.zipCode ? ` ${next.zipCode}` : ""}`;
      try {
        await setSavedLocation(
          {
            city: next.city,
            state: next.state,
            address: line,
            area: next.additionalDetails || "",
            zipCode: next.zipCode,
            latitude,
            longitude,
            formattedAddress: full,
          },
          { mode: "saved", persistDb: true },
        );
        toast.success(`${label} address selected!`);
      } catch {
        toast.error("Failed to select address. Please try again.");
      }
    },
    [setDefaultAddress, setSavedLocation],
  );

  return {
    address,
    hasAddress: Boolean(formatFullAddress(address)),
    currentAddress,
    isCurrent,
    loading,
    addresses,
    selectedId: activeId,
    selectAddress,
    zoneId,
  };
}

// The cart's restaurant: by id, else by exact name from the list.
export function useCartRestaurant(restaurantId, restaurantName) {
  const key = restaurantId || restaurantName ? `${restaurantId || ""}|${restaurantName || ""}` : "";
  const [state, setState] = useState({ key: "", data: null });
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    (async () => {
      let data = null;
      if (restaurantId) {
        const found = await getRestaurantById(restaurantId)
          .then((res) => res?.data?.restaurant)
          .catch(() => null);
        if (found && [found._id, found.restaurantId].map(String).includes(String(restaurantId))) data = found;
      }
      if (!data && restaurantName) {
        const target = restaurantName.toLowerCase().trim();
        const res = await getRestaurants({ limit: 100 }).catch(() => null);
        const list = res?.data?.restaurants || (Array.isArray(res?.data) ? res.data : []);
        data = list.find((r) => r.name?.toLowerCase().trim() === target) || null;
      }
      if (active) setState({ key, data });
    })();
    return () => {
      active = false;
    };
  }, [key, restaurantId, restaurantName]);
  return state.key === key ? state.data : null;
}

export function useAddons(restaurant) {
  const id = restaurant?._id || restaurant?.restaurantId || null;
  const [state, setState] = useState({ id: null, list: [] });
  useEffect(() => {
    if (!id) return undefined;
    let active = true;
    getAddonsByRestaurantId(String(id))
      .then((res) => active && setState({ id, list: res?.data?.addons || [] }))
      .catch(() => active && setState({ id, list: [] }));
    return () => {
      active = false;
    };
  }, [id]);
  return state.id === id ? state.list : [];
}

export function useCheckoutPricing({ restaurant, restaurantId, address, hasAddress }) {
  const { isAuthenticated } = useAuth();
  const { cart, ready, syncing, revision, couponCode: savedCoupon, setCartCoupon } = useCart();
  const [pricing, setPricing] = useState(null);
  const [pricedKey, setPricedKey] = useState("");
  const [coupon, setCoupon] = useState(null); // {code, ...}
  const [coupons, setCoupons] = useState([]);
  const [loadingCoupons, setLoadingCoupons] = useState(false);
  const [applyingCode, setApplyingCode] = useState("");
  const [orderCount, setOrderCount] = useState(0);
  const [fees, setFees] = useState(DEFAULT_FEE_SETTINGS);
  const [speedOptions, setSpeedOptions] = useState([]);
  const [loadingSpeeds, setLoadingSpeeds] = useState(true);
  const [speedCode, setSpeedCode] = useState(null);
  const [wallet, setWallet] = useState(0);

  const isEmpty = cart.length === 0;
  const pricingRestaurantId = restaurant?.restaurantId || restaurant?._id || restaurantId || undefined;
  const couponCode = coupon?.code || savedCoupon || "";

  const applySpeeds = useCallback((raw) => {
    const options = toSpeedOptions(raw);
    if (options.length === 0) return false;
    setSpeedOptions(options);
    setSpeedCode((prev) =>
      options.some((o) => o.code === prev) ? prev : (options.find((o) => o.isDefault) || options[0]).code,
    );
    return true;
  }, []);

  const refreshWallet = useCallback(() => {
    getWallet.invalidate?.();
    return getWallet()
      .then((res) => setWallet(Number(res?.data?.wallet?.balance) || 0))
      .catch(() => {});
  }, []);

  // Fees and delivery speeds are admin settings; read them again whenever the cart is opened.
  useFocusEffect(
    useCallback(() => {
      let active = true;
      getPublicDeliverySpeedOptions()
        .then((res) => active && applySpeeds(res?.data?.options || res?.data?.deliverySpeedOptions || res?.data))
        .catch(() => {})
        .finally(() => active && setLoadingSpeeds(false));
      getPublicFeeSummary()
        .then((res) => {
          if (!active || !res?.data) return;
          setFees((prev) => ({
            ...prev,
            platformFee: res.data.platformFee ?? prev.platformFee,
            gstRate: res.data.gstRate ?? prev.gstRate,
          }));
        })
        .catch(() => {});
      return () => {
        active = false;
      };
    }, [applySpeeds]),
  );

  useEffect(() => {
    if (!isAuthenticated) return;
    refreshWallet();
    getOrders({ page: 1, limit: 1 })
      .then((res) => setOrderCount(res?.data?.pagination?.total || 0))
      .catch(() => {});
  }, [isAuthenticated, refreshWallet]);

  // The web asks once per dish, but the endpoint answers per restaurant, so one call is the same list.
  useEffect(() => {
    if (isEmpty || !restaurantId) return undefined;
    let active = true;
    setLoadingCoupons(true);
    getCouponsByItemIdPublic(restaurantId)
      .then((res) => {
        if (!active) return;
        const byCode = new Map();
        (res?.data?.coupons || []).forEach((c) => {
          if (!byCode.has(c.couponCode)) byCode.set(c.couponCode, toCartCoupon(c));
        });
        setCoupons([...byCode.values()]);
      })
      .catch(() => active && setCoupons([]))
      .finally(() => active && setLoadingCoupons(false));
    return () => {
      active = false;
    };
  }, [isEmpty, restaurantId]);

  const canPrice = isAuthenticated && ready && !isEmpty && hasAddress;
  const request = useCallback(
    (code, fleet) =>
      calculateOrder({
        orderType: "food",
        useCart: true,
        restaurantId: pricingRestaurantId,
        address,
        couponCode: code,
        deliveryFleet: fleet || undefined,
      }).then((res) => res?.data?.pricing || null),
    [address, pricingRestaurantId],
  );

  // Reprice after the server has the latest cart, and when address, coupon or speed change.
  const key = canPrice
    ? JSON.stringify([revision, pricingRestaurantId, address?.location?.coordinates, formatFullAddress(address), couponCode, speedCode])
    : "";
  useEffect(() => {
    if (!key) {
      setPricing(null);
      setPricedKey("");
      return undefined;
    }
    if (syncing) return undefined;
    let active = true;
    const timer = setTimeout(async () => {
      try {
        const next = await request(couponCode || undefined, speedCode);
        if (!active) return;
        setPricing(next);
        setPricedKey(key);
        applySpeeds(next?.deliverySpeedOptions);
        const applied = next?.appliedCoupon;
        if (applied) {
          setCoupon((prev) =>
            prev?.code === applied.code
              ? prev
              : coupons.find((c) => c.code === applied.code) || {
                  code: applied.code,
                  discount: applied.discount || 0,
                  freeDelivery: Boolean(applied.freeDelivery),
                },
          );
        } else if (couponCode) {
          setCoupon(null);
          setCartCoupon("");
        }
      } catch {
        if (active) {
          setPricing(null);
          setPricedKey(key);
        }
      }
    }, PRICING_DELAY_MS);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [key, syncing]); // eslint-disable-line react-hooks/exhaustive-deps

  // Returns true when the server accepted the code.
  const applyCoupon = async (rawCode) => {
    const code = String(rawCode || "").trim().toUpperCase();
    if (!code) {
      toast.error("Enter coupon code");
      return false;
    }
    if (isEmpty || !hasAddress) {
      toast.error("Add items and delivery address first");
      return false;
    }
    const known = coupons.find((c) => String(c.code || "").toUpperCase() === code);
    if (known?.customerGroup === "new" && orderCount > 0) {
      toast.error("This coupon is only for first-time users");
      return false;
    }
    if (known && totals.subtotal < (Number(known.minOrder) || 0)) {
      toast.error(`Min order ${RUPEE}${Number(known.minOrder)}`);
      return false;
    }
    setApplyingCode(code);
    try {
      const next = await request(code, speedCode);
      if (!next?.appliedCoupon) {
        toast.error(known ? "Coupon not applicable" : "Invalid or unavailable coupon code");
        return false;
      }
      setPricing(next);
      setCoupon(known || { code, discount: next.appliedCoupon.discount || 0, minOrder: 0, customerGroup: "all" });
      await setCartCoupon(code);
      toast.success("Coupon applied");
      return true;
    } catch (err) {
      toast.error(err?.message || "Failed to apply coupon");
      return false;
    } finally {
      setApplyingCode("");
    }
  };

  const removeCoupon = async () => {
    setCoupon(null);
    await setCartCoupon("");
  };

  // The server's price wins; the rest only covers the moments before it answers.
  const subtotal = pricing?.subtotal ?? getCartSubtotal(cart);
  const deliveryFee = Number(pricing?.deliveryFee ?? (coupon?.freeDelivery ? 0 : fees.baseDeliveryFee)) || 0;
  const speedFee = Number(pricing?.deliverySpeedFee || 0);
  const platformFee = Number(pricing?.platformFee ?? fees.platformFee) || 0;
  const packagingFee = Number(pricing?.packagingFee || 0);
  const gst = Number(pricing?.tax ?? Math.round(subtotal * (fees.gstRate / 100))) || 0;
  const discount = Number(pricing?.discount ?? (coupon ? Math.min(Number(coupon.discount) || 0, subtotal * 0.5) : 0)) || 0;
  const beforeDiscount = subtotal + deliveryFee + speedFee + platformFee + gst + packagingFee;
  const total = Number(pricing?.total ?? beforeDiscount - discount) || 0;
  const otherPlatform = cart.reduce((sum, item) => {
    const base = Number(item.otherPrice || item.price || 0);
    return sum + (base + getLineUnitPrice(item) - Number(item.price || 0)) * item.quantity;
  }, 0);
  const trip = pricing?.deliveryFeeBreakdown;
  const totals = {
    subtotal,
    deliveryFee,
    deliverySaved: Number((pricing?.totalDeliveryFee ?? fees.baseDeliveryFee) || 0),
    deliveryFeeText:
      trip?.source === "distance" && Number.isFinite(Number(trip.distanceKm))
        ? `Distance ${Number(trip.distanceKm).toFixed(1)} km: ${RUPEE}${Number(trip.basePayout || 0).toFixed(0)} base + ${Number(trip.extraDistanceKm || 0).toFixed(1)} km x ${RUPEE}${Number(trip.commissionPerKm || 0).toFixed(0)}`
        : null,
    speedFee,
    platformFee,
    packagingFee,
    packagingMode: String(pricing?.packagingMode || ""),
    gst,
    discount,
    beforeDiscount,
    total,
    savings: Number(pricing?.savings ?? Math.max(0, beforeDiscount - total)) || 0,
    otherPlatform,
    otherPlatformSavings: Math.max(0, otherPlatform - subtotal),
  };

  return {
    pricing,
    // True while the shown total may still change; an order must not be placed then.
    updating: syncing || (Boolean(key) && pricedKey !== key),
    totals,
    coupon,
    couponCode,
    coupons,
    loadingCoupons,
    applyingCode,
    applyCoupon,
    removeCoupon,
    orderCount,
    speedOptions,
    loadingSpeeds,
    speedCode,
    setSpeedCode,
    speed: pricing?.deliverySpeed || speedOptions.find((o) => o.code === speedCode) || null,
    wallet,
    refreshWallet,
    request,
  };
}
