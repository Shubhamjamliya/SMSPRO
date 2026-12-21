import { sessionStorage, window } from "@/dom/browser";
import { useEffect, useRef, useState } from "react"
import { useNavigate } from "@/dom/router"
import { restaurantAPI } from "@/services/api"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import { LoginShell, PhoneLoginCard } from "@/modules/common/components/auth/BrandLogin"
import BackToVendorAppsButton from "@/modules/common/components/BackToVendorAppsButton"

const DEFAULT_COUNTRY_CODE = "+91"

export default function RestaurantLogin() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const phoneInputRef = useRef(null)

  const [formData, setFormData] = useState(() => {
    const saved = sessionStorage.getItem("restaurantLoginPhone")
    return { phone: saved || "", countryCode: DEFAULT_COUNTRY_CODE }
  })
  const [error, setError] = useState("")
  const [isSending, setIsSending] = useState(false)
  const [keyboardInset, setKeyboardInset] = useState(0)

  /* ── Keyboard inset (Flutter WebView safe) ── */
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
    if (!phone?.trim()) return "Phone number is required"
    const d = phone.replace(/\D/g, "")
    if (d.length !== 10) return "Enter a valid 10-digit mobile number"
    if (!["6", "7", "8", "9"].includes(d[0])) return "Invalid Indian mobile number"
    return ""
  }

  const handlePhoneChange = (e) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 10)
    setFormData((p) => ({ ...p, phone: value }))
    sessionStorage.setItem("restaurantLoginPhone", value)
    if (error) setError(validatePhone(value))
  }

  const handleSendOTP = async () => {
    const phoneError = validatePhone(formData.phone)
    setError(phoneError)
    if (phoneError) return

    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()
    try {
      setIsSending(true)
      await restaurantAPI.sendOTP(fullPhone, "login")
      sessionStorage.setItem("restaurantAuthData", JSON.stringify({ method: "phone", phone: fullPhone, isSignUp: false, module: "restaurant" }))
      navigate("/food/restaurant/otp")
    } catch (err) {
      setError(err?.response?.data?.message || err?.response?.data?.error || "Failed to send OTP. Please try again.")
    } finally {
      setIsSending(false)
    }
  }

  const isValid = !validatePhone(formData.phone)

  return (
    <LoginShell companyName={companyName} keyboardInset={keyboardInset}>
      {!keyboardInset && <BackToVendorAppsButton />}
      <PhoneLoginCard
        theme="restaurant"
        subtitle="Sign in to your restaurant partner account"
        phone={formData.phone}
        onPhoneChange={handlePhoneChange}
        onSubmit={handleSendOTP}
        error={error}
        loading={isSending}
        disabled={!isValid}
        inputRef={phoneInputRef}
        termsTo="/food/restaurant/terms"
        privacyTo="/food/restaurant/privacy"
        hideTerms={!!keyboardInset}
      />
    </LoginShell>
  )
}
