// Port of Frontend/src/modules/DeliveryV2/pages/profile/ProfileBankV2.jsx: view / edit bank + PAN.
import { Pencil } from "lucide-react-native";
import { useEffect, useState } from "react";
import { ActivityIndicator, Pressable, TextInput, View } from "react-native";
import { getProfile, updateProfileDetails } from "../../api/delivery";
import { Page, PrimaryButton, SLATE, Text, errorMessage, toast, useLoad } from "../../components/kit";
import { colors } from "../../theme/tokens";

const FIELDS = [
  ["Account Holder", "accountHolderName"],
  ["Account Number", "accountNumber"],
  ["IFSC Code", "ifscCode"],
  ["Bank Name", "bankName"],
  ["PAN Number", "panNumber"],
];

const fromProfile = (p) => ({
  accountHolderName: p?.documents?.bankDetails?.accountHolderName || "",
  accountNumber: p?.documents?.bankDetails?.accountNumber || "",
  ifscCode: p?.documents?.bankDetails?.ifscCode || "",
  bankName: p?.documents?.bankDetails?.bankName || "",
  panNumber: p?.documents?.pan?.number || "",
});

export default function ProfileBankScreen() {
  const { data: profile, loading, refreshing, refresh } = useLoad(getProfile, []);
  const [form, setForm] = useState(fromProfile(null));
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile) setForm(fromProfile(profile));
  }, [profile]);

  const save = async () => {
    if (!form.accountNumber || !form.ifscCode) return toast.error("Missing mandatory fields");
    setSaving(true);
    try {
      await updateProfileDetails({
        documents: {
          bankDetails: {
            accountHolderName: form.accountHolderName,
            accountNumber: form.accountNumber,
            ifscCode: form.ifscCode.toUpperCase(),
            bankName: form.bankName,
          },
          pan: { number: form.panNumber.toUpperCase() },
        },
      });
      toast.success("Bank details updated");
      setEditing(false);
    } catch (err) {
      toast.error(errorMessage(err, "Update failed"));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <Page
      title="Bank Details"
      backTo="/profile"
      refreshing={refreshing}
      onRefresh={editing ? undefined : refresh}
      right={
        !editing && !loading ? (
          <Pressable onPress={() => setEditing(true)} style={{ padding: 8, borderRadius: 12, backgroundColor: "#FFF7ED" }} accessibilityLabel="Edit">
            <Pencil size={16} color={colors.primary} />
          </Pressable>
        ) : null
      }
      footer={editing ? <PrimaryButton title="Save Changes" loading={saving} onPress={save} /> : null}
    >
      {loading ? (
        <ActivityIndicator color={colors.primary} style={{ marginTop: 60 }} />
      ) : (
        FIELDS.map(([label, key]) => (
          <View key={key} style={{ backgroundColor: "#fff", borderRadius: 16, padding: 18, borderWidth: 1, borderColor: SLATE[100], marginBottom: 12 }}>
            <Text style={{ fontSize: 10, fontWeight: "900", color: SLATE[400], letterSpacing: 1.5, marginBottom: 8 }}>{label.toUpperCase()}</Text>
            {editing ? (
              <TextInput
                value={form[key]}
                onChangeText={(t) => {
                  let v = t;
                  if (key === "accountNumber") v = t.replace(/\D/g, "").slice(0, 18);
                  if (key === "ifscCode" || key === "panNumber") v = t.toUpperCase().replace(/[^A-Z0-9]/g, "");
                  setForm((f) => ({ ...f, [key]: v }));
                }}
                keyboardType={key === "accountNumber" ? "number-pad" : "default"}
                autoCapitalize={key === "ifscCode" || key === "panNumber" ? "characters" : "words"}
                cursorColor={colors.primary}
                style={{ backgroundColor: SLATE[50], borderWidth: 1, borderColor: SLATE[100], borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, fontWeight: "700", color: SLATE[900] }}
              />
            ) : (
              <Text style={{ fontSize: 14, fontWeight: "700" }}>{form[key] || "Not provided"}</Text>
            )}
          </View>
        ))
      )}
    </Page>
  );
}
