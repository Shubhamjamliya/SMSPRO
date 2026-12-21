// Port of Frontend/src/modules/Food/pages/user/restaurants/RestaurantDetails.jsx.
import * as Clipboard from "expo-clipboard";
import { Image } from "expo-image";
import { router, useLocalSearchParams } from "expo-router";
import { AlertCircle, ArrowLeft, ChevronDown, Clock, MapPin, MoreVertical, Search, SlidersHorizontal, Star, Utensils, X } from "lucide-react-native";
import { Component, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Linking, Pressable, ScrollView, SectionList, Share, StyleSheet, TextInput, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getAddonsByRestaurantId } from "../../api";
import { roadDistance } from "../../api/places";
import DishCard from "../../components/restaurant/DishCard";
import ItemDetailSheet from "../../components/restaurant/ItemDetailSheet";
import { MenuFab } from "../../components/restaurant/MenuFab";
import OffersBanner from "../../components/restaurant/OffersBanner";
import ReplaceCartDialog from "../../components/restaurant/ReplaceCartDialog";
import { CategoryThumb, FilterSheet, MenuCategoriesSheet, MenuOptionsSheet, OffersSheet, ShareModal } from "../../components/restaurant/RestaurantSheets";
import { RestaurantDetailSkeleton } from "../../components/restaurant/Skeletons";
import AddToCartAnimation from "../../components/shell/AddToCartAnimation";
import { ScreenRefreshControl, withScreenRefresh } from "../../components/shell/ScreenRefresh";
import { Button, Screen, Text, inputFont, toast } from "../../components/ui";
import { useAppSettings } from "../../context/AppSettingsContext";
import { useAuth } from "../../context/AuthContext";
import { useCart } from "../../context/CartContext";
import { useAppLocation } from "../../context/LocationContext";
import { useProfile } from "../../context/ProfileContext";
import useLatest from "../../hooks/useLatest";
import { getQuantityLimits } from "../../lib/orderQuantity";
import { useAppBack } from "../../navigation/back";
import { KEYS, store } from "../../storage";
import { tw } from "../../theme/tokens";
import {
  buildCartLineId,
  calculateDistanceKm,
  formatDistanceKm,
  getDefaultFoodVariant,
  getFinalPrice,
  getFoodVariantLabel,
  getRestaurantAvailabilityStatus,
  getSectionCategoryImage,
  getSectionDisplayName,
  hasFoodVariants,
  isRecommendedItem,
  isRecommendedSection,
  normalizeMenuCategoryId,
  toRenderableArray,
  WEB_ORIGIN,
} from "./lib";
import useRestaurantDetails from "./useRestaurantDetails";

const ORANGE = "#FF6A00";
const fssaiLogo = require("../../../assets/images/fssai.png");
const PAGE_SIZE = 20;
const DEFAULT_FILTERS = { sortBy: null, vegNonVeg: null, highlyReordered: false, spicy: false };
const NO_QUANTITIES = {};

const idOf = (item) => String(item?.id || item?._id || "");
const lower = (value) => String(value || "").trim().toLowerCase();

const sourceFromEvent = (e) => {
  const ne = e?.nativeEvent;
  if (!ne || !Number.isFinite(ne.pageX) || !Number.isFinite(ne.pageY)) return null;
  return { viewportX: ne.pageX, viewportY: ne.pageY };
};

// Menu filters are remembered per restaurant.
function useSavedFilters(slug) {
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [readySlug, setReadySlug] = useState(null);
  useEffect(() => {
    let active = true;
    store.get(KEYS.restaurantFilters, {}).then((all) => {
      if (!active) return;
      setFilters({ ...DEFAULT_FILTERS, ...all?.[slug] });
      setReadySlug(slug);
    });
    return () => {
      active = false;
    };
  }, [slug]);
  useEffect(() => {
    if (readySlug !== slug) return;
    store.get(KEYS.restaurantFilters, {}).then((all) => store.set(KEYS.restaurantFilters, { ...all, [slug]: filters }));
  }, [filters, readySlug, slug]);
  return [filters, setFilters];
}

function useRestaurantAddons(restaurantId) {
  const [state, setState] = useState({ id: null, addons: [] });
  useEffect(() => {
    if (!restaurantId) return undefined;
    let active = true;
    getAddonsByRestaurantId(restaurantId)
      .then((res) => (Array.isArray(res?.data?.addons) ? res.data.addons : []))
      .catch(() => [])
      .then((addons) => active && setState({ id: restaurantId, addons }));
    return () => {
      active = false;
    };
  }, [restaurantId]);
  return { addons: state.id === restaurantId ? state.addons : [], loading: state.id !== restaurantId };
}

