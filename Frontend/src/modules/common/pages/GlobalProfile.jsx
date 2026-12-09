import { useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import { toast } from "sonner";
import {
  AlertTriangle, ArrowLeft, CalendarClock, Car, ChevronDown, ChevronRight, ClipboardList, FileText, Gift, HardHat, Heart,
  HelpCircle, Info, Layers, LayoutGrid, Lock, MapPin, Package, Phone, Power, ReceiptText, Scale,
  Settings, ShieldCheck, ShoppingBasket, Siren, Sparkles, Star, Ticket, Truck, Users,
  UtensilsCrossed, Wallet, Wrench, Briefcase, Bell, BookOpen, BadgePercent, Building2, Leaf,
} from "lucide-react";
import { useOpenAddressSelector } from "@/modules/common/hooks/useOpenAddressSelector";
import AnimatedPage from "@food/components/user/AnimatedPage";
import { Card, CardContent } from "@food/components/ui/card";
import { Button } from "@food/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@food/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@food/components/ui/dialog";
import { ProfileProvider, useProfile } from "@food/context/ProfileContext";
import { authAPI, userAPI } from "@food/api";
import DeliveryPartnerRequest from "@/modules/common/components/DeliveryPartnerRequest";
import ModuleBottomNav from "@/modules/common/components/ModuleBottomNav";
import ConstructionBottomNav from "@/modules/construction/user/components/BottomNav";
import { firebaseAuth } from "@food/firebase";
import { clearModuleAuth } from "@food/utils/auth";
import { clearAuthState } from "@/app/slices/authSlice";
import { useEnabledModules } from "@/modules/common/hooks/useEnabledModules";

/**
 * The one customer profile. Every module's account/profile entry lands here
 * (their old profile routes redirect to /profile?from=<module>).
 *
 * It looks and reads like the Food profile on purpose and reads the same customer
 * record (the same ProfileProvider Food uses). The list carries every service's
 * activity and options; the service named by `?from=` is listed first, and back
 * returns to it.
 *
 * A service's block only appears while that module is switched on.
 */

const USER_SESSION_PREFERENCE_KEYS = ["userVegMode", "food-under-250-filters"];

/**
 * Every service's block: its activity plus the options its own profile page used to
 * carry. `source` is the `?from=` value that service opens the profile with, `home` is
 * where back goes, and `moduleKey` ties the block to the module's on/off switch.
 */
const ACTIVITY_GROUPS = [
  {
    source: "food",
    moduleKey: "food",
    home: "/food/user",
    title: "Food",
    links: [
      { label: "Food orders", icon: UtensilsCrossed, to: "/food/user/orders" },
      { label: "Table bookings", icon: ClipboardList, to: "/food/user/bookings" },
      { label: "Food wishlist", icon: Heart, to: "/food/user/profile/favorites" },
    ],
    vegMode: true,
  },
  {
    source: "quick",
    moduleKey: "quickCommerce",
    home: "/quick",
    title: "Groceries",
    links: [
      { label: "Grocery orders", icon: ShoppingBasket, to: "/quick/orders" },
      { label: "Grocery transactions", icon: ReceiptText, to: "/quick/transactions" },
      { label: "Grocery wishlist", icon: Heart, to: "/quick/wishlist" },
      { label: "Grocery wallet", icon: Wallet, to: "/quick/wallet" },
    ],
  },
  {
    source: "taxi",
    moduleKey: "taxi",
    home: "/taxi",
    title: "Taxi",
    links: [
      { label: "My rides", icon: Car, to: "/taxi/rides" },
      { label: "Taxi wallet", icon: Wallet, to: "/taxi/profile/wallet" },
      { label: "Subscription", icon: Sparkles, to: "/taxi/profile/subscription" },
      { label: "Saved places", icon: MapPin, to: "/taxi/profile/addresses" },
      { label: "Refer & earn", icon: Gift, to: "/taxi/profile/refer" },
      { label: "Notifications", icon: Bell, to: "/taxi/profile/notifications" },
      { label: "Ride security", icon: Lock, to: "/taxi/profile/security" },
      { label: "Taxi FAQs", icon: BookOpen, to: "/taxi/profile/faqs" },
      { label: "Taxi help center", icon: HelpCircle, to: "/taxi/profile/help-center" },
      { label: "Contact taxi support", icon: Phone, to: "/taxi/profile/contact" },
    ],
  },
  {
    source: "porter",
    moduleKey: "porter",
    home: "/porter",
    title: "Porter",
    links: [
      { label: "My shipments", icon: Package, to: "/porter/shipments" },
      { label: "Schedule pickup", icon: CalendarClock, to: "/porter/schedule" },
      { label: "Delivery offers", icon: BadgePercent, to: "/porter/promo" },
      { label: "Safety & SOS", icon: Siren, to: "/porter/sos" },
      { label: "Emergency contacts", icon: Users, to: "/porter/emergency-contacts" },
    ],
  },
  {
    source: "services",
    moduleKey: "serviceProvider",
    home: "/services",
    title: "Home Services",
    links: [
      { label: "My bookings", icon: Wrench, to: "/services/my-bookings" },
      { label: "My ratings", icon: Star, to: "/services/my-rating" },
      { label: "Services wallet", icon: Wallet, to: "/services/wallet" },
      { label: "Rewards", icon: Gift, to: "/services/rewards" },
      { label: "Service addresses", icon: MapPin, to: "/services/manage-addresses" },
      { label: "Services settings", icon: Settings, to: "/services/settings" },
      { label: "Services help center", icon: HelpCircle, to: "/services/help-support" },
    ],
  },
  {
    source: "construction",
    moduleKey: "construction",
    home: "/construction",
    title: "Construction",
    links: [
      { label: "Site visits", icon: ClipboardList, to: "/construction/site-visits" },
      { label: "Quotations", icon: FileText, to: "/construction/quotations" },
      { label: "Projects", icon: HardHat, to: "/construction/projects" },
      { label: "Material requests", icon: Layers, to: "/construction/material-requests" },
      { label: "Escrow wallet", icon: Wallet, to: "/food/user/wallet?from=construction" },
      { label: "Switch to contractor portal", icon: Building2, to: "/contractor" },
    ],
  },
  {
    source: "amc",
    moduleKey: "amc",
    home: "/amc",
    title: "AMC",
    links: [
      { label: "My AMC plans", icon: Briefcase, to: "/amc/visits" },
      { label: "AMC quotations", icon: FileText, to: "/amc/quotes" },
      { label: "AMC projects", icon: HardHat, to: "/amc/projects" },
    ],
  },
  {
    source: "security",
    moduleKey: "security",
    home: "/security",
    title: "QR Security",
    links: [{ label: "My tags & alerts", icon: ShieldCheck, to: "/security" }],
  },
];

const groupForSource = (source) => ACTIVITY_GROUPS.find((group) => group.source === source) || null;

const HELP_LINKS = [
  { label: "Help & support", icon: HelpCircle, to: "/profile/support" },
  { label: "Report a safety emergency", icon: AlertTriangle, to: "/food/user/profile/report-safety-emergency" },
  { label: "About us", icon: Info, to: "/profile/about" },
];

const LEGAL_LINKS = [
  { label: "Terms & conditions", icon: Scale, to: "/profile/terms" },
  { label: "Privacy policy", icon: Scale, to: "/profile/privacy" },
  { label: "Refund policy", icon: Scale, to: "/profile/refund" },
  { label: "Cancellation policy", icon: Scale, to: "/profile/cancellation" },
  { label: "Shipping policy", icon: Scale, to: "/profile/shipping" },
];

/** One row inside a grouped profile card. */
function OptionRow({ icon: Icon, label, to, onClick, busy, danger, nested = false }) {
  const row = (
    <div
      onClick={onClick}
      className={`group flex cursor-pointer items-center justify-between transition-colors hover:bg-slate-50/90 dark:hover:bg-gray-800/50 active:bg-slate-100/80 ${
        nested ? "px-3 py-2" : "px-3.5 py-2.5"
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={`flex shrink-0 items-center justify-center rounded-xl transition-transform group-hover:scale-105 ${
            nested ? "h-7 w-7" : "h-8 w-8"
          } ${
            danger ? "bg-rose-50 dark:bg-rose-950/30" : "bg-slate-100 dark:bg-gray-800"
          }`}
        >
          <Icon
            className={`${nested ? "h-3.5 w-3.5" : "h-4 w-4"} ${
              danger ? "text-rose-600 dark:text-rose-400" : "text-slate-700 dark:text-gray-300"
            } ${busy ? "animate-pulse" : ""}`}
          />
        </div>
        <span
          className={`truncate ${nested ? "text-[13px]" : "text-sm"} font-medium ${
            danger ? "text-rose-600 dark:text-rose-400" : "text-slate-900 dark:text-white"
          }`}
        >
          {label}
        </span>
      </div>
      <ChevronRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 dark:text-gray-500" />
    </div>
  );
  return to ? <Link to={to} className="block">{row}</Link> : row;
}

/** Expandable row inside a grouped card for secondary sections and policies. */
function AccordionRow({ icon: Icon, label, badge, open, onToggle, children }) {
  return (
    <div className={open ? "bg-amber-50/45 dark:bg-amber-950/15" : ""}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        className={`flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left transition-colors ${
          open
            ? "bg-amber-50/80 dark:bg-amber-950/25"
            : "hover:bg-slate-50/80 dark:hover:bg-gray-800/50"
        }`}
      >
        <div className="flex min-w-0 items-center gap-3">
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl transition-colors ${
              open
                ? "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                : "bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300"
            }`}
          >
            <Icon className="h-4 w-4" />
          </div>
          <span
            className={`truncate text-sm ${
              open
                ? "font-bold text-slate-950 dark:text-white"
                : "font-medium text-slate-900 dark:text-white"
            }`}
          >
            {label}
          </span>
          {badge != null ? (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                open
                  ? "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
                  : "bg-slate-100 text-slate-500 dark:bg-gray-800 dark:text-gray-400"
              }`}
            >
              {badge}
            </span>
          ) : null}
        </div>
        <ChevronDown
          className={`h-4 w-4 shrink-0 transition-transform duration-200 ${
            open
              ? "rotate-180 text-amber-700 dark:text-amber-300"
              : "text-slate-400 dark:text-gray-500"
          }`}
        />
      </button>
      {open ? (
        <div className="px-2.5 pb-2.5 pt-1">
          <div className="overflow-hidden rounded-xl border border-amber-200/80 bg-white shadow-2xs divide-y divide-slate-100 dark:border-amber-900/50 dark:bg-[#161616] dark:divide-gray-800">
            {children}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function Group({ title, children }) {
  return (
    <div className="mb-3.5">
      {title ? (
        <p className="mb-1.5 px-1 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400">
          {title}
        </p>
      ) : null}
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs divide-y divide-slate-100 dark:border-gray-800 dark:bg-[#1a1a1a] dark:divide-gray-800/80">
        {children}
      </div>
    </div>
  );
}

function GlobalProfileContent() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { userProfile, vegMode, setVegMode } = useProfile();
  const { modules } = useEnabledModules();
  const [searchParams] = useSearchParams();
  const openAddressSelector = useOpenAddressSelector("hub");

  // The service this profile was opened from: listed first, and where back goes.
  const sourceGroup = groupForSource(searchParams.get("from"));
  const fromQuery = sourceGroup ? `?from=${sourceGroup.source}` : "";
  const backPath = sourceGroup?.home || "/modules";
  const withFrom = (to) => (to.startsWith("/profile/") ? `${to}${fromQuery}` : to);

  const toggleVegMode = () => {
    const next = !vegMode;
    setVegMode(next);
    localStorage.setItem("userVegMode", String(next));
  };
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [openSections, setOpenSections] = useState({});
  const deliveryRef = useRef(null);

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const groups = useMemo(() => {
    return ACTIVITY_GROUPS.filter((group) => modules?.[group.moduleKey] !== false);
  }, [modules]);

  const activeGroup = useMemo(
    () => (sourceGroup ? groups.find((g) => g.source === sourceGroup.source) || null : null),
    [groups, sourceGroup],
  );
  const otherGroups = useMemo(
    () => (activeGroup ? groups.filter((g) => g.source !== activeGroup.source) : groups),
    [activeGroup, groups],
  );

  const avatarInitial =
    userProfile?.name?.charAt(0)?.toUpperCase() || userProfile?.phone?.charAt(1)?.toUpperCase() || "U";
  const displayName = userProfile?.name || userProfile?.phone || "User";
  const hasValidEmail = Boolean(userProfile?.email && userProfile.email.trim() !== "" && userProfile.email.includes("@"));
  const avatarSrc =
    typeof userProfile?.profileImage === "string"
      ? userProfile.profileImage.trim() || undefined
      : userProfile?.profileImage?.url || undefined;

  /** Everything a finished session leaves behind, shared by logging out and deleting the account. */
  const clearLocalSession = () => {
    clearModuleAuth("user");
    ["accessToken", "user_authenticated", "user_user", "user", "cart", ...USER_SESSION_PREFERENCE_KEYS].forEach((key) =>
      localStorage.removeItem(key),
    );
    try {
      sessionStorage.removeItem("user_post_login_redirect_v1");
    } catch {
      /* ignore */
    }
    dispatch(clearAuthState());
    window.dispatchEvent(new Event("userAuthChanged"));
  };

  const handleDeleteAccount = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await userAPI.deleteAccount();
      clearLocalSession();
      toast.success("Account deleted successfully");
      navigate("/user/auth/login", { replace: true });
    } catch (error) {
      toast.error(error?.response?.data?.message || "Failed to delete account. Please try again.");
    } finally {
      setDeleting(false);
    }
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setLoggingOut(true);
    try {
      // Best effort: the server session and a Google sign-in. Local cleanup runs regardless.
      try {
        await authAPI.logout(null, null, "web");
      } catch {
        /* continue with local cleanup */
      }
      try {
        const { signOut } = await import("firebase/auth");
        if (firebaseAuth?.currentUser) await signOut(firebaseAuth);
      } catch {
        /* continue with local cleanup */
      }
    } finally {
      clearLocalSession();
      toast.success("Logged out successfully");
      setLoggingOut(false);
      navigate("/user/auth/login", { replace: true });
    }
  };

  const otherServiceNodes = otherGroups.map((group) => {
    const GroupIcon = group.links[0]?.icon || LayoutGrid;
    const count = group.links.length + (group.vegMode ? 1 : 0);
    return (
      <AccordionRow
        key={group.moduleKey}
        icon={GroupIcon}
        label={group.title}
        badge={count}
        open={Boolean(openSections[group.moduleKey])}
        onToggle={() => toggleSection(group.moduleKey)}
      >
        {group.links.map((item) => (
          <OptionRow key={item.label} {...item} nested />
        ))}
        {group.vegMode ? (
          <OptionRow icon={Leaf} label={`Veg mode: ${vegMode ? "ON" : "OFF"}`} onClick={toggleVegMode} nested />
        ) : null}
      </AccordionRow>
    );
  });

  return (
    <>
      <AnimatedPage className="min-h-screen bg-[#f5f5f5] dark:bg-[#0a0a0a]">
      <div className="mx-auto w-full max-w-[650px] pb-28">
        {/* Sticky Header: Back Arrow + Title */}
        <header className="sticky top-0 z-40 flex items-center gap-2.5 border-b border-slate-200/80 bg-white/90 px-4 py-2.5 backdrop-blur-md dark:border-gray-800 dark:bg-[#111]/90">
          <Link to={backPath}>
            <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full p-0">
              <ArrowLeft className="h-5 w-5 text-black dark:text-white" />
            </Button>
          </Link>
          <h1 className="text-base font-bold text-slate-900 dark:text-white">Account</h1>
        </header>

        <div className="px-4 pt-3">
        {/* Profile Info Card */}
        <Card className="mb-3 overflow-hidden rounded-2xl border border-slate-200/80 bg-white py-0 shadow-xs dark:border-gray-800 dark:bg-[#1a1a1a]">
          <CardContent className="p-3.5">
            <div className="flex items-center gap-3.5">
              <Avatar className="h-12 w-12 shrink-0 border-0 bg-primary-orange/10">
                {avatarSrc && <AvatarImage src={avatarSrc} alt={displayName} />}
                <AvatarFallback className="bg-primary-orange/10 text-lg font-bold text-primary-orange">
                  {avatarInitial}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-base font-bold leading-tight text-slate-900 dark:text-white">{displayName}</h2>
                {hasValidEmail && (
                  <p className="mt-0.5 truncate text-xs text-slate-600 dark:text-gray-300">{userProfile.email}</p>
                )}
                {userProfile?.phone && (
                  <p className="mt-0.5 text-xs font-medium text-slate-500 dark:text-gray-400">
                    {userProfile.phone}
                  </p>
                )}
                {!hasValidEmail && !userProfile?.phone && (
                  <p className="mt-0.5 text-xs text-slate-400 dark:text-gray-500">Not available</p>
                )}
              </div>
              <Link
                to={`/profile/edit${fromQuery}`}
                className="shrink-0 rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200"
              >
                Edit
              </Link>
            </div>
          </CardContent>
        </Card>

        {/* Compact Quick-Action Bar */}
        <div className="mb-3.5 grid grid-cols-4 gap-2">
          {[
            { label: "Wallet", icon: Wallet, to: "/food/user/wallet" },
            { label: "Coupons", icon: Ticket, to: `/profile/coupons${fromQuery}` },
            { label: "Favourites", icon: Heart, to: `/profile/favorites${fromQuery}` },
            {
              label: "Addresses",
              icon: MapPin,
              onClick: () => openAddressSelector({ from: `/profile${fromQuery}` }),
            },
          ].map(({ label, icon: Icon, to, onClick }) => {
            const tile = (
              <div
                onClick={onClick}
                className="flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white px-2 py-2.5 text-center shadow-xs transition-colors hover:bg-slate-50 dark:border-gray-800 dark:bg-[#1a1a1a] dark:hover:bg-gray-800/60"
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-gray-800 dark:text-gray-300">
                  <Icon className="h-4 w-4" />
                </div>
                <span className="truncate text-[11px] font-semibold text-slate-800 dark:text-gray-200">{label}</span>
              </div>
            );
            return to ? <Link key={label} to={to} className="block min-w-0">{tile}</Link> : <div key={label} className="min-w-0">{tile}</div>;
          })}
        </div>

        {/* Active Service (expanded when opened from a specific module) */}
        {activeGroup ? (
          <Group title={activeGroup.title}>
            {activeGroup.links.map((item) => <OptionRow key={item.label} {...item} />)}
            {activeGroup.vegMode ? (
              <OptionRow icon={Leaf} label={`Veg mode: ${vegMode ? "ON" : "OFF"}`} onClick={toggleVegMode} />
            ) : null}
          </Group>
        ) : null}

        {/* Other Services (collapsed by default so the page stays compact) */}
        {otherGroups.length > 0 ? (
          <Group title={activeGroup ? "More" : "Services"}>
            <OptionRow icon={Gift} label="Refer & earn" to="/food/user/profile/refer-earn" />
            {activeGroup ? (
              <AccordionRow
                icon={LayoutGrid}
                label="Other services"
                badge={otherGroups.length}
                open={Boolean(openSections.otherServices)}
                onToggle={() => toggleSection("otherServices")}
              >
                {otherServiceNodes}
              </AccordionRow>
            ) : (
              otherServiceNodes
            )}
          </Group>
        ) : (
          <Group>
            <OptionRow icon={Gift} label="Refer & earn" to="/food/user/profile/refer-earn" />
          </Group>
        )}

        <Group title="Help & legal">
          {HELP_LINKS.map((item) => <OptionRow key={item.label} {...item} to={withFrom(item.to)} />)}
          <AccordionRow
            icon={Scale}
            label="Legal & policies"
            badge={LEGAL_LINKS.length}
            open={Boolean(openSections.legal)}
            onToggle={() => toggleSection("legal")}
          >
            {LEGAL_LINKS.map((item) => (
              <OptionRow key={item.label} {...item} to={withFrom(item.to)} nested />
            ))}
          </AccordionRow>
          <OptionRow icon={Truck} label="Become as a Delivery Boy" onClick={() => deliveryRef.current?.start()} />
        </Group>

        <Group>
          <OptionRow
            icon={Power}
            label={loggingOut ? "Logging out..." : "Log out"}
            busy={loggingOut}
            onClick={() => !loggingOut && setLogoutOpen(true)}
          />
          {userProfile?.role !== "ADMIN" && (
            <OptionRow
              icon={AlertTriangle}
              danger
              busy={deleting}
              label={deleting ? "Deleting account..." : "Delete Account"}
              onClick={() => !deleting && setDeleteOpen(true)}
            />
          )}
        </Group>
        </div>
      </div>

      <DeliveryPartnerRequest ref={deliveryRef} userProfile={userProfile} />
      {/* Opened from AMC or Construction: keep that service's own tabs, so Home goes back to it and not to the picker. */}
      {sourceGroup && ["amc", "construction"].includes(sourceGroup.source) ? (
        <ConstructionBottomNav flavorKey={sourceGroup.source} profileActive />
      ) : (
        <ModuleBottomNav active="account" />
      )}

      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Account?</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete your account? This action is irreversible. All your profile settings,
              transactions, and balance will be disabled.
            </DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setDeleteOpen(false)} disabled={deleting}>
              No, Keep it
            </Button>
            <Button
              className="flex-1 bg-rose-600 font-bold text-white hover:bg-rose-700"
              onClick={() => {
                setDeleteOpen(false);
                handleDeleteAccount();
              }}
              disabled={deleting}
            >
              Yes, Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={logoutOpen} onOpenChange={setLogoutOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Log out?</DialogTitle>
            <DialogDescription>You will need to sign in again to use any of the services.</DialogDescription>
          </DialogHeader>
          <div className="flex gap-2 pt-2">
            <Button variant="outline" className="flex-1" onClick={() => setLogoutOpen(false)} disabled={loggingOut}>
              Cancel
            </Button>
            <Button
              className="flex-1 bg-red-600 text-white hover:bg-red-700"
              onClick={() => {
                setLogoutOpen(false);
                handleLogout();
              }}
              disabled={loggingOut}
            >
              Log out
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      </AnimatedPage>

      <div
        aria-hidden="true"
        className="md:hidden pointer-events-none fixed inset-x-0 bottom-0 z-[490] h-20 bg-gradient-to-t from-[#f5f5f5] via-[#f5f5f5]/85 to-transparent dark:from-[#0a0a0a] dark:via-[#0a0a0a]/85"
      />
      {sourceGroup?.source === "construction" || sourceGroup?.source === "amc" ? (
        <ConstructionBottomNav />
      ) : (
        <ModuleBottomNav active="account" />
      )}
    </>
  );
}

/** The provider is the same one Food wraps its screens in, so both profiles read one customer record. */
export default function GlobalProfile() {
  return (
    <ProfileProvider>
      <GlobalProfileContent />
    </ProfileProvider>
  );
}
