// Port of Frontend/src/modules/DeliveryV2/pages/auth/SignupStep1.jsx (personal + identity).
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { Field, Page, PrimaryButton, SLATE, Text, errorMessage, toast } from "../../components/kit";
import { DateField, Notice, Section, Stepper } from "../../components/signup";
import { useAuth } from "../../context/AuthContext";
import { useSignup } from "../../context/SignupContext";
import { ONBOARDING_STEPS, validatePersonalStep } from "../../lib/signupDraft";

export default function PersonalStep() {
  const { signOut } = useAuth();
  const { loading, details, persistStep, highlighted, isResubmit, rejectionReason } = useSignup();
  const [form, setForm] = useState(details);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!loading) setForm(details);
  }, [loading]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const onBack = async () => {
    if (router.canGoBack()) return router.back();
    await signOut();
    return router.replace("/login");
  };

  const submit = async () => {
    if (saving || loading) return;
    const next = validatePersonalStep(form);
    setErrors(next);
    if (Object.keys(next).length) return toast.error("Please fill personal details correctly");
    setSaving(true);
    try {
      await persistStep(
        {
          ...form,
          name: form.name.trim(),
          email: form.email?.trim() || "",
          aadharNumber: form.aadharNumber.replace(/\s/g, ""),
          panNumber: form.panNumber?.trim().toUpperCase() || "",
        },
        "address",
      );
      router.push("/signup/address");
    } catch (err) {
      toast.error(errorMessage(err, "Failed to save. Please try again."));
    } finally {
      setSaving(false);
    }
    return undefined;
  };

  const maxDob = new Date(new Date().setFullYear(new Date().getFullYear() - 18));

  return (
    <Page
      title={isResubmit ? "Edit & Resubmit" : "Partner Onboarding"}
      subtitle="Step 1 of 4 · Personal information"
      onBack={onBack}
      footer={<PrimaryButton title="Continue" loading={saving} disabled={loading} onPress={submit} style={{ minHeight: 52 }} />}
    >
      <Stepper step={1} steps={ONBOARDING_STEPS} />
      {loading ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, padding: 12, backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: SLATE[200], marginBottom: 16 }}>
          <ActivityIndicator size="small" />
          <Text style={{ color: SLATE[600] }}>Loading your onboarding draft…</Text>
        </View>
      ) : null}
      {rejectionReason ? (
        <Notice title="Rejection reason">
          <Text style={{ color: "#78350F", marginTop: 2 }}>{rejectionReason}</Text>
          <Text style={{ color: "#92400E", fontSize: 12, marginTop: 4 }}>
            Highlighted fields below need your attention. You can keep everything else unchanged.
          </Text>
        </Notice>
      ) : null}

      <Section title="Personal information">
        <Field
          label="Full name"
          required
          highlighted={highlighted.has("name")}
          value={form.name}
          onChangeText={(v) => set("name", v.replace(/[^A-Za-z\s]/g, "").replace(/\s{2,}/g, " "))}
          placeholder="As on Aadhaar"
          autoComplete="name"
          autoCapitalize="words"
          error={errors.name}
        />
        <Field label="Mobile number" value={`${form.countryCode} ${form.phone}`} editable={false} helper="Verified via OTP" />
        <Field
          label="Email"
          optional
          highlighted={highlighted.has("email")}
          value={form.email}
          onChangeText={(v) => set("email", v.replace(/\s/g, "").toLowerCase())}
          placeholder="you@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          autoComplete="email"
          error={errors.email}
        />
        <DateField
          label="Date of birth"
          required
          highlighted={highlighted.has("dateOfBirth")}
          value={form.dateOfBirth}
          onChange={(iso) => set("dateOfBirth", iso)}
          helper={`Born on or before ${maxDob.toLocaleDateString("en-IN")}`}
          error={errors.dateOfBirth}
          style={{ marginBottom: 0 }}
        />
      </Section>

      <Section title="Identity">
        <Field
          label="Aadhaar number"
          required
          highlighted={highlighted.has("aadharNumber")}
          value={form.aadharNumber}
          onChangeText={(v) => set("aadharNumber", v.replace(/\D/g, "").slice(0, 12).replace(/(\d{4})(?=\d)/g, "$1 "))}
          placeholder="XXXX XXXX XXXX"
          keyboardType="number-pad"
          error={errors.aadharNumber}
        />
        <Field
          label="PAN number"
          optional
          highlighted={highlighted.has("panNumber")}
          value={form.panNumber}
          onChangeText={(v) => set("panNumber", v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))}
          placeholder="ABCDE1234F"
          autoCapitalize="characters"
          error={errors.panNumber}
          style={{ marginBottom: 0 }}
        />
      </Section>
    </Page>
  );
}
