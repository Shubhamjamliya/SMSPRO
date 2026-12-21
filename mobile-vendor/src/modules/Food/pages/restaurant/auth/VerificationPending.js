import { Event, document, localStorage, window } from "@/dom/browser";
import { A, Br, Div, H1, P, Span } from "@/dom/elements";
import { useEffect, useMemo, useRef, useState } from "react"
import { useLocation, useNavigate } from "@/dom/router"
import { CheckCircle2, Clock, Mail, Phone, ShieldCheck, Store, ChevronRight } from "@/dom/lucide"
import { Button } from "@/modules/Food/components/ui/button"
import { useCompanyName } from "@/modules/Food/hooks/useCompanyName"
import apiClient, { restaurantAPI } from "@/services/api"
import {
  clearRestaurantPendingPhone,
  clearRestaurantSessionClaimToken,
  getModuleToken,
  getRestaurantPendingPhone,
  getRestaurantSessionClaimToken,
  setAuthData,
} from "@/modules/Food/utils/auth"

const steps = [
  {
    icon: CheckCircle2,
    label: "Application submitted",
    desc: "Your details and documents have been received.",
    done: true,
  },
  {
    icon: ShieldCheck,
    label: "Document verification",
    desc: "Our team is reviewing your PAN, FSSAI & bank details.",
    done: false,
    active: true,
  },
  {
    icon: Store,
    label: "Restaurant activation",
    desc: "Your dashboard goes live after approval.",
    done: false,
  },
]

const POLL_INTERVAL_MS = 8000

