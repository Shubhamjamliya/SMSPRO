import { NavLink, useNavigate } from "react-router-dom"
import { ChevronRight, LogOut } from "lucide-react"
import { cn } from "@/lib/utils"
import { usePartnerNav, initialsOf } from "./PartnerShell"

/*
 * The mobile "More" page for partner panels (restaurant, seller): every section
 * of the sidebar as a grid of cards, three to a row, grouped the way the sidebar
 * groups them. Reached from the "More" tab and the header menu button.
 * It reads the nav from PartnerShell, so it must render inside one.
 */
export default function PartnerMorePage() {
  const navigate = useNavigate()
  const nav = usePartnerNav()
  if (!nav) return null
  const { navGroups, badgeCount, userName, userSubtitle, userImage, profilePath, onLogout } = nav

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:py-6">
      {/* Who is signed in; tapping opens the profile */}
      <button
        type="button"
        onClick={() => profilePath && navigate(profilePath)}
        className="mb-6 flex w-full items-center gap-3 rounded-2xl border border-[var(--ps-line)] bg-white p-3.5 text-left"
      >
        <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-orange-400 bg-neutral-100">
          {userImage ? (
            <img src={userImage} alt="" className="h-full w-full object-cover" />
          ) : (
            <span className="text-sm font-bold text-neutral-700">{initialsOf(userName)}</span>
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-base font-bold text-neutral-900">{userName}</span>
          {userSubtitle ? <span className="block truncate text-xs text-neutral-500">{userSubtitle}</span> : null}
        </span>
        <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400" />
      </button>

      <div className="space-y-6">
        {navGroups.map((group) => (
          <section key={group.label}>
            <h2 className="mb-2.5 px-1 text-sm font-bold text-neutral-900">{group.label}</h2>
            <div className="grid grid-cols-3 gap-2.5">
              {group.items.map((item) => {
                const Icon = item.icon
                const count = item.badge ? badgeCount : 0
                return (
                  <NavLink
                    key={item.path}
                    to={item.path}
                    end={item.end}
                    className={({ isActive }) =>
                      cn(
                        "relative flex min-h-[92px] flex-col items-center justify-center gap-2 rounded-2xl border bg-white px-1.5 py-3 text-center transition-colors active:scale-[0.97]",
                        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500",
                        isActive ? "border-orange-400 bg-orange-50" : "border-[var(--ps-line)] hover:border-orange-300",
                      )
                    }
                  >
                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-900 text-orange-300">
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="line-clamp-2 text-[12px] font-semibold leading-tight text-neutral-800">{item.label}</span>
                    {count > 0 && (
                      <span className="absolute right-1.5 top-1.5 min-w-[20px] rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {count > 99 ? "99+" : count}
                      </span>
                    )}
                  </NavLink>
                )
              })}
            </div>
          </section>
        ))}
      </div>

      {onLogout ? (
        <button
          type="button"
          onClick={onLogout}
          className="mt-8 flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-red-200 bg-white text-sm font-semibold text-red-600 active:bg-red-50"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </button>
      ) : null}
    </div>
  )
}
