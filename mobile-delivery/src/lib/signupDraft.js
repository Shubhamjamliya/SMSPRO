// Rider onboarding rules, ported from Frontend/src/modules/DeliveryV2:
// utils/signupDraft.js (fields, validators, prefill), utils/vehicleIdentityRules.js,
// utils/signupSubmit.js (presence + payload) and hooks/useDriverOnboardingConfig.js (document plan).
// The server draft (GET/PATCH /food/delivery/onboarding/draft) is the source of truth; the web's
// sessionStorage / IndexedDB caches are replaced by the SignupContext state.
import { appendFile, isLocalFile } from "./media";

export const DOC_KEYS = {
  profilePhoto: "Profile Photo",
  aadharFront: "Aadhaar Front",
  aadharBack: "Aadhaar Back",
  panPhoto: "PAN",
  drivingLicenseFront: "Driving License Front",
  drivingLicenseBack: "Driving License Back",
  rcFront: "RC Front",
  rcBack: "RC Back",
  rcPhoto: "RC (Registration Certificate)",
  insurancePhoto: "Vehicle Insurance",
  pucPhoto: "PUC",
  vehiclePermitPhoto: "Vehicle Permit",
  fitnessCertificatePhoto: "Fitness Certificate",
  vehicleImage: "Vehicle Image",
  bankProof: "Bank Proof",
};
export const ALL_DOC_KEYS = Object.keys(DOC_KEYS);

export const ONBOARDING_STEPS = ["Personal", "Address", "Vehicle", "Review"];

export const VEHICLE_OPTIONS = [
  { id: "bike", label: "Bike", icon: "🏍️" },
  { id: "scooter", label: "Scooter", icon: "🛵" },
  { id: "bicycle", label: "Bicycle", icon: "🚲" },
];

export const emptySignupDetails = (overrides = {}) => ({
  name: "",
  phone: "",
  countryCode: "+91",
  ref: "",
  email: "",
  dateOfBirth: "",
  address: "",
  city: "",
  state: "",
  panNumber: "",
  vehicleType: "",
  vehicleBrand: "",
  vehicleModel: "",
  vehicleNumber: "",
  drivingLicenseNumber: "",
  drivingLicenseExpiry: "",
  aadharNumber: "",
  bankAccountHolderName: "",
  bankAccountNumber: "",
  bankIfscCode: "",
  bankName: "",
  emergencyContactName: "",
  emergencyContactPhone: "",
  partnerAgreement: false,
  termsAccepted: false,
  privacyAccepted: false,
  selectedModules: [],
  moduleVehicles: {},
  ...overrides,
});

export const normalizeAadhaar = (value) => String(value || "").replace(/\D/g, "").slice(0, 12);
export const formatAadhaarDisplay = (value) => normalizeAadhaar(value).replace(/(\d{4})(?=\d)/g, "$1 ");
export const isMotorizedVehicle = (vehicleType) => vehicleType === "bike" || vehicleType === "scooter";
const digits10 = (value) => String(value || "").replace(/\D/g, "").slice(-10);

// ---------- Vehicle identity (Backend/src/modules/common/utils/vehicleIdentityRules.js) ----------

export const isNonPlatedVehicleName = (name = "") => /\bbicycle\b|\bcycle\b|\be-?cycle\b|\bwalk(?:ing)?\b/.test(String(name || "").toLowerCase());

export const resolveIdentityRequirementsForVehicle = (vehicle) => {
  let needsDl = false;
  let needsBank = false;
  for (const doc of vehicle?.documents || []) {
    if (!doc || doc.required === false) continue;
    if (doc.key === "drivingLicense") needsDl = true;
    if (doc.key === "bankDetails") needsBank = true;
  }
  return { needsDl, needsPlate: !isNonPlatedVehicleName(vehicle?.name), needsBank };
};

export const findVehicle = (modules, moduleKey, vehicleId) =>
  modules.find((m) => m.key === moduleKey)?.vehicles?.find((v) => String(v.id) === String(vehicleId || "")) || null;

