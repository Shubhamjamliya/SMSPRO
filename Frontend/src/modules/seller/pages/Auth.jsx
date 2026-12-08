import React, { useMemo, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, X } from "lucide-react";
import { toast } from "sonner";

import { useCompanyName } from "@food/hooks/useCompanyName";
import { useAuth } from "@core/context/AuthContext";
import { sellerApi } from "../services/sellerApi";
import {
  clearSellerOnboardingDraft,
  normalizeSellerDraftPhone,
  readSellerOnboardingDraft,
  writeSellerOnboardingDraft,
} from "../utils/onboardingDraft";
import { LoginShell, LoginCard, LOGIN_LABEL, LOGIN_FIELD, LOGIN_INPUT, LOGIN_OTP_BOX, LOGIN_BUTTON } from "@common/components/auth/BrandLogin";
import BackToVendorAppsButton from "@common/components/BackToVendorAppsButton";
import { enablePartnerTheme, SELLER_THEME } from "@/shared/theme/partnerTheme";
import { getOtpLength } from "@/core/firebase/phoneOtp";

// 6 digits when Firebase sends the OTP, 4 otherwise.
const OTP_LEN = getOtpLength(4);
const emptyOtp = () => Array(OTP_LEN).fill("");

const DEFAULT_COUNTRY_CODE = "+91";

