// Port of pages/user/orders/Orders.jsx.
import { router, useFocusEffect } from "expo-router";
import { ArrowLeft, Search } from "lucide-react-native";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, AppState, FlatList, Pressable, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getOrders, submitOrderRatings } from "../../api";
import OrderListCard from "../../components/orders/OrderListCard";
import OrdersRatingModal from "../../components/orders/OrdersRatingModal";
import ShareRestaurantModal, { systemShare } from "../../components/orders/ShareRestaurantModal";
import { extractOrderList, isQuickOrder, transformListOrder } from "../../components/orders/orderUtils";
import { inputFont, Screen, Text, toast } from "../../components/ui";
import { WEB_ORIGIN } from "../../config";
import { getCompanyNameAsync, useCompanyName } from "../../context/AppSettingsContext";
import { useCart } from "../../context/CartContext";
import { subscribeToUserEvents } from "../../lib/socket";
import { goTo } from "../../navigation/back";
import { withProtected } from "../../navigation/Protected";
import { KEYS, store } from "../../storage";
import { shadow, tw } from "../../theme/tokens";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";

const FETCH_LIMIT = 100;

async function fetchAllOrders() {
  const first = await getOrders({ limit: FETCH_LIMIT, page: 1 });
  const firstPage = extractOrderList(first);
  const totalPages = first?.data?.pagination?.pages || 1;
  if (totalPages <= 1) return firstPage;
  const rest = await Promise.all(
    Array.from({ length: totalPages - 1 }, (_, i) => getOrders({ limit: FETCH_LIMIT, page: i + 2 })),
  );
  return [...firstPage, ...rest.flatMap(extractOrderList)];
}

function calculateCountdown(order) {
  if (!order || order.status === "delivered" || String(order.status).toLowerCase().includes("cancel")) return null;
  const elapsedMinutes = Math.floor((Date.now() - new Date(order.createdAt).getTime()) / 60000);
  const maxETA = Number(order.preparationTime) || order.eta?.max || order.estimatedDeliveryTime || 30;
  const remaining = Math.max(0, maxETA - elapsedMinutes);
  return remaining > 0 ? remaining : null;
}

function isDeliveredForRating(order) {
  const original = String(order.originalStatus || order.status || "");
  const transformed = String(order.status || "");
  return [original, transformed].some((s) => s.toLowerCase() === "delivered" || s.toLowerCase() === "completed");
}