export const resolveVehicleRequirements = (formData = {}, options = {}) => {
  const modules = options.modules || [];
  const requireConfigVehicles = options.requireConfigVehicles !== false && modules.length > 0;
  let needsDl = false;
  let needsPlate = false;
  let needsBank = false;
  if (requireConfigVehicles) {
    for (const moduleKey of formData.selectedModules || []) {
      const vehicle = findVehicle(modules, moduleKey, formData.moduleVehicles?.[moduleKey]?.vehicleConfigurationId);
      if (!vehicle) continue;
      const identity = resolveIdentityRequirementsForVehicle(vehicle);
      needsDl = needsDl || identity.needsDl;
      needsPlate = needsPlate || identity.needsPlate;
      needsBank = needsBank || identity.needsBank;
    }
  } else {
    const motorized = isMotorizedVehicle(formData.vehicleType);
    needsDl = motorized;
    needsPlate = motorized;
    needsBank = true;
  }
  return { needsDl, needsPlate, needsBank, requireConfigVehicles };
};

// ---------- Validators ----------

const nameOk = (name) => /^[A-Za-z][A-Za-z\s]*[A-Za-z]$/.test((name || "").trim()) || /^[A-Za-z]{2,}$/.test((name || "").trim());
const PLATE_RE = /^[A-Z]{2}[0-9]{1,2}[A-Z]{1,2}[0-9]{4}$/;

export const validatePersonalStep = (f = {}) => {
  const errors = {};
  if (!f.name?.trim()) errors.name = "Full name is required";
  else if (!nameOk(f.name)) errors.name = "Name can contain letters only";
  if (f.email?.trim() && !/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(f.email.trim().toLowerCase())) {
    errors.email = "Enter a valid email address";
  }
  if (!f.dateOfBirth) errors.dateOfBirth = "Date of birth is required";
  else {
    const dob = new Date(f.dateOfBirth);
    const age = (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
    if (Number.isNaN(dob.getTime()) || age < 18) errors.dateOfBirth = "You must be at least 18 years old";
  }
  const aadhaar = normalizeAadhaar(f.aadharNumber);
  if (!aadhaar) errors.aadharNumber = "Aadhaar number is required";
  else if (!/^\d{12}$/.test(aadhaar)) errors.aadharNumber = "Aadhaar must be 12 digits";
  if (f.panNumber?.trim() && !/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(f.panNumber.trim().toUpperCase())) {
    errors.panNumber = "Invalid PAN format (e.g., ABCDE1234F)";
  }
  return errors;
};

export const validateAddressStep = (f = {}) => {
  const errors = {};
  if (!f.address?.trim()) errors.address = "Address is required";
  if (!f.city?.trim()) errors.city = "City is required";
  if (!f.state?.trim()) errors.state = "State is required";
  if (!f.emergencyContactName?.trim()) errors.emergencyContactName = "Emergency contact name is required";
  const emerg = String(f.emergencyContactPhone || "").replace(/\D/g, "");
  if (!emerg || emerg.length < 10) errors.emergencyContactPhone = "Valid mobile number is required";
  else if (emerg.slice(-10) === digits10(f.phone)) errors.emergencyContactPhone = "Must be different from your mobile number";
  return errors;
};

const pickModuleVehicleField = (f, moduleKey, field) => String(f.moduleVehicles?.[moduleKey]?.[field] || f[field] || "").trim();

export const validateVehicleStep = (f = {}, options = {}) => {
  const errors = {};
  const { needsDl, needsPlate, requireConfigVehicles } = resolveVehicleRequirements(f, options);
  const modules = options.modules || [];
  if (requireConfigVehicles) {
    if (!Array.isArray(f.selectedModules) || !f.selectedModules.length) {
      errors.selectedModules = "Select at least one module";
    } else {
      for (const moduleKey of f.selectedModules) {
        const pick = f.moduleVehicles?.[moduleKey];
        if (!pick?.vehicleConfigurationId) {
          errors[`vehicle_${moduleKey}`] = `Select a vehicle for ${moduleKey}`;
          continue;
        }
        const vehicle = findVehicle(modules, moduleKey, pick.vehicleConfigurationId);
        const identity = resolveIdentityRequirementsForVehicle(vehicle || { name: pick.vehicleName || f.vehicleType || "" });
        if (identity.needsPlate) {
          const plate = pickModuleVehicleField(f, moduleKey, "vehicleNumber").toUpperCase();
          if (!plate) errors[`vehicleNumber_${moduleKey}`] = "Vehicle number is required";
          else if (!PLATE_RE.test(plate)) errors[`vehicleNumber_${moduleKey}`] = "Invalid format (e.g., MH12AB1234)";
          if (!pickModuleVehicleField(f, moduleKey, "vehicleBrand")) errors[`vehicleBrand_${moduleKey}`] = "Vehicle brand is required";
          if (!pickModuleVehicleField(f, moduleKey, "vehicleModel")) errors[`vehicleModel_${moduleKey}`] = "Vehicle model is required";
        }
      }
    }
  } else if (!f.vehicleType) {
    errors.vehicleType = "Select a vehicle type";
  }
  if (needsDl) {
    if (!f.drivingLicenseNumber?.trim()) errors.drivingLicenseNumber = "Driving license number is required";
    else if (!/^[A-Z]{2}[0-9]{2}[0-9]{4}[0-9]{7}$/.test(f.drivingLicenseNumber.trim().toUpperCase())) {
      errors.drivingLicenseNumber = "Invalid DL format (e.g., MH1220110012345)";
    }
    if (!f.drivingLicenseExpiry) errors.drivingLicenseExpiry = "License expiry date is required";
    else if (new Date(f.drivingLicenseExpiry).getTime() < Date.now()) errors.drivingLicenseExpiry = "License must not be expired";
  }
  if (!requireConfigVehicles && needsPlate) {
    if (!f.vehicleNumber?.trim()) errors.vehicleNumber = "Vehicle number is required";
    else if (!PLATE_RE.test(f.vehicleNumber.trim().toUpperCase())) errors.vehicleNumber = "Invalid format (e.g., MH12AB1234)";
    if (!f.vehicleBrand?.trim()) errors.vehicleBrand = "Vehicle brand is required";
    if (!f.vehicleModel?.trim()) errors.vehicleModel = "Vehicle model is required";
  }
  return errors;
};

export const validateBankReviewStep = (f = {}, options = {}) => {
  const errors = {};
  const { needsBank } = resolveVehicleRequirements(f, options);
  if (needsBank) {
    if (!f.bankAccountHolderName?.trim()) errors.bankAccountHolderName = "Account holder name is required";
    if (!f.bankAccountNumber?.trim()) errors.bankAccountNumber = "Account number is required";
    else if (!/^\d{9,18}$/.test(f.bankAccountNumber.replace(/\s/g, ""))) errors.bankAccountNumber = "Account number must be 9–18 digits";
    if (!f.bankIfscCode?.trim()) errors.bankIfscCode = "IFSC code is required";
    else if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(f.bankIfscCode.trim().toUpperCase())) errors.bankIfscCode = "Invalid IFSC (e.g., SBIN0001234)";
  }
  if (!f.partnerAgreement) errors.partnerAgreement = "Required";
  if (!f.termsAccepted) errors.termsAccepted = "Required";
  if (!f.privacyAccepted) errors.privacyAccepted = "Required";
  return errors;
};

