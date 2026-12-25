import { Button, Div, H1, Header, Nav, Span } from "@/dom/elements";
import { useState } from "react";
import { useNavigate, useLocation } from "@/dom/router";
import { ArrowLeft, Building2, CalendarClock, FileText, HardHat, Home, Menu } from "@/dom/lucide";
import { getContractorUser } from "@/modules/construction/contractor/utils/authContractor";
import ContractorSidebar from "@/modules/construction/contractor/components/ContractorSidebar";
import ContractorNotifications from "@/modules/construction/contractor/components/ContractorNotifications";
import IncomingVideoCall from "@/modules/construction/contractor/components/IncomingVideoCall";
import NewBookingAlert from "@/modules/construction/contractor/components/NewBookingAlert";
import { CONSTRUCTION_FONT } from "@/modules/construction/shared/fonts";

const TABS = [
  { to: "/contractor/dashboard", label: "Home", icon: Home },
  { to: "/contractor/package-requests", label: "Requests", icon: Building2 },
  { to: "/contractor/visits", label: "Visits", icon: CalendarClock },
  { to: "/contractor/quotations", label: "Quotes", icon: FileText },
  { to: "/contractor/projects", label: "Projects", icon: HardHat },
];

/**
 * The working contractor's app frame — header plus a bottom tab bar.
 *
 * Home first, then the order a job actually moves through: a paid site visit
 * request arrives, gets accepted and visited, gets quoted, and — once the
 * customer accepts — becomes a project with money held against it.
 *
 * Home earns its place because the dashboard is the landing page after login;
 * without it a contractor sitting on their own dashboard sees a nav bar with
 * nothing highlighted, which reads as broken.
 *
 * Earnings and Trust score are deliberately NOT tabs. Neither is a stage of the
 * pipeline, and both are reached from the dashboard, which is where a
 * contractor goes looking for money anyway.
 *
 * `onBack` swaps the hamburger for a proper back arrow — for a page that is a
 * step INTO something (a project's menu, a section inside it), not one of the
 * five tabs a contractor jumps straight to. Omit it and the hamburger stays.
 *
 * `wide` lets a page use the room on a desktop screen; phones look the same either way.
 *
 * `bottomBar` replaces the tab bar with the page's own actions (a long form's Save and Send),
 * so a contractor mid-form is not one tap from leaving it.
 */
export default function ContractorShell({ title, subtitle, children, action, onBack, wide, bottomBar }) {
  const navigate = useNavigate();
  const location = useLocation();
  const contractor = getContractorUser();
  const [menuOpen, setMenuOpen] = useState(false);
  const width = wide ? "max-w-lg" : "max-w-lg";

  return (
    <Div className="min-h-screen bg-slate-50 pb-20 antialiased" style={{ fontFamily: CONSTRUCTION_FONT }}>
      <ContractorSidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
      {/* A customer's video call rings here, on whatever page the contractor is on. */}
      <IncomingVideoCall />
      {/* A new job rings until it is looked at. */}
      <NewBookingAlert />

      <Header className="sticky top-0 z-10 border-b border-gray-100 bg-white/95 px-4 py-3.5 backdrop-blur">
        <Div className={`mx-auto flex items-center justify-between gap-2 ${width}`}>
          {/* The bar below holds five destinations; everything else lives in here. */}
          {onBack ? (
            <Button
              type="button"
              onClick={onBack}
              aria-label="Back"
              className="-ml-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700 transition-transform active:scale-95"
            >
              <ArrowLeft className="h-4 w-4 stroke-[2.5]" />
            </Button>
          ) : (
            <Button
              type="button"
              onClick={() => setMenuOpen(true)}
              aria-label="Open menu"
              className="-ml-1.5 shrink-0 rounded-lg p-2 text-gray-600"
            >
              <Menu className="h-5 w-5" />
            </Button>
          )}
          <Div className="min-w-0 flex-1">
            <H1 className="truncate text-[17px] font-bold tracking-tight text-gray-900">{title}</H1>
            <Div className="truncate text-xs text-gray-500">
              {subtitle || contractor?.businessName || ""}
            </Div>
          </Div>
          <Div className="flex shrink-0 items-center gap-1">
            {action}
            {/* Signing out lives in the menu; the bell is what a contractor reaches for constantly. */}
            <ContractorNotifications />
          </Div>
        </Div>
      </Header>

      <Div className={`mx-auto px-4 py-5 ${width}`}>{children}</Div>

      {bottomBar ? (
        <Div className="fixed inset-x-0 bottom-0 z-10 border-t border-gray-200 bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <Div className="mx-auto max-w-lg">{bottomBar}</Div>
        </Div>
      ) : (
      <Nav
        className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white"
        aria-label="Contractor sections"
      >
        <Div className="mx-auto flex max-w-lg">
          {TABS.map((tab) => {
            // Earnings and Trust score use this shell but are not tabs, and
            // both are reached from the dashboard. Falling back to Home keeps
            // one tab lit rather than leaving the bar looking dead.
            const onATab = TABS.some((t) => t.to !== "/contractor/dashboard"
              && location.pathname.startsWith(t.to));
            const active = tab.to === "/contractor/dashboard"
              ? !onATab
              : location.pathname.startsWith(tab.to);
            const Icon = tab.icon;
            return (
              <Button
                key={tab.to}
                type="button"
                onClick={() => navigate(tab.to)}
                aria-current={active ? "page" : undefined}
                className={`flex min-w-0 flex-1 flex-col items-center gap-0.5 px-0.5 py-2.5 text-[10px] font-semibold transition-colors ${
                  active ? "text-orange-600" : "text-gray-400"
                }`}
              >
                <Icon className="h-5 w-5" />
                <Span className="w-full truncate text-center">{tab.label}</Span>
              </Button>
            );
          })}
        </Div>
      </Nav>
      )}
    </Div>
  );
}
