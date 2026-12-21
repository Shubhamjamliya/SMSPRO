// @native
import { sessionStorage, window } from "@/dom/browser";
import { Br, Button as ElButton, Div, H1, H2, P, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { Form } from "@/dom/forms";
import { useState, useEffect } from "react"
import { useNavigate } from "@/dom/router"
import { Phone, User, AlertCircle, Loader2, UtensilsCrossed } from "@/dom/lucide"
import { restaurantAPI } from "@/services/api"
import { Card, CardHeader, CardTitle, CardContent, CardDescription } from "@/modules/Food/components/ui/card"
import { Button } from "@/modules/Food/components/ui/button"
import { Input } from "@/modules/Food/components/ui/input"
import { Label } from "@/modules/Food/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/modules/Food/components/ui/select"
import loginBg from "@/modules/Food/assets/loginbanner.png"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import { loadBusinessSettings, getAppLogo, getRestaurantLoginBanner } from "@/modules/common/utils/businessSettings"

const countryCodes = [
  { code: "+91", country: "IN", flag: "🇮🇳" },
]

export default function RestaurantSignup() {
  const navigate = useNavigate()
  const companyName = useCompanyName()
  const [logoUrl, setLogoUrl] = useState(() => getAppLogo('restaurant'))
  const [bannerUrl, setBannerUrl] = useState(() => {
    const banner = getRestaurantLoginBanner()
    return (banner && banner.url && banner.active) ? banner.url : loginBg
  })

  useEffect(() => {
    const fetchSettings = async () => {
      try {
        await loadBusinessSettings()
        const logo = getAppLogo('restaurant')
        if (logo) {
          setLogoUrl(logo)
        }
        const banner = getRestaurantLoginBanner()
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
      const logo = getAppLogo('restaurant')
      if (logo) {
        setLogoUrl(logo)
      }
      const banner = getRestaurantLoginBanner()
      if (banner && banner.url && banner.active) {
        setBannerUrl(banner.url)
      } else {
        setBannerUrl(loginBg)
      }
    }
    window.addEventListener('businessSettingsUpdated', handleSettingsUpdate)
    return () => window.removeEventListener('businessSettingsUpdated', handleSettingsUpdate)
  }, [])
  const [formData, setFormData] = useState({
    phone: "",
    countryCode: "+91",
    name: "",
  })
  const [errors, setErrors] = useState({
    phone: "",
    name: "",
  })
  const [isLoading, setIsLoading] = useState(false)
  const [apiError, setApiError] = useState("")

  const validatePhone = (phone) => {
    if (!phone.trim()) {
      return "Phone number is required"
    }
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, "")
    const phoneRegex = /^\d{7,15}$/
    if (!phoneRegex.test(cleanPhone)) {
      return "Phone number must be 7-15 digits"
    }
    return ""
  }

  const validateName = (name) => {
    if (!name.trim()) {
      return "Restaurant name is required"
    }
    if (name.trim().length < 2) {
      return "Restaurant name must be at least 2 characters"
    }
    if (name.trim().length > 50) {
      return "Restaurant name must be less than 50 characters"
    }
    return ""
  }

  const handleChange = (e) => {
    const { name, value } = e.target
    setFormData({
      ...formData,
      [name]: value,
    })

    // Real-time validation
    if (name === "phone") {
      setErrors({ ...errors, phone: validatePhone(value) })
    } else if (name === "name") {
      setErrors({ ...errors, name: validateName(value) })
    }
  }

  const handleCountryCodeChange = (value) => {
    setFormData({
      ...formData,
      countryCode: value,
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    setIsLoading(true)
    setApiError("")

    // Validate
    let hasErrors = false
    const newErrors = { phone: "", name: "" }

    const phoneError = validatePhone(formData.phone)
    newErrors.phone = phoneError
    if (phoneError) hasErrors = true

    const nameError = validateName(formData.name)
    newErrors.name = nameError
    if (nameError) hasErrors = true

    setErrors(newErrors)

    if (hasErrors) {
      setIsLoading(false)
      return
    }

    // Build full phone number
    const fullPhone = `${formData.countryCode} ${formData.phone}`.trim()

    try {
      // Send OTP with purpose 'register'
      await restaurantAPI.sendOTP(fullPhone, "register")

      // Store auth data in sessionStorage for OTP page
      const authData = {
        method: "phone",
        phone: fullPhone,
        name: formData.name,
        isSignUp: true,
        module: "restaurant",
      }
      sessionStorage.setItem("restaurantAuthData", JSON.stringify(authData))

      navigate("/food/restaurant/otp")
    } catch (error) {
      const message =
        error?.response?.data?.message ||
        error?.response?.data?.error ||
        "Failed to send OTP. Please try again."
      setApiError(message)
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <Div className="h-screen w-full flex bg-white overflow-hidden">
      {/* Left image section */}
      <Div className="hidden relative">
        <Img
          src={bannerUrl}
          alt="Restaurant background"
          className="w-full h-full object-cover"
        />
        {/* Orange half-circle text block attached to the left with animation */}
        <Div className="absolute inset-0 flex items-center text-white pointer-events-none">
          <Div
            className="bg-orange-500/80 rounded-r-full py-10 pl-10 pr-10 max-w-[70%] shadow-xl backdrop-blur-[1px]"
            style={{ animation: "slideInLeft 0.8s ease-out both" }}
          >
            <H1 className="text-3xl font-extrabold mb-4 tracking-wide leading-tight">
              JOIN AS
              <Br />
              RESTAURANT PARTNER
            </H1>
            <P className="text-base opacity-95 max-w-xl">
              Register your restaurant and start serving customers.
            </P>
          </Div>
        </Div>
      </Div>

      {/* Right form section */}
      <Div className="w-full h-full flex flex-col">
        {/* Top logo and version */}
        <Div className="relative flex items-center justify-center px-6 pt-6 pb-4">
          <Div
            className="flex items-center gap-3"
            style={{ animation: "fadeInDown 0.7s ease-out both" }}
          >
            {logoUrl ? (
              <Img src={logoUrl} alt="Logo" className="h-11 w-auto object-contain shrink-0" />
            ) : (
              <Div className="h-11 w-11 rounded-xl bg-orange-500 flex items-center justify-center text-white shadow-lg overflow-hidden shrink-0">
                <UtensilsCrossed className="h-6 w-6" />
              </Div>
            )}
            <Div className="flex flex-col items-start">
              <Span className="text-2xl font-bold tracking-wide text-orange-500">
                {companyName}
              </Span>
              <Span className="text-xs font-medium text-gray-500">
                Restaurant Panel
              </Span>
            </Div>
          </Div>
          <Div className="absolute right-6 top-6 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-medium text-emerald-700 shadow-sm">
            Software Version : 1.0.0
          </Div>
        </Div>

        {/* Centered content (title + form + info) */}
        <Div
          className="flex-1 flex flex-col items-center justify-center px-6 pb-8"
          style={{ animation: "fadeInUp 0.8s ease-out 0.15s both" }}
        >
          {/* Title */}
          <Div className="mb-8 text-center">
            <H2 className="text-2xl font-semibold text-gray-900 mb-2">
              Register Your Restaurant
            </H2>
            <P className="text-sm text-gray-500">
              Enter your details to get started.
            </P>
          </Div>

          {/* Form */}
          <Form
            onSubmit={handleSubmit}
            className="space-y-5 w-full max-w-lg rounded-xl bg-white/80 backdrop-blur-sm p-1"
          >
            {/* Restaurant name input */}
            <Div className="space-y-1.5">
              <Label htmlFor="name" className="text-sm font-medium text-gray-700">
                Restaurant Name
              </Label>
              <Div className="relative">
                <Span className="absolute inset-y-0 left-3 flex items-center text-gray-400 pointer-events-none">
                  <User className="h-4 w-4" />
                </Span>
                <Input
                  id="name"
                  name="name"
                  type="text"
                  placeholder="Enter restaurant name"
                  value={formData.name}
                  onChange={handleChange}
                  className={`h-11 pl-9 border-gray-300 rounded-md shadow-sm transition-colors placeholder:text-gray-400 ${errors.name ? "border-red-500" : ""}`}
                  required
                />
              </Div>
              {errors.name && (
                <Div className="flex items-center gap-1 text-xs text-red-600">
                  <AlertCircle className="h-3 w-3" />
                  <Span>{errors.name}</Span>
                </Div>
              )}
            </Div>

            {/* Phone input */}
            <Div className="space-y-1.5">
              <Label htmlFor="phone" className="text-sm font-medium text-gray-700">
                Phone Number
              </Label>
              <Div className="flex gap-2">
                <Select
                  value={formData.countryCode}
                  onValueChange={handleCountryCodeChange}
                >
                  <SelectTrigger className="w-20 text-xs">
                    <SelectValue placeholder="Code" />
                  </SelectTrigger>
                  <SelectContent>
                    {countryCodes.map((country) => (
                      <SelectItem key={country.code} value={country.code}>
                        <Span className="flex items-center gap-2 text-xs">
                          <Span>{country.flag}</Span>
                          <Span>{country.code}</Span>
                        </Span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Div className="flex-1 min-w-0">
                  <Div className="relative">
                    <Span className="absolute inset-y-0 left-3 flex items-center text-gray-400 pointer-events-none">
                      <Phone className="h-4 w-4" />
                    </Span>
                    <Input
                      id="phone"
                      name="phone"
                      type="tel"
                      placeholder="Enter phone number"
                      value={formData.phone}
                      onChange={handleChange}
                      className={`h-11 pl-9 border-gray-300 rounded-md shadow-sm transition-colors placeholder:text-gray-400 ${errors.phone ? "border-red-500" : ""}`}
                      required
                    />
                  </Div>
                </Div>
              </Div>
              {errors.phone && (
                <Div className="flex items-center gap-1 text-xs text-red-600">
                  <AlertCircle className="h-3 w-3" />
                  <Span>{errors.phone}</Span>
                </Div>
              )}
              {apiError && !errors.phone && (
                <Div className="flex items-center gap-1 text-xs text-red-600 mt-1">
                  <AlertCircle className="h-3 w-3" />
                  <Span>{apiError}</Span>
                </Div>
              )}
            </Div>

            {/* Sign up button */}
            <Button
              type="submit"
              className="mt-2 h-11 w-full bg-orange-500 text-white text-base font-semibold rounded-md shadow-md transition-colors"
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Sending OTP...
                </>
              ) : (
                "Send OTP"
              )}
            </Button>
          </Form>

          {/* Login link */}
          <Div className="mt-6 text-center text-sm">
            <Span className="text-gray-600">Already have an account? </Span>
            <ElButton
              type="button"
              onClick={() => navigate("/food/restaurant/login")}
              className="text-orange-500 font-medium"
            >
              Login
            </ElButton>
          </Div>

          {/* Demo credentials / info bar */}
          <Div className="mt-8 w-full max-w-lg rounded-lg border border-red-100 bg-red-50 px-4 py-3 text-xs text-gray-800 flex items-start gap-3">
            <Div className="mt-0.5 text-orange-500">
              <AlertCircle className="h-4 w-4" />
            </Div>
            <Div>
              <Div className="font-semibold mb-1">Demo Credentials</Div>
              <Div>
                <Span className="font-semibold">Phone :</Span> +91 9876543210
              </Div>
              <Div>
                <Span className="font-semibold">OTP :</Span> 1234
              </Div>
            </Div>
          </Div>
        </Div>

        {/* Simple keyframe animations */}

      </Div>
    </Div>
  )
}

