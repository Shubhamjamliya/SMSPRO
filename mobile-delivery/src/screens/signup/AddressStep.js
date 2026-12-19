// Port of Frontend/src/modules/DeliveryV2/pages/auth/SignupStepAddress.jsx.
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { View } from "react-native";
import { Field, Page, PrimaryButton, errorMessage, goBack, toast } from "../../components/kit";
import { Section, Stepper } from "../../components/signup";
import { useSignup } from "../../context/SignupContext";
import { ONBOARDING_STEPS, validateAddressStep, validatePersonalStep } from "../../lib/signupDraft";

export default function AddressStep() {
  const { loading, details, persistStep, highlighted } = useSignup();
  const [form, setForm] = useState(details);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (loading) return;
    setForm(details);
    if (Object.keys(validatePersonalStep(details)).length || !details.phone) {
      toast.error("Complete personal details first");
      router.replace("/signup");
    }
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const submit = async () => {
    if (saving || loading) return;
    const next = validateAddressStep(form);
    setErrors(next);
    if (Object.keys(next).length) return toast.error("Please complete address and contact details");
    setSaving(true);
    try {
      await persistStep(
        {
          ...form,
          address: form.address.trim(),
          city: form.city.trim(),
          state: form.state.trim(),
          emergencyContactName: form.emergencyContactName.trim(),
          emergencyContactPhone: form.emergencyContactPhone.replace(/\D/g, "").slice(0, 10),
        },
        "documents",
      );
      router.push("/signup/documents");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save. Please try again."));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  return (
    <Page
      title="Address & contact"
      subtitle="Step 2 of 4 · Where we can reach you"
      onBack={() => goBack("/signup")}
      footer={<PrimaryButton title="Continue" loading={saving} disabled={loading} onPress={submit} style={{ minHeight: 52 }} />}
    >
      <Stepper step={2} steps={ONBOARDING_STEPS} />
      <Section title="Address">
        <Field
          label="Full address"
          required
          multiline
          highlighted={highlighted.has("address")}
          value={form.address}
          onChangeText={(v) => set("address", v)}
          placeholder="House / street / landmark"
          error={errors.address}
        />
        <View style={{ flexDirection: "row", gap: 12 }}>
          <Field label="City" required style={{ flex: 1, marginBottom: 0 }} highlighted={highlighted.has("city")} value={form.city} onChangeText={(v) => set("city", v)} placeholder="City" error={errors.city} />
          <Field label="State" required style={{ flex: 1, marginBottom: 0 }} highlighted={highlighted.has("state")} value={form.state} onChangeText={(v) => set("state", v)} placeholder="State" error={errors.state} />
        </View>
      </Section>
      <Section title="Emergency contact">
        <Field
          label="Name"
          required
          highlighted={highlighted.has("emergencyContactName")}
          value={form.emergencyContactName}
          onChangeText={(v) => set("emergencyContactName", v.replace(/[^A-Za-z\s]/g, "").replace(/\s{2,}/g, " "))}
          placeholder="Contact person name"
          autoCapitalize="words"
          error={errors.emergencyContactName}
        />
        <Field
          label="Mobile number"
          required
          highlighted={highlighted.has("emergencyContactPhone")}
          value={form.emergencyContactPhone}
          onChangeText={(v) => set("emergencyContactPhone", v.replace(/\D/g, "").slice(0, 10))}
          placeholder="10-digit mobile"
          keyboardType="phone-pad"
          error={errors.emergencyContactPhone}
          style={{ marginBottom: 0 }}
        />
      </Section>
    </Page>
  );
}
