// "ADD / − n +" on dish cards outside the restaurant page (Under 250, search, category).
// The restaurant page has its own version, with add-ons and the replace-cart question.
import { router, usePathname } from "expo-router";
import { useMemo, useRef } from "react";
import { toast } from "../components/ui";
import { useAuth } from "../context/AuthContext";
import { useCart } from "../context/CartContext";
import { useAppLocation } from "../context/LocationContext";
import { buildCartLineId, getFoodVariantLabel, getFoodVariants } from "../lib/foodVariants";
import { getQuantityLimits } from "../lib/orderQuantity";

export default function useDishCart() {
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const { isOutOfService } = useAppLocation();
  const { cart, addToCart, updateQuantity } = useCart();
  const busy = useRef(new Set());

  // {itemId: quantity over all its cart lines}
  const quantities = useMemo(() => {
    const map = {};
    cart.forEach((line) => {
      map[line.itemId] = (map[line.itemId] || 0) + (Number(line.quantity) || 0);
    });
    return map;
  }, [cart]);

  /** `restaurant`: {id, name}. `event`: the tap, where the fly-to-cart animation starts. */
  const setQuantity = async (item, restaurant, wanted, event = null) => {
    if (!isAuthenticated) {
      toast.error("Please login to add items to cart");
      router.push({ pathname: "/login", params: { from: pathname } });
      return;
    }
    if (isOutOfService) {
      toast.error("You are outside the service zone. Please select a location within the service area.");
      return;
    }
    const limits = getQuantityLimits(item);
    const current = quantities[item.id] || 0;
    let quantity = wanted;
    if (quantity > limits.max) {
      toast.error(`You can order at most ${limits.max} of ${item.name || "this item"}`);
      return;
    }
    // A first add starts at the minimum; stepping down from the minimum removes the dish.
    if (quantity > 0 && quantity < limits.min) quantity = current > 0 ? 0 : limits.min;
    if (quantity === current || busy.current.has(item.id)) return;

    busy.current.add(item.id);
    const touch = event?.nativeEvent;
    const source = Number.isFinite(touch?.pageX) ? { viewportX: touch.pageX, viewportY: touch.pageY } : null;
    const line = cart.find((l) => l.itemId === item.id);
    let result;
    if (line) {
      const next = quantity <= 0 && line.quantity === current ? 0 : Math.max(0, line.quantity + quantity - current);
      result = await updateQuantity(line.id, next, source, { id: line.id, name: item.name, imageUrl: item.image });
    } else {
      const variants = getFoodVariants(item);
      const variant = variants.find((v) => v.price === item.price) || variants[0] || null;
      result = await addToCart(
        {
          id: buildCartLineId(item.id, variant?.id),
          itemId: item.id,
          name: item.name,
          price: variant?.price ?? item.price,
          otherPrice: variant?.otherPrice ?? item.otherPrice ?? 0,
          variantId: variant?.id || "",
          variantName: variant ? getFoodVariantLabel(variant) : "",
          image: item.image,
          restaurant: restaurant.name,
          restaurantId: restaurant.id,
          description: item.description || "",
          isVeg: item.isVeg !== false,
          minOrderQuantity: limits.min,
          maxOrderQuantity: limits.hasMax ? limits.max : 0,
          quantity,
        },
        source,
      );
    }
    busy.current.delete(item.id);
    if (result?.ok === false) toast.error(result.error || "Could not update cart");
  };

  return { quantities, setQuantity };
}
