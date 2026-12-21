// Web service-provider login / signup / pending-approval (homeService vendor pages login.jsx,
// signup.jsx, PrivacyPolicyConsent, PendingApproval). One 6-digit OTP: an existing provider is
// signed in, a new number goes on to registration with the verification token the OTP returned.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { CheckSquare, Clock, Square } from "lucide-react-native";
import {
  Card, EmptyState, Field, Loader, Page, PrimaryButton, SLATE, Text, toast, useAction, useLoad, useRoleTheme,
} from "../../components/kit";
import PhoneOtpLogin from "../../components/PhoneOtpLogin";
import { useAuth } from "../../context/AuthContext";
import sp from "../../api/serviceProvider";

const digits = (p) => String(p || "").replace(/\D/g, "").slice(-10);
const ROLE = "service_provider";

export function SPLoginScreen() {
  const { signIn } = useAuth();
  return (
    <PhoneOtpLogin
      title="Service provider login"
      subtitle="Log in with your registered number. New numbers can register after the OTP."
      otpLength={6}
      requestOtp={(phone) => sp.sendOtp(digits(phone))}
      verifyOtp={async (phone, otp) => {
        const res = await sp.verifyLogin(digits(phone), otp);
        if (res?.isNewUser) {
          router.replace({ pathname: "/service-provider/signup", params: { phone: digits(phone), token: res.verificationToken } });
          return null;
        }
        if (res?.isWorker) {
          toast.error("This number belongs to a worker account. Worker login is not in this app yet.");
          return null;
        }
        if (String(res?.vendor?.adminApproval || "").toLowerCase() === "rejected") {
          toast.error(res.vendor.rejectedReason || "Your application has been rejected.");
          return null;
        }
        return { accessToken: res?.accessToken, refreshToken: res?.refreshToken, user: res?.vendor };
      }}
      onSuccess={async (s) => {
        await signIn(ROLE, s);
        router.replace("/service-provider");
      }}
    />
  );
}

const stripHtml = (html) => String(html || "").replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n\n").replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").trim();

function Check({ checked, onPress, children }) {
  const theme = useRoleTheme();
  const Icon = checked ? CheckSquare : Square;
  return (
    <Pressable onPress={onPress} style={{ flexDirection: "row", gap: 10, alignItems: "center", paddingVertical: 8 }}>
      <Icon size={22} color={checked ? theme.primary : SLATE[400]} />
      <View style={{ flex: 1 }}>{children}</View>
    </Pressable>
  );
}

