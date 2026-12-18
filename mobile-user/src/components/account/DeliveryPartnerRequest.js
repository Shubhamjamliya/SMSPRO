// Port of Frontend/src/modules/common/components/DeliveryPartnerRequest.jsx: the "Become as a
// Delivery Boy" form, and the status card once a request is on file. The parent calls ref.start().
import { ChevronDown, Truck, TriangleAlert } from "lucide-react-native";
import { useCallback, useEffect, useImperativeHandle, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, TextInput, View } from "react-native";
import { deleteRoleRequest, getMyRoleRequests, submitRoleRequest, updateRoleRequest } from "../../api";
import { Dialog, Text, toast } from "../ui";
import { inputFont } from "../ui/primitives";

const ROLE = "DELIVERY_BOY";
const ORANGE = "#FF6A00";

const EMPTY_FORM = {
  name: "",
  email: "",
  address: "",
  city: "",
  state: "",
  vehicleType: "bike",
  vehicleName: "",
  vehicleNumber: "",
  drivingLicenseNumber: "",
  panNumber: "",
  aadharNumber: "",
};

const VEHICLES = [
  ["bike", "Bike"],
  ["scooter", "Scooter"],
  ["bicycle", "Bicycle"],
  ["electric_bike", "Electric Bike"],
  ["car", "Car"],
];

const lettersOnly = (value) => value.replace(/[^a-zA-Z\s]/g, "");
const alphaNumUpper = (value) => value.toUpperCase().replace(/[^A-Z0-9]/g, "");
const formatAadhaar = (value) => value.replace(/\D/g, "").slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 ");

const STATUS = {
  PENDING: {
    label: "Pending",
    bg: "#fef3c6",
    border: "#fee685",
    fg: "#bb4d00",
    note: "Your request is under review by our administration. You can edit the details or delete the request.",
    noteColor: "#e17100",
  },
  APPROVED: {
    label: "Approved",
    bg: "#d0fae5",
    border: "#a4f4cf",
    fg: "#007a55",
    note: "Congratulations! Your onboarding request has been approved and activated.",
    noteColor: "#009966",
  },
  REJECTED: {
    label: "Rejected",
    bg: "#ffe4e6",
    border: "#ffccd3",
    fg: "#c70036",
    note: "Your request was rejected. You can delete this request to submit a new onboard application.",
    noteColor: "#ec003f",
  },
};

function Field({ label, required, style, multiline, children, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[{ flex: 1 }, style]}>
      <Text style={styles.label}>
        {label} {required ? <Text style={{ color: "#fb2c36", fontSize: 12 }}>*</Text> : null}
      </Text>
      {children || (
        <TextInput
          {...props}
          multiline={multiline}
          placeholderTextColor="#99a1af"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          style={[styles.input, inputFont, multiline && styles.textarea, focused && { borderColor: ORANGE }]}
        />
      )}
    </View>
  );
}