/** Earliest incomplete step before review (signupStepValidation.findFirstIncompleteSignupRoute). */
export const findFirstIncompleteStep = (f, options = {}) => {
  if (Object.keys(validatePersonalStep(f)).length) return { path: "/signup", message: "Please complete personal details first" };
  if (Object.keys(validateAddressStep(f)).length) return { path: "/signup/address", message: "Please complete address details first" };
  if (Object.keys(validateVehicleStep(f, options)).length) return { path: "/signup/documents", message: "Please complete vehicle details first" };
  return null;
};

// ---------- Module selections ----------

export const buildModuleSelectionsPayload = (f, resubmitModules = []) => {
  const modules = Array.isArray(f.selectedModules) ? f.selectedModules : [];
  const filtered = resubmitModules.length ? modules.filter((key) => resubmitModules.includes(key)) : modules;
  return filtered.map((moduleKey) => {
    const pick = f.moduleVehicles?.[moduleKey] || {};
    return {
      module: moduleKey,
      vehicleConfigurationId: pick.vehicleConfigurationId || "",
      vehicleName: pick.vehicleName || f.vehicleType || "",
      vehicleNumber: (pick.vehicleNumber || f.vehicleNumber || "").trim().toUpperCase(),
      vehicleBrand: (pick.vehicleBrand || f.vehicleBrand || "").trim(),
      vehicleModel: (pick.vehicleModel || f.vehicleModel || "").trim(),
      drivingLicenseNumber: f.drivingLicenseNumber || "",
      drivingLicenseExpiry: f.drivingLicenseExpiry || "",
    };
  });
};