function OrdersScreen() {
  const insets = useSafeAreaInsets();
  const companyName = useCompanyName();
  const { replaceCart } = useCart();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [ratingOrder, setRatingOrder] = useState(null);
  const [activeMenuOrderId, setActiveMenuOrderId] = useState(null);
  const [sharePayload, setSharePayload] = useState(null);
  const [restaurantRating, setRestaurantRating] = useState(null);
  const [deliveryRating, setDeliveryRating] = useState(null);
  const [restaurantText, setRestaurantText] = useState("");
  const [deliveryText, setDeliveryText] = useState("");
  const [submittingRating, setSubmittingRating] = useState(false);
  const [countdowns, setCountdowns] = useState({});
  const [shownRating, setShownRating] = useState(null); // Set once loaded from storage
  const loadedOnce = useRef(false);

  useEffect(() => {
    store.get(KEYS.shownRatings, []).then((saved) => setShownRating(new Set(Array.isArray(saved) ? saved : [])));
  }, []);

  const markRatingShown = useCallback((orderId) => {
    setShownRating((prev) => {
      const next = new Set([...(prev || []), orderId]);
      store.set(KEYS.shownRatings, Array.from(next));
      return next;
    });
  }, []);

  const fetchOrders = useCallback(async () => {
    try {
      if (!loadedOnce.current) setLoading(true);
      const data = await fetchAllOrders();
      const transformed = data.filter((order) => !isQuickOrder(order)).map(transformListOrder);
      transformed.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      setOrders(transformed);
    } catch (error) {
      toast.error(error?.status === 401 ? "Please login to view your orders" : error?.data?.message || "Failed to load orders");
      setOrders([]);
    } finally {
      loadedOnce.current = true;
      setLoading(false);
    }
  }, []);

  // Like web: refresh on each visit, on a live order event and when the app comes back to the front.
  useFocusEffect(
    useCallback(() => {
      fetchOrders();
      const offEvents = subscribeToUserEvents({ order_status_update: fetchOrders });
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") fetchOrders();
      });
      return () => {
        offEvents();
        sub.remove();
      };
    }, [fetchOrders]),
  );

  // ETA countdowns, refreshed every 10 s.
  useEffect(() => {
    const update = () => {
      const next = {};
      orders.forEach((order) => {
        const remaining = calculateCountdown(order);
        if (remaining !== null) next[order.id] = remaining;
      });
      setCountdowns(next);
    };
    update();
    const interval = setInterval(update, 10000);
    return () => clearInterval(interval);
  }, [orders]);

  // Auto-open the rating modal once for a delivered, unrated order (same checks as the web).
  useEffect(() => {
    if (!shownRating || orders.length === 0 || ratingOrder) return undefined;
    const toRate = orders.find((order) => {
      const hasRestaurantRating = Number.isFinite(Number(order.restaurantRating));
      const hasDeliveryPartner = !!(order.deliveryPartnerId || order.deliveryPartnerName);
      const hasDeliveryRating = Number.isFinite(Number(order.deliveryPartnerRating));
      const hasRating = hasRestaurantRating && (!hasDeliveryPartner || hasDeliveryRating);
      const id = order.id || order._id || order.mongoId;
      const hasDeliveredAt = order.deliveredAt !== null && order.deliveredAt !== undefined;
      return (isDeliveredForRating(order) || hasDeliveredAt) && !hasRating && !shownRating.has(id);
    });
    if (!toRate) return undefined;
    markRatingShown(toRate.id || toRate._id || toRate.mongoId);
    const t = setTimeout(() => {
      setRatingOrder(toRate);
      setRestaurantRating(null);
      setDeliveryRating(null);
      setRestaurantText("");
      setDeliveryText("");
    }, 800);
    return () => clearTimeout(t);
  }, [orders, shownRating, ratingOrder, markRatingShown]);

  const filteredOrders = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return orders;
    return orders.filter(
      (order) => order.restaurant.toLowerCase().includes(query) || order.items.some((item) => item.name.toLowerCase().includes(query)),
    );
  }, [orders, searchQuery]);

  const handleReorder = useCallback(
    async (order) => {
      const target = order.restaurantSlug || order.restaurantId;
      if (!target || !order.items?.length) {
        toast.info("Order items or restaurant information not available");
        return;
      }
      const items = order.items
        .map((item, index) => {
          const itemId = item.id || item.itemId || item._id;
          if (!itemId) return null;
          return {
            id: itemId,
            name: item.name || item.foodName || "Item",
            price: Number(item.price) || 0,
            image: item.image || "",
            restaurant: order.restaurant || "Restaurant",
            restaurantId: order.restaurantId,
            description: item.description || "",
            isVeg: item.isVeg !== false,
            quantity: Math.max(1, Number(item.quantity) || 1),
            reorderIndex: index,
          };
        })
        .filter(Boolean);
      if (!items.length) {
        toast.error("No reorderable items found in this order");
        return;
      }
      const result = await replaceCart(items);
      if (!result?.ok) {
        toast.error(result?.error || "Could not add these items to the cart");
        return;
      }
      toast.success("Items added to cart");
      router.push(`/food/restaurants/${target}`);
    },
    [replaceCart],
  );

  const toggleMenu = useCallback((id) => setActiveMenuOrderId((cur) => (cur === id ? null : id)), []);

  const handleShareRestaurant = useCallback(async (order) => {
    try {
      const companyName = await getCompanyNameAsync();
      const location = order.restaurantLocation || `${order.address?.city || ""}, ${order.address?.state || ""}`.trim();
      const path = order.restaurantSlug || order.restaurantId;
      const url = path ? `${WEB_ORIGIN}/food/user/restaurants/${path}` : `${WEB_ORIGIN}/food/user/orders/${order.id}`;
      const text = `Check out ${order.restaurant} on ${companyName}.
Location: ${location || "Location not available"}
Order again from this restaurant in the ${companyName} app.`;
      const payload = { title: order.restaurant, text, url };
      if (await systemShare(payload)) {
        toast.success("Restaurant shared successfully");
        return;
      }
      setSharePayload(payload);
    } catch {
      toast.error("Failed to share restaurant");
    } finally {
      setActiveMenuOrderId(null);
    }
  }, []);

  const openOrder = useCallback((order) => router.push(`/food/orders/${order.id}`), []);
  const payOrder = useCallback((order) => router.push(`/food/orders/${order.id}?awaitPayment=1`), []);
  const openMenu = useCallback((order) => router.push(`/food/restaurants/${order.restaurantId}`), []);
  const handleViewDetails = useCallback((order) => {
    setActiveMenuOrderId(null);
    router.push(`/food/orders/${order.id}/details`);
  }, []);

  const handleOpenRating = useCallback((order) => {
    setRatingOrder(order);
    setRestaurantRating(order.restaurantRating || null);
    setDeliveryRating(order.deliveryPartnerRating || null);
    setRestaurantText(order.ratings?.restaurant?.comment || "");
    setDeliveryText(order.ratings?.deliveryPartner?.comment || "");
  }, []);

  const handleCloseRating = () => {
    setRatingOrder(null);
    setRestaurantRating(null);
    setDeliveryRating(null);
    setRestaurantText("");
    setDeliveryText("");
  };

  const handleSubmitRating = async () => {
    const order = ratingOrder;
    const hasDeliveryPartner = !!(order?.deliveryPartnerId || order?.deliveryPartnerName);
    if (!order || restaurantRating === null || (hasDeliveryPartner && deliveryRating === null)) {
      toast.error("Please select all required ratings first");
      return;
    }
    try {
      setSubmittingRating(true);
      const res = await submitOrderRatings(order.id, {
        restaurantRating,
        deliveryPartnerRating: hasDeliveryPartner ? deliveryRating : undefined,
        restaurantComment: restaurantText || undefined,
        deliveryPartnerComment: hasDeliveryPartner ? deliveryText || undefined : undefined,
      });
      const updated = res?.data?.order || res?.order || null;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? {
                ...o,
                restaurantRating: updated?.ratings?.restaurant?.rating ?? restaurantRating,
                deliveryPartnerRating: updated?.ratings?.deliveryPartner?.rating ?? (hasDeliveryPartner ? deliveryRating : null),
                ratings: updated?.ratings || {
                  restaurant: { rating: restaurantRating, comment: restaurantText || "" },
                  deliveryPartner: hasDeliveryPartner ? { rating: deliveryRating, comment: deliveryText || "" } : undefined,
                },
                rating: updated?.ratings?.restaurant?.rating ?? restaurantRating,
              }
            : o,
        ),
      );
      toast.success("Thanks for rating your order!");
      markRatingShown(order.id || order._id || order.mongoId);
      handleCloseRating();
    } catch (error) {
      toast.error(error?.data?.message || "Failed to submit ratings. Please try again.");
    } finally {
      setSubmittingRating(false);
    }
  };

  const renderItem = useCallback(
    ({ item }) => (
      <OrderListCard
        order={item}
        countdown={countdowns[item.id]}
        menuOpen={activeMenuOrderId === item.id}
        onToggleMenu={toggleMenu}
        onShare={handleShareRestaurant}
        onViewDetails={handleViewDetails}
        onOpenRating={handleOpenRating}
        onReorder={handleReorder}
        onOpen={openOrder}
        onPay={payOrder}
        onViewMenu={openMenu}
      />
    ),
    [activeMenuOrderId, countdowns, toggleMenu, handleShareRestaurant, handleViewDetails, handleOpenRating, handleReorder, openOrder, payOrder, openMenu],
  );

  const header = (
    <View style={styles.header}>
      <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => goTo("/food")} hitSlop={10}>
        <ArrowLeft size={24} color={tw.gray700} />
      </Pressable>
      <Text heading style={styles.title}>Your Orders</Text>
    </View>
  );

  if (loading) {
    return (
      <Screen background={tw.gray50}>
        {header}
        <View style={styles.center}><ActivityIndicator size={32} color="#FF6A00" /></View>
      </Screen>
    );
  }

  if (orders.length === 0) {
    return (
      <Screen background={tw.gray50}>
        {header}
        <View style={{ paddingHorizontal: 16, paddingVertical: 32, alignItems: "center" }}>
          <Text style={styles.emptyText}>You haven&apos;t placed any orders yet</Text>
          <Pressable accessibilityRole="button" onPress={() => goTo("/food")} hitSlop={10} style={{ marginTop: 16 }}>
            <Text style={[styles.emptyText, { color: "#FF6A00", fontWeight: "500" }]}>Start Ordering</Text>
          </Pressable>
        </View>
      </Screen>
    );
  }

  return (
    <Screen background={tw.gray50}>
      {header}
      <FlatList
        refreshControl={<ScreenRefreshControl />}
        data={filteredOrders}
        keyExtractor={(order) => order.id}
        renderItem={renderItem}
        initialNumToRender={4}
        windowSize={7}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
        ItemSeparatorComponent={Separator}
        CellRendererComponent={Cell}
        ListHeaderComponent={
          <View style={styles.searchWrap}>
            <View style={styles.search}>
              <Search size={20} color="#FF6A00" />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search by restaurant or dish"
                placeholderTextColor={tw.gray400}
                selectionColor="#FF6A00"
                style={styles.searchInput}
              />
            </View>
          </View>
        }
        ListEmptyComponent={
          <View style={styles.emptyCard}>
            <Text style={[styles.emptyText, { textAlign: "center" }]}>No orders found matching your search</Text>
          </View>
        }
        ListFooterComponent={<Text heading style={styles.brand}>{companyName}</Text>}
      />
      {ratingOrder ? (
        <OrdersRatingModal
          order={ratingOrder}
          restaurantRating={restaurantRating}
          deliveryRating={deliveryRating}
          restaurantText={restaurantText}
          deliveryText={deliveryText}
          onRestaurantRating={setRestaurantRating}
          onDeliveryRating={setDeliveryRating}
          onRestaurantText={setRestaurantText}
          onDeliveryText={setDeliveryText}
          submitting={submittingRating}
          onSubmit={handleSubmitRating}
          onClose={handleCloseRating}
        />
      ) : null}
      <ShareRestaurantModal visible={Boolean(sharePayload)} payload={sharePayload} onClose={() => setSharePayload(null)} />
    </Screen>
  );
}

