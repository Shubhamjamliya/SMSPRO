import { createContext, useContext, useState, useEffect, useMemo } from "react"
import { NavLink, useLocation, useNavigate, matchPath } from "react-router-dom"
import { motion } from "framer-motion"
import {
  Search, X, Menu, Bell, User, LogOut, ChevronLeft, ChevronRight, MoreHorizontal, MapPin,
} from "lucide-react"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@food/components/ui/dropdown-menu"
import { cn } from "@/lib/utils"
import { enableAdminPoppins } from "@/shared/utils/adminFont"

/*
 * Partner panel chrome (seller + restaurant). Layout follows the Tifora restaurant
 * panel: a dark header bar with rounded bottom corners carrying the outlet name,
 * a white desktop sidebar, white "bento" content on a light grey page, and a
 * floating pill tab bar on mobile. Colours come from the panel theme
 * (shared/styles/partner-theme.css): orange-* is the panels' gold.
 *
 * navGroups: [{ label, items: [{ label, icon, path, end?, badge? }] }]
 * Items with `badge: true` show `badgeCount`.
 * morePath: on mobile, "More" and the header menu button open this page
 * (PartnerMorePage) instead of the sidebar drawer.
 */

/* What the mobile "More" page (PartnerMorePage) needs from the shell. */
const PartnerNavContext = createContext(null)
export const usePartnerNav = () => useContext(PartnerNavContext)

const isPathActive = (item, pathname) =>
  Boolean(matchPath({ path: item.path, end: Boolean(item.end) }, pathname))

export const initialsOf = (name = "") =>
  name.split(" ").filter(Boolean).map((part) => part[0]).join("").toUpperCase().slice(0, 2) || "P"

const readCollapsed = (storageKey) => {
  try {
    return JSON.parse(localStorage.getItem(storageKey) || "{}").isCollapsed === true
  } catch {
    return false
  }
}

/* The on-screen keyboard shrinks the visual viewport; hide the tab bar while it is up. */
function useKeyboardOpen() {
  const [open, setOpen] = useState(false)
  useEffect(() => {
    const vv = typeof window !== "undefined" ? window.visualViewport : null
    if (!vv) return undefined
    const update = () => setOpen(vv.height < window.innerHeight * 0.85)
    update()
    vv.addEventListener("resize", update)
    return () => vv.removeEventListener("resize", update)
  }, [])
  return open
}

const headerIconButton =
  "relative h-10 w-10 shrink-0 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"