function VehicleSelect({ value, onChange }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable style={[styles.input, styles.select]} onPress={() => setOpen((v) => !v)} accessibilityRole="combobox">
        <Text style={styles.selectText}>{VEHICLES.find(([v]) => v === value)?.[1]}</Text>
        <ChevronDown size={16} color="#364153" />
      </Pressable>
      {open ? (
        <View style={styles.options}>
          {VEHICLES.map(([v, label]) => (
            <Pressable
              key={v}
              style={[styles.option, v === value && { backgroundColor: "#fff7ed" }]}
              onPress={() => {
                onChange(v);
                setOpen(false);
              }}
            >
              <Text style={styles.selectText}>{label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </>
  );
}

function ActionButton({ title, onPress, color = "#364153", border = "#e5e7eb", solid, disabled, busy, style }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      style={({ pressed }) => [
        styles.button,
        solid ? { backgroundColor: ORANGE } : { borderWidth: 1, borderColor: border, backgroundColor: "#fff" },
        (pressed || disabled) && { opacity: 0.6 },
        style,
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={solid ? "#fff" : color} /> : <Text style={[styles.buttonText, { color: solid ? "#fff" : color }]}>{title}</Text>}
    </Pressable>
  );
}

export default function DeliveryPartnerRequest({ ref, userProfile }) {
  const [requests, setRequests] = useState([]);
  const [formOpen, setFormOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [submitting, setSubmitting] = useState(false);

  const mine = requests.find((r) => r.role === ROLE) || null;
  const status = mine ? STATUS[mine.status] : null;

  const loadRequests = useCallback(async () => {
    try {
      const res = await getMyRoleRequests();
      setRequests(Array.isArray(res?.data) ? res.data : []);
    } catch {
      // The row still opens the form; submitting reports any real problem.
    }
  }, []);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const set = (key) => (value) => setForm((prev) => ({ ...prev, [key]: value }));

  useImperativeHandle(
    ref,
    () => ({
      start() {
        if (mine) {
          setStatusOpen(true);
          return;
        }
        setEditingId(null);
        // Start from what we already know about the customer.
        setForm((prev) => ({ ...prev, name: prev.name || userProfile?.name || "", email: prev.email || userProfile?.email || "" }));
        setFormOpen(true);
      },
    }),
    [mine, userProfile],
  );

  const edit = () => {
    const d = mine.details || {};
    setEditingId(mine._id || mine.id);
    setForm({
      ...Object.fromEntries(Object.keys(EMPTY_FORM).map((key) => [key, d[key] || EMPTY_FORM[key]])),
      aadharNumber: formatAadhaar(d.aadharNumber || ""),
    });
    setStatusOpen(false);
    setFormOpen(true);
  };

  const remove = () =>
    Alert.alert("Delete request?", "Are you sure you want to delete this role request?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          try {
            await deleteRoleRequest(mine._id || mine.id);
            toast.success("Role request deleted successfully!");
            setStatusOpen(false);
            loadRequests();
          } catch (err) {
            toast.error(err?.message || "Failed to delete role request.");
          }
        },
      },
    ]);

  const bicycle = form.vehicleType === "bicycle";
  const needsLicence = !bicycle && form.vehicleType !== "electric_bike";

  const submit = async () => {
    if (submitting) return;
    const aadhaar = form.aadharNumber.replace(/\s/g, "");
    const required = [form.name, form.email, form.address, form.city, form.state, form.panNumber, aadhaar];
    if (!bicycle) required.push(form.vehicleNumber);
    if (needsLicence) required.push(form.drivingLicenseNumber);
    if (required.some((v) => !v.trim())) {
      toast.error("Please fill in all required fields.");
      return;
    }
    if (aadhaar.length !== 12) {
      toast.error("Aadhaar Number must be exactly 12 digits.");
      return;
    }
    setSubmitting(true);
    try {
      const details = { ...form, aadharNumber: aadhaar };
      if (editingId) {
        await updateRoleRequest(editingId, details);
        toast.success("Your delivery partner request was updated successfully!");
      } else {
        await submitRoleRequest(ROLE, details);
        toast.success("Your delivery partner request was submitted successfully for approval!");
      }
      setEditingId(null);
      setFormOpen(false);
      loadRequests();
    } catch (err) {
      toast.error(err?.message || "Failed to submit request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <Dialog visible={statusOpen} onClose={() => setStatusOpen(false)} style={styles.dialog}>
        <View style={styles.statusHead}>
          <View style={styles.titleRow}>
            <TriangleAlert size={20} color={ORANGE} />
            <Text style={styles.title}>Request Submitted</Text>
          </View>
          <Text style={styles.statusDesc}>You have already submitted an onboarding request.</Text>
        </View>
        <View style={{ padding: 20, paddingTop: 0, gap: 16 }}>
          {status ? (
            <View style={styles.statusCard}>
              <View style={styles.between}>
                <Text style={styles.caps}>Role</Text>
                <Text style={styles.roleText}>Delivery Partner</Text>
              </View>
              <View style={styles.between}>
                <Text style={styles.caps}>Status</Text>
                <View style={[styles.chip, { backgroundColor: status.bg, borderColor: status.border }]}>
                  <Text style={[styles.chipText, { color: status.fg }]}>{status.label}</Text>
                </View>
              </View>
              <Text style={[styles.note, { color: status.noteColor }]}>{status.note}</Text>
            </View>
          ) : null}
          <View style={{ gap: 8 }}>
            {mine?.status === "PENDING" ? <ActionButton title="Edit Request" solid onPress={edit} /> : null}
            {["PENDING", "REJECTED"].includes(mine?.status) ? (
              <ActionButton title="Delete Request" color="#ec003f" border="#ffccd3" onPress={remove} />
            ) : null}
            <ActionButton title="Close" onPress={() => setStatusOpen(false)} />
          </View>
        </View>
      </Dialog>

      <Dialog visible={formOpen} onClose={() => !submitting && setFormOpen(false)} style={[styles.dialog, { maxHeight: "85%" }]}>
        <View style={styles.formHead}>
          <View style={styles.titleRow}>
            <Truck size={20} color={ORANGE} />
            <Text style={styles.title}>Become as a Delivery Boy</Text>
          </View>
          <Text style={styles.formDesc}>Submit your details to onboard as a delivery partner</Text>
        </View>
        <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
          <View style={styles.row}>
            <Field label="Full Name" required placeholder="Your full name" value={form.name} onChangeText={(v) => set("name")(lettersOnly(v))} />
            <Field
              label="Email"
              required
              placeholder="delivery@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              value={form.email}
              onChangeText={set("email")}
            />
          </View>
          <Field label="Address" required multiline placeholder="Complete home address" value={form.address} onChangeText={set("address")} />
          <View style={styles.row}>
            <Field label="City" required placeholder="City" value={form.city} onChangeText={(v) => set("city")(lettersOnly(v))} />
            <Field label="State" required placeholder="State" value={form.state} onChangeText={(v) => set("state")(lettersOnly(v))} />
          </View>
          <View style={styles.row}>
            <Field label="Vehicle Type" required>
              <VehicleSelect value={form.vehicleType} onChange={set("vehicleType")} />
            </Field>
            <Field label="Vehicle Name/Model" placeholder="E.g. Splendor, Activa" value={form.vehicleName} onChangeText={set("vehicleName")} />
          </View>
          <View style={styles.row}>
            <Field
              label="Vehicle Number"
              required={!bicycle}
              placeholder="E.g. MH12AB1234"
              autoCapitalize="characters"
              value={form.vehicleNumber}
              onChangeText={(v) => set("vehicleNumber")(v.toUpperCase())}
            />
            <Field
              label="Driving License No"
              required={needsLicence}
              placeholder="E.g. MH1220110012345"
              autoCapitalize="characters"
              value={form.drivingLicenseNumber}
              onChangeText={(v) => set("drivingLicenseNumber")(alphaNumUpper(v))}
            />
          </View>
          <View style={styles.row}>
            <Field
              label="PAN Number"
              required
              placeholder="ABCDE1234F"
              autoCapitalize="characters"
              value={form.panNumber}
              onChangeText={(v) => set("panNumber")(alphaNumUpper(v))}
            />
            <Field
              label="Aadhaar Number"
              required
              placeholder="12 digits"
              keyboardType="number-pad"
              value={form.aadharNumber}
              onChangeText={(v) => set("aadharNumber")(formatAadhaar(v))}
            />
          </View>
          <View style={[styles.row, { paddingTop: 12 }]}>
            <ActionButton title="Cancel" style={{ flex: 1 }} disabled={submitting} onPress={() => setFormOpen(false)} />
            <ActionButton title="Submit Request" solid style={{ flex: 1 }} busy={submitting} onPress={submit} />
          </View>
        </ScrollView>
      </Dialog>
    </>
  );
}

const styles = StyleSheet.create({
  dialog: { padding: 0, borderRadius: 16, overflow: "hidden" },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 18, lineHeight: 22, fontWeight: "700", color: "#101828" },
  statusHead: { padding: 20, paddingBottom: 12, alignItems: "center", gap: 8 },
  statusDesc: { fontSize: 14, color: "#6a7282", textAlign: "center" },
  statusCard: { padding: 16, borderRadius: 12, borderWidth: 1, borderColor: "#f3f4f6", backgroundColor: "rgba(249,250,251,0.5)", gap: 12 },
  between: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  caps: { fontSize: 12, fontWeight: "700", letterSpacing: 0.6, textTransform: "uppercase", color: "#99a1af" },
  roleText: { fontSize: 14, fontWeight: "600", color: "#1e2939" },
  chip: { paddingHorizontal: 10, paddingVertical: 2, borderRadius: 999, borderWidth: 1 },
  chipText: { fontSize: 12, fontWeight: "700" },
  note: { fontSize: 12, lineHeight: 16, fontWeight: "500" },
  formHead: { padding: 20, paddingBottom: 12, alignItems: "center", gap: 8, borderBottomWidth: 1, borderBottomColor: "#f3f4f6" },
  formDesc: { fontSize: 12, color: "#6a7282" },
  form: { padding: 20, gap: 16 },
  row: { flexDirection: "row", gap: 12 },
  label: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: "#364153", marginBottom: 4 },
  input: {
    minHeight: 38,
    borderWidth: 1,
    borderColor: "#e5e7eb",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: "#030712",
    backgroundColor: "#fff",
  },
  textarea: { minHeight: 58, textAlignVertical: "top" },
  select: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  selectText: { fontSize: 14, color: "#030712" },
  options: { marginTop: 4, borderWidth: 1, borderColor: "#e5e7eb", borderRadius: 8, overflow: "hidden", backgroundColor: "#fff" },
  option: { paddingHorizontal: 12, paddingVertical: 9 },
  button: { height: 38, borderRadius: 12, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  buttonText: { fontSize: 14, fontWeight: "600" },
});