/** Root-level legacy vehicle fields follow the first selected module. */
export const syncPrimaryVehicleFields = (f = {}) => {
  const firstKey = (f.selectedModules || [])[0];
  const pick = firstKey ? f.moduleVehicles?.[firstKey] : null;
  if (!pick) return f;
  return {
    ...f,
    vehicleNumber: pick.vehicleNumber || f.vehicleNumber || "",
    vehicleBrand: pick.vehicleBrand || f.vehicleBrand || "",
    vehicleModel: pick.vehicleModel || f.vehicleModel || "",
    vehicleType: pick.vehicleName || f.vehicleType || "",
  };
};

/**
 * Multi-module document checklist: groups by module, uploads each field once
 * (first module owns the widget), required anywhere => required overall.
 */
export const buildMultiModuleDocumentPlan = (selections = []) => {
  const groups = [];
  const requiredMap = new Map();
  const optionalMap = new Map();
  const fieldOwners = new Map();
  const fieldUsedBy = new Map();
  let requiresBankDetails = false;

  for (const selection of selections) {
    const vehicle = selection?.vehicle;
    if (!vehicle) continue;
    const meta = {
      moduleKey: selection.moduleKey,
      moduleLabel: selection.moduleLabel || selection.moduleKey,
      vehicleName: vehicle.name || "Vehicle",
    };
    const groupFields = [];
    for (const doc of vehicle.documents || []) {
      const isRequired = doc.required !== false;
      if (doc.key === "bankDetails" && isRequired) requiresBankDetails = true;
      for (const upload of doc.uploadFields || []) {
        if (upload.optional || upload.requiredSide === "legacy") continue;
        const entry = { field: upload.field, label: upload.label || doc.label || upload.field, documentKey: doc.key, required: isRequired };
        const users = fieldUsedBy.get(entry.field) || [];
        if (!users.some((u) => u.moduleKey === meta.moduleKey)) fieldUsedBy.set(entry.field, [...users, meta]);
        if (isRequired) {
          optionalMap.delete(entry.field);
          requiredMap.set(entry.field, { ...(requiredMap.get(entry.field) || entry), required: true });
        } else if (!requiredMap.has(entry.field) && !optionalMap.has(entry.field)) {
          optionalMap.set(entry.field, { ...entry, required: false });
        }
        const owned = fieldOwners.has(entry.field);
        if (!owned) fieldOwners.set(entry.field, meta);
        groupFields.push({ ...entry, sharedFrom: owned ? fieldOwners.get(entry.field) : null });
      }
    }
    if (groupFields.length) groups.push({ ...meta, fields: groupFields });
  }

  for (const group of groups) {
    group.fields = group.fields.map((field) => ({
      ...field,
      required: requiredMap.has(field.field),
      alsoUsedBy: (fieldUsedBy.get(field.field) || []).filter((item) => item.moduleKey !== group.moduleKey),
    }));
  }
  const requiredFields = [...requiredMap.values()];
  const optionalFields = [...optionalMap.values()].filter((item) => !requiredMap.has(item.field));
  return { groups, requiredFields, optionalFields, configuredFields: [...requiredFields, ...optionalFields], requiresBankDetails };
};

export const selectionsFor = (f, modules) =>
  (f.selectedModules || [])
    .map((moduleKey) => {
      const moduleDef = modules.find((m) => m.key === moduleKey);
      const vehicle = findVehicle(modules, moduleKey, f.moduleVehicles?.[moduleKey]?.vehicleConfigurationId);
      return vehicle ? { moduleKey, moduleLabel: moduleDef?.label || moduleKey, vehicle } : null;
    })
    .filter(Boolean);

/** Labels from the admin vehicle configuration, over the built-in names. */
export const documentLabels = (modules = []) => {
  const labels = { ...DOC_KEYS };
  for (const m of modules) for (const v of m.vehicles || []) for (const d of v.documents || []) {
    for (const u of d.uploadFields || []) labels[u.field] = u.label || d.label || u.field;
  }
  return labels;
};

