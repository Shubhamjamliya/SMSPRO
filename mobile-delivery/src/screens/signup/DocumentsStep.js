// Port of Frontend/src/modules/DeliveryV2/pages/auth/SignupStep2.jsx: pick services + a vehicle
// per service (admin Vehicle Configuration), driving licence, and the document checklist built
// from the picked vehicles (shared documents are uploaded once).
import { Image } from "expo-image";
import { router } from "expo-router";
import { Check } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { Field, Page, PrimaryButton, SLATE, Text, errorMessage, goBack, toast } from "../../components/kit";
import { DateField, DocumentUpload, Notice, Section, SharedDocumentRow, Stepper } from "../../components/signup";
import { useSignup } from "../../context/SignupContext";
import { isLocalFile } from "../../lib/media";
import {
  DOC_KEYS,
  ONBOARDING_STEPS,
  VEHICLE_OPTIONS,
  buildMultiModuleDocumentPlan,
  documentLabels,
  hasDocumentValue,
  isMotorizedVehicle,
  resolveIdentityRequirementsForVehicle,
  resolveVehicleRequirements,
  selectionsFor,
  syncPrimaryVehicleFields,
  validateAddressStep,
  validateDocumentsStep,
  validateVehicleStep,
} from "../../lib/signupDraft";
import { colors } from "../../theme/tokens";

const LEGACY_DOCS = ["profilePhoto", "aadharFront", "aadharBack"];
const LEGACY_MOTOR_DOCS = [...LEGACY_DOCS, "drivingLicenseFront", "drivingLicenseBack", "rcPhoto", "insurancePhoto"];

