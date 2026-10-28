import React, { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Loader from "@/modules/Food/components/Loader";
import amcAdminApi from "../services/amcAdminApi";

const Services = React.lazy(() => import("../pages/Services"));
const Packages = React.lazy(() => import("../pages/Packages"));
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
        <Route path="packages" element={<Packages />} />
        <Route path="services" element={<Services />} />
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
