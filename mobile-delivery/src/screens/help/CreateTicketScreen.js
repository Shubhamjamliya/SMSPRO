// Port of Frontend/src/modules/DeliveryV2/pages/help/CreateSupportTicketV2.jsx.
import { router } from "expo-router";
import { Send } from "lucide-react-native";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { createSupportTicket } from "../../api/delivery";
import { Field, FieldLabel, Page, PrimaryButton, SLATE, Text, errorMessage, toast } from "../../components/kit";
import { colors } from "../../theme/tokens";

const CATEGORIES = [
  ["payment", "Payment"],
  ["order", "Order"],
  ["account", "Account"],
  ["technical", "Tech Issue"],
  ["other", "Other"],
];
const PRIORITIES = [
  ["low", "Low"],
  ["medium", "Medium"],
  ["high", "High"],
  ["urgent", "Urgent"],
];

function Options({ options, value, onChange }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
      {options.map(([key, label]) => {
        const on = value === key;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            style={{ borderRadius: 999, borderWidth: 1, borderColor: on ? colors.primary : SLATE[200], backgroundColor: on ? "#FFF7ED" : "#fff", paddingHorizontal: 14, paddingVertical: 8 }}
          >
            <Text style={{ fontSize: 12, fontWeight: "700", color: on ? "#9A3412" : SLATE[700] }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export default function CreateTicketScreen() {
  const [form, setForm] = useState({ subject: "", description: "", category: "other", priority: "medium" });
  const [loading, setLoading] = useState(false);
  const set = (key) => (value) => setForm((f) => ({ ...f, [key]: value }));

  const submit = async () => {
    if (form.subject.trim().length < 3) return toast.error("Subject too short");
    if (form.description.trim().length < 10) return toast.error("Description too short");
    setLoading(true);
    try {
      await createSupportTicket({ ...form, subject: form.subject.trim(), description: form.description.trim() });
      toast.success("Ticket raised successfully");
      router.back();
    } catch (err) {
      toast.error(errorMessage(err, "Failed to create ticket"));
    } finally {
      setLoading(false);
    }
    return undefined;
  };

  return (
    <Page title="Raise Ticket" backTo="/help/tickets" footer={<PrimaryButton title="Submit Ticket" loading={loading} onPress={submit} left={<Send size={16} color="#fff" />} />}>
      <Field label="Issue topic" value={form.subject} onChangeText={set("subject")} placeholder="Main subject of your concern" />
      <Field label="Detail description" value={form.description} onChangeText={set("description")} placeholder="Explain your issue here..." multiline inputStyle={{ minHeight: 140 }} />
      <FieldLabel label="Category" />
      <Options options={CATEGORIES} value={form.category} onChange={set("category")} />
      <FieldLabel label="Priority" />
      <Options options={PRIORITIES} value={form.priority} onChange={set("priority")} />
      <Text style={{ fontSize: 12, color: SLATE[400] }}>Our support team usually replies within 24 hours.</Text>
    </Page>
  );
}
