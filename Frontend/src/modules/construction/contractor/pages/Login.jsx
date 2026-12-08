import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { ArrowLeft } from "lucide-react";
import contractorApi from "../services/contractorApi";
import { getOtpLength } from "@/core/firebase/phoneOtp";

// 6 digits when Firebase sends the OTP; otherwise the backend code (4+).
const MIN_OTP = getOtpLength(4);
import BackToVendorAppsButton from "@common/components/BackToVendorAppsButton";
import { LoginShell, LoginCard, LOGIN_LABEL, LOGIN_FIELD, LOGIN_INPUT, LOGIN_BUTTON } from "@common/components/auth/BrandLogin";
import { useCompanyName } from "@food/hooks/useCompanyName";
import { registerWebPushForCurrentModule } from "@/modules/Food/utils/firebaseMessaging";
import {
  setContractorAuth,
  setContractorPendingPhone,
  getContractorPendingPhone,
  hasContractorSession,
  getContractorUser,
} from "../utils/authContractor";

const errorMessage = (error, fallback) => error?.response?.data?.message || fallback;

/** Where a contractor belongs based on how far their registration has got. */
export const landingPathForContractor = (contractor) => {
  const status = String(contractor?.status || "").toLowerCase();
  if (status === "approved") return "/contractor/dashboard";
  if (status === "pending_approval") return "/contractor/status";
  return "/contractor/register";
};

export default function ContractorLogin() {
  const companyName = useCompanyName();
  const navigate = useNavigate();
  const [step, setStep] = useState("phone");
  const [phone, setPhone] = useState(getContractorPendingPhone() || "");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [devOtp, setDevOtp] = useState("");
  const otpRef = useRef(null);

  useEffect(() => {
    if (hasContractorSession()) {
      navigate(landingPathForContractor(getContractorUser()), { replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (step === "otp") otpRef.current?.focus();
  }, [step]);

  const digits = phone.replace(/\D/g, "").slice(-10);

  const sendOtp = async (e) => {
    e?.preventDefault();
    if (digits.length !== 10) {
      toast.error("Enter a valid 10-digit mobile number");
      return;
    }
    setBusy(true);
    try {
      const result = await contractorApi.requestOtp(digits);
      setContractorPendingPhone(digits);
      // The API returns the OTP outside production so testing does not depend
      // on SMS delivery. It is simply absent in production.
      if (result?.otp) setDevOtp(String(result.otp));
      setStep("otp");
      toast.success("OTP sent to your phone");
    } catch (error) {
      toast.error(errorMessage(error, "Could not send OTP"));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e?.preventDefault();
    if (otp.trim().length < MIN_OTP) {
      toast.error("Enter the OTP you received");
      return;
    }
    setBusy(true);
    try {
      const result = await contractorApi.verifyOtp({ phone: digits, otp: otp.trim() });
      setContractorAuth(result.accessToken, result.contractor, result.refreshToken);
      setContractorPendingPhone("");

      // Register for push now that a contractor token exists. Best-effort: a
      // contractor who declines the browser prompt, or whose browser cannot do
      // push at all, must still get all the way to their dashboard.
      registerWebPushForCurrentModule("/contractor").catch(() => {});

      toast.success(result.needsRegistration ? "Let's finish your registration" : "Welcome back");
      navigate(landingPathForContractor(result.contractor), { replace: true });
    } catch (error) {
      toast.error(errorMessage(error, "Could not verify OTP"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <LoginShell companyName={companyName} tagline="Contractor Partner">
      {step === "otp" ? (
        <button
          type="button"
          onClick={() => { setStep("phone"); setOtp(""); }}
          className="fixed left-3 top-3 z-50 inline-flex h-9 items-center gap-1.5 rounded-full bg-white px-3 text-sm font-medium text-slate-800 shadow-md"
        >
          <ArrowLeft className="h-4 w-4" /> Change number
        </button>
      ) : (
        <BackToVendorAppsButton />
      )}

      <LoginCard
        title="Contractor"
        accent="sign in"
        subtitle={
          step === "phone"
            ? "Get genuine construction enquiries, quote for them, and get paid on time."
            : `Enter the ${MIN_OTP}-digit code sent to ${digits}`
        }
      >
        {step === "phone" ? (
          <form onSubmit={sendOtp} className="space-y-5" noValidate>
            <div className="space-y-2">
              <label htmlFor="contractor-phone" className={LOGIN_LABEL}>Mobile number <span className="text-red-500">*</span></label>
              <div className={LOGIN_FIELD}>
                <span className="pl-4 pr-3 text-[15px] font-semibold text-slate-700">+91</span>
                <span className="w-px h-6 bg-slate-200" />
                <input
                  id="contractor-phone"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="tel"
                  maxLength={10}
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  placeholder="10-digit number"
                  className={LOGIN_INPUT}
                  disabled={busy}
                />
              </div>
            </div>

            <button type="submit" disabled={busy || digits.length !== 10} className={LOGIN_BUTTON}>
              {busy ? "Sending…" : "Send OTP"}
            </button>

            <p className="text-center text-xs leading-relaxed text-slate-500">
              We verify every contractor's licences before you receive work.
            </p>
          </form>
        ) : (
          <form onSubmit={verify} className="space-y-5" noValidate>
            <div className="space-y-2">
              <label htmlFor="contractor-otp" className={LOGIN_LABEL}>Verification code</label>
              <input
                id="contractor-otp"
                ref={otpRef}
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                placeholder="······"
                className={`${LOGIN_FIELD} w-full px-3 text-center text-lg font-semibold tracking-[0.4em] outline-none caret-[#E8732C]`}
                disabled={busy}
              />
            </div>

            {devOtp ? (
              <p className="rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-700">
                Test mode — your code is <strong>{devOtp}</strong>
              </p>
            ) : null}

            <button type="submit" disabled={busy || otp.length < MIN_OTP} className={LOGIN_BUTTON}>
              {busy ? "Verifying…" : "Verify and continue"}
            </button>

            <button
              type="button"
              onClick={sendOtp}
              disabled={busy}
              className="w-full py-1 text-center text-sm font-semibold text-[#E8732C] hover:underline disabled:text-slate-400"
            >
              Resend code
            </button>
          </form>
        )}
      </LoginCard>
    </LoginShell>
  );
}