// Straight-line estimate at once, then the backend's road distance.
function useDistance(restaurant, userLocation) {
  const [road, setRoad] = useState({ key: "", km: null });
  const loc = restaurant?.locationObject;
  const lat = Number(loc?.latitude ?? loc?.coordinates?.[1]) || 0;
  const lng = Number(loc?.longitude ?? loc?.coordinates?.[0]) || 0;
  const uLat = Number(userLocation?.latitude) || 0;
  const uLng = Number(userLocation?.longitude) || 0;
  const known = Boolean(lat && lng && uLat && uLng);
  const key = known ? [uLat, uLng, lat, lng].join() : "";
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    const [fromLat, fromLng, toLat, toLng] = key.split(",").map(Number);
    roadDistance({ lat: fromLat, lng: fromLng }, { lat: toLat, lng: toLng })
      .then((d) => {
        const km = Number(d?.distanceKm);
        if (active && Number.isFinite(km) && d.source !== "haversine") setRoad({ key, km });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [key]);
  if (!restaurant) return "";
  if (!known) return restaurant.distanceText || restaurant.fallbackDistance;
  return formatDistanceKm(road.key === key ? road.km : calculateDistanceKm(uLat, uLng, lat, lng));
}

function RestaurantDetailsContent() {
  const params = useLocalSearchParams();
  const slug = String(params.slug || "");
  const showOnlyUnder250 = params.under250 === "true";
  const targetDishId = String(
    params.highlightItemId || params.dish || params.dishId || params.foodId || params.itemId || "",
  ).trim();

  const insets = useSafeAreaInsets();
  const goBack = useAppBack();
  const { isAuthenticated } = useAuth();
  const { companyName } = useAppSettings();
  const { addToCart, updateQuantity, clearCart, getCartItem, cart, itemCount, restaurantId: cartRestaurantId, restaurantName: cartRestaurantName } = useCart();
  const { vegMode, addDishFavorite, removeDishFavorite, isDishFavorite, addFavorite, removeFavorite, isFavorite } =
    useProfile();
  const { location: userLocation, zoneId, isOutOfService } = useAppLocation();

  const { restaurant: loadedRestaurant, loadingRestaurant, restaurantError, loadingMenuItems, menuUnavailable, menuVersion } =
    useRestaurantDetails({ slug, zoneId, userLocation, targetDishId });

  const [showSearch, setShowSearch] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [filters, setFilters] = useSavedFilters(slug);
  const [selectedMenuCategory, setSelectedMenuCategory] = useState("all");
  const [expandedSections, setExpandedSections] = useState(() => new Set([0]));
  const [visibleItemCount, setVisibleItemCount] = useState(PAGE_SIZE);
  const [showFilterSheet, setShowFilterSheet] = useState(false);
  const [showMenuSheet, setShowMenuSheet] = useState(false);
  const [showOffersSheet, setShowOffersSheet] = useState(false);
  const [showMenuOptionsSheet, setShowMenuOptionsSheet] = useState(false);
  const [showItemDetail, setShowItemDetail] = useState(false);
  const [selectedItem, setSelectedItem] = useState(null);
  const [showShareModal, setShowShareModal] = useState(false);
  const [sharePayload, setSharePayload] = useState(null);
  const [highlightedDishId, setHighlightedDishId] = useState(null);
  const [replacePrompt, setReplacePrompt] = useState(null);
  const [replacing, setReplacing] = useState(false);
  // Dishes with a cart change on its way: {itemId: {lineId, quantity}}.
  const [updating, setUpdating] = useState({});
  const updatingRef = useRef(new Set());
  const [availabilityTick, setAvailabilityTick] = useState(() => Date.now());
  const listRef = useRef(null);
  const timers = useRef(new Set());

  const later = useCallback((fn, ms) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  // Availability is re-checked every 60 s.
  useEffect(() => {
    const id = setInterval(() => setAvailabilityTick(Date.now()), 60000);
    return () => clearInterval(id);
  }, []);

  const [prevSlug, setPrevSlug] = useState(slug);
  if (prevSlug !== slug) {
    setPrevSlug(slug);
    setSelectedMenuCategory("all");
  }

  const restaurant = loadedRestaurant;
  const distance = useDistance(restaurant, userLocation);
  const restaurantKeyId = restaurant?.restaurantId || restaurant?._id || restaurant?.id;
  const { addons, loading: loadingAddons } = useRestaurantAddons(restaurantKeyId ? String(restaurantKeyId) : "");

  // ---- cart of this restaurant ----
  const restaurantIds = useMemo(
    () => new Set([restaurant?.id, restaurant?.restaurantId, restaurant?.mongoId, restaurant?.slug, slug].filter(Boolean).map(String)),
    [restaurant?.id, restaurant?.restaurantId, restaurant?.mongoId, restaurant?.slug, slug],
  );
  const restaurantName = restaurant?.name;
  const isCartHere = Boolean(cartRestaurantId) && restaurantIds.has(String(cartRestaurantId));
  const isFromHere = useCallback(
    (line) => restaurantIds.has(String(line.restaurantId || "")) || (Boolean(restaurantName) && lower(line.restaurant) === lower(restaurantName)),
    [restaurantIds, restaurantName],
  );
  // {lineId: quantity}; lines of one dish that differ only in add-ons are summed.
  const lineQuantities = useMemo(() => {
    const map = {};
    cart.forEach((line) => {
      if (!isCartHere && !isFromHere(line)) return;
      const key = buildCartLineId(line.itemId, line.variantId);
      map[key] = (map[key] || 0) + (Number(line.quantity) || 0);
    });
    Object.values(updating).forEach(({ lineId, quantity }) => {
      map[lineId] = quantity;
    });
    return map;
  }, [cart, isCartHere, isFromHere, updating]);
  // {itemId: quantity over all its variants}, as shown on the dish cards.
  const dishQuantities = useMemo(() => {
    const map = {};
    Object.entries(lineQuantities).forEach(([key, quantity]) => {
      const itemId = key.split("::")[0];
      map[itemId] = (map[itemId] || 0) + quantity;
    });
    return Object.keys(map).length > 0 ? map : NO_QUANTITIES;
  }, [lineQuantities]);

  // All sections expanded once a menu arrives.
  useEffect(() => {
    if (!menuVersion || !loadedRestaurant?.menuSections) return;
    const next = new Set();
    loadedRestaurant.menuSections.forEach((section, i) => {
      next.add(i);
      (section.subsections || []).forEach((_, j) => next.add(`${i}-${j}`));
    });
    setExpandedSections(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuVersion]);

  const menuSections = restaurant?.menuSections;

  const menuCategories = useMemo(() => {
    if (!Array.isArray(menuSections)) return [];
    return menuSections
      .map((section, index) => {
        if (isRecommendedSection(section)) return null;
        const title = getSectionDisplayName(section);
        const count =
          (Array.isArray(section?.items) ? section.items.length : 0) +
          (Array.isArray(section?.subsections)
            ? section.subsections.reduce((sum, sub) => sum + (Array.isArray(sub?.items) ? sub.items.length : 0), 0)
            : 0);
        if (count <= 0) return null;
        return {
          id: normalizeMenuCategoryId(section?.categoryId || title || index) || `section-${index}`,
          name: title,
          image: getSectionCategoryImage(section),
          count,
          sectionIndex: index,
        };
      })
      .filter(Boolean);
  }, [menuSections]);

  if (selectedMenuCategory !== "all" && !menuCategories.some((c) => c.id === selectedMenuCategory)) {
    setSelectedMenuCategory("all");
  }

  const activeFilterCount = [filters.sortBy, filters.vegNonVeg, filters.highlyReordered, filters.spicy].filter(Boolean).length;
  const hasActiveMenuFilters = Boolean(
    showOnlyUnder250 || searchQuery.trim() || vegMode || filters.sortBy || filters.vegNonVeg || filters.highlyReordered || filters.spicy,
  );

  const filteredSections = useMemo(() => {
    if (!menuSections) return [];
    const finalPrice = getFinalPrice;
    const filterItems = (items) =>
      items.filter((item) => {
        if (showOnlyUnder250 && finalPrice(item) > 250) return false;
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          if (!(item.name?.toLowerCase() || "").includes(q)) return false;
        }
        if (vegMode && item.foodType !== "Veg") return false;
        if (filters.vegNonVeg === "veg" && item.foodType !== "Veg") return false;
        if (filters.vegNonVeg === "non-veg" && item.foodType !== "Non-Veg") return false;
        if (filters.highlyReordered && !isRecommendedItem(item)) return false;
        if (filters.spicy && item.isSpicy !== true) return false;
        return true;
      });
    const sortItems = (items) => {
      if (filters.sortBy === "low-to-high") return [...items].sort((a, b) => finalPrice(a) - finalPrice(b));
      if (filters.sortBy === "high-to-low") return [...items].sort((a, b) => finalPrice(b) - finalPrice(a));
      return items;
    };
    const visible = menuSections
      .map((section, index) => ({
        section: {
          ...section,
          items: sortItems(filterItems(toRenderableArray(section?.items).filter((i) => i?.isAvailable !== false))),
          subsections: toRenderableArray(section?.subsections)
            .map((sub) => ({
              ...sub,
              items: sortItems(filterItems(toRenderableArray(sub?.items).filter((i) => i?.isAvailable !== false))),
            }))
            .filter((sub) => sub.items.length > 0),
        },
        originalIndex: index,
      }))
      .filter(({ section }) => {
        if (selectedMenuCategory !== "all") {
          if (isRecommendedSection(section)) return false;
          if (normalizeMenuCategoryId(section?.categoryId || getSectionDisplayName(section)) !== selectedMenuCategory) return false;
        }
        return section.items.length > 0 || section.subsections.length > 0;
      });
    if (!filters.sortBy) return visible;
    const sortValue = (section) => {
      const prices = [...section.items, ...section.subsections.flatMap((s) => s.items)].map(finalPrice).filter(Number.isFinite);
      if (prices.length === 0) return null;
      return filters.sortBy === "low-to-high" ? Math.min(...prices) : Math.max(...prices);
    };
    return [...visible].sort((l, r) => {
      const a = sortValue(l.section);
      const b = sortValue(r.section);
      if (a == null && b == null) return 0;
      if (a == null) return 1;
      if (b == null) return -1;
      return filters.sortBy === "low-to-high" ? a - b : b - a;
    });
  }, [menuSections, showOnlyUnder250, searchQuery, vegMode, filters, selectedMenuCategory]);

  const totalFilteredItems = useMemo(
    () => filteredSections.reduce((n, { section }) => n + section.items.length + section.subsections.reduce((s, sub) => s + sub.items.length, 0), 0),
    [filteredSections],
  );

  // Pagination restarts at 20 whenever the filtered sections change.
  const [prevFiltered, setPrevFiltered] = useState(filteredSections);
  if (prevFiltered !== filteredSections) {
    setPrevFiltered(filteredSections);
    setVisibleItemCount(PAGE_SIZE);
  }

  const paginatedSections = useMemo(() => {
    if (visibleItemCount >= totalFilteredItems) return filteredSections;
    let count = 0;
    return filteredSections
      .map(({ section, originalIndex }) => {
        const next = { ...section, items: [], subsections: [] };
        if (count >= visibleItemCount) return { section: next, originalIndex };
        if (section.subsections.length > 0) {
          for (const sub of section.subsections) {
            if (count >= visibleItemCount) break;
            const take = sub.items.slice(0, visibleItemCount - count);
            count += take.length;
            next.subsections.push({ ...sub, items: take });
          }
        } else {
          const take = section.items.slice(0, visibleItemCount - count);
          count += take.length;
          next.items = take;
        }
        return { section: next, originalIndex };
      })
      .filter((s) => s.section.items.length > 0 || s.section.subsections.some((sub) => sub.items.length > 0));
  }, [filteredSections, visibleItemCount, totalFilteredItems]);

  // Filters expand every visible section.
  useEffect(() => {
    if (!hasActiveMenuFilters) return;
    setExpandedSections((prev) => {
      const next = new Set(prev);
      filteredSections.forEach(({ section, originalIndex }) => {
        next.add(originalIndex);
        section.subsections.forEach((_, j) => next.add(`${originalIndex}-${j}`));
      });
      return next;
    });
  }, [filteredSections, hasActiveMenuFilters]);

  const toggleSection = useCallback((key) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }, []);

  // SectionList data: one list section per menu section; rows are dishes and subsection headers.
  const listSections = useMemo(
    () =>
      paginatedSections.map(({ section, originalIndex }) => {
        const isRec = isRecommendedSection(section);
        const data = [];
        if (expandedSections.has(originalIndex) || selectedMenuCategory !== "all") {
          if (isRec && !loadingMenuItems && section.items.length === 0) data.push({ type: "empty-rec", key: `er-${originalIndex}` });
          if (loadingMenuItems) data.push({ type: "loading", key: `ld-${originalIndex}` });
          section.items.forEach((item) => data.push({ type: "item", item, isRec, key: `i-${originalIndex}-${item.id}` }));
          section.subsections.forEach((sub, j) => {
            const subKey = `${originalIndex}-${j}`;
            const open = expandedSections.has(subKey);
            data.push({ type: "sub", sub, subKey, open, first: j === 0, key: `s-${subKey}` });
            if (open) sub.items.forEach((item) => data.push({ type: "item", item, isRec, key: `i-${subKey}-${item.id}` }));
          });
        }
        return { key: `sec-${originalIndex}`, originalIndex, section, isRec, data };
      }),
    [paginatedSections, expandedSections, loadingMenuItems, selectedMenuCategory],
  );

  const scrollToSection = useCallback(
    (originalIndex) => {
      const sectionIndex = listSections.findIndex((s) => s.originalIndex === originalIndex);
      if (sectionIndex < 0 || !listRef.current) return;
      // itemIndex 0 is the section header; the web section has scroll-mt-20.
      listRef.current.scrollToLocation({ sectionIndex, itemIndex: 0, viewOffset: 80, animated: true });
    },
    [listSections],
  );
  const pendingScroll = useRef(null);
  useEffect(() => {
    if (pendingScroll.current == null) return;
    const target = pendingScroll.current;
    pendingScroll.current = null;
    later(() => scrollToSection(target), 400);
  }, [listSections, scrollToSection, later]);

  const listSectionsRef = useLatest(listSections);

  // Deep link to a dish (?dish / dishId / highlightItemId ...): expand, scroll, highlight for 3.5 s.
  const handledTarget = useRef(null);
  useEffect(() => {
    if (!menuSections || !targetDishId || handledTarget.current === `${menuVersion}:${targetDishId}`) return;
    const keys = new Set();
    let found = false;
    menuSections.forEach((section, i) => {
      if (!found && toRenderableArray(section?.items).some((it) => String(it?.id || it?._id || "").trim() === targetDishId)) {
        found = true;
        keys.add(i);
      }
      toRenderableArray(section?.subsections).forEach((sub, j) => {
        if (!found && toRenderableArray(sub?.items).some((it) => String(it?.id || it?._id || "").trim() === targetDishId)) {
          found = true;
          keys.add(i);
          keys.add(`${i}-${j}`);
        }
      });
    });
    if (!found) return;
    handledTarget.current = `${menuVersion}:${targetDishId}`;
    setExpandedSections((prev) => {
      const next = new Set(prev);
      keys.forEach((k) => next.add(k));
      return next;
    });
    setHighlightedDishId(targetDishId);
    later(() => {
      const sections = listSectionsRef.current;
      // The web scrolls to the last rendered card for that dish (its own menu section).
      for (let s = sections.length - 1; s >= 0; s -= 1) {
        const itemIndex = sections[s].data.findIndex((row) => row.type === "item" && String(row.item.id) === targetDishId);
        if (itemIndex >= 0) {
          listRef.current?.scrollToLocation({ sectionIndex: s, itemIndex: itemIndex + 1, viewPosition: 0.5, animated: true });
          break;
        }
      }
    }, 250);
    later(() => setHighlightedDishId((cur) => (cur === targetDishId ? null : cur)), 3500);
  }, [menuSections, targetDishId, menuVersion, later, listSectionsRef]);

  const availability = restaurant ? getRestaurantAvailabilityStatus(restaurant, new Date(availabilityTick)) : { isOpen: false };
  const isRestaurantOffline = !availability.isOpen;
  const shouldShowGrayscale = isOutOfService || isRestaurantOffline;
  const rating = restaurant?.rating || 4.5;
  const reviews = (Number(restaurant?.reviews) || 0).toLocaleString("en-IN");

  // `amount` is the new quantity of the dish, or with `forceAdd` how many more to add.
  const changeQuantity = async (item, amount, event, preferredVariant, { skipPrompt = false, addons: extras = [], forceAdd = false } = {}) => {
    if (!isAuthenticated) {
      toast.error("Please login to add items to cart");
      router.push({ pathname: "/login", params: { from: `/food/restaurants/${slug}` } });
      return;
    }
    if (isOutOfService) {
      toast.error("You are outside the service zone. Please select a location within the service area.");
      return;
    }
    const variant = preferredVariant || getDefaultFoodVariant(item);
    const lineId = buildCartLineId(idOf(item), variant?.id);
    const current = lineQuantities[lineId] || 0;
    const limits = getQuantityLimits(item);
    let quantity = amount;
    if (quantity > 0) {
      if ((forceAdd ? current + quantity : quantity) > limits.max) {
        toast.error(`You can order at most ${limits.max} of ${item.name || "this item"}`);
        return;
      }
      // A first add starts at the minimum; stepping down from the minimum removes the dish.
      if (quantity < limits.min) quantity = current > 0 && !forceAdd ? 0 : limits.min;
    }
    if (!getRestaurantAvailabilityStatus(restaurant).isOpen) {
      toast.error("Restaurant is currently offline. Please try again later.");
      return;
    }
    if (!restaurantKeyId) {
      toast.error("Restaurant ID is missing. Please refresh the page.");
      return;
    }
    const askToReplace = (name) => setReplacePrompt({ item, quantity, variant, extras, name });
    const foreign = isCartHere ? null : cart.find((line) => !isFromHere(line));
    if (!skipPrompt && quantity > 0 && current === 0 && foreign) {
      askToReplace(cartRestaurantName || foreign.restaurant);
      return;
    }

    const lock = idOf(item);
    if (updatingRef.current.has(lock)) return;
    updatingRef.current.add(lock);
    setUpdating((prev) => ({ ...prev, [lock]: { lineId, quantity: forceAdd ? current + quantity : quantity } }));

    const source = sourceFromEvent(event);
    const line = getCartItem(lineId);
    try {
      let result;
      if (line && !forceAdd) {
        // The dish may be on several lines (add-ons); the change goes to the one found.
        const next = quantity <= 0 && line.quantity === current ? 0 : Math.max(0, line.quantity + quantity - current);
        result = await updateQuantity(line.id, next, source, { id: lineId, name: item.name, imageUrl: item.image });
      } else if (quantity > 0) {
        result = await addToCart(
          {
            id: lineId,
            lineItemId: lineId,
            itemId: idOf(item),
            name: item.name,
            price: variant?.price ?? item.price,
            otherPrice: variant?.otherPrice ?? item.otherPrice ?? 0,
            variantId: variant?.id || "",
            variantName: variant ? getFoodVariantLabel(variant) : "",
            variantPrice: variant?.price ?? item.price,
            image: item.image,
            restaurant: restaurant.name,
            restaurantId: restaurantKeyId,
            description: item.description,
            isVeg: item.isVeg !== false,
            preparationTime: item.preparationTime,
            minOrderQuantity: limits.min,
            maxOrderQuantity: limits.hasMax ? limits.max : 0,
            addons: extras,
            quantity,
          },
          source,
        );
      }
      if (result?.ok === false) {
        if (result.code === "RESTAURANT_MISMATCH" && !skipPrompt) askToReplace(cartRestaurantName || cart[0]?.restaurant);
        else toast.error(result.error || "Could not update cart");
      }
    } finally {
      updatingRef.current.delete(lock);
      setUpdating((prev) => {
        const next = { ...prev };
        delete next[lock];
        return next;
      });
    }
  };

  const confirmReplace = async () => {
    if (!replacePrompt || replacing) return;
    setReplacing(true);
    try {
      const cleared = await clearCart();
      if (!cleared.ok) {
        toast.error(cleared.error || "Failed to clear cart");
        return;
      }
      const { item, quantity, variant, extras } = replacePrompt;
      setReplacePrompt(null);
      await changeQuantity(item, quantity, null, variant, { skipPrompt: true, addons: extras, forceAdd: true });
    } finally {
      setReplacing(false);
    }
  };

  // ---- favorites ----
  const handleBookmarkClick = (item) => {
    if (!restaurantKeyId) {
      toast.error("Restaurant information is missing");
      return;
    }
    const dishId = item.id || item._id;
    if (!dishId) {
      toast.error("Dish information is missing");
      return;
    }
    if (isDishFavorite(dishId, restaurantKeyId)) {
      removeDishFavorite(dishId, restaurantKeyId);
      toast.success("Dish removed from favorites");
    } else {
      addDishFavorite({
        id: dishId,
        name: item.name,
        description: item.description,
        price: item.price,
        originalPrice: item.originalPrice,
        image: item.image,
        restaurantId: restaurantKeyId,
        restaurantName: restaurant?.name || "",
        restaurantSlug: restaurant?.slug || slug || "",
        foodType: item.foodType,
        isSpicy: item.isSpicy,
        customisable: item.customisable,
      });
      toast.success("Dish added to favorites");
    }
  };

  const handleAddToCollection = () => {
    const restaurantSlug = restaurant?.slug || slug || "";
    if (!restaurantSlug) {
      toast.error("Restaurant information is missing");
      return;
    }
    if (isFavorite(restaurantSlug)) {
      removeFavorite(restaurantSlug);
      toast.success("Restaurant removed from collection");
    } else {
      addFavorite({
        slug: restaurantSlug,
        name: restaurant.name || "",
        cuisine: restaurant.cuisine || "",
        rating: restaurant.rating || 0,
        deliveryTime: restaurant.deliveryTime || "",
        distance,
        priceRange: restaurant.priceRange || "",
        image: restaurant.image || "",
      });
      toast.success("Restaurant added to collection");
    }
    setShowMenuOptionsSheet(false);
  };

  // ---- share (phones always get the share modal on web) ----
  const openShareModal = (payload, afterSheet = false) => {
    setSharePayload(payload);
    if (afterSheet) later(() => setShowShareModal(true), 250);
    else setShowShareModal(true);
  };
  const dishSharePayload = (item) => {
    const restaurantSlug = restaurant?.slug || slug || "";
    const url = `${WEB_ORIGIN}/user/restaurants/${restaurantSlug}?dish=${item.id || item._id}`;
    return {
      title: `${item.name} - ${restaurant?.name || ""}`,
      text: `Check out ${item.name} from ${restaurant?.name || "this restaurant"}! ${url}`,
      url,
    };
  };
  const handleShareRestaurant = () => {
    const restaurantSlug = restaurant?.slug || slug || "";
    const url = `${WEB_ORIGIN}/user/restaurants/${restaurantSlug}`;
    setShowMenuOptionsSheet(false);
    openShareModal(
      { title: restaurant?.name || "this restaurant", text: `Check out ${restaurant?.name || "this restaurant"} on ${companyName}! ${url}`, url },
      true,
    );
  };
  const handleSystemShareFromModal = async () => {
    if (!sharePayload) return;
    try {
      await Share.share({ title: sharePayload.title, message: sharePayload.text });
      setShowShareModal(false);
      toast.success("Shared successfully");
    } catch {
      // stays open, as when navigator.share fails on web
    }
  };
  const openShareTarget = (target) => {
    if (!sharePayload?.url) return;
    const text = sharePayload.text || "";
    const url = sharePayload.url;
    let link = "";
    if (target === "whatsapp") link = `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;
    else if (target === "telegram") link = `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
    else if (target === "email")
      link = `mailto:?subject=${encodeURIComponent(sharePayload.title || "Check this out")}&body=${encodeURIComponent(`${text}\n\n${url}`)}`;
    if (link) {
      Linking.openURL(link).catch(() => {});
      setShowShareModal(false);
    }
  };
  const copyShareLink = async () => {
    if (!sharePayload?.url) return;
    try {
      await Clipboard.setStringAsync(sharePayload.url);
      toast.success("Link copied to clipboard!");
    } catch {
      toast.error("Failed to copy link");
    }
    setShowShareModal(false);
  };

  // Stable callbacks, so a cart change re-renders only the dish cards it touches.
  const actionsRef = useLatest({
    onStep: (item, delta, e) => {
      if (hasFoodVariants(item)) onOpen(item);
      else changeQuantity(item, Math.max(0, (dishQuantities[idOf(item)] || 0) + delta), e);
    },
    onBookmark: handleBookmarkClick,
    onShare: (item) => openShareModal(dishSharePayload(item)),
  });
  const onOpen = useCallback((item) => {
    setSelectedItem(item);
    setShowItemDetail(true);
  }, []);
  const onStep = useCallback((...args) => actionsRef.current.onStep(...args), [actionsRef]);
  const onBookmark = useCallback((item) => actionsRef.current.onBookmark(item), [actionsRef]);
  const onShare = useCallback((item) => actionsRef.current.onShare(item), [actionsRef]);

  const onMenuCategory = (category) => {
    setShowMenuSheet(false);
    setExpandedSections((prev) => new Set(prev).add(category.sectionIndex));
    if (visibleItemCount >= totalFilteredItems) later(() => scrollToSection(category.sectionIndex), 400);
    else {
      pendingScroll.current = category.sectionIndex;
      setVisibleItemCount(totalFilteredItems);
    }
  };

  if (loadingRestaurant && !restaurant) {
    return (
      <Screen background="#ffffff">
        <RestaurantDetailSkeleton />
      </Screen>
    );
  }

  if (!restaurant) {
    const offline = restaurantError?.includes("Backend server is not connected");
    const title = offline ? "Connection Error" : restaurantError === "Restaurant not found" ? restaurantError : "Error";
    return (
      <Screen background={tw.gray50}>
        <View style={styles.centerFill}>
          <AlertCircle size={48} color={tw.red500} />
          <View style={{ alignItems: "center" }}>
            {restaurantError ? <Text style={{ fontSize: 18, fontWeight: "600", marginBottom: 4, color: tw.gray900 }}>{title}</Text> : null}
            <Text style={{ fontSize: 14, color: tw.gray600, marginBottom: 16, textAlign: "center", maxWidth: 448 }}>
              {offline ? "Please check your internet connection and try again." : restaurantError || "Restaurant not found"}
            </Text>
            <Button variant="outline" title="Go Back" onPress={goBack} />
          </View>
        </View>
      </Screen>
    );
  }

  const fssai = restaurant.onboarding?.step3?.fssai?.registrationNumber;
  const hasMenu = Array.isArray(menuSections) && menuSections.length > 0;

  const vegPill = (value, label, dot, activeStyle, activeText) => {
    const active = filters.vegNonVeg === value;
    return (
      <Pressable
        onPress={() => setFilters((p) => ({ ...p, vegNonVeg: active ? null : value }))}
        style={[styles.filterBtn, styles.pill, active && activeStyle]}
      >
        <View style={[styles.dot, { backgroundColor: dot }]} />
        <Text style={[styles.filterText, active && activeText]}>{label}</Text>
        {active ? <X size={12} color={tw.gray600} /> : null}
      </Pressable>
    );
  };

  const header = (
    <View>
      <View style={styles.topBar}>
        <Pressable accessibilityLabel="Back" onPress={goBack} style={styles.roundBtn}>
          <ArrowLeft size={20} color={tw.gray900} />
        </Pressable>
        <View style={styles.topRight}>
          {!showSearch ? (
            <Pressable onPress={() => setShowSearch(true)} style={[styles.roundBtn, styles.searchPill]}>
              <Search size={16} color={tw.gray900} />
              <Text style={{ fontSize: 14, fontWeight: "600", color: tw.gray900 }}>Search</Text>
            </Pressable>
          ) : (
            <View style={{ flex: 1, justifyContent: "center" }}>
              <Search size={16} color={tw.gray400} style={styles.searchIcon} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Search for dishes..."
                placeholderTextColor={tw.gray400}
                autoFocus
                returnKeyType="search"
                selectionColor={ORANGE}
                style={[styles.searchInput, inputFont]}
              />
              {searchQuery ? (
                <Pressable
                  accessibilityLabel="Clear search"
                  hitSlop={12}
                  onPress={() => {
                    setSearchQuery("");
                    setShowSearch(false);
                  }}
                  style={styles.searchClear}
                >
                  <X size={16} color={tw.gray400} />
                </Pressable>
              ) : null}
            </View>
          )}
          <Pressable accessibilityLabel="More options" onPress={() => setShowMenuOptionsSheet(true)} style={styles.roundBtn}>
            <MoreVertical size={20} color={tw.gray900} />
          </Pressable>
        </View>
      </View>

      <View style={styles.main}>
        <View style={styles.card}>
          <View style={styles.cardTop}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text heading style={styles.name}>{restaurant.name || "Unknown Restaurant"}</Text>
              <View style={styles.row8}>
                <Utensils size={16} color={tw.gray600} />
                <Text style={[styles.meta, { flexShrink: 1, color: tw.gray600 }]}>{restaurant.topCategory || restaurant.cuisine || "Multi-cuisine"}</Text>
              </View>
            </View>
            <View style={{ alignItems: "flex-end", gap: 4 }}>
              <View style={styles.rating}>
                <Star size={14} color="#ffffff" fill="#ffffff" />
                <Text style={{ fontSize: 14, fontWeight: "700", color: "#ffffff" }}>{rating}</Text>
              </View>
              <Text style={{ fontSize: 11, fontWeight: "500", color: tw.gray400 }}>{`${reviews}+ ratings`}</Text>
            </View>
          </View>
          <View style={[styles.row8, { alignItems: "flex-start" }]}>
            <MapPin size={16} color={tw.gray400} style={{ marginTop: 2 }} />
            <Text style={[styles.meta, { flex: 1 }]}>{`${distance || "1.2 km"} | ${restaurant.location || "Location"}`}</Text>
          </View>
          <View style={styles.cardBottom}>
            <View style={[styles.row8, { flexShrink: 1 }]}>
              <Clock size={16} color={tw.gray400} />
              <Text style={styles.meta}>{restaurant.deliveryTime || "25-30 mins"}</Text>
            </View>
            <View style={[styles.status, isRestaurantOffline && styles.statusOffline]}>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: "700", color: isRestaurantOffline ? "#ec003f" : "#ffffff" }}>
                {isRestaurantOffline ? "Offline" : "Open now"}
              </Text>
            </View>
          </View>
        </View>

        <OffersBanner
          offers={restaurant.offers}
          offerText={restaurant.offerText}
          rating={rating}
          reviews={reviews}
          onPress={() => setShowOffersSheet(true)}
        />

        {isRestaurantOffline ? (
          <View style={styles.offlineBanner}>
            <Text style={{ fontSize: 12, fontWeight: "600", color: "#c70036" }}>
              This restaurant is currently offline. Orders are unavailable.
            </Text>
          </View>
        ) : null}

        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterArea} contentContainerStyle={styles.filterContent}>
          <View style={styles.row8}>
            <Pressable onPress={() => setShowFilterSheet(true)} style={styles.filterBtn}>
              <SlidersHorizontal size={16} color={tw.gray900} />
              <Text style={styles.filterText}>Filters</Text>
              <ChevronDown size={12} color={tw.gray900} />
              {activeFilterCount > 0 ? (
                <View style={styles.filterCount}>
                  <Text style={{ fontSize: 12, fontWeight: "600", color: "#ffffff" }}>{activeFilterCount}</Text>
                </View>
              ) : null}
            </Pressable>
            {vegPill("veg", "Veg", tw.green500, styles.vegActive, { color: tw.green700, fontWeight: "700" })}
            {!vegMode ? vegPill("non-veg", "Non-veg", "#bb4d00", styles.nonVegActive) : null}
          </View>
          {menuCategories.length > 0 ? (
            <View style={styles.row8}>
              {[{ id: "all", name: "All" }, ...menuCategories].map((category) => {
                const active = selectedMenuCategory === category.id;
                return (
                  <Pressable
                    key={category.id}
                    onPress={() => setSelectedMenuCategory(category.id)}
                    style={[styles.chip, active && { borderColor: ORANGE, backgroundColor: tw.red50 }]}
                  >
                    {category.id === "all" ? null : <CategoryThumb category={category} size={24} radius={999} borderColor="rgba(255,255,255,0.7)" />}
                    <Text style={{ fontSize: 14, fontWeight: "600", color: active ? ORANGE : tw.gray700 }}>{category.name}</Text>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </ScrollView>
      </View>

      {loadingMenuItems && !hasMenu ? (
        <View style={styles.loading}>
          <View style={styles.loadBlock} />
          <View style={styles.loadBlock} />
          <View style={styles.loadBlock} />
        </View>
      ) : null}

      {hasMenu && filteredSections.length === 0 ? (
        <View style={styles.emptyWrap}>
          {hasActiveMenuFilters ? (
            <View style={[styles.emptyBox, { paddingVertical: 32 }]}>
              <Text style={styles.emptyTitle}>No dishes match the selected filters.</Text>
              <Text style={styles.emptyText}>Clear filters or try a different combination.</Text>
            </View>
          ) : null}
          <View style={[styles.emptyBox, { borderRadius: 24, paddingVertical: 40 }]}>
            <Text style={{ fontSize: 14, textAlign: "center", color: tw.gray500 }}>No dishes match the current filters.</Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  const footer = (
    <View style={{ paddingBottom: insets.bottom + 120 }}>
      {!loadingMenuItems && menuUnavailable ? (
        <View style={styles.emptyWrap}>
          <View style={[styles.emptyBox, { paddingVertical: 40 }]}>
            <Text style={styles.emptyTitle}>Menu is not available yet.</Text>
            <Text style={styles.emptyText}>The restaurant has not uploaded its menu.</Text>
          </View>
        </View>
      ) : null}
      {fssai ? (
        <View style={styles.fssai}>
          <View style={styles.fssaiBox}>
            <Image source={fssaiLogo} contentFit="contain" style={{ flex: 1 }} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 10, fontWeight: "700", letterSpacing: 1, color: tw.gray400, marginBottom: 4 }}>LICENSE NO.</Text>
            <Text style={{ fontSize: 14, fontWeight: "600", letterSpacing: 0.35, fontFamily: "monospace", color: tw.gray600 }}>{fssai}</Text>
          </View>
        </View>
      ) : null}
    </View>
  );

  const renderSectionHeader = ({ section: s }) => (
    <View style={[styles.sectionHeader, listSections[0]?.key !== s.key && { paddingTop: 24 }]}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text heading style={{ fontSize: 18, fontWeight: "700", color: tw.gray900 }}>{getSectionDisplayName(s.section)}</Text>
        {!s.isRec && s.section.subtitle ? (
          <Text style={{ fontSize: 14, color: tw.blue600, textDecorationLine: "underline" }}>{s.section.subtitle}</Text>
        ) : null}
      </View>
      <Pressable accessibilityLabel="Show or hide section" hitSlop={10} onPress={() => toggleSection(s.originalIndex)} style={{ padding: 4 }}>
        <ChevronDown size={20} color={tw.gray600} style={{ transform: [{ rotate: expandedSections.has(s.originalIndex) ? "0deg" : "-90deg" }] }} />
      </Pressable>
    </View>
  );

  const renderItem = ({ item: row, index, section: s }) => {
    if (row.type === "empty-rec") {
      return <Text style={{ fontSize: 14, textAlign: "center", paddingVertical: 32, color: tw.gray500 }}>No dish recommended</Text>;
    }
    if (row.type === "loading") {
      return (
        <View style={{ paddingHorizontal: 36, paddingVertical: 8, gap: 12 }}>
          <View style={styles.loadBlock} />
          <View style={styles.loadBlock} />
        </View>
      );
    }
    if (row.type === "sub") {
      return (
        <View style={[styles.subHeader, { marginTop: row.first ? 4 : 16, marginBottom: row.open ? 16 : 0 }]}>
          <Text style={{ fontSize: 16, fontWeight: "600", color: tw.gray900 }}>{row.sub?.name || row.sub?.title || "Subsection"}</Text>
          <Pressable accessibilityLabel="Show or hide section" hitSlop={10} onPress={() => toggleSection(row.subKey)} style={{ padding: 4 }}>
            <ChevronDown size={16} color={tw.gray500} style={{ transform: [{ rotate: row.open ? "0deg" : "-90deg" }] }} />
          </Pressable>
        </View>
      );
    }
    const { item } = row;
    const id = idOf(item);
    return (
      <View style={{ paddingHorizontal: 32 }}>
        <DishCard
          item={item}
          quantity={dishQuantities[id] || 0}
          disabled={shouldShowGrayscale}
          updating={Boolean(updating[id])}
          isFavorite={isDishFavorite(id, restaurantKeyId)}
          highlighted={highlightedDishId === id}
          last={s.data[index + 1]?.type !== "item"}
          onOpen={onOpen}
          onStep={onStep}
          onBookmark={onBookmark}
          onShare={onShare}
        />
      </View>
    );
  };

  return (
    <Screen background="#ffffff">
      <SectionList
        refreshControl={<ScreenRefreshControl />}
        ref={listRef}
        sections={listSections}
        keyExtractor={(row) => row.key}
        renderItem={renderItem}
        renderSectionHeader={renderSectionHeader}
        stickySectionHeadersEnabled={false}
        ListHeaderComponent={header}
        ListFooterComponent={footer}
        style={[styles.list, shouldShowGrayscale && { filter: [{ grayscale: 1 }], opacity: 0.75 }]}
        keyboardShouldPersistTaps="handled"
        onEndReachedThreshold={1.5}
        onEndReached={() => setVisibleItemCount((c) => (c >= totalFilteredItems ? c : c + PAGE_SIZE))}
        onScrollToIndexFailed={(info) => {
          listRef.current?.getScrollResponder?.()?.scrollTo?.({ y: info.averageItemLength * info.index, animated: true });
        }}
        initialNumToRender={8}
        windowSize={9}
        extraData={[dishQuantities, updating, highlightedDishId]}
      />

      {selectedItem ? (
        <ItemDetailSheet
          key={idOf(selectedItem)}
          visible={showItemDetail}
          onClose={() => setShowItemDetail(false)}
          item={selectedItem}
          addons={addons}
          loadingAddons={loadingAddons}
          disabled={shouldShowGrayscale}
          isFavorite={isDishFavorite(idOf(selectedItem), restaurantKeyId)}
          onBookmark={() => handleBookmarkClick(selectedItem)}
          onShare={() => {
            setShowItemDetail(false);
            openShareModal(dishSharePayload(selectedItem), true);
          }}
          onAdd={(item, quantity, e, variant, extras) => {
            setShowItemDetail(false);
            changeQuantity(item, quantity, e, variant, { addons: extras, forceAdd: true });
          }}
        />
      ) : null}
      <MenuCategoriesSheet visible={showMenuSheet} onClose={() => setShowMenuSheet(false)} categories={menuCategories} onSelect={onMenuCategory} />
      <FilterSheet
        visible={showFilterSheet}
        onClose={() => setShowFilterSheet(false)}
        filters={filters}
        setFilters={setFilters}
        vegMode={vegMode}
        activeFilterCount={activeFilterCount}
      />
      <OffersSheet visible={showOffersSheet} onClose={() => setShowOffersSheet(false)} restaurant={restaurant} />
      <MenuOptionsSheet
        visible={showMenuOptionsSheet}
        onClose={() => setShowMenuOptionsSheet(false)}
        restaurant={restaurant}
        isFavorite={isFavorite(restaurant.slug || slug || "")}
        onToggleCollection={handleAddToCollection}
        onShare={handleShareRestaurant}
      />
      <ShareModal
        visible={showShareModal && !!sharePayload}
        onClose={() => setShowShareModal(false)}
        onSystemShare={handleSystemShareFromModal}
        onTarget={openShareTarget}
        onCopy={copyShareLink}
      />
      <ReplaceCartDialog
        visible={Boolean(replacePrompt)}
        currentName={replacePrompt?.name}
        newName={restaurant.name}
        loading={replacing}
        onConfirm={confirmReplace}
        onCancel={() => setReplacePrompt(null)}
      />

      <MenuFab itemCount={itemCount} onPress={() => setShowMenuSheet(true)} />
      <AddToCartAnimation bottomOffset={80} linkTo="/food/cart" />
    </Screen>
  );
}

// RestaurantDetailsErrorBoundary: "Reload Page" remounts the screen.
class RestaurantDetailsErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, attempt: 0 };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return (
        <Screen background={tw.gray50}>
          <View style={styles.centerFill}>
            <AlertCircle size={48} color={tw.red500} />
            <View style={{ alignItems: "center" }}>
              <Text style={{ fontSize: 18, fontWeight: "600", marginBottom: 4, color: tw.gray900 }}>Something went wrong</Text>
              <Text style={{ fontSize: 14, color: tw.gray600, marginBottom: 16, textAlign: "center" }}>
                We could not load this restaurant page right now.
              </Text>
              <Button
                variant="outline"
                title="Reload Page"
                onPress={() => this.setState((s) => ({ hasError: false, attempt: s.attempt + 1 }))}
              />
            </View>
          </View>
        </Screen>
      );
    }
    return <View key={this.state.attempt} style={{ flex: 1 }}>{this.props.children}</View>;
  }
}

function RestaurantDetailsScreen() {
  return (
    <RestaurantDetailsErrorBoundary>
      <RestaurantDetailsContent />
    </RestaurantDetailsErrorBoundary>
  );
}

const styles = StyleSheet.create({
  centerFill: { flex: 1, alignItems: "center", justifyContent: "center", gap: 16, paddingHorizontal: 16 },
  list: { flex: 1, backgroundColor: "#F8F9FA" },
  row8: { flexDirection: "row", alignItems: "center", gap: 8 },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    backgroundColor: "#ffffff",
  },
  topRight: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 12 },
  roundBtn: {
    height: 44,
    width: 44,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: tw.gray200,
    backgroundColor: "#ffffff",
    alignItems: "center",
    justifyContent: "center",
    boxShadow: "0px 1px 2px rgba(0,0,0,0.05)",
  },
  searchPill: { width: undefined, flexDirection: "row", gap: 8, paddingHorizontal: 20 },
  searchIcon: { position: "absolute", left: 12, zIndex: 1 },
  searchInput: {
    height: 44,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: ORANGE,
    backgroundColor: "#ffffff",
    paddingLeft: 38,
    paddingRight: 38,
    paddingVertical: 0,
    fontSize: 14,
    color: tw.gray900,
  },
  searchClear: { position: "absolute", right: 12 },
  main: { paddingHorizontal: 16, paddingTop: 16, gap: 16 },
  card: {
    borderRadius: 28,
    borderWidth: 1,
    borderColor: tw.gray100,
    backgroundColor: "#ffffff",
    padding: 20,
    gap: 16,
    boxShadow: "0px 10px 40px rgba(0,0,0,0.04)",
  },
  cardTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  cardBottom: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 16 },
  name: { fontSize: 24, lineHeight: 32, fontWeight: "700", letterSpacing: -0.6, marginBottom: 4, color: tw.gray900 },
  meta: { fontSize: 14, lineHeight: 19, fontWeight: "500", color: tw.gray700 },
  rating: { flexDirection: "row", alignItems: "center", gap: 4, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: ORANGE },
  status: { borderRadius: 16, borderWidth: 1, borderColor: "transparent", paddingHorizontal: 16, paddingVertical: 8, backgroundColor: ORANGE },
  statusOffline: { borderColor: "#ffccd3", backgroundColor: "#ffe4e6" },
  offlineBanner: { borderRadius: 12, borderWidth: 1, borderColor: "#ffccd3", backgroundColor: "#fff1f2", paddingHorizontal: 16, paddingVertical: 8 },
  filterArea: { marginHorizontal: -16, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tw.gray200 },
  filterContent: { flexDirection: "column", gap: 8, paddingHorizontal: 32, paddingVertical: 12 },
  filterBtn: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: tw.gray300,
    backgroundColor: "#ffffff",
  },
  filterText: { fontSize: 14, fontWeight: "500", color: tw.gray900 },
  pill: { borderRadius: 999 },
  vegActive: { borderColor: tw.green600, backgroundColor: tw.green50 },
  nonVegActive: { borderColor: "#bb4d00", backgroundColor: "#fffbeb" },
  filterCount: {
    position: "absolute",
    top: -5,
    right: -5,
    height: 20,
    width: 20,
    borderRadius: 999,
    backgroundColor: tw.red500,
    alignItems: "center",
    justifyContent: "center",
  },
  dot: { height: 12, width: 12, borderRadius: 999 },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: tw.gray300,
    backgroundColor: "#ffffff",
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  loading: { paddingHorizontal: 32, paddingTop: 24, gap: 12 },
  loadBlock: { height: 96, borderRadius: 16, backgroundColor: tw.gray100 },
  emptyWrap: { paddingHorizontal: 32, paddingTop: 24, gap: 24 },
  emptyBox: { borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: tw.gray300, backgroundColor: "#ffffff", paddingHorizontal: 20, alignItems: "center" },
  emptyTitle: { fontSize: 14, fontWeight: "500", textAlign: "center", color: tw.gray700 },
  emptyText: { fontSize: 12, marginTop: 8, textAlign: "center", color: tw.gray500 },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 32, paddingTop: 24, marginBottom: 4 },
  subHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 32 },
  fssai: {
    marginTop: 32,
    marginHorizontal: 16,
    padding: 16,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: tw.gray200,
    borderRadius: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
  },
  fssaiBox: { height: 48, width: 80, padding: 6, backgroundColor: "#ffffff", borderRadius: 8, borderWidth: 1, borderColor: tw.gray100 },
});

export default withScreenRefresh(RestaurantDetailsScreen);
