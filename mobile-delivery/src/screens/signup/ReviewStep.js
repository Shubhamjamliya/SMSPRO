// Port of Frontend/src/modules/DeliveryV2/pages/auth/SignupStepReview.jsx: summary, bank details,
// agreements, optional onboarding fee (Razorpay), then register (new) or resubmit (rejected).
import { router } from "expo-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import { createOnboardingFeeOrder, getOnboardingFees, registerPartner, resubmitModules as resubmitRequest } from "../../api/delivery";
import { Field, Page, PrimaryButton, SLATE, Text, goBack, toast } from "../../components/kit";
import { CheckRow, Notice, Section, Stepper } from "../../components/signup";
import { useAuth } from "../../context/AuthContext";
import { useSignup } from "../../context/SignupContext";
import { isLocalFile } from "../../lib/media";
import { openRazorpay } from "../../lib/razorpay";
import {
  ONBOARDING_STEPS,
  buildMultiModuleDocumentPlan,
  buildRegistrationFormData,
  documentLabels,
  findFirstIncompleteStep,
  getFriendlyRegistrationError,
  resolveVehicleRequirements,
  selectionsFor,
  syncPrimaryVehicleFields,
  validateBankReviewStep,
  validateDocumentsStep,
} from "../../lib/signupDraft";
import { colors } from "../../theme/tokens";

const AGREEMENTS = [
  { name: "partnerAgreement", label: "I agree to the Driver Partner Agreement" },
  { name: "termsAccepted", label: "I accept the Terms & Conditions", href: "/terms" },
  { name: "privacyAccepted", label: "I accept the Privacy Policy", href: "/privacy" },
];

function ReviewRow({ label, value }) {
  if (!value) return null;
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 6 }}>
      <Text style={{ fontSize: 12, color: SLATE[500] }}>{label}</Text>
      <Text style={{ fontSize: 14, fontWeight: "500", textAlign: "right", flexShrink: 1 }}>{value}</Text>
    </View>
  );
}

