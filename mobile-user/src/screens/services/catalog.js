// Catalog records in the shape the service cards use, plus packages bundled inside services.
import { idOf } from "../../components/services/ui";

export const toService = (s, i = 0) => ({
  ...s,
  id: idOf(s) || `service-${i}`,
  image: s.icon || s.image || s.iconUrl,
  reviewList: Array.isArray(s.reviews) ? s.reviews : [],
  reviews: s.reviewCount || null,
  price: s.price ?? s.basePrice ?? s.discountPrice ?? 0,
  originalPrice: s.basePrice || null,
  subCategoryId: idOf(s.subCategoryId) || idOf(s.subCategory) || "other",
  serviceType: s.serviceType || "package_base",
});

export const packagesOf = (services) => {
  const seen = new Set();
  return services
    .filter((s) => s.serviceType === "package_base")
    .flatMap((service) => (service.packages || []).map((pack) => ({ pack, service })))
    .filter(({ pack }) => !seen.has(pack.title) && seen.add(pack.title));
};

export const packageOf = (line) => line?.dynamicFields?.find((f) => f.name === "Selected Package")?.value;

/** What a package picks from each option group by default: { groupId: itemId }. */
export const defaultPicks = (pack) =>
  Object.fromEntries((pack?.includedItems || []).filter((i) => i.serviceGroupId).map((i) => [idOf(i.serviceGroupId), idOf(i.selectedItemId) || "skip"]));

/** Cart line for a package: its price, its name and the options picked inside it. */
export function packageLine(line, service, pack, picks) {
  const fields = [{ name: "Selected Package", label: "Selected Package", value: pack.title }];
  const variants = [];
  (service.serviceGroups || []).forEach((group) => {
    const item = group.items?.find((i) => idOf(i) === picks[idOf(group)]);
    if (!item) return;
    fields.push({ name: `Group: ${group.title}`, label: group.title, value: `${item.title} (₹${item.price})` });
    variants.push({ variantId: idOf(item), title: item.title || "", quantity: 1 });
  });
  const title = `${service.title} - ${pack.title}`;
  const originalPrice = Number(pack.originalPrice || pack.price || 0);
  return {
    ...line,
    title,
    price: pack.price,
    unitPrice: pack.price,
    originalPrice,
    selectedVariants: variants,
    dynamicFields: fields,
    card: { ...line.card, title, price: pack.price, originalPrice, duration: pack.duration || line.card.duration },
  };
}
