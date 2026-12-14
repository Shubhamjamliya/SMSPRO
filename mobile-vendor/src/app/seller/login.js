// Web seller Auth (/seller/auth).
import { Redirect, router } from "expo-router";
import PhoneOtpLogin from "../../components/PhoneOtpLogin";
import { useAuth } from "../../context/AuthContext";
import seller from "../../api/seller";

export default function SellerLogin() {
  const { ready, role, signIn } = useAuth();
  if (ready && role === "seller") return <Redirect href="/seller" />;
  return (
    <PhoneOtpLogin
      title="Seller login"
      subtitle="Use the number registered with your shop. New numbers start onboarding."
      requestOtp={(phone) => seller.requestOtp(phone)}
      verifyOtp={async (phone, otp) => {
        const d = await seller.verifyOtp(phone, otp);
        return { accessToken: d.accessToken, refreshToken: d.refreshToken, user: d.seller };
      }}
      onSuccess={async (s) => {
        await signIn("seller", s);
        router.replace("/seller");
      }}
    />
  );
}