export default function ReviewStep() {
  const { updateOnboarding } = useAuth();
  const { loading, details, persistStep, modules, files, docMarkers, highlighted, resubmitModules, isResubmit } = useSignup();
  const [form, setForm] = useState(details);
  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [fee, setFee] = useState(null);
  const [payment, setPayment] = useState(null);
  const lock = useRef(false);

  useEffect(() => {
    if (loading || !modules.length) return;
    const synced = syncPrimaryVehicleFields(details);
    setForm(synced);
    const incomplete = findFirstIncompleteStep(synced, { modules });
    if (incomplete?.path === "/signup/documents") {
      toast.error(incomplete.message);
      router.replace(incomplete.path);
    }
  }, [loading, modules]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (isResubmit) return;
    getOnboardingFees()
      .then((fees) => fees?.DELIVERY_PARTNER && setFee(fees.DELIVERY_PARTNER))
      .catch(() => {});
  }, [isResubmit]);

  const { needsBank, needsPlate } = resolveVehicleRequirements(form, { modules });
  const plan = useMemo(() => buildMultiModuleDocumentPlan(selectionsFor(form, modules)), [form, modules]);
  const labels = useMemo(() => documentLabels(modules), [modules]);
  const summary = (resubmitModules.length ? (form.selectedModules || []).filter((k) => resubmitModules.includes(k)) : form.selectedModules || []).map((key) => {
    const pick = form.moduleVehicles?.[key] || {};
    return { key, label: modules.find((m) => m.key === key)?.label || key, ...pick };
  });
  const feeDue = Boolean(fee?.isActive && fee.price > 0 && !isResubmit);

  const set = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const runSubmit = async (pay) => {
    const docs = Object.fromEntries(Object.entries(files).filter(([, v]) => isLocalFile(v)));
    const body = buildRegistrationFormData(form, docs, { resubmitModules });
    if (pay && !isResubmit) {
      body.append("razorpayOrderId", pay.razorpayOrderId);
      body.append("razorpayPaymentId", pay.razorpayPaymentId);
      body.append("razorpaySignature", pay.razorpaySignature);
    }
    const result = isResubmit ? await resubmitRequest(body) : await registerPartner(body);
    toast.success("Submitted. Verification is in progress.");
    await updateOnboarding({
      needsRegistration: false,
      isRejected: false,
      enrollments: Array.isArray(result?.enrollments) ? result.enrollments : [],
      resubmitModules: [],
      resubmitReason: "",
      resubmitDocuments: [],
    });
    router.replace("/verification");
  };

  const handleSubmit = async () => {
    if (lock.current) return;
    const incomplete = findFirstIncompleteStep(form, { modules });
    if (incomplete) {
      toast.error(incomplete.message);
      router.replace(incomplete.path);
      return;
    }
    if ((form.selectedModules || []).length && !modules.length) {
      toast.error("Still loading document checklist. Please try again.");
      return;
    }
    const missingDocs = validateDocumentsStep({
      requiredFields: plan.requiredFields.map((f) => f.field),
      documents: files,
      uploadedDocs: docMarkers,
      labels,
    });
    if (Object.keys(missingDocs).length) {
      toast.error("Some documents are missing. Please upload them.");
      router.replace("/signup/documents");
      return;
    }
    const next = validateBankReviewStep(form, { modules });
    setErrors(next);
    if (Object.keys(next).length) {
      toast.error("Please complete bank details and agreements");
      return;
    }

    lock.current = true;
    setSubmitting(true);
    try {
      const cleaned = {
        ...form,
        bankAccountHolderName: (form.bankAccountHolderName || "").trim(),
        bankAccountNumber: (form.bankAccountNumber || "").replace(/\s/g, ""),
        bankIfscCode: (form.bankIfscCode || "").trim().toUpperCase(),
        bankName: (form.bankName || "").trim(),
      };
      try {
        await persistStep(cleaned, "review");
      } catch (err) {
        toast.error(err?.message || "Failed to save draft before submit");
        return;
      }

      let pay = payment;
      if (feeDue && !pay) {
        const order = await createOnboardingFeeOrder({
          role: "DELIVERY_PARTNER",
          name: cleaned.name || "Delivery Partner",
          phone: String(cleaned.phone || "").replace(/\D/g, "").slice(0, 15),
          email: cleaned.email || "",
        });
        if (!order) throw new Error("Failed to create onboarding payment order");
        if (!order.alreadyPaid && !order.bypassPayment) {
          if (!order.orderId) throw new Error("Failed to create onboarding payment order");
          if ((order.isMock || String(order.orderId).startsWith("mock_ord_")) && __DEV__) {
            pay = { razorpayOrderId: order.orderId, razorpayPaymentId: `mock_pay_${Date.now()}`, razorpaySignature: `mock_sig_${Date.now()}` };
          } else {
            try {
              const res = await openRazorpay({
                key: order.keyId,
                orderId: order.orderId,
                amount: Math.round(fee.price * 100),
                currency: order.currency || "INR",
                name: "Onboarding Fee Payment",
                description: `Onboarding fee for ${cleaned.name}`,
                prefill: { name: cleaned.name, email: cleaned.email, contact: cleaned.phone },
              });
              pay = { razorpayOrderId: res.razorpay_order_id, razorpayPaymentId: res.razorpay_payment_id, razorpaySignature: res.razorpay_signature };
            } catch (err) {
              toast.error(err.cancelled ? "Payment is required to complete signup." : err.message || "Payment failed. Please try again.");
              return;
            }
          }
          setPayment(pay);
        }
      }
      await runSubmit(pay);
    } catch (err) {
      toast.error(getFriendlyRegistrationError(err));
    } finally {
      lock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <Page
      title="Bank details & review"
      subtitle="Step 4 of 4 · Almost done"
      onBack={() => goBack("/signup/documents")}
      footer={
        <PrimaryButton
          title={submitting ? "Submitting…" : isResubmit ? "Resubmit for verification" : "Submit for verification"}
          disabled={submitting || loading}
          onPress={handleSubmit}
          style={{ minHeight: 52 }}
        />
      }
    >
      <Stepper step={4} steps={ONBOARDING_STEPS} />
      {isResubmit ? <Notice tone="orange">Your updated application will be sent for review again.</Notice> : null}

      <Section title="Review your application">
        <ReviewRow label="Name" value={form.name} />
        <ReviewRow label="Mobile" value={`${form.countryCode || "+91"} ${form.phone || ""}`} />
        <ReviewRow label="Address" value={[form.address, form.city, form.state].filter(Boolean).join(", ")} />
        {summary.length ? (
          summary.map((item) => (
            <View key={item.key}>
              <ReviewRow label={item.label} value={item.vehicleName || "Vehicle selected"} />
              {item.vehicleNumber ? <ReviewRow label={`${item.label} number`} value={[item.vehicleBrand, item.vehicleModel, item.vehicleNumber].filter(Boolean).join(" · ")} /> : null}
            </View>
          ))
        ) : (
          <ReviewRow label="Vehicle" value={form.vehicleType} />
        )}
        {!summary.length && needsPlate ? <ReviewRow label="Vehicle number" value={form.vehicleNumber} /> : null}
        <Pressable onPress={() => router.navigate("/signup/documents")} hitSlop={8} style={{ marginTop: 8 }}>
          <Text style={{ fontSize: 14, fontWeight: "600", color: colors.primary }}>Edit vehicle & documents</Text>
        </Pressable>
      </Section>

      <Section title={`Bank details${needsBank ? "" : " (optional)"}`}>
        <Field
          label="Account holder name"
          required={needsBank}
          highlighted={highlighted.has("bankAccountHolderName")}
          value={form.bankAccountHolderName}
          onChangeText={(v) => set("bankAccountHolderName", v.replace(/[^A-Za-z\s]/g, "").replace(/\s{2,}/g, " "))}
          placeholder="Name as in bank account"
          autoCapitalize="words"
          error={errors.bankAccountHolderName}
        />
        <Field
          label="Account number"
          required={needsBank}
          highlighted={highlighted.has("bankAccountNumber")}
          value={form.bankAccountNumber}
          onChangeText={(v) => set("bankAccountNumber", v.replace(/\D/g, "").slice(0, 18))}
          placeholder="9–18 digit account number"
          keyboardType="number-pad"
          error={errors.bankAccountNumber}
        />
        <Field
          label="IFSC code"
          required={needsBank}
          highlighted={highlighted.has("bankIfscCode")}
          value={form.bankIfscCode}
          onChangeText={(v) => set("bankIfscCode", v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 11))}
          placeholder="SBIN0001234"
          autoCapitalize="characters"
          error={errors.bankIfscCode}
        />
        <Field label="Bank name" optional value={form.bankName} onChangeText={(v) => set("bankName", v)} placeholder="e.g. State Bank of India" style={{ marginBottom: 0 }} />
      </Section>

      <Section title="Agreements">
        {AGREEMENTS.map((item) => (
          <CheckRow key={item.name} checked={Boolean(form[item.name])} onToggle={() => set(item.name, !form[item.name])} error={errors[item.name]}>
            <Text style={{ fontSize: 14, color: SLATE[700], lineHeight: 20 }}>
              {item.label} <Text style={{ color: colors.danger }}>*</Text>
              {item.href ? (
                <Text style={{ color: colors.primary, fontWeight: "600" }} onPress={() => router.push(item.href)}>  View</Text>
              ) : null}
            </Text>
            {errors[item.name] ? <Text style={{ color: "#EF4444", fontSize: 12, marginTop: 2 }}>{errors[item.name]}</Text> : null}
          </CheckRow>
        ))}
      </Section>

      {feeDue ? (
        <View style={{ borderRadius: 12, borderWidth: 1, borderColor: "#FFEDD5", backgroundColor: "#FFF7ED", padding: 12 }}>
          <Text style={{ color: "#7C2D12" }}>Onboarding fee: ₹{fee.price}</Text>
          {payment ? <Text style={{ fontSize: 12, color: "#C2410C", marginTop: 4 }}>Payment captured — tap Submit to finish.</Text> : null}
        </View>
      ) : null}
    </Page>
  );
}