export default function SellerAuth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const companyName = useCompanyName();
  const [step, setStep] = useState("phone");
  const [isLoading, setIsLoading] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState(emptyOtp);
  const [otpPhone, setOtpPhone] = useState("");
  const inputRefs = useRef([]);
  const [rejectionModalData, setRejectionModalData] = useState({
    isOpen: false,
    reason: "",
    userPayload: null
  });
  const nextSellerPath =
    typeof location.state?.from === "string" &&
      location.state.from.startsWith("/seller")
      ? location.state.from
      : "/seller";

  // Sign-in is routed outside SellerRoutes, so it switches the seller theme on itself.
  useEffect(() => enablePartnerTheme(SELLER_THEME), []);

  const maskedPhone = useMemo(() => {
    if (phone.length < 4) return `${DEFAULT_COUNTRY_CODE} ${phone}`;
    return `${DEFAULT_COUNTRY_CODE} ${phone.slice(0, 2)}******${phone.slice(-2)}`;
  }, [phone]);


  const validatePhone = (value) => {
    const digits = String(value || "").replace(/\D/g, "");
    if (digits.length !== 10) return "Enter a valid 10-digit mobile number";
    if (!["6", "7", "8", "9"].includes(digits[0])) return "Enter a valid Indian mobile number";
    return "";
  };

  const handleSendOtp = async () => {
    const validation = validatePhone(phone);
    if (validation) {
      toast.error(validation);
      return;
    }

    try {
      setIsLoading(true);
      const fullPhone = `${DEFAULT_COUNTRY_CODE} ${phone}`.trim();
      const response = await sellerApi.requestOtp(fullPhone);
      const payload = response?.data?.result || response?.data?.data || response?.data || {};
      const resolvedPhone = String(payload?.phone || fullPhone).trim();

      toast.success("OTP sent to your seller number.");
      setOtpPhone(resolvedPhone);
      setOtp(emptyOtp());

      setStep("otp");
      setTimeout(() => {
        inputRefs.current[0]?.focus();
      }, 100);
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to send OTP");
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (otpValue = null) => {
    const code = otpValue || otp.join("").replace(/\D/g, "").slice(0, OTP_LEN);
    if (code.length < OTP_LEN) {
      toast.error(`Enter the ${OTP_LEN}-digit OTP you received`);
      return;
    }

    try {
      setIsLoading(true);
      const verifyPhone = String(otpPhone || `${DEFAULT_COUNTRY_CODE} ${phone}`.trim()).trim();
      const response = await sellerApi.verifyOtp(verifyPhone, code);
      const data = response?.data?.result || response?.data?.data || response?.data || {};
      const accessToken = data?.accessToken || data?.token;
      const sellerUser = data?.seller || data?.user || data?.data?.seller || data?.data?.user;

      if (!accessToken) {
        throw new Error("Login succeeded but no access token was returned");
      }

      const userPayload = {
        ...sellerUser,
        name:
          sellerUser?.name ||
          "Seller",
        shopName:
          sellerUser?.shopName ||
          sellerUser?.name ||
          "Store",
        phone:
          sellerUser?.phone ||
          `${DEFAULT_COUNTRY_CODE} ${phone}`.trim(),
        email: sellerUser?.email || "",
        token: accessToken,
        role: "seller",
      };

      // Keep draft only for this phone; wipe any previous seller's onboarding draft.
      const draftPhone =
        normalizeSellerDraftPhone(sellerUser?.phone) ||
        normalizeSellerDraftPhone(phone);
      const matchingDraft = draftPhone
        ? readSellerOnboardingDraft(draftPhone)
        : null;
      clearSellerOnboardingDraft();
      if (matchingDraft) {
        writeSellerOnboardingDraft(matchingDraft);
      }

      if (sellerUser?.approvalStatus === "rejected") {
        setIsLoading(false);
        setRejectionModalData({
          isOpen: true,
          reason: sellerUser.approvalNotes || sellerUser.rejectionReason || "Your previous application was rejected. Please update your details and re-apply.",
          userPayload
        });
        return;
      }

      login(userPayload);
      toast.success(
        sellerUser?.approved === false
          ? "OTP verified. Continue your seller setup."
          : "Seller login successful",
      );
      navigate(
        sellerUser?.approved === false && sellerUser?.onboardingSubmitted !== true
          ? "/seller/onboarding"
          : nextSellerPath,
        { replace: true },
      );
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || "OTP verification failed");
      setOtp(emptyOtp());
    } finally {
      setIsLoading(false);
    }
  };

  const handleOtpChange = (index, value) => {
    if (value && !/^\d$/.test(value)) {
      return;
    }

    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);

    if (value && index < OTP_LEN - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newOtp.every((digit) => digit !== "") && newOtp.length === OTP_LEN) {
      handleVerifyOtp(newOtp.join(""));
    }
  };

  const handleOtpKeyDown = (index, e) => {
    if (e.key === "Backspace") {
      if (otp[index]) {
        const newOtp = [...otp];
        newOtp[index] = "";
        setOtp(newOtp);
      } else if (index > 0) {
        inputRefs.current[index - 1]?.focus();
        const newOtp = [...otp];
        newOtp[index - 1] = "";
        setOtp(newOtp);
      }
    }
  };

  const handleOtpPaste = (e) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text");
    const digits = pastedData.replace(/\D/g, "").slice(0, OTP_LEN).split("");
    const newOtp = emptyOtp();
    digits.forEach((digit, i) => {
      if (i < OTP_LEN) {
        newOtp[i] = digit;
      }
    });
    setOtp(newOtp);
    if (digits.length === OTP_LEN) {
      handleVerifyOtp(newOtp.join(""));
    } else {
      inputRefs.current[digits.length]?.focus();
    }
  };

  const isPhoneValid = phone.length === 10;

  const backToPhone = () => { setStep("phone"); setOtp(emptyOtp()); setOtpPhone(""); };

  return (
    <LoginShell companyName={companyName} tagline="Seller Partner" footer={`© ${new Date().getFullYear()} ${companyName} Seller Partner`}>
      {step === "phone" ? (
        <BackToVendorAppsButton />
      ) : (
        <button
          type="button"
          onClick={backToPhone}
          aria-label="Change number"
          className="fixed left-3 top-3 z-50 flex h-9 w-9 items-center justify-center rounded-full bg-white text-slate-800 shadow-md"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
      )}

      <LoginCard
        subtitle={step === "phone" ? "Sign in to your seller partner account" : `Enter the ${OTP_LEN}-digit code sent to ${maskedPhone}`}
      >
        {step === "phone" ? (
          <div className="space-y-5">
            <div className="space-y-2">
              <label htmlFor="seller-phone" className={LOGIN_LABEL}>
                Registered mobile number <span className="text-red-500">*</span>
              </label>
              <div className={LOGIN_FIELD}>
                <span className="pl-4 pr-3 text-[15px] font-semibold text-slate-700">{DEFAULT_COUNTRY_CODE}</span>
                <span className="w-px h-6 bg-slate-200" />
                <input
                  id="seller-phone"
                  type="tel"
                  maxLength={10}
                  inputMode="numeric"
                  placeholder="10-digit number"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                  className={LOGIN_INPUT}
                />
              </div>
            </div>

            <button type="button" onClick={handleSendOtp} disabled={!isPhoneValid || isLoading} className={LOGIN_BUTTON}>
              {isLoading ? "Processing..." : "Continue"}
            </button>
          </div>
        ) : (
          <div className="space-y-5">
            <div className="flex justify-center gap-2">
              {otp.map((digit, index) => (
                <input
                  key={index}
                  ref={(el) => (inputRefs.current[index] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleOtpChange(index, e.target.value)}
                  onKeyDown={(e) => handleOtpKeyDown(index, e)}
                  onPaste={index === 0 ? handleOtpPaste : undefined}
                  disabled={isLoading}
                  className={LOGIN_OTP_BOX}
                />
              ))}
            </div>

            <button type="button" onClick={() => handleVerifyOtp()} disabled={isLoading || otp.join("").length < OTP_LEN} className={LOGIN_BUTTON}>
              {isLoading ? "Verifying..." : "Verify Code"}
            </button>
          </div>
        )}

        <p className="mt-5 text-center text-xs text-slate-500 leading-relaxed">
          By logging in, you agree to our{" "}
          <button
            type="button"
            onClick={() => navigate("/seller/terms")}
            className="bg-transparent border-0 p-0 text-[#E8732C] font-semibold hover:underline cursor-pointer"
          >
            Terms &amp; Conditions
          </button>
        </p>
      </LoginCard>

      {rejectionModalData.isOpen && (
        <div className="fixed inset-0 bg-slate-950/65 backdrop-blur-md z-50 flex items-center justify-center p-4 animate-in fade-in duration-300">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-2xl border border-slate-100 transform transition-all duration-300 animate-in zoom-in-95 duration-300 flex flex-col font-sans">
            {/* Top Red Gradient Banner */}
            <div className="bg-gradient-to-r from-red-500 to-rose-600 px-6 py-8 text-center text-white relative">
              <div className="w-16 h-16 bg-white/20 rounded-2xl mx-auto flex items-center justify-center backdrop-blur-sm mb-3">
                <X className="w-8 h-8 text-white stroke-[3px]" />
              </div>
              <h3 className="text-xl font-black tracking-tight uppercase">Application Rejected</h3>
              <p className="text-white/80 text-xs font-semibold mt-1">Our review team has rejected your onboarding request.</p>
            </div>

            {/* Reason content */}
            <div className="p-6 space-y-4 flex-1">
              <div className="space-y-1">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Rejection Reason</span>
                <div className="bg-slate-50 border border-slate-100 rounded-2xl p-4 text-slate-700 text-sm font-medium italic relative overflow-hidden">
                  <span className="absolute -left-1 -top-2 text-7xl text-slate-200/50 pointer-events-none select-none font-serif">“</span>
                  <p className="relative z-10 leading-relaxed font-sans">{rejectionModalData.reason}</p>
                </div>
              </div>

              <div className="bg-amber-50/50 border border-amber-100 rounded-2xl p-4 flex gap-3">
                <div className="flex-1 text-xs text-amber-800 leading-relaxed font-medium">
                  <strong>Please note:</strong> Your previous details will be loaded so you can fix what admin rejected and re-submit. Onboarding fee is not charged again.
                </div>
              </div>
            </div>

            {/* Buttons */}
            <div className="px-6 pb-6 pt-2 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={() => {
                  if (rejectionModalData.userPayload) {
                    login(rejectionModalData.userPayload);
                    sessionStorage.setItem("sellerReonboard", "true");
                  }
                  setRejectionModalData({ isOpen: false, reason: "", userPayload: null });
                  navigate("/seller/onboarding", { replace: true });
                }}
                className="w-full h-14 bg-gradient-to-r from-primary to-orange-600 hover:from-orange-600 hover:to-primary text-white rounded-2xl font-black text-sm tracking-widest uppercase shadow-lg shadow-primary/20 active:scale-[0.98] transition-all"
              >
                Edit & Re-apply
              </button>
              <button
                type="button"
                onClick={() => setRejectionModalData({ isOpen: false, reason: "", userPayload: null })}
                className="w-full h-12 bg-slate-50 hover:bg-slate-100 text-slate-500 hover:text-slate-700 rounded-2xl font-bold text-sm tracking-wider transition-all"
              >
                Cancel / Go Back
              </button>
            </div>
          </div>
        </div>
      )}

    </LoginShell>
  );
}
