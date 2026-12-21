// Web contractor Login (/contractor/login). The backend takes the 10-digit number.
import { Redirect, router } from "expo-router";
import PhoneOtpLogin from "../../components/PhoneOtpLogin";
import { useAuth } from "../../context/AuthContext";
import c from "../../api/contractor";

const digits = (phone) => phone.replace(/\D/g, "").slice(-10);

export default function ContractorLogin() {
  const { ready, role, signIn } = useAuth();
  if (ready && role === "contractor") return <Redirect href="/contractor" />;
  return (
    <PhoneOtpLogin
      title="Contractor login"
      subtitle="We verify every contractor's licences before you receive work."
      requestOtp={(phone) => c.requestOtp(digits(phone))}
      verifyOtp={async (phone, otp) => {
        const d = await c.verifyOtp({ phone: digits(phone), otp });
        return { accessToken: d?.accessToken, refreshToken: d?.refreshToken, user: d?.contractor };
      }}
      onSuccess={async (s) => {
        await signIn("contractor", s);
        router.replace("/contractor");
      }}
    />
  );
}