export function SPSignupScreen() {
  const { phone, token } = useLocalSearchParams();
  const { signIn } = useAuth();
  const [f, setF] = useState({ name: "", businessName: "", alternatePhone: "", referralCode: "", professionIds: [] });
  const [agreed, setAgreed] = useState(false);
  const [busy, run] = useAction();
  const { data, loading } = useLoad(async () => {
    const [professions, policy] = await Promise.all([sp.getProfessions(), sp.getPrivacyPolicy().catch(() => null)]);
    return { professions, policy };
  });
  const set = (k) => (v) => setF((p) => ({ ...p, [k]: v }));
  const toggle = (id) => setF((p) => ({ ...p, professionIds: p.professionIds.includes(id) ? p.professionIds.filter((x) => x !== id) : [...p.professionIds, id] }));

  if (!phone || !token) {
    return (
      <Page title="Register" backTo="/service-provider/login">
        <EmptyState title="Verify your number first" detail="Start from the login screen; new numbers are taken to registration after the OTP." action={<PrimaryButton title="Go to login" onPress={() => router.replace("/service-provider/login")} />} />
      </Page>
    );
  }

  const submit = () => {
    const name = f.name.trim();
    if (!/^[a-zA-Z\s]{2,}$/.test(name)) return toast.error("Enter your full name (letters only).");
    const alt = digits(f.alternatePhone);
    if (f.alternatePhone && !/^[6-9]\d{9}$/.test(alt)) return toast.error("Alternate number must be a valid 10-digit mobile number.");
    if (alt && alt === phone) return toast.error("Alternate number cannot be the same as your phone number.");
    if (!f.professionIds.length) return toast.error("Select at least one profession.");
    if (data?.policy && !agreed) return toast.error("Please accept the privacy policy to continue.");
    run(async () => {
      const res = await sp.register({
        name,
        businessName: f.businessName.trim() || undefined,
        phone,
        alternatePhone: alt || undefined,
        professionIds: f.professionIds,
        professionId: f.professionIds[0],
        referralCode: f.referralCode.trim() || undefined,
        verificationToken: token,
      });
      if (!res?.accessToken) throw new Error(res?.message || "Registration failed.");
      await signIn(ROLE, { accessToken: res.accessToken, refreshToken: res.refreshToken, user: res.vendor });
      if (data?.policy) await sp.acceptPrivacyPolicy(data.policy.version).catch(() => {});
      toast.success("Registration successful! Now upload your documents.");
      router.replace("/service-provider");
    });
  };

  return (
    <Page title="Register as service provider" subtitle={`+91 ${phone}`} backTo="/service-provider/login">
      {loading && !data ? <Loader /> : (
        <>
          <Field label="Full name *" value={f.name} onChangeText={set("name")} placeholder="As on your ID" />
          <Field label="Business name" value={f.businessName} onChangeText={set("businessName")} placeholder="Optional" />
          <Field label="Alternate mobile number" value={f.alternatePhone} onChangeText={(v) => set("alternatePhone")(v.replace(/\D/g, "").slice(0, 10))} keyboardType="phone-pad" placeholder="Optional" />
          <Field label="Referral code" value={f.referralCode} onChangeText={(v) => set("referralCode")(v.toUpperCase())} autoCapitalize="characters" placeholder="Optional" />
          <Text style={{ fontSize: 13, fontWeight: "600", color: SLATE[700], marginBottom: 6 }}>Your professions *</Text>
          <Card style={{ paddingVertical: 4 }}>
            {(data?.professions || []).length === 0 ? <Text style={{ color: SLATE[500], paddingVertical: 8 }}>No professions are set up yet.</Text> : data.professions.map((p) => (
              <Check key={p._id} checked={f.professionIds.includes(p._id)} onPress={() => toggle(p._id)}>
                <Text style={{ fontWeight: "600" }}>{p.name || p.title}</Text>
              </Check>
            ))}
          </Card>
          {data?.policy ? (
            <Card style={{ marginTop: 14 }}>
              <Text style={{ fontWeight: "800" }}>{data.policy.title || "Privacy policy"}</Text>
              <Text style={{ color: SLATE[600], marginTop: 6, fontSize: 12, lineHeight: 18 }} numberOfLines={12}>{stripHtml(data.policy.content)}</Text>
              <Check checked={agreed} onPress={() => setAgreed((x) => !x)}>
                <Text>I have read and agree to the privacy policy</Text>
              </Check>
            </Card>
          ) : null}
          <PrimaryButton title="Register" loading={busy} onPress={submit} style={{ marginTop: 16 }} />
        </>
      )}
    </Page>
  );
}

export function SPPendingScreen({ onRefresh, refreshing }) {
  const { signOut } = useAuth();
  return (
    <Page title="Verification pending" onRefresh={onRefresh} refreshing={refreshing}>
      <Card style={{ alignItems: "center" }}>
        <Clock size={36} color={SLATE[400]} />
        <Text style={{ fontWeight: "800", fontSize: 18, marginTop: 10, textAlign: "center" }}>Your documents are under review</Text>
        <Text style={{ color: SLATE[600], marginTop: 8, lineHeight: 20, textAlign: "center" }}>
          {"The team is checking your documents. Pull down to refresh; once approved you'll go straight to your dashboard."}
        </Text>
      </Card>
      <PrimaryButton title="Log out" variant="outline" style={{ marginTop: 14 }} onPress={async () => { await sp.logout(); await signOut(); router.replace("/"); }} />
    </Page>
  );
}