export default function VerificationPending() {
  const companyName = useCompanyName()
  const navigate = useNavigate()
  const location = useLocation()
  const [checkingStatus, setCheckingStatus] = useState(true)
  const [activating, setActivating] = useState(false)
  const [dotCount, setDotCount] = useState(1)
  const activatingRef = useRef(false)

  const pendingPhone = useMemo(() => {
    return location.state?.phone || getRestaurantPendingPhone() || ""
  }, [location.state?.phone])

  useEffect(() => {
    if (!checkingStatus) return
    const id = setInterval(() => setDotCount((d) => (d % 3) + 1), 600)
    return () => clearInterval(id)
  }, [checkingStatus])

  useEffect(() => {
    let cancelled = false

    const enterDashboard = (restaurant, accessToken, refreshToken) => {
      if (accessToken && restaurant) {
        setAuthData("restaurant", accessToken, restaurant, refreshToken || null)
        try {
          window.dispatchEvent(new Event("restaurantAuthChanged"))
        } catch { }
      } else if (restaurant) {
        // Refresh stored profile status when a pending session token already exists.
        try {
          const existing = localStorage.getItem("restaurant_user")
          const parsed = existing ? JSON.parse(existing) : {}
          localStorage.setItem(
            "restaurant_user",
            JSON.stringify({ ...parsed, ...restaurant, status: "approved" }),
          )
          window.dispatchEvent(new Event("restaurantAuthChanged"))
        } catch { }
      }

      clearRestaurantPendingPhone()
      clearRestaurantSessionClaimToken()
      navigate("/food/restaurant", { replace: true })
    }

    const activateApprovedSession = async (restaurantHint = null) => {
      if (activatingRef.current) return
      activatingRef.current = true
      if (!cancelled) setActivating(true)

      try {
        const token = getModuleToken("restaurant")
        if (token) {
          // Pending JWT is already valid after approval — refresh profile and open dashboard.
          let restaurant = restaurantHint
          try {
            const response = await restaurantAPI.getCurrentRestaurant()
            restaurant =
              response?.data?.data?.restaurant ||
              response?.data?.restaurant ||
              restaurantHint
          } catch { }
          if (!cancelled) {
            enterDashboard(restaurant || { status: "approved" }, token, localStorage.getItem("restaurant_refreshToken"))
          }
          return
        }

        const phone = pendingPhone || getRestaurantPendingPhone()
        if (!phone) {
          // No phone / claim available — stay on page; user can use Back to login.
          return
        }

        const response = await restaurantAPI.activateSessionAfterApproval({
          phone,
          sessionClaimToken: getRestaurantSessionClaimToken(),
        })
        const payload = response?.data?.data || response?.data || {}
        const restaurant =
          payload.restaurant ||
          payload.user ||
          restaurantHint ||
          { status: "approved" }
        const accessToken = payload.accessToken
        const refreshToken = payload.refreshToken || null

        if (!accessToken) {
          throw new Error("Failed to activate restaurant session")
        }

        if (!cancelled) {
          enterDashboard(restaurant, accessToken, refreshToken)
        }
      } catch (_) {
        // Keep waiting UI visible; next poll retries.
      } finally {
        activatingRef.current = false
        if (!cancelled) {
          setActivating(false)
          setCheckingStatus(false)
        }
      }
    }

    const checkApprovalStatus = async () => {
      const token = getModuleToken("restaurant")
      const pendingPhoneStr = pendingPhone || getRestaurantPendingPhone() || ""

      if (!token && !pendingPhoneStr) {
        if (!cancelled) setCheckingStatus(false)
        return
      }

      if (!cancelled) setCheckingStatus(true)

      try {
        let restaurant = null
        if (token) {
          const response = await restaurantAPI.getCurrentRestaurant()
          restaurant =
            response?.data?.data?.restaurant ||
            response?.data?.restaurant ||
            response?.data?.data?.user ||
            response?.data?.user
        } else {
          const response = await apiClient.get(
            `/food/restaurant/onboarding/draft?phone=${encodeURIComponent(pendingPhoneStr)}`,
          )
          restaurant =
            response?.data?.data?.restaurant ||
            response?.data?.restaurant ||
            response?.data?.data?.user ||
            response?.data?.user
        }

        if (cancelled) return

        if (String(restaurant?.status || "").toLowerCase() === "approved") {
          await activateApprovedSession(restaurant)
          return
        }

        if (String(restaurant?.status || "").toLowerCase() === "rejected") {
          clearRestaurantPendingPhone()
          navigate("/food/restaurant/login", {
            replace: true,
            state: { rejectedWhileWaiting: true },
          })
          return
        }
      } catch (_) {
        // Keep pending screen visible on error
      } finally {
        if (!cancelled) setCheckingStatus(false)
      }
    }

    checkApprovalStatus()
    const pollId = setInterval(checkApprovalStatus, POLL_INTERVAL_MS)

    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === "visible") checkApprovalStatus()
    }

    window.addEventListener("focus", handleVisibilityOrFocus)
    document.addEventListener("visibilitychange", handleVisibilityOrFocus)

    return () => {
      cancelled = true
      clearInterval(pollId)
      window.removeEventListener("focus", handleVisibilityOrFocus)
      document.removeEventListener("visibilitychange", handleVisibilityOrFocus)
    }
  }, [navigate, pendingPhone])

  return (
    <Div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center px-4 py-12">
      <Div className="w-full max-w-md">
        <Div className="flex justify-center mb-6">
          <Div className="inline-flex items-center gap-2 bg-amber-50 border border-amber-200 text-amber-700 text-xs font-semibold px-4 py-1.5 rounded-full">
            <Span className="relative flex h-2 w-2">
              <Span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
              <Span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500" />
            </Span>
            Under review
          </Div>
        </Div>

        <Div className="text-center mb-8">
          <H1 className="text-2xl font-bold text-gray-900 leading-tight mb-3">
            Your application is<Br />being verified
          </H1>
          <P className="text-sm text-gray-500 leading-relaxed max-w-sm mx-auto">
            {companyName} received your onboarding details. Our team will verify your documents and activate your dashboard once approved.
          </P>
          {(checkingStatus || activating) && (
            <P className="mt-3 text-xs font-medium text-gray-400">
              {activating
                ? `Opening your dashboard${".".repeat(dotCount)}`
                : `Checking approval status${".".repeat(dotCount)}`}
            </P>
          )}
        </Div>

        <Div className="bg-white rounded-2xl border border-gray-100 p-5 mb-4">
          <Div className="space-y-0">
            {steps.map((s, i) => {
              const Icon = s.icon
              const isLast = i === steps.length - 1
              return (
                <Div key={i} className="flex gap-4">
                  <Div className="flex flex-col items-center">
                    <Div
                      className={`w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0 ${
                        s.done
                          ? "bg-green-100"
                          : s.active
                          ? "bg-amber-100"
                          : "bg-gray-100"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 ${
                          s.done
                            ? "text-green-600"
                            : s.active
                            ? "text-amber-600"
                            : "text-gray-400"
                        }`}
                        strokeWidth={2}
                      />
                    </Div>
                    {!isLast && (
                      <Div
                        className={`w-px flex-1 my-1 ${
                          s.done ? "bg-green-200" : "bg-gray-200"
                        }`}
                        style={{ minHeight: 24 }}
                      />
                    )}
                  </Div>

                  <Div className={`pb-5 ${isLast ? "pb-0" : ""}`}>
                    <P
                      className={`text-sm font-semibold leading-tight ${
                        s.done
                          ? "text-green-700"
                          : s.active
                          ? "text-amber-700"
                          : "text-gray-400"
                      }`}
                    >
                      {s.label}
                      {s.active && (
                        <Span className="ml-2 text-[10px] font-semibold uppercase tracking-widest bg-amber-100 text-amber-600 px-2 py-0.5 rounded-full">
                          In progress
                        </Span>
                      )}
                    </P>
                    <P className="text-xs text-gray-400 mt-0.5 leading-relaxed">
                      {s.desc}
                    </P>
                  </Div>
                </Div>
              )
            })}
          </Div>
        </Div>

        <Div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4 space-y-3">
          <P className="text-xs font-semibold text-gray-700 uppercase tracking-widest">
            You will be notified via
          </P>
          <Div className="flex items-center gap-3">
            <Div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
              <Phone className="h-3.5 w-3.5 text-blue-500" strokeWidth={2} />
            </Div>
            <Div className="min-w-0">
              <P className="text-xs text-gray-400">Registered phone</P>
              <P className="text-sm font-semibold text-gray-800 truncate">
                {pendingPhone ? `+91 ${pendingPhone}` : "—"}
              </P>
            </Div>
          </Div>
          <Div className="flex items-center gap-3">
            <Div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center flex-shrink-0">
              <Mail className="h-3.5 w-3.5 text-orange-500" strokeWidth={2} />
            </Div>
            <Div>
              <P className="text-xs text-gray-400">Email & in-app notification</P>
              <P className="text-sm font-semibold text-gray-800">Once approval is complete</P>
            </Div>
          </Div>
        </Div>

        <Div className="flex items-center gap-2.5 bg-gray-100 rounded-xl px-4 py-3 mb-6">
          <Clock className="h-4 w-4 text-gray-400 flex-shrink-0" strokeWidth={1.5} />
          <P className="text-xs text-gray-500">
            Keep this page open — when approved, you will be taken to the dashboard automatically (no re-login needed).
          </P>
        </Div>

        <Button
          className="w-full h-12 rounded-xl bg-orange-500 text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-lg shadow-orange-500/20 border-0"
          onClick={() => {
            navigate("/food/restaurant/login", { replace: true })
          }}
        >
          Back to login
          <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
        </Button>

        <P className="text-center text-xs text-gray-400 mt-4">
          Need help?{" "}
          <A
            href="mailto:support@smspro.in"
            className="text-orange-500 font-medium"
          >
            Contact support
          </A>
        </P>
      </Div>
    </Div>
  )
}