export default function PartnerShell({
  panelLabel,
  logoUrl,
  faviconUrl,
  brandName,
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
  storageKey,
  children,
}) {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(() => readCollapsed(storageKey))
  const [menuQuery, setMenuQuery] = useState("")
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const keyboardOpen = useKeyboardOpen()

  // Poppins is the admin font; the partner theme on <html> overrides it with its own.
  useEffect(() => enableAdminPoppins(), [])

  useEffect(() => {
    setSidebarOpen(false)
    setSearchOpen(false)
  }, [pathname])

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify({ isCollapsed }))
    } catch {}
  }, [isCollapsed, storageKey])

  const filteredGroups = useMemo(() => {
    const q = menuQuery.trim().toLowerCase()
    if (!q) return navGroups
    return navGroups
      .map((group) => ({ ...group, items: group.items.filter((item) => item.label.toLowerCase().includes(q)) }))
      .filter((group) => group.items.length > 0)
  }, [menuQuery, navGroups])

  const submitSearch = (e) => {
    e.preventDefault()
    const q = searchQuery.trim()
    if (q) {
      onSearch?.(q)
      setSearchOpen(false)
    }
  }

  const openMenu = () => (morePath ? navigate(morePath) : setSidebarOpen(true))

  // Collapsing only applies to the desktop sidebar; the mobile drawer is always full width.
  const collapsed = isCollapsed && !sidebarOpen

  const renderItem = (item) => {
    const Icon = item.icon
    const active = isPathActive(item, pathname)
    const count = item.badge ? badgeCount : 0
    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.end}
        title={collapsed ? item.label : undefined}
        className={cn(
          "relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-400",
          active
            ? "bg-orange-50 text-orange-700 font-semibold"
            : "text-gray-600 hover:bg-gray-50 hover:text-gray-900",
          collapsed && "justify-center px-2",
        )}
      >
        {active && !collapsed && <span className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full bg-orange-400" />}
        <Icon className={cn("h-5 w-5 shrink-0", active ? "text-orange-600" : "text-gray-500")} />
        {!collapsed && (
          <span className="flex min-w-0 flex-1 items-center justify-between gap-2">
            <span className="truncate">{item.label}</span>
            {count > 0 && (
              <span className="shrink-0 min-w-[20px] rounded-full bg-red-600 px-1.5 py-0.5 text-center text-[10px] font-bold text-white">
                {count > 99 ? "99+" : count}
              </span>
            )}
          </span>
        )}
        {collapsed && count > 0 && (
          <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-600" />
        )}
      </NavLink>
    )
  }

  const navContext = useMemo(
    () => ({ navGroups, badgeCount, userName, userSubtitle, userImage, profilePath, onLogout }),
    [navGroups, badgeCount, userName, userSubtitle, userImage, profilePath, onLogout],
  )

  const tabs = bottomTabs
    ? [...bottomTabs, { label: "More", icon: MoreHorizontal, path: morePath ?? null, isMore: true }]
    : []

  return (
    <PartnerNavContext.Provider value={navContext}>
      <div className="h-screen bg-gray-100 flex overflow-hidden">
        {/* Mobile drawer overlay (only for panels without a More page) */}
        {sidebarOpen && (
          <div className="fixed inset-0 bg-gray-900/50 z-[90] lg:hidden" onClick={() => setSidebarOpen(false)} />
        )}

        {/* ── Sidebar (white, desktop) ── */}
        <aside
          className={cn(
            "fixed left-0 top-0 z-[100] flex h-screen max-h-[100dvh] flex-col overflow-hidden border-r border-gray-200 bg-white",
            "transform transition-all duration-300 ease-in-out lg:translate-x-0 max-lg:shadow-2xl",
            sidebarOpen ? "translate-x-0" : "-translate-x-full",
            collapsed ? "w-20" : "w-72",
          )}
        >
          {/* Brand */}
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-gray-200 px-4 py-4">
            <div className="flex min-w-0 items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-black ring-2 ring-orange-300/60">
                {faviconUrl || logoUrl ? (
                  <img src={faviconUrl || logoUrl} alt="" className="h-8 w-8 object-contain" />
                ) : (
                  <span className="text-sm font-black text-orange-300">{(brandName || "P")[0]}</span>
                )}
              </span>
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block truncate text-sm font-black text-gray-900">{brandName}</span>
                  <span className="block truncate text-[11px] font-medium text-gray-500">{panelLabel}</span>
                </span>
              )}
            </div>
            <button
              onClick={() => setIsCollapsed((prev) => !prev)}
              className="hidden rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:flex"
              aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            >
              {collapsed ? <ChevronRight className="h-5 w-5" /> : <ChevronLeft className="h-5 w-5" />}
            </button>
            <button
              onClick={() => setSidebarOpen(false)}
              className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 lg:hidden"
              aria-label="Close menu"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Menu search */}
          {!collapsed && (
            <div className="shrink-0 px-3 pt-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Find a section"
                  value={menuQuery}
                  onChange={(e) => setMenuQuery(e.target.value)}
                  className={cn(
                    "w-full rounded-xl border border-gray-200 bg-gray-50 py-2 pl-9 text-sm text-gray-900 placeholder:text-gray-400",
                    "focus:border-orange-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-400/30",
                    menuQuery ? "pr-9" : "pr-3",
                  )}
                />
                {menuQuery && (
                  <button
                    onClick={() => setMenuQuery("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-700"
                    aria-label="Clear search"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Navigation */}
          <nav data-lenis-prevent className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain px-3 py-4">
            {filteredGroups.length === 0 ? (
              <div className="px-3 py-12">
                <p className="text-sm font-medium text-gray-700">No sections match</p>
                <p className="mt-1 text-sm text-gray-500">Try another word.</p>
              </div>
            ) : (
              filteredGroups.map((group) => (
                <div key={group.label} className="mb-5">
                  {!collapsed && <p className="mb-2 px-2 text-xs font-semibold text-gray-400">{group.label}</p>}
                  <div className="space-y-0.5">{group.items.map(renderItem)}</div>
                </div>
              ))
            )}
          </nav>

          {/* Logout */}
          <div className="shrink-0 border-t border-gray-200 p-3">
            <button
              onClick={onLogout}
              title={collapsed ? "Logout" : undefined}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-gray-600 transition-colors hover:bg-red-50 hover:text-red-600",
                collapsed && "justify-center px-2",
              )}
            >
              <LogOut className="h-5 w-5 shrink-0" />
              {!collapsed && <span>Logout</span>}
            </button>
          </div>
        </aside>

        {/* ── Main column ── */}
        <div
          className={cn(
            "flex min-h-0 min-w-0 flex-1 flex-col transition-[margin] duration-300 ease-in-out",
            isCollapsed ? "lg:ml-20" : "lg:ml-72",
          )}
        >
          {/* Header: dark bar, rounded underneath, outlet name on the left */}
          <header className="relative z-50 shrink-0">
            <div className="relative flex items-center justify-between gap-2 rounded-b-[24px] bg-gradient-to-r from-black via-neutral-900 to-neutral-800 px-3 py-3.5 shadow-lg sm:px-4 lg:px-6">
              {searchOpen && onSearch && (
                <form
                  onSubmit={submitSearch}
                  className="absolute inset-0 z-10 flex items-center gap-3 rounded-b-[24px] bg-white px-4"
                >
                  <Search className="h-5 w-5 shrink-0 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={searchPlaceholder}
                    autoFocus
                    className="min-w-0 flex-1 bg-transparent py-2 text-sm font-medium text-gray-900 placeholder:text-gray-500 outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setSearchOpen(false)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-700 hover:bg-gray-200"
                    aria-label="Close search"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </form>
              )}

              <div className="flex min-w-0 flex-1 items-center gap-2.5">
                <button
                  type="button"
                  onClick={openMenu}
                  className="shrink-0 rounded-xl bg-white/10 p-2 text-white hover:bg-white/20 lg:hidden"
                  aria-label="Open menu"
                >
                  <Menu className="h-5 w-5" />
                </button>
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-black leading-tight text-white sm:text-[17px]">{userName}</p>
                  {userSubtitle && (
                    <p className="mt-0.5 flex min-w-0 items-center gap-1 text-[11px] font-medium text-white/70">
                      <MapPin className="h-3 w-3 shrink-0 text-orange-300" />
                      <span className="truncate">{userSubtitle}</span>
                    </p>
                  )}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                {headerExtra}

                {onSearch && (
                  <button type="button" onClick={() => setSearchOpen(true)} className={headerIconButton} aria-label="Search">
                    <Search className="h-5 w-5" />
                  </button>
                )}

                {notificationsPath && (
                  <button type="button" onClick={() => navigate(notificationsPath)} className={headerIconButton} aria-label="Notifications">
                    <Bell className="h-5 w-5" />
                    {unreadCount > 0 && (
                      <span className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-400 px-1 text-[10px] font-bold text-black">
                        {unreadCount > 9 ? "9+" : unreadCount}
                      </span>
                    )}
                  </button>
                )}

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <button
                      type="button"
                      className="ml-1 hidden h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/10 ring-2 ring-orange-300/70 sm:flex"
                      aria-label="Account"
                    >
                      {userImage ? (
                        <img src={userImage} alt="" className="h-full w-full object-cover" />
                      ) : (
                        <span className="text-xs font-bold text-white">{initialsOf(userName)}</span>
                      )}
                    </button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="z-50 w-64 rounded-2xl border border-gray-200 bg-white text-gray-900 shadow-lg">
                    <div className="border-b border-gray-200 p-4">
                      <p className="truncate text-sm font-semibold text-gray-900">{userName}</p>
                      {userSubtitle && <p className="truncate text-xs text-gray-500">{userSubtitle}</p>}
                    </div>
                    <DropdownMenuGroup>
                      <DropdownMenuItem
                        className="cursor-pointer hover:bg-orange-50 hover:text-orange-700 focus:bg-orange-50 focus:text-orange-700"
                        onClick={() => navigate(profilePath)}
                      >
                        <User className="mr-2 h-4 w-4" />
                        <span>Profile</span>
                      </DropdownMenuItem>
                    </DropdownMenuGroup>
                    <DropdownMenuSeparator className="bg-gray-200" />
                    <DropdownMenuItem
                      className="cursor-pointer hover:bg-red-50 hover:text-red-600 focus:bg-red-50 focus:text-red-600"
                      onClick={onLogout}
                    >
                      <LogOut className="mr-2 h-4 w-4" />
                      <span>Logout</span>
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          {/* Page content: the only thing that scrolls */}
          <main
            className={cn(
              "flex-1 min-h-0 w-full max-w-full overflow-x-hidden overflow-y-auto overscroll-contain",
              bottomTabs && "pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-0",
            )}
          >
            {children}
          </main>
        </div>

        {/* Mobile tab bar: a floating black pill; the open tab sits in a gold bubble */}
        {bottomTabs && !keyboardOpen && (
          <nav className="fixed inset-x-0 bottom-0 z-40 px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))] lg:hidden">
            <div className="mx-auto flex max-w-md items-stretch gap-1 rounded-[30px] bg-black px-2 py-1.5 shadow-2xl shadow-black/30 ring-1 ring-white/10">
              {tabs.map((tab) => {
                const Icon = tab.icon
                // With a morePath, "More" is a page of its own; without one it opens the drawer.
                const active = tab.isMore && !tab.path ? sidebarOpen : isPathActive(tab, pathname)
                return (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => (tab.path ? navigate(tab.path) : setSidebarOpen(true))}
                    aria-current={active ? "page" : undefined}
                    className="relative flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-full px-1 py-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
                  >
                    {active && (
                      <motion.span
                        layoutId="partner-tab-bubble"
                        className="absolute inset-0 -z-0 rounded-full bg-orange-400/20 ring-1 ring-orange-300/40"
                        transition={{ type: "spring", stiffness: 500, damping: 34 }}
                      />
                    )}
                    <span className="relative">
                      <Icon className={cn("h-5 w-5 transition-colors", active ? "text-orange-300" : "text-white/60")} />
                      {tab.badge && badgeCount > 0 && (
                        <span className="absolute -right-1.5 -top-1 h-2.5 w-2.5 rounded-full border-2 border-black bg-red-500" />
                      )}
                    </span>
                    <span
                      className={cn(
                        "relative whitespace-nowrap text-[11px] leading-none transition-colors",
                        active ? "font-bold text-orange-300" : "font-medium text-white/60",
                      )}
                    >
                      {tab.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </nav>
        )}
      </div>
    </PartnerNavContext.Provider>
  )
}
