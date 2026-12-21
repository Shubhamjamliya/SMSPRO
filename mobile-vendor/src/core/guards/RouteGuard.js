// @native
import { localStorage } from "@/dom/browser";
import { Navigate, useLocation } from "@/dom/router"
import { isModuleAuthenticated } from "@/modules/Food/utils/auth"
import { resolvePostLoginRedirect, clearPostLoginRedirect } from "@/core/utils/postLoginRedirect"

/** Sign-in pages: someone already signed in to this module goes to its home instead. */
export function AuthPageGuard({ children, module, home }) {
  const location = useLocation()

  if (isModuleAuthenticated(module)) {
    if (module === "restaurant") {
      try {
        const raw = localStorage.getItem("restaurant_user")
        const user = raw ? JSON.parse(raw) : null
        if (String(user?.status || "").toLowerCase() === "pending") {
          return <Navigate to="/food/restaurant/pending-verification" replace />
        }
      } catch {
        // fall through to home
      }
    }

    const target = resolvePostLoginRedirect({
      location,
      searchParams: new URLSearchParams(location.search || ""),
      defaultPath: home,
    })
    clearPostLoginRedirect()
    return <Navigate to={target} replace />
  }
  return <>{children}</>
}