// ---------- Documents ----------

const readDocUrl = (value) => {
  if (!value) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "object" && value.url) return String(value.url).trim();
  return "";
};

/** Present when a local file is picked, or the server already holds it. */
export const hasDocumentValue = (localFile, uploadedValue) => isLocalFile(localFile) || Boolean(readDocUrl(uploadedValue));

export const docPreviewUrl = (localFile, uploadedValue) => (isLocalFile(localFile) ? localFile.uri : readDocUrl(uploadedValue) || null);

export const validateDocumentsStep = ({ requiredFields = [], documents = {}, uploadedDocs = {}, labels = {} } = {}) => {
  const errors = {};
  for (const field of requiredFields) {
    if (!hasDocumentValue(documents[field], uploadedDocs[field])) errors[field] = `${labels[field] || field} is required`;
  }
  return errors;
};

export const collectOnboardingDocumentUrls = (onboarding = {}, preferredModule = null) => {
  const docs = {};
  const merge = (source = {}) => {
    for (const [key, value] of Object.entries(source || {})) {
      const url = readDocUrl(value);
      if (url) docs[key] = url;
    }
  };
  merge(onboarding.documents);
  const photo = readDocUrl(onboarding.profilePhoto);
  if (photo) docs.profilePhoto = photo;
  const enrollments = Array.isArray(onboarding.enrollments) ? onboarding.enrollments : [];
  const preferred = preferredModule ? enrollments.find((item) => item.module === preferredModule) : null;
  if (preferred?.documents) merge(preferred.documents);
  for (const e of enrollments) if (!preferred || e.module !== preferred.module) merge(e.documents);
  return docs;
};

// ---------- Prefill from the server draft ----------

const toDateInput = (value) => {
  if (!value) return "";
  const raw = String(value);
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10);
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
};

export const prefillFromOnboarding = (onboarding = {}, { preferredModule = null } = {}) => {
  const enrollments = Array.isArray(onboarding.enrollments) ? onboarding.enrollments : [];
  const draft = onboarding.onboardingDraft || {};
  const draftModules = Array.isArray(draft.selectedModules) ? draft.selectedModules.map(String) : [];
  const selectedModules = draftModules.length
    ? draftModules
    : enrollments.filter((item) => item.status && item.status !== "not_registered").map((item) => item.module);

  const moduleVehicles = { ...(draft.moduleVehicles && typeof draft.moduleVehicles === "object" ? draft.moduleVehicles : {}) };
  for (const item of enrollments) {
    if (!item.module || !(item.vehicleConfigurationId || item.vehicleNumber || item.vehicleBrand)) continue;
    const prev = moduleVehicles[item.module] || {};
    moduleVehicles[item.module] = {
      ...prev,
      vehicleConfigurationId: item.vehicleConfigurationId ? String(item.vehicleConfigurationId) : prev.vehicleConfigurationId || "",
      vehicleName: item.vehicleName || prev.vehicleName || "",
      vehicleNumber: item.vehicleNumber || prev.vehicleNumber || "",
      vehicleBrand: item.vehicleBrand || prev.vehicleBrand || "",
      vehicleModel: item.vehicleModel || prev.vehicleModel || "",
    };
  }
  const v = onboarding.vehicle || {};
  for (const moduleKey of selectedModules) {
    const prev = moduleVehicles[moduleKey] || {};
    if (!prev.vehicleConfigurationId && !v.number && !v.brand) continue;
    moduleVehicles[moduleKey] = {
      ...prev,
      vehicleConfigurationId: prev.vehicleConfigurationId ? String(prev.vehicleConfigurationId) : v.configurationId ? String(v.configurationId) : "",
      vehicleName: prev.vehicleName || v.name || v.type || "",
      vehicleNumber: prev.vehicleNumber || v.number || "",
      vehicleBrand: prev.vehicleBrand || v.brand || "",
      vehicleModel: prev.vehicleModel || v.model || "",
    };
  }
  const primary =
    (preferredModule && enrollments.find((item) => item.module === preferredModule)) ||
    enrollments.find((item) => ["rejected", "documents_required", "pending"].includes(item.status)) ||
    enrollments[0] ||
    {};
  const agreements = onboarding.agreements || {};
  return emptySignupDetails({
    name: onboarding.name || "",
    phone: digits10(onboarding.phone),
    countryCode: onboarding.countryCode || "+91",
    email: onboarding.email || "",
    dateOfBirth: toDateInput(onboarding.dateOfBirth),
    address: onboarding.address || "",
    city: onboarding.city || "",
    state: onboarding.state || "",
    aadharNumber: formatAadhaarDisplay(onboarding.aadharNumber || onboarding.aadhaarNumber || ""),
    panNumber: onboarding.panNumber || "",
    vehicleType: primary.vehicleName || v.name || v.type || "",
    vehicleBrand: primary.vehicleBrand || v.brand || "",
    vehicleModel: primary.vehicleModel || v.model || "",
    vehicleNumber: primary.vehicleNumber || v.number || "",
    drivingLicenseNumber: onboarding.drivingLicenseNumber || "",
    drivingLicenseExpiry: toDateInput(onboarding.drivingLicenseExpiry),
    bankAccountHolderName: onboarding.bank?.accountHolderName || "",
    bankAccountNumber: onboarding.bank?.accountNumber || "",
    bankIfscCode: onboarding.bank?.ifscCode || "",
    bankName: onboarding.bank?.bankName || "",
    emergencyContactName: onboarding.emergencyContact?.name || "",
    emergencyContactPhone: String(onboarding.emergencyContact?.phone || "").replace(/\D/g, ""),
    partnerAgreement: Boolean(agreements.partnerAgreement),
    termsAccepted: Boolean(agreements.termsAccepted),
    privacyAccepted: Boolean(agreements.privacyAccepted),
    selectedModules: preferredModule && !selectedModules.includes(preferredModule) ? [...selectedModules, preferredModule] : selectedModules,
    moduleVehicles,
  });
};

