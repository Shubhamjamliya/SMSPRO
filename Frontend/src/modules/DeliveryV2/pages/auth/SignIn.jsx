import { useState, useEffect, useRef } from "react"
import { useNavigate, useLocation } from "react-router-dom"
import { deliveryAPI } from "@food/api"
import { clearModuleAuth } from "@food/utils/auth"
import { useCompanyName } from "@food/hooks/useCompanyName"
import {
  loadBusinessSettings,
  getCachedSettings,
  getAppFavicon,
  updateBrowserFavicon,
} from "@common/utils/businessSettings"
import { LoginShell, PhoneLoginCard } from "@common/components/auth/BrandLogin"
import { resetOnboardingClientStateForPhone } from "../../utils/signupSubmit"

export default function DeliverySignIn() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const location = useLocation()
  const phoneInputRef = useRef(null)
  const searchParams = new URLSearchParams(location.search)
  const referralCode = searchParams.get("ref") || ""

  const [formData, setFormData] = useState({
    phone: "",
    countryCode: "+91",
  })
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)

  useEffect(() => {
    const stored = sessionStorage.getItem("deliveryAuthData")
    if (stored) {
      try {
        const data = JSON.parse(stored)
        if (data.phone) {
          const phoneDigits = data.phone.replace("+91", "").trim()
          setFormData((prev) => ({ ...prev, phone: phoneDigits }))
        }
      } catch {
        /* ignore */
      }
    }
  }, [])

  useEffect(() => {
    const applyDeliveryBranding = () => {
      const deliveryFavicon = getAppFavicon("delivery")
      if (deliveryFavicon) updateBrowserFavicon(deliveryFavicon)
    }

    if (getCachedSettings()) {
      applyDeliveryBranding()
    } else {
      loadBusinessSettings().then(applyDeliveryBranding)
    }

    const handleSettingsUpdate = (event) => {
      const settings = event?.detail
      if (!settings) return
      const favicon = settings.deliveryFavicon?.url || settings.favicon?.url || ""
      if (favicon) updateBrowserFavicon(favicon)
    }

    window.addEventListener("businessSettingsUpdated", handleSettingsUpdate)
    return () => window.removeEventListener("businessSettingsUpdated", handleSettingsUpdate)
  }, [])

  useEffect(() => {
    if (typeof window === "undefined" || !window.visualViewport) return
    const update = () => {
      const vv = window.visualViewport
      const inset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop)
      setKeyboardInset(inset > 80 ? inset : 0)
    }
    update()
    window.visualViewport.addEventListener("resize", update)
    window.visualViewport.addEventListener("scroll", update)
    return () => {
      window.visualViewport.removeEventListener("resize", update)
      window.visualViewport.removeEventListener("scroll", update)
    }
  }, [])

  const validatePhone = (phone) => {
    if (!phone || phone.trim() === "") return "Phone number is required"
    const digitsOnly = phone.replace(/\D/g, "")
    if (digitsOnly.length < 7) return "Phone number must be at least 7 digits"
    if (digitsOnly.length !== 10) return "Phone number must be exactly 10 digits"
    return ""
  }

  const handleSendOTP = async () => {
    setError("")
    const phoneError = validatePhone(formData.phone)
    if (phoneError) {
      setError(phoneError)
      return
    }

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()

    try {
      setIsSending(true)
      clearModuleAuth("delivery")
      // Drop any previous account's onboarding cache before OTP for this phone
      resetOnboardingClientStateForPhone(formData.phone)
      await deliveryAPI.sendOTP(fullPhone, "login")

      sessionStorage.setItem(
        "deliveryAuthData",
        JSON.stringify({
          method: "phone",
          phone: fullPhone,
          isSignUp: false,
          purpose: "login",
          module: "delivery",
        })
      )

      if (referralCode) {
        sessionStorage.setItem("deliveryPendingReferralRef", referralCode)
      } else {
        sessionStorage.removeItem("deliveryPendingReferralRef")
      }

      navigate("/food/delivery/otp")
    } catch (err) {
      const message =
        err?.response?.data?.message ||
        err?.response?.data?.error ||
        err?.message ||
        "Failed to send OTP. Please try again."
      setError(message)
    } finally {
      setIsSending(false)
    }
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData({ ...formData, phone: value })
    if (error) setError(validatePhone(value))
  }

  const isValid = !validatePhone(formData.phone)

  return (
    <LoginShell companyName={companyName} keyboardInset={keyboardInset} footer={`© ${new Date().getFullYear()} ${companyName} Partner`}>
      <div className="delivery-animate-in">
        <PhoneLoginCard
          theme="delivery"
          subtitle="Sign in to your delivery partner account"
          phone={formData.phone}
          onPhoneChange={handlePhoneChange}
          onSubmit={handleSendOTP}
          error={error}
          loading={isSending}
          disabled={!isValid}
          inputRef={phoneInputRef}
          termsTo="/food/delivery/terms"
          privacyTo="/food/delivery/privacy"
          hideTerms={!!keyboardInset}
        />
      </div>
    </LoginShell>
  )
}
