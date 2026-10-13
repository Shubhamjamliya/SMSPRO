import React, { useMemo, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, ArrowRight, ShieldCheck, Store, KeyRound, X, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@food/components/ui/button";
import { useCompanyName } from "@food/hooks/useCompanyName";
import { cn } from "@/lib/utils";
import { useAuth } from "@core/context/AuthContext";
import { useSettings } from "@core/context/SettingsContext";
import { sellerApi } from "../services/sellerApi";
import {
  clearSellerOnboardingDraft,
  normalizeSellerDraftPhone,
  readSellerOnboardingDraft,
  writeSellerOnboardingDraft,
} from "../utils/onboardingDraft";
import {
  getAppLogo,
  getSellerLoginBanner,
  loadBusinessSettings,
} from "@common/utils/businessSettings"
import loginBg from "@food/assets/loginbanner.png";
import { enableAdminPoppins } from "@/shared/utils/adminFont";

const DEFAULT_COUNTRY_CODE = "+91";

export default function SellerAuth() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login } = useAuth();
  const companyName = useCompanyName();
  const { settings } = useSettings();
  const [step, setStep] = useState("phone");
  const [isLoading, setIsLoading] = useState(false);
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState(["", "", "", ""]);
  const [otpPhone, setOtpPhone] = useState("");
  const [focusedIndex, setFocusedIndex] = useState(null);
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

  const maskedPhone = useMemo(() => {
    if (phone.length < 4) return `${DEFAULT_COUNTRY_CODE} ${phone}`;
    return `${DEFAULT_COUNTRY_CODE} ${phone.slice(0, 2)}******${phone.slice(-2)}`;
  }, [phone]);


  const [logoUrl, setLogoUrl] = useState(() => getAppLogo('seller'))
  const [bannerUrl, setBannerUrl] = useState(() => {
    const banner = getSellerLoginBanner()
    return (banner && banner.url && banner.active) ? banner.url : loginBg
  })

  useEffect(() => {
    if (settings) {
      setLogoUrl(getAppLogo('seller'))
      const banner = getSellerLoginBanner()
      if (banner && banner.url && banner.active) {
        setBannerUrl(banner.url)
      } else {
        setBannerUrl(loginBg)
      }
    }
  }, [settings])

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        await loadBusinessSettings()
        const logo = getAppLogo('seller')
        if (logo) {
          setLogoUrl(logo)
        }
        const banner = getSellerLoginBanner()
        if (banner && banner.url && banner.active) {
          setBannerUrl(banner.url)
        } else {
          setBannerUrl(loginBg)
        }
      } catch (error) {
        console.warn("Failed to load business settings:", error)
      }
    }
    fetchSettings()

    const handleSettingsUpdate = async () => {
      await loadBusinessSettings()
      const logo = getAppLogo('seller')
      if (logo) {
        setLogoUrl(logo)
      }
      const banner = getSellerLoginBanner()
      if (banner && banner.url && banner.active) {
        setBannerUrl(banner.url)
      } else {
        setBannerUrl(loginBg)
      }
    }
    window.addEventListener('businessSettingsUpdated', handleSettingsUpdate)
    return () => window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate)
  }, [])

  useEffect(() => enableAdminPoppins(), [])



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
      setOtp(["", "", "", ""]);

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
    const code = otpValue || otp.join("").replace(/\D/g, "").slice(0, 4);
    if (code.length < 4) {
      toast.error("Enter the 4-digit OTP you received");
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
      setOtp(["", "", "", ""]);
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

    if (value && index < 3) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newOtp.every((digit) => digit !== "") && newOtp.length === 4) {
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
    const digits = pastedData.replace(/\D/g, "").slice(0, 4).split("");
    const newOtp = ["", "", "", ""];
    digits.forEach((digit, i) => {
      if (i < 4) {
        newOtp[i] = digit;
      }
    });
    setOtp(newOtp);
    if (digits.length === 4) {
      handleVerifyOtp(newOtp.join(""));
    } else {
      inputRefs.current[digits.length]?.focus();
    }
  };

  const isPhoneValid = phone.length === 10;

  return (
    <div className="min-h-screen w-full flex bg-white overflow-hidden admin-theme-scope seller-theme-scope">
      {/* Left Panel - Hero/Branding (Matches AdminLogin Left Panel) */}
      <div className="hidden md:flex md:w-1/2 lg:w-7/12 bg-neutral-950 text-white p-12 flex-col justify-between relative overflow-hidden">
        {/* Subtle background glow & grid */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-[#FF6A00]/20 rounded-full mix-blend-screen filter blur-3xl opacity-50 animate-pulse" />
          <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-orange-500/10 rounded-full mix-blend-screen filter blur-3xl opacity-30" />
          
          <div className="absolute inset-0" style={{ backgroundImage: 'radial-gradient(circle at 2px 2px, rgba(255,255,255,0.05) 1px, transparent 0)', backgroundSize: '32px 32px' }}></div>
        </div>

        <div className="relative z-10 flex items-center gap-3">
          <div className="p-2 bg-white/10 rounded-xl backdrop-blur-md border border-white/10">
            <Store className="h-8 w-8 text-white" />
          </div>
          <div>
            <h2 className="text-xl font-bold tracking-tight">{companyName || 'Seller Portal'}</h2>
            <p className="text-xs text-neutral-400 uppercase tracking-wider font-semibold">Merchant Partner Portal</p>
          </div>
        </div>

        <div className="relative z-10 max-w-xl">
          <h1 className="text-4xl lg:text-5xl font-bold tracking-tight leading-tight mb-6">
            Grow your <br/>
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#FF6A00] to-orange-400">
              store & sales
            </span>
          </h1>
          <p className="text-lg text-neutral-300 leading-relaxed mb-8">
            Access your seller dashboard to manage inventory, fulfill live orders, and review detailed financial reports from a single unified portal.
          </p>
          
          <div className="flex items-center gap-4 text-sm font-medium text-neutral-400">
            <div className="flex items-center gap-1.5">
              <div className="w-2 h-2 rounded-full bg-green-500"></div>
              Merchant Network Active
            </div>
            <div className="w-1 h-1 rounded-full bg-neutral-700"></div>
            <div>Secure Partner Access</div>
          </div>
        </div>

        <div className="relative z-10 text-xs text-neutral-500 font-medium">
          &copy; {new Date().getFullYear()} {companyName || 'App'}. All rights reserved.
        </div>
      </div>

      {/* Right Panel - Form (Matches AdminLogin Right Panel) */}
      <div className="flex-1 flex flex-col justify-between items-center p-6 md:p-12 relative min-h-screen md:min-h-0 bg-white overflow-y-auto">
        {/* Mobile Header (Only visible on small screens) */}
        <div className="md:hidden w-full flex justify-between items-center mb-6">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-neutral-900 rounded-lg">
              <Store className="h-5 w-5 text-white" />
            </div>
            <span className="font-bold text-lg text-neutral-900">{companyName || 'Seller Portal'}</span>
          </div>
          {step === "otp" && (
            <button
              onClick={() => { setStep("phone"); setOtp(["", "", "", ""]); setOtpPhone(""); }}
              className="p-2 rounded-lg text-neutral-600 hover:bg-neutral-100 transition-colors"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
        </div>

        <div className="w-full max-w-md my-auto">
          {/* Logo & Header */}
          <div className="text-center mb-8">
            <div className="mx-auto w-16 h-16 bg-neutral-50 rounded-2xl border border-neutral-100 flex items-center justify-center mb-6 shadow-xs">
              {logoUrl ? (
                <img
                  src={logoUrl}
                  alt="Logo"
                  className="w-10 h-10 object-contain"
                  onError={(e) => {
                    e.target.style.display = 'none';
                    if (e.target.nextSibling) e.target.nextSibling.style.display = 'block';
                  }}
                />
              ) : null}
              <Store className={cn("w-8 h-8 text-neutral-700", logoUrl ? "hidden" : "block")} />
            </div>

            <h2 className="text-2xl md:text-3xl font-bold text-neutral-900 tracking-tight">
              {step === "phone" ? "Seller Sign In" : "Verify OTP"}
            </h2>
            <p className="text-neutral-500 mt-2 text-sm">
              {step === "phone"
                ? "Enter your mobile number to access your seller dashboard"
                : `Enter the 4-digit code sent to ${maskedPhone}`}
            </p>
          </div>

          {/* Form */}
          {step === "phone" ? (
            <div className="space-y-5">
              <div className="space-y-1.5">
                <label className="text-sm font-medium text-neutral-700">Mobile Number</label>
                <div className="relative flex items-center">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
                    <span className="text-sm font-semibold text-neutral-600 select-none">
                      {DEFAULT_COUNTRY_CODE}
                    </span>
                  </div>
                  <input
                    type="tel"
                    maxLength={10}
                    inputMode="numeric"
                    placeholder="Enter 10-digit number"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))}
                    onKeyDown={(e) => e.key === 'Enter' && isPhoneValid && !isLoading && handleSendOtp()}
                    className="w-full h-12 pl-14 pr-4 bg-neutral-50/50 border border-neutral-200 rounded-xl text-base text-neutral-900 placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#FF6A00]/20 focus:border-[#FF6A00] transition-all"
                  />
                </div>
              </div>

              <Button
                onClick={handleSendOtp}
                disabled={!isPhoneValid || isLoading}
                className="w-full h-12 text-base font-semibold transition-all duration-200 mt-2 shadow-xs bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl"
              >
                {isLoading ? "Sending OTP..." : "Continue with OTP"}
                {!isLoading && <ArrowRight className="ml-2 h-5 w-5" />}
              </Button>
            </div>
          ) : (
            <div className="space-y-6">
              <div className="flex justify-center gap-3">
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
                    onFocus={() => setFocusedIndex(index)}
                    onBlur={() => setFocusedIndex(null)}
                    disabled={isLoading}
                    className={cn(
                      "w-12 h-14 bg-neutral-50/50 border rounded-xl text-center text-xl font-bold text-neutral-900 focus:outline-none transition-all duration-200",
                      focusedIndex === index
                        ? "border-[#FF6A00] ring-2 ring-[#FF6A00]/20 bg-white"
                        : "border-neutral-200"
                    )}
                  />
                ))}
              </div>

              <div className="space-y-3">
                <Button
                  onClick={() => handleVerifyOtp()}
                  disabled={isLoading || otp.join("").length < 4}
                  className="w-full h-12 text-base font-semibold transition-all duration-200 shadow-xs bg-neutral-900 hover:bg-neutral-800 text-white rounded-xl"
                >
                  {isLoading ? "Verifying..." : "Verify & Sign In"}
                  {!isLoading && <ArrowRight className="ml-2 h-5 w-5" />}
                </Button>

                <button
                  type="button"
                  onClick={() => { setStep("phone"); setOtp(["", "", "", ""]); setOtpPhone(""); }}
                  className="w-full py-2 text-xs font-semibold text-neutral-500 hover:text-neutral-800 transition-colors"
                >
                  Change Mobile Number
                </button>
              </div>
            </div>
          )}

          <div className="text-center pt-6">
            <p className="text-neutral-400 text-xs font-medium">
              By continuing, you agree to our{" "}
              <button
                type="button"
                onClick={() => navigate("/seller/terms")}
                className="bg-transparent border-0 p-0 text-[#FF6A00] font-semibold hover:underline cursor-pointer"
              >
                Terms of Service
              </button>
            </p>
          </div>
        </div>

        <div className="w-full text-center py-4">
          <p className="text-xs text-neutral-400">
            Secure Merchant Portal &bull; Protected Access
          </p>
        </div>
      </div>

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
                className="w-full h-14 bg-gradient-to-r from-primary to-[#E85D04] hover:from-[#E85D04] hover:to-primary text-white rounded-2xl font-black text-sm tracking-widest uppercase shadow-lg shadow-primary/20 active:scale-[0.98] transition-all"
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

      <style>{`
        @keyframes slideInLeft {
          from {
            opacity: 0;
            transform: translateX(-40px);
          }
          to {
            opacity: 1;
            transform: translateX(0);
          }
        }
      `}</style>
    </div>
  );
}