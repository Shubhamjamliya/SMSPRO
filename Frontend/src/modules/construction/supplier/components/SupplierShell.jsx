import { useEffect, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { ArrowLeft, IndianRupee, Package, Tag, UserRound } from "lucide-react";
import ContractorNotifications from "../../contractor/components/ContractorNotifications";
import { CONSTRUCTION_FONT } from "../../shared/fonts";
import supplierApi from "../supplierApi";
import { getSupplier } from "../session";

const TABS = [
  { to: "/material-supplier/orders", label: "Orders", icon: Package },
  { to: "/material-supplier/payments", label: "Payments", icon: IndianRupee },
  { to: "/material-supplier/profile", label: "Profile", icon: UserRound },
];

const PRICES = { to: "/material-supplier/prices", label: "Prices", icon: Tag };
/** Asked once per visit: whether the office uses price lists. */
let priceList = null;

export default function SupplierShell({ title, backTo, children }) {
  const navigate = useNavigate();
  const [prices, setPrices] = useState(Boolean(priceList));
  useEffect(() => {
    if (priceList === null) supplierApi.getMe().then((me) => { priceList = me.priceList === true; setPrices(priceList); }).catch(() => {});
  }, []);
  const tabs = prices ? [TABS[0], PRICES, ...TABS.slice(1)] : TABS;
  return (
    <div className="min-h-screen bg-slate-50 pb-20 antialiased" style={{ fontFamily: CONSTRUCTION_FONT }}>
      <header className="sticky top-0 z-10 border-b border-gray-100 bg-white/95 px-4 py-3.5 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-2">
          {backTo ? (
            <button type="button" aria-label="Back" onClick={() => navigate(backTo)} className="-ml-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
              <ArrowLeft className="h-4 w-4" />
            </button>
          ) : null}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-bold text-gray-900">{title}</h1>
            <p className="truncate text-xs text-gray-500">{getSupplier()?.businessName}</p>
          </div>
          <ContractorNotifications api={supplierApi} emptyText="New orders, deliveries and payments will show up here." />
        </div>
      </header>
      <main className="mx-auto max-w-lg space-y-4 px-4 py-5">{children}</main>
      <nav aria-label="Supplier sections" className="fixed inset-x-0 bottom-0 border-t border-gray-200 bg-white">
        <div className="mx-auto flex max-w-lg">
          {tabs.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} className={({ isActive }) => `flex flex-1 flex-col items-center gap-0.5 py-2.5 text-[11px] font-semibold ${isActive ? "text-orange-600" : "text-gray-400"}`}>
              <Icon className="h-5 w-5" /> {label}
            </NavLink>
          ))}
        </div>
      </nav>
    </div>
  );
}
