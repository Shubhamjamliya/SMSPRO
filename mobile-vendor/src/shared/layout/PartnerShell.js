// @native
// Partner panel chrome (seller + restaurant): the dark rounded header with the outlet name, and the
// floating black tab bar. Pages are the Expo Router screens between them.
import { createContext, useContext, useEffect, useMemo, useState } from "react"
import { View } from "react-native"
import { Button, Div, Header, Nav, P, Span } from "@/dom/elements"
import { Form, Input } from "@/dom/forms"
import { useKeyboardHeight } from "@/dom/keyboard"
import { Bell, MapPin, Menu, MoreHorizontal, Search, X } from "@/dom/lucide"
import { motion } from "@/dom/motion"
import { goTab } from "@/dom/navigation"
import { matchPath, useLocation, useNavigate } from "@/dom/router"
import { cn } from "@/lib/utils"
import { Frame, PanelContext } from "@/shell/screen"

/* What the "More" page (PartnerMorePage) needs from the shell. */
const PartnerNavContext = createContext(null)
export const usePartnerNav = () => useContext(PartnerNavContext)

const isPathActive = (item, pathname) =>
  Boolean(matchPath({ path: item.path, end: Boolean(item.end) }, pathname))

export const initialsOf = (name = "") =>
  name.split(" ").filter(Boolean).map((part) => part[0]).join("").toUpperCase().slice(0, 2) || "P"

const headerIconButton =
  "relative h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-white transition-colors"

// Room under the page for the floating tab bar.
const PANEL = { padBottom: 88 }

export default function PartnerShell({
  navGroups,
  badgeCount = 0,
  bottomTabs,
  userName,
  userSubtitle,
  userImage,
  profilePath,
  morePath,
  notificationsPath,
  unreadCount = 0,
  onSearch,
  searchPlaceholder = "Search",
  headerExtra,
  onLogout,
  children,
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const keyboardOpen = useKeyboardHeight() > 0

  useEffect(() => {
    setSearchOpen(false)
  }, [pathname])

  const submitSearch = (e) => {
    e.preventDefault()
    const q = searchQuery.trim()
    if (q) {
      onSearch?.(q)
      setSearchOpen(false)
    }
  }

  const navContext = useMemo(
    () => ({ navGroups, badgeCount, userName, userSubtitle, userImage, profilePath, onLogout }),
    [navGroups, badgeCount, userName, userSubtitle, userImage, profilePath, onLogout],
  )

  const tabs = [...bottomTabs, { label: "More", icon: MoreHorizontal, path: morePath }]
  const openTab = (path) => goTab(path, tabs.map((tab) => tab.path))

  return (
    <PartnerNavContext.Provider value={navContext}>
      <PanelContext.Provider value={PANEL}>
        <Frame top="#000000" bottom="#F5F5F5" light>
          {/* Header: dark bar, rounded underneath, outlet name on the left */}
        <Header className="relative z-50 shrink-0">
          <Div className="relative flex items-center justify-between gap-2 rounded-b-[24px] bg-gradient-to-r from-black via-neutral-900 to-neutral-800 px-3 py-3.5 shadow-lg">
            {searchOpen && onSearch && (
              <Form
                onSubmit={submitSearch}
                className="absolute inset-0 z-10 flex items-center gap-3 rounded-b-[24px] bg-white px-4"
              >
                <Search className="h-5 w-5 shrink-0 text-gray-400" />
                <Input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={searchPlaceholder}
                  autoFocus
                  className="min-w-0 flex-1 bg-transparent py-2 text-sm font-medium text-gray-900 placeholder:text-gray-500 outline-none"
                />
                <Button
                  type="button"
                  onClick={() => setSearchOpen(false)}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700"
                  aria-label="Close search"
                >
                  <X className="h-5 w-5" />
                </Button>
              </Form>
            )}

            <Div className="flex min-w-0 flex-1 items-center gap-2.5">
              <Button
                type="button"
                onClick={() => navigate(morePath)}
                className="shrink-0 rounded-xl bg-white/10 p-2 text-white"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </Button>
              <Div className="min-w-0">
                <P className="truncate text-[15px] font-black leading-tight text-white">{userName}</P>
                {userSubtitle && (
                  <P className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] font-medium text-white/70">
                    <MapPin className="h-3 w-3 shrink-0 text-orange-300" />
                    <Span className="truncate">{userSubtitle}</Span>
                  </P>
                )}
              </Div>
            </Div>

            <Div className="flex shrink-0 items-center gap-0.5">
              {headerExtra}

              {onSearch && (
                <Button type="button" onClick={() => setSearchOpen(true)} className={headerIconButton} aria-label="Search">
                  <Search className="h-5 w-5" />
                </Button>
              )}

              {notificationsPath && (
                <Button type="button" onClick={() => navigate(notificationsPath)} className={headerIconButton} aria-label="Notifications">
                  <Bell className="h-5 w-5" />
                  {unreadCount > 0 && (
                    <Span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-400 px-1 text-[10px] font-bold text-black">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </Span>
                  )}
                </Button>
              )}

            </Div>
          </Div>
        </Header>

          <View style={{ flex: 1 }}>{children}</View>
        {/* Mobile tab bar: a floating black pill; the open tab sits in a gold bubble */}
        {!keyboardOpen && (
          <Nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-2">
            <Div className="mx-auto flex max-w-md items-stretch gap-1 rounded-[30px] bg-black px-2 py-1.5 shadow-2xl shadow-black/30 ring-1 ring-white/10">
              {tabs.map((tab) => {
                const Icon = tab.icon
                const active = isPathActive(tab, pathname)
                return (
                  <Button
                    key={tab.label}
                    type="button"
                    onClick={() => openTab(tab.path)}
                    aria-current={active ? "page" : undefined}
                    className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-2"
                  >
                    {active && (
                      <motion.span
                        layoutId="partner-tab-bubble"
                        className="absolute inset-0 -z-0 rounded-full bg-orange-400/20 ring-1 ring-orange-300/40"
                        transition={{ type: "spring", stiffness: 500, damping: 34 }}
                      />
                    )}
                    <Span className="relative">
                      <Icon className={cn("h-5 w-5 transition-colors", active ? "text-orange-300" : "text-white/60")} />
                      {tab.badge && badgeCount > 0 && (
                        <Span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-black bg-red-500" />
                      )}
                    </Span>
                    <Span
                      className={cn(
                        "relative whitespace-nowrap text-[11px] leading-none transition-colors",
                        active ? "font-bold text-orange-300" : "font-medium text-white/60",
                      )}
                    >
                      {tab.label}
                    </Span>
                  </Button>
                )
              })}
            </Div>
          </Nav>
        )}
        </Frame>
      </PanelContext.Provider>
    </PartnerNavContext.Provider>
  )
}
