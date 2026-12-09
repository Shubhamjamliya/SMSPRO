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

// The request and quotation screens are the Construction ones, pointed at the AMC API.
const PackageRequests = React.lazy(() => import("@/modules/construction/admin/pages/PackageRequests"));
const AmcQuotations = React.lazy(() => import("../pages/AmcQuotations"));
const Visits = React.lazy(() => import("../pages/Visits"));
const Contractors = React.lazy(() => import("../pages/Contractors"));
const ContractorRequests = React.lazy(() => import("../pages/ContractorRequests"));
const Dashboard = React.lazy(() => import("../pages/Dashboard"));
const Settings = React.lazy(() => import("../pages/Settings"));

/** AMC admin routes, mounted at /admin/amc. */
export default function AmcAdminRoutes() {
  return (
    <Suspense fallback={<Loader />}>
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

        {/* The old rate-card catalogue is replaced by the pages above. */}
        <Route path="packages" element={<Navigate to="/admin/amc/plans" replace />} />

        <Route path="requests" element={<PackageRequests key="amc" segment="amc" api={amcAdminApi} />} />
        <Route path="quotations" element={<AmcQuotations />} />
        <Route path="visits" element={<Visits />} />
        <Route path="contractors" element={<Contractors />} />
        <Route path="contractor-requests" element={<ContractorRequests />} />
        <Route path="settings" element={<Settings />} />
        <Route path="*" element={<Navigate to="/admin/amc/dashboard" replace />} />
      </Routes>
    </Suspense>
  );
}
