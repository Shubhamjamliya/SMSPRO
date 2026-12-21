// Port of the label/date helpers in Frontend/src/modules/DeliveryV2/utils/driverModuleAccess.js.

export const DRIVER_MODULE_LABELS = {
  food: "Food Delivery",
  "quick-commerce": "Quick Commerce",
  porter: "Porter",
  parcel: "Parcel",
  taxi: "Taxi",
};

export const normalizeDriverModuleKey = (raw) => {
  const key = String(raw || "").trim().toLowerCase().replace(/_/g, "-");
  if (key === "quick" || key === "quickcommerce" || key === "quick-commerce") return "quick-commerce";
  return key;
};

export const getModuleDisplayName = (moduleKey) => {
  const key = normalizeDriverModuleKey(moduleKey);
  return DRIVER_MODULE_LABELS[key] || key.replace(/-/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) || "Module";
};

export const formatModuleDate = (value) => {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toLocaleDateString("en-IN", { year: "numeric", month: "short", day: "numeric" });
};

export const getEnrollmentAppliedAt = (item) => item?.firstSubmittedAt || item?.appliedAt || item?.submittedAt || null;

export const getEnrollmentLastUpdated = (item) =>
  item?.lastResubmittedAt || item?.approvedAt || item?.rejectedAt || item?.submittedAt || item?.appliedAt || null;

export const enrollmentStatusLabel = (item) => {
  const s = item?.status || "pending";
  if (s === "pending" && item?.isResubmission) return "Pending Review After Resubmission";
  if (s === "documents_required") return "Documents Required";
  if (s === "pending") return "Pending Approval";
  if (s === "approved") return "Approved";
  if (s === "rejected") return "Rejected";
  return s.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
};

export const DRIVER_MODULE_SHORT_LABELS = { food: "Food", "quick-commerce": "Quick", porter: "Porter", parcel: "Parcel", taxi: "Taxi" };
export const DRIVER_SWITCHER_MODULE_ORDER = ["food", "quick-commerce", "porter", "taxi"];

export const getModuleShortLabel = (moduleKey) => {
  const key = normalizeDriverModuleKey(moduleKey);
  return DRIVER_MODULE_SHORT_LABELS[key] || getModuleDisplayName(key).split(" ")[0] || "Module";
};

export const getAuthorizedServicesFromUser = (user) => {
  if (Array.isArray(user?.authorizedServices) && user.authorizedServices.length) {
    return user.authorizedServices.map((k) => normalizeDriverModuleKey(k));
  }
  if (Array.isArray(user?.enrollments)) {
    return user.enrollments.filter((item) => item?.status === "approved" && item?.module).map((item) => normalizeDriverModuleKey(item.module));
  }
  return [];
};

/** Profile enrollments from the array or the registeredServices map, minus never-applied ones. */
export const flattenDriverEnrollments = (profile) => {
  if (!profile) return [];
  if (Array.isArray(profile.enrollments)) {
    return profile.enrollments
      .filter((item) => item?.module && item.status && item.status !== "not_registered")
      .map((item) => ({ ...item, module: normalizeDriverModuleKey(item.module), status: String(item.status || "pending") }));
  }
  if (profile.registeredServices && typeof profile.registeredServices === "object") {
    return Object.entries(profile.registeredServices)
      .filter(([, value]) => value?.status && value.status !== "not_registered")
      .map(([module, value]) => ({ ...value, module: normalizeDriverModuleKey(module), status: String(value.status || "pending") }));
  }
  return getAuthorizedServicesFromUser(profile).map((module) => ({ module, status: "approved" }));
};

export const orderSwitcherEnrollments = (enrollments = []) =>
  [...(Array.isArray(enrollments) ? enrollments : [])].sort((a, b) => {
    const ai = DRIVER_SWITCHER_MODULE_ORDER.indexOf(normalizeDriverModuleKey(a.module));
    const bi = DRIVER_SWITCHER_MODULE_ORDER.indexOf(normalizeDriverModuleKey(b.module));
    return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
  });

export const getApprovedModulesFromEnrollments = (enrollments = []) =>
  (Array.isArray(enrollments) ? enrollments : [])
    .filter((item) => item?.status === "approved" && item?.module)
    .map((item) => normalizeDriverModuleKey(item.module));
