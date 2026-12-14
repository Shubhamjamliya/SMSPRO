// Web restaurant auth (Login / OTP / VerificationPending). After the OTP the server either signs
// the restaurant in, asks for registration (new number or an unfinished draft — resume at its
// step), reports a rejection (re-apply through onboarding), or refuses a pending one.
import { router, useLocalSearchParams } from "expo-router";
import { Card, Page, PrimaryButton, SLATE, Text, toast } from "../../components/kit";
import PhoneOtpLogin from "../../components/PhoneOtpLogin";
import { useAuth } from "../../context/AuthContext";
import r from "../../api/restaurant";

const digits = (p) => String(p || "").replace(/\D/g, "").slice(-10);

export function RestaurantLoginScreen() {
  const { signIn } = useAuth();
  return (
    <PhoneOtpLogin
      title="Restaurant login"
      subtitle="Use your restaurant's primary contact number. New numbers can register."
      requestOtp={(phone) => r.requestOtp(digits(phone))}
      verifyOtp={async (phone, otp) => {
        let res;
        try {
          res = await r.verifyOtp(digits(phone), otp);
        } catch (e) {
          if (/pending approval/i.test(e.message)) {
            router.replace({ pathname: "/restaurant/pending", params: { phone: digits(phone) } });
            return null;
          }
          throw e;
        }
        if (res?.needsRegistration) {
          router.replace({ pathname: "/restaurant/onboarding", params: { phone: digits(phone), step: String(res.resumeStep || 1) } });
          return null;
        }
        if (res?.isRejected) {
          toast.error(res.rejectionReason ? `Not approved: ${res.rejectionReason}` : "Your registration was not approved. Update and re-apply.");
          router.replace({ pathname: "/restaurant/onboarding", params: { phone: digits(phone) } });
          return null;
        }
        return { accessToken: res?.accessToken, refreshToken: res?.refreshToken, user: res?.user };
      }}
      onSuccess={async (s) => {
        await signIn("restaurant", s);
        router.replace("/restaurant");
      }}
    />
  );
}

export function RestaurantPendingScreen() {
  const { phone } = useLocalSearchParams();
  const { signOut } = useAuth();
  return (
    <Page title="Verification pending">
      <Card>
        <Text style={{ fontWeight: "800", fontSize: 18 }}>Your restaurant is under review</Text>
        <Text style={{ color: SLATE[600], marginTop: 8, lineHeight: 20 }}>
          {"The SMSPRO team is checking your documents. Once approved, log in with your number to start taking orders."}
        </Text>
        {phone ? <Text style={{ color: SLATE[500], marginTop: 8 }}>Registered number: {phone}</Text> : null}
        <PrimaryButton title="Back to login" style={{ marginTop: 14 }} onPress={async () => { await signOut(); router.replace("/restaurant/login"); }} />
      </Card>
    </Page>
  );
}
