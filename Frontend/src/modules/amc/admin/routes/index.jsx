import React, { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Loader from "@/modules/Food/components/Loader";
import amcAdminApi from "../services/amcAdminApi";

// The catalogue: Category -> Service -> Plan. Add/edit are full pages, not dialogs.
const Categories = React.lazy(() => import("../pages/Categories"));
const CategoryForm = React.lazy(() => import("../pages/CategoryForm"));
const Subcategories = React.lazy(() => import("../pages/Subcategories"));
const SubcategoryForm = React.lazy(() => import("../pages/SubcategoryForm"));
const Plans = React.lazy(() => import("../pages/Plans"));
const PlanForm = React.lazy(() => import("../pages/PlanForm"));

// Memberships: the Silver / Gold / Diamond boxes that bundle several services, and who bought them.
const Memberships = React.lazy(() => import("../pages/Memberships"));
const MembershipForm = React.lazy(() => import("../pages/MembershipForm"));
const Members = React.lazy(() => import("../pages/Members"));
const MemberWork = React.lazy(() => import("../pages/MemberWork"));

// The request and quotation screens are the Construction ones, pointed at the AMC API.
const PackageRequests = React.lazy(() => import("@/modules/construction/admin/pages/PackageRequests"));
const AllBookings = React.lazy(() => import("@/modules/construction/admin/pages/AllBookings"));
const BookingDetail = React.lazy(() => import("@/modules/construction/admin/pages/BookingDetail"));
const AmcQuotations = React.lazy(() => import("../pages/AmcQuotations"));
const Visits = React.lazy(() => import("../pages/Visits"));
const Contractors = React.lazy(() => import("../pages/Contractors"));
const Addons = React.lazy(() => import("../pages/Addons"));
const ContractorAssign = React.lazy(() => import("../pages/ContractorAssign"));
const ContractorRequests = React.lazy(() => import("../pages/ContractorRequests"));
const Dashboard = React.lazy(() => import("../pages/Dashboard"));
const FinanceOverview = React.lazy(() => import("../pages/finance/FinanceOverview"));
const FinanceTransactions = React.lazy(() => import("../pages/finance/FinanceTransactions"));
const GstReport = React.lazy(() => import("../pages/finance/GstReport"));
const HomeManagement = React.lazy(() => import("../pages/HomeManagement"));
const Settings = React.lazy(() => import("../pages/Settings"));

// Zones and professions are shared with Construction — the same screens, pointed at
// the AMC API so an AMC administrator's own permissions apply.
const Zones = React.lazy(() => import("@/modules/construction/admin/pages/fieldOps/Zones"));
const ZoneForm = React.lazy(() => import("@/modules/construction/admin/pages/fieldOps/ZoneForm"));
const Professions = React.lazy(() => import("@/modules/construction/admin/pages/fieldOps/Professions"));
const ProfessionForm = React.lazy(() => import("@/modules/construction/admin/pages/fieldOps/ProfessionForm"));

/** AMC admin routes, mounted at /admin/amc. */
export default function AmcAdminRoutes() {
  return (
    <Suspense fallback={<Loader />}>
      {/* Desktop office screens use the whole width: lift the shared 7xl cap for every AMC page. */}
      <div className="[&_.max-w-7xl]:!max-w-none">
      <Routes>
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<Dashboard />} />

        {/* Catalogue. `new` is declared before `:id` so it is never read as an id. */}
        <Route path="categories" element={<Categories />} />
        <Route path="categories/new" element={<CategoryForm />} />
        <Route path="categories/:id/edit" element={<CategoryForm />} />

        <Route path="services" element={<Subcategories />} />
        <Route path="services/new" element={<SubcategoryForm />} />
        <Route path="services/:id/edit" element={<SubcategoryForm />} />

        <Route path="plans" element={<Plans />} />
        <Route path="plans/new" element={<PlanForm />} />
        <Route path="plans/:id/edit" element={<PlanForm />} />

        <Route path="addons" element={<Addons />} />

        <Route path="memberships" element={<Memberships />} />
        <Route path="memberships/new" element={<MembershipForm />} />
        <Route path="memberships/:id/edit" element={<MembershipForm />} />
        <Route path="members" element={<Members />} />
        <Route path="members/:id" element={<MemberWork />} />

        {/* The old rate-card catalogue is replaced by the pages above. */}
        <Route path="packages" element={<Navigate to="/admin/amc/plans" replace />} />

        <Route path="finance" element={<Navigate to="/admin/amc/finance/overview" replace />} />
        <Route path="finance/overview" element={<FinanceOverview />} />
        <Route path="finance/transactions" element={<FinanceTransactions key="all" />} />
        <Route path="finance/refunds" element={<FinanceTransactions key="refunds" refundsOnly />} />
        <Route path="finance/gst" element={<GstReport />} />

        <Route path="all-bookings" element={<AllBookings />} />
        <Route path="all-bookings/:kind/:id" element={<BookingDetail />} />
        <Route path="requests" element={<PackageRequests key="amc" segment="amc" api={amcAdminApi} />} />
        <Route path="quotations" element={<AmcQuotations />} />
        <Route path="visits" element={<Visits />} />
        <Route path="contractors" element={<Contractors />} />
        <Route path="contractors/:id/edit" element={<ContractorAssign />} />
        <Route path="contractor-requests" element={<ContractorRequests />} />
        <Route path="home-management" element={<HomeManagement />} />
        {/* Field operations. `new` before `:id` so it is never read as an id. */}
        <Route path="zones" element={<Zones moduleKey="amc" />} />
        <Route path="zones/new" element={<ZoneForm moduleKey="amc" />} />
        <Route path="zones/:id/edit" element={<ZoneForm moduleKey="amc" />} />

        <Route path="professions" element={<Professions moduleKey="amc" />} />
        <Route path="professions/new" element={<ProfessionForm moduleKey="amc" />} />
        <Route path="professions/:id/edit" element={<ProfessionForm moduleKey="amc" />} />

        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/admin/amc/dashboard" replace />} />
      </Routes>
      </div>
    </Suspense>
  );
}
