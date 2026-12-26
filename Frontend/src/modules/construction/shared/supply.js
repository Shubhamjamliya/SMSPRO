/** Who buys a material, in words. One source for the admin, contractor and customer screens. */
export const SUPPLIER_LABEL = {
  contractor: "Contractor",
  company: "Company",
  customer: "Customer",
};

export const ORDER_STATUS = {
  draft: { label: "Draft", tone: "neutral" },
  sent: { label: "Sent", tone: "warning" },
  confirmed: { label: "Confirmed", tone: "primary" },
  dispatched: { label: "On the way", tone: "info" },
  delivered: { label: "Delivered", tone: "success" },
  rejected: { label: "Supplier declined", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/** What the customer asked for when booking. */
export const MATERIAL_CHOICE_LABEL = { with: "With material", without: "Without material" };