/** Which fields / documents the admin's rejection reason points at. */
export const inferHighlightedFields = (rejectionReason = "", documentsRequested = []) => {
  const highlighted = new Set((documentsRequested || []).filter(Boolean).map(String));
  const reason = String(rejectionReason || "").toLowerCase();
  const rules = [
    { keys: ["name"], patterns: ["name", "full name"] },
    { keys: ["email"], patterns: ["email"] },
    { keys: ["dateOfBirth"], patterns: ["date of birth", "dob", "age"] },
    { keys: ["aadharNumber", "aadharFront", "aadharBack"], patterns: ["aadhaar", "aadhar"] },
    { keys: ["panNumber", "panPhoto"], patterns: ["pan"] },
    { keys: ["drivingLicenseNumber", "drivingLicenseExpiry", "drivingLicenseFront", "drivingLicenseBack"], patterns: ["driving license", "licence", " dl ", "dl,", "dl."] },
    { keys: ["vehicleNumber", "vehicleBrand", "vehicleModel", "rcFront", "rcBack", "rcPhoto"], patterns: ["vehicle number", "rc", "registration"] },
    { keys: ["insurancePhoto"], patterns: ["insurance"] },
    { keys: ["pucPhoto"], patterns: ["puc", "pollution"] },
    { keys: ["vehiclePermitPhoto"], patterns: ["permit"] },
    { keys: ["fitnessCertificatePhoto"], patterns: ["fitness"] },
    { keys: ["profilePhoto"], patterns: ["profile photo", "selfie", "photo"] },
    { keys: ["bankAccountHolderName", "bankAccountNumber", "bankIfscCode", "bankName", "bankProof"], patterns: ["bank", "ifsc", "account"] },
    { keys: ["address", "city", "state"], patterns: ["address", "city", "state"] },
    { keys: ["emergencyContactName", "emergencyContactPhone"], patterns: ["emergency"] },
  ];
  for (const rule of rules) {
    if (rule.patterns.some((p) => reason.includes(p.trim()))) rule.keys.forEach((k) => highlighted.add(k));
  }
  return [...highlighted];
};

// ---------- Payloads ----------