export default withScreenRefresh(withProtected(OrdersScreen));

function Separator() {
  return <View style={{ height: 16 }} />;
}

function Cell({ style, ...props }) {
  return <View {...props} style={[style, { paddingHorizontal: 16 }]} />;
}

const styles = StyleSheet.create({
  header: { padding: 16, flexDirection: "row", alignItems: "center", backgroundColor: "#ffffff", zIndex: 10, ...shadow.sm },
  title: { marginLeft: 16, fontSize: 20, lineHeight: 28, fontWeight: "600", color: tw.gray800 },
  center: { alignItems: "center", paddingVertical: 80 },
  searchWrap: { padding: 16, marginTop: 4, marginBottom: 8, backgroundColor: "#ffffff" },
  search: {
    flexDirection: "row", alignItems: "center", paddingHorizontal: 12, height: 42, borderWidth: 1,
    borderColor: tw.gray200, borderRadius: 10, backgroundColor: "#ffffff", ...shadow.sm,
  },
  searchInput: { flex: 1, marginLeft: 12, fontSize: 16, color: tw.gray600, paddingVertical: 0, ...inputFont },
  emptyText: { fontSize: 16, lineHeight: 24, color: tw.gray600 },
  emptyCard: { marginHorizontal: 16, padding: 32, borderRadius: 14, borderWidth: 1, borderColor: tw.gray100, backgroundColor: "#ffffff", ...shadow.sm },
  brand: { marginTop: 40, marginBottom: 16, textAlign: "center", fontSize: 36, lineHeight: 40, fontWeight: "700", fontStyle: "italic", letterSpacing: -1.8, color: tw.gray200 },
});