export default function DocumentsStep() {
  const { loading, details, persistStep, modules, configLoading, files, setFile, removeFile, docMarkers, highlighted, resubmitModules, rejectionReason } = useSignup();
  const [form, setForm] = useState(details);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    let next = details;
    // In resubmit mode only the flagged modules are editable/submittable.
    if (resubmitModules.length) {
      const filtered = (details.selectedModules || []).filter((key) => resubmitModules.includes(key));
      next = { ...details, selectedModules: filtered.length ? filtered : [...resubmitModules] };
    }
    setForm(next);
    if (Object.keys(validateAddressStep(details)).length) {
      toast.error("Complete address details first");
      router.replace("/signup/address");
    }
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const visibleModules = useMemo(
    () => (resubmitModules.length ? modules.filter((m) => resubmitModules.includes(m.key)) : modules),
    [modules, resubmitModules],
  );
  const hasConfigModules = visibleModules.length > 0;
  const { needsDl, needsPlate } = resolveVehicleRequirements(form, { modules });
  const labels = useMemo(() => documentLabels(modules), [modules]);
  const plan = useMemo(() => buildMultiModuleDocumentPlan(selectionsFor(form, modules)), [form, modules]);

  const documentFields = useMemo(() => {
    if (hasConfigModules) return plan.configuredFields.map((item) => ({ ...item, label: item.label || labels[item.field] || item.field }));
    const keys = isMotorizedVehicle(form.vehicleType) ? LEGACY_MOTOR_DOCS : LEGACY_DOCS;
    return keys.map((field) => ({ field, label: labels[field] || DOC_KEYS[field], required: true }));
  }, [hasConfigModules, plan, labels, form.vehicleType]);
  const requiredDocs = documentFields.filter((f) => f.required !== false).map((f) => f.field);

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };
  const clearErrors = (...keys) => setErrors((prev) => ({ ...prev, ...Object.fromEntries(keys.map((k) => [k, ""])) }));

  const toggleModule = (key) => {
    setForm((prev) => {
      const selected = prev.selectedModules || [];
      return { ...prev, selectedModules: selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key] };
    });
    clearErrors("selectedModules", `vehicle_${key}`);
  };

  const pickVehicle = (moduleKey, vehicle) => {
    setForm((prev) => ({
      ...prev,
      moduleVehicles: {
        ...(prev.moduleVehicles || {}),
        [moduleKey]: { ...(prev.moduleVehicles?.[moduleKey] || {}), vehicleConfigurationId: vehicle.id, vehicleName: vehicle.name },
      },
    }));
    clearErrors(`vehicle_${moduleKey}`, `vehicleNumber_${moduleKey}`, `vehicleBrand_${moduleKey}`, `vehicleModel_${moduleKey}`);
  };

  const setModuleField = (moduleKey, field, value) => {
    const next = field === "vehicleNumber" ? value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10) : value;
    setForm((prev) => ({
      ...prev,
      moduleVehicles: { ...(prev.moduleVehicles || {}), [moduleKey]: { ...(prev.moduleVehicles?.[moduleKey] || {}), [field]: next } },
    }));
    clearErrors(`${field}_${moduleKey}`);
  };

  const onPick = (key, file) => {
    setFile(key, file);
    clearErrors(key);
    toast.success(`${labels[key] || key} selected`);
  };

  const submit = async () => {
    if (saving) return;
    const vehicleErrors = validateVehicleStep(form, { modules });
    const docErrors = validateDocumentsStep({ requiredFields: requiredDocs, documents: files, uploadedDocs: docMarkers, labels });
    const next = { ...vehicleErrors, ...docErrors };
    setErrors(next);
    if (Object.keys(next).length) {
      return toast.error(Object.keys(vehicleErrors).length ? "Please complete vehicle details" : "Please upload required documents");
    }
    setSaving(true);
    try {
      const synced = syncPrimaryVehicleFields({
        ...form,
        vehicleNumber: (form.vehicleNumber || "").trim().toUpperCase(),
        vehicleBrand: (form.vehicleBrand || "").trim(),
        vehicleModel: (form.vehicleModel || "").trim(),
        drivingLicenseNumber: (form.drivingLicenseNumber || "").trim().toUpperCase(),
      });
      const moduleVehicles = {};
      for (const [key, pick] of Object.entries(synced.moduleVehicles || {})) {
        moduleVehicles[key] = {
          ...pick,
          vehicleNumber: String(pick?.vehicleNumber || "").trim().toUpperCase(),
          vehicleBrand: String(pick?.vehicleBrand || "").trim(),
          vehicleModel: String(pick?.vehicleModel || "").trim(),
        };
      }
      const uploads = Object.fromEntries(Object.entries(files).filter(([, v]) => isLocalFile(v)));
      await persistStep({ ...synced, moduleVehicles }, "review", uploads);
      router.push("/signup/review");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save. Please try again."));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const renderUpload = (item, key) => (
    <DocumentUpload
      key={key}
      docType={item.field}
      label={item.label}
      required={item.required !== false}
      alsoUsedBy={item.alsoUsedBy || []}
      file={files[item.field]}
      uploaded={docMarkers[item.field]}
      onPick={onPick}
      onRemove={removeFile}
      highlighted={highlighted.has(item.field)}
      error={errors[item.field]}
    />
  );

  return (
    <Page
      title="Vehicle & documents"
      subtitle="Step 3 of 4 · Vehicle & documents"
      onBack={() => goBack("/signup/address")}
      footer={<PrimaryButton title="Continue" loading={saving} disabled={loading} onPress={submit} style={{ minHeight: 52 }} />}
    >
      <Stepper step={3} steps={ONBOARDING_STEPS} />
      {rejectionReason ? <Notice>{rejectionReason}</Notice> : null}
      {resubmitModules.length ? (
        <Notice tone="orange">
          {`You are resubmitting your application for: ${resubmitModules.join(", ").replace(/-/g, " ")}. Review your details and update the rejected items.`}
        </Notice>
      ) : null}

      {hasConfigModules ? (
        <Section title="Where do you want to work?" subtitle="Select one or more services and your vehicle for each">
          {visibleModules.map((m) => {
            const selected = (form.selectedModules || []).includes(m.key);
            const pick = form.moduleVehicles?.[m.key];
            const vehicleDef = (m.vehicles || []).find((v) => v.id === pick?.vehicleConfigurationId);
            const showIdentity = pick?.vehicleConfigurationId && resolveIdentityRequirementsForVehicle(vehicleDef).needsPlate;
            return (
              <View key={m.key} style={[styles.module, selected ? styles.moduleOn : errors[`vehicle_${m.key}`] ? { borderColor: "#EF4444" } : null]}>
                <Pressable onPress={() => toggleModule(m.key)} style={styles.moduleHead}>
                  <Text style={{ fontSize: 14, fontWeight: "600", flex: 1 }}>{m.label || m.key}</Text>
                  <View style={[styles.check, selected && { backgroundColor: colors.primary, borderColor: colors.primary }]}>
                    {selected ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
                  </View>
                </Pressable>
                {selected ? (
                  <View style={{ paddingHorizontal: 12, paddingBottom: 12 }}>
                    <Text style={{ fontSize: 12, fontWeight: "500", color: SLATE[600], marginBottom: 8 }}>Choose vehicle</Text>
                    <View style={styles.vehicleGrid}>
                      {(m.vehicles || []).map((v) => {
                        const on = pick?.vehicleConfigurationId === v.id;
                        return (
                          <Pressable key={v.id} onPress={() => pickVehicle(m.key, v)} style={[styles.vehicle, on && styles.vehicleOn]}>
                            {v.icon ? <Image source={{ uri: v.icon }} style={{ width: 32, height: 32 }} contentFit="contain" /> : <Text style={{ fontSize: 20 }}>🚗</Text>}
                            <Text style={{ fontSize: 11, fontWeight: "600", color: on ? "#9A3412" : SLATE[700] }} numberOfLines={1}>{v.name}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    {errors[`vehicle_${m.key}`] ? <Text style={styles.err}>{errors[`vehicle_${m.key}`]}</Text> : null}
                    {showIdentity ? (
                      <View style={styles.identity}>
                        <Text style={{ fontSize: 12, fontWeight: "600", marginBottom: 10 }}>{`${m.label || m.key} · ${pick.vehicleName || "Vehicle"} details`}</Text>
                        <Field label="Brand" required value={pick.vehicleBrand || ""} onChangeText={(t) => setModuleField(m.key, "vehicleBrand", t)} placeholder="e.g. Honda" error={errors[`vehicleBrand_${m.key}`]} highlighted={highlighted.has("vehicleBrand")} />
                        <Field label="Model" required value={pick.vehicleModel || ""} onChangeText={(t) => setModuleField(m.key, "vehicleModel", t)} placeholder="e.g. Activa 6G" error={errors[`vehicleModel_${m.key}`]} highlighted={highlighted.has("vehicleModel")} />
                        <Field label="Vehicle number" required value={pick.vehicleNumber || ""} onChangeText={(t) => setModuleField(m.key, "vehicleNumber", t)} placeholder="MH12AB1234" autoCapitalize="characters" error={errors[`vehicleNumber_${m.key}`]} highlighted={highlighted.has("vehicleNumber")} style={{ marginBottom: 0 }} />
                      </View>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
          {errors.selectedModules ? <Text style={styles.err}>{errors.selectedModules}</Text> : null}
        </Section>
      ) : configLoading ? (
        <Section>
          <Text style={{ color: SLATE[500] }}>Loading vehicle options…</Text>
        </Section>
      ) : (
        <Section title="Vehicle">
          <View style={styles.vehicleGrid}>
            {VEHICLE_OPTIONS.map((v) => {
              const on = form.vehicleType === v.id;
              return (
                <Pressable
                  key={v.id}
                  onPress={() => {
                    setForm((prev) => ({ ...prev, vehicleType: v.id, ...(v.id === "bicycle" ? { vehicleNumber: "", drivingLicenseNumber: "", drivingLicenseExpiry: "" } : {}) }));
                    clearErrors("vehicleType");
                  }}
                  style={[styles.vehicle, { minHeight: 88 }, on && styles.vehicleOn]}
                >
                  <Text style={{ fontSize: 24 }}>{v.icon}</Text>
                  <Text style={{ fontSize: 13, fontWeight: "600", color: on ? "#9A3412" : SLATE[700] }}>{v.label}</Text>
                </Pressable>
              );
            })}
          </View>
          {errors.vehicleType ? <Text style={styles.err}>{errors.vehicleType}</Text> : null}
          {form.vehicleType === "bicycle" ? (
            <Text style={{ fontSize: 12, color: SLATE[500], backgroundColor: SLATE[50], borderRadius: 8, padding: 10, marginTop: 10 }}>
              Bicycle partners do not need RC, insurance, or a driving license.
            </Text>
          ) : null}
        </Section>
      )}

      {(hasConfigModules && needsDl) || (!hasConfigModules && (needsPlate || needsDl)) ? (
        <Section
          title={hasConfigModules ? "Driving license" : "Vehicle details"}
          subtitle={hasConfigModules ? "Your license is shared across all selected services." : "Enter once — used for all selected services. Document photos are uploaded separately below."}
        >
          {!hasConfigModules && needsPlate ? (
            <>
              <Field label="Vehicle brand" required value={form.vehicleBrand} onChangeText={(t) => set("vehicleBrand", t)} placeholder="e.g. Honda" error={errors.vehicleBrand} />
              <Field label="Vehicle model" required value={form.vehicleModel} onChangeText={(t) => set("vehicleModel", t)} placeholder="e.g. Activa 6G" error={errors.vehicleModel} />
              <Field label="Vehicle number" required value={form.vehicleNumber} onChangeText={(t) => set("vehicleNumber", t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} placeholder="MH12AB1234" autoCapitalize="characters" error={errors.vehicleNumber} />
            </>
          ) : null}
          {needsDl ? (
            <>
              <Field
                label="Driving license number"
                required
                highlighted={highlighted.has("drivingLicenseNumber")}
                value={form.drivingLicenseNumber}
                onChangeText={(t) => set("drivingLicenseNumber", t.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 16))}
                placeholder="MH1220110012345"
                autoCapitalize="characters"
                error={errors.drivingLicenseNumber}
              />
              <DateField
                label="License expiry"
                required
                highlighted={highlighted.has("drivingLicenseExpiry")}
                value={form.drivingLicenseExpiry}
                onChange={(iso) => set("drivingLicenseExpiry", iso)}
                error={errors.drivingLicenseExpiry}
                style={{ marginBottom: 0 }}
              />
            </>
          ) : null}
        </Section>
      ) : null}

      <View style={{ paddingHorizontal: 4, marginBottom: 10 }}>
        <Text style={{ fontSize: 16, fontWeight: "700" }}>Documents</Text>
        <Text style={{ fontSize: 12, color: SLATE[500], marginTop: 2 }}>
          {plan.groups.length > 1 ? "Grouped by service. Shared documents are uploaded once and reused." : "Based on your selected vehicle. Mandatory fields are marked *"}
        </Text>
      </View>
      {documentFields.length === 0 ? (
        <Text style={styles.emptyDocs}>
          {hasConfigModules ? "Select a service and vehicle above to load its document checklist." : "Select a vehicle above to see the required documents."}
        </Text>
      ) : hasConfigModules ? (
        plan.groups.map((group) => (
          <View key={group.moduleKey} style={styles.group}>
            <View style={styles.groupHead}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 14, fontWeight: "700" }} numberOfLines={1}>{group.moduleLabel}</Text>
                <Text style={{ fontSize: 11, color: SLATE[500] }} numberOfLines={1}>Vehicle: {group.vehicleName}</Text>
              </View>
              <Text style={{ fontSize: 10, fontWeight: "700", color: SLATE[400] }}>{group.fields.filter((f) => f.required !== false).length} REQUIRED</Text>
            </View>
            <View style={{ padding: 12 }}>
              {group.fields.map((item) =>
                item.sharedFrom ? (
                  <SharedDocumentRow
                    key={`${group.moduleKey}-${item.field}`}
                    label={item.label || labels[item.field]}
                    required={item.required !== false}
                    sharedFrom={item.sharedFrom}
                    hasUpload={hasDocumentValue(files[item.field], docMarkers[item.field])}
                    highlighted={highlighted.has(item.field)}
                  />
                ) : (
                  renderUpload({ ...item, label: item.label || labels[item.field] }, `${group.moduleKey}-${item.field}`)
                ),
              )}
            </View>
          </View>
        ))
      ) : (
        documentFields.map((item) => renderUpload(item, item.field))
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  module: { borderRadius: 12, borderWidth: 2, borderColor: SLATE[200], backgroundColor: "#fff", marginBottom: 12 },
  moduleOn: { borderColor: colors.primary, backgroundColor: "rgba(255,247,237,0.6)" },
  moduleHead: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 12, paddingVertical: 12 },
  check: { width: 20, height: 20, borderRadius: 6, borderWidth: 2, borderColor: SLATE[300], backgroundColor: "#fff", alignItems: "center", justifyContent: "center" },
  vehicleGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  vehicle: { width: "31%", flexGrow: 1, minHeight: 72, borderRadius: 12, borderWidth: 2, borderColor: SLATE[200], backgroundColor: "#fff", alignItems: "center", justifyContent: "center", gap: 4, padding: 8 },
  vehicleOn: { borderColor: colors.primary, backgroundColor: "#FFF7ED" },
  identity: { marginTop: 12, borderRadius: 12, borderWidth: 1, borderColor: "#FFEDD5", backgroundColor: "#fff", padding: 12 },
  err: { color: "#EF4444", fontSize: 12, marginTop: 6 },
  emptyDocs: { fontSize: 14, color: SLATE[500], backgroundColor: "#fff", borderWidth: 1, borderColor: SLATE[100], borderRadius: 12, padding: 12 },
  group: { borderRadius: 16, borderWidth: 1, borderColor: SLATE[200], backgroundColor: "#fff", overflow: "hidden", marginBottom: 14 },
  groupHead: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: SLATE[100], backgroundColor: SLATE[50] },
});