const DRAFT_SCALARS = [
  "name", "email", "dateOfBirth", "address", "city", "state", "aadharNumber", "panNumber",
  "emergencyContactName", "emergencyContactPhone", "vehicleType", "vehicleBrand", "vehicleModel", "vehicleNumber",
  "drivingLicenseNumber", "drivingLicenseExpiry", "bankAccountHolderName", "bankAccountNumber", "bankIfscCode", "bankName",
];

/** PATCH /onboarding/draft body (onboardingDraftApi.persistOnboardingDraftStep). */
export const buildDraftFormData = (details, step, documents = null, resubmitModules = []) => {
  const form = new FormData();
  form.append("onboardingStep", step);
  form.append("phone", digits10(details.phone));
  form.append("countryCode", details.countryCode || "+91");
  for (const key of DRAFT_SCALARS) {
    if (details[key] == null || details[key] === "") continue;
    let value = details[key];
    if (key === "aadharNumber") value = normalizeAadhaar(value);
    if (key === "panNumber") value = String(value).trim().toUpperCase();
    form.append(key, String(value));
  }
  form.append("selectedModules", JSON.stringify(details.selectedModules || []));
  form.append("moduleVehicles", JSON.stringify(details.moduleVehicles || {}));
  const selections = buildModuleSelectionsPayload(details, resubmitModules);
  if (selections.length) form.append("moduleSelections", JSON.stringify(selections));
  for (const key of ["partnerAgreement", "termsAccepted", "privacyAccepted"]) {
    if (details[key] != null) form.append(key, details[key] ? "true" : "false");
  }
  for (const [key, value] of Object.entries(documents || {})) appendFile(form, key, value);
  return form;
};

const REGISTRATION_FIELDS = [
  "name", "phone", "email", "countryCode", "ref", "dateOfBirth", "address", "city", "state", "panNumber",
  "vehicleType", "vehicleNumber", "vehicleBrand", "vehicleModel", "drivingLicenseNumber", "drivingLicenseExpiry",
  "aadharNumber", "bankAccountHolderName", "bankAccountNumber", "bankIfscCode", "bankName",
  "emergencyContactName", "emergencyContactPhone",
];

/** POST /register or /onboarding/resubmit body (signupSubmit.buildRegistrationFormData). */
export const buildRegistrationFormData = (details, documents = {}, { resubmitModules = [], fcmToken = null } = {}) => {
  const form = new FormData();
  for (const key of REGISTRATION_FIELDS) {
    const val = details[key];
    if (val === undefined || val === null || String(val).trim() === "") continue;
    let out = String(val).trim();
    if (key === "aadharNumber") out = normalizeAadhaar(out);
    if (key === "phone" || key === "emergencyContactPhone") out = out.replace(/\D/g, "").slice(0, 15);
    if (["panNumber", "bankIfscCode", "drivingLicenseNumber", "vehicleNumber"].includes(key)) out = out.toUpperCase();
    if (out) form.append(key, out);
  }
  form.append("partnerAgreement", details.partnerAgreement ? "true" : "false");
  form.append("termsAccepted", details.termsAccepted ? "true" : "false");
  form.append("privacyAccepted", details.privacyAccepted ? "true" : "false");
  const selections = buildModuleSelectionsPayload(details, resubmitModules);
  if (selections.length) {
    form.append("moduleSelections", JSON.stringify(selections));
    form.append("modules", selections.map((item) => item.module).join(","));
    if (selections[0]?.vehicleConfigurationId) form.append("vehicleConfigurationId", selections[0].vehicleConfigurationId);
  }
  for (const [key, value] of Object.entries(documents || {})) appendFile(form, key, value);
  if (fcmToken) {
    form.append("fcmToken", fcmToken);
    form.append("platform", "mobile");
  }
  return form;
};

export const getFriendlyRegistrationError = (error) => {
  const raw = error?.data?.message || error?.data?.error || error?.message || "";
  if (/E11000 duplicate key error/i.test(raw)) {
    if (/vehicleNumber/i.test(raw)) return "This vehicle number is already registered.";
    if (/aadharNumber/i.test(raw)) return "This Aadhaar number is already registered.";
    if (/drivingLicense/i.test(raw)) return "This driving license is already registered.";
    if (/phone/i.test(raw)) return "This mobile number is already registered.";
    return "This account detail is already registered.";
  }
  return raw || "Failed to register. Please try again.";
};
