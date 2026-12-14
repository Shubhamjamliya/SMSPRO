// Phone → OTP login shared by every partner role (web seller/restaurant/vendor/contractor Auth
// pages). The role passes its own request / verify calls; verify returns {accessToken,
// refreshToken, user}, or null when it already routed elsewhere (registration, review). OTP length follows the backend default (4) unless EXPO_PUBLIC_OTP_LENGTH
// or the role passes `otpLength` (the service provider's backend sends 6 digits).
import { useState } from "react";
import { View } from "react-native";
import { Field, Page, PrimaryButton, SLATE, Text, errorMessage, toast } from "./kit";

const DEFAULT_OTP_LEN = Number(process.env.EXPO_PUBLIC_OTP_LENGTH) || 4;

export default function PhoneOtpLogin({ title, subtitle, requestOtp, verifyOtp, onSuccess, otpLength }) {
  const OTP_LEN = otpLength || DEFAULT_OTP_LEN;
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const fullPhone = `+91 ${phone}`;

  const send = async () => {
    if (phone.length !== 10) return toast.error("Enter your 10-digit mobile number.");
    setBusy(true);
    try {
      await requestOtp(fullPhone);
      toast.success("OTP sent.");
      setOtp("");
      setStep("otp");
    } catch (e) {
      toast.error(errorMessage(e, "Failed to send OTP."));
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (otp.length < OTP_LEN) return toast.error(`Enter the ${OTP_LEN}-digit OTP.`);
    setBusy(true);
    try {
      const session = await verifyOtp(fullPhone, otp);
      if (session === null) return;
      if (!session?.accessToken) throw new Error("Login succeeded but no access token was returned.");
      await onSuccess(session);
    } catch (e) {
      toast.error(errorMessage(e, "OTP verification failed."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title={title} backTo="/">
      <Text style={{ fontSize: 22, fontWeight: "800", marginTop: 12 }}>{step === "phone" ? "Log in with your phone" : "Enter the OTP"}</Text>
      <Text style={{ color: SLATE[500], marginTop: 6, marginBottom: 20 }}>
        {step === "phone" ? subtitle : `Sent to ${fullPhone}`}
      </Text>
      {step === "phone" ? (
        <>
          <Field
            label="Mobile number"
            value={phone}
            onChangeText={(v) => setPhone(v.replace(/\D/g, "").slice(0, 10))}
            keyboardType="phone-pad"
            placeholder="10-digit number"
            autoFocus
          />
          <PrimaryButton title="Send OTP" loading={busy} onPress={send} />
        </>
      ) : (
        <>
          <Field
            label="OTP"
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, OTP_LEN))}
            keyboardType="number-pad"
            placeholder={"•".repeat(OTP_LEN)}
            autoFocus
          />
          <PrimaryButton title="Verify & continue" loading={busy} onPress={verify} />
          <View style={{ flexDirection: "row", justifyContent: "space-between", marginTop: 16 }}>
            <Text style={{ color: SLATE[600], fontWeight: "600" }} onPress={() => setStep("phone")}>Change number</Text>
            <Text style={{ color: SLATE[600], fontWeight: "600" }} onPress={busy ? undefined : send}>Resend OTP</Text>
          </View>
        </>
      )}
    </Page>
  );
}
