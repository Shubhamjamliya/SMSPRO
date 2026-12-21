import { Button, Div, H2, Section, Span } from "@/dom/elements";
import { Img } from "@/dom/media";
import { NavLink, useNavigate } from "@/dom/router"
import { ChevronRight, LogOut } from "@/dom/lucide"
import { cn } from "@/lib/utils"
import { usePartnerNav, initialsOf } from "@/shared/layout/PartnerShell"

/*
 * The mobile "More" page (bento tiles, after the Tifora restaurant panel) for partner panels (restaurant, seller): every section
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
    <Div className="mx-auto w-full max-w-3xl px-4 py-4">
      {/* Who is signed in; tapping opens the profile */}
      <Button
        type="button"
        onClick={() => profilePath && navigate(profilePath)}
        className="partner-card mb-6 flex w-full items-center gap-3 bg-white p-4 text-left"
      >
        <Span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-orange-400 bg-neutral-100">
          {userImage ? (
            <Img src={userImage} alt="" className="h-full w-full object-cover" />
          ) : (
            <Span className="text-sm font-bold text-neutral-700">{initialsOf(userName)}</Span>
          )}
        </Span>
        <Span className="min-w-0 flex-1">
          <Span className="block truncate text-base font-bold text-neutral-900">{userName}</Span>
          {userSubtitle ? <Span className="block truncate text-xs text-neutral-500">{userSubtitle}</Span> : null}
        </Span>
        <ChevronRight className="h-5 w-5 shrink-0 text-neutral-400" />
      </Button>

      <Div className="space-y-6">
        {navGroups.map((group) => (
          <Section key={group.label}>
            <H2 className="mb-3 px-1 text-base font-black text-neutral-900">{group.label}</H2>
            <Div className="grid grid-cols-3 gap-2.5">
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
                        "partner-card relative flex min-h-[96px] flex-col items-center justify-center gap-2 bg-white px-1.5 py-3 text-center transition-transform active:scale-[0.97]",
                        "",
                        isActive && "bg-orange-50 outline outline-2 outline-orange-400",
                      )
                    }
                  >
                    <Span className="flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-900 text-orange-300">
                      <Icon className="h-5 w-5" />
                    </Span>
                    <Span className="line-clamp-2 text-[12px] font-semibold leading-tight text-neutral-800">{item.label}</Span>
                    {count > 0 && (
                      <Span className="absolute right-1.5 top-1.5 min-w-[20px] rounded-full bg-red-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {count > 99 ? "99+" : count}
                      </Span>
                    )}
                  </NavLink>
                )
              })}
            </Div>
          </Section>
        ))}
      </Div>

      {onLogout ? (
        <Button
          type="button"
          onClick={onLogout}
          className="partner-card mt-8 flex h-12 w-full items-center justify-center gap-2 bg-white text-sm font-semibold text-red-600 active:bg-red-50"
        >
          <LogOut className="h-4 w-4" />
          Logout
        </Button>
      ) : null}
    </Div>
  )
}
