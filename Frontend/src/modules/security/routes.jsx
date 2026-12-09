import React, { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AppShellSkeleton } from "@food/components/ui/loading-skeletons";
import { SecurityProvider } from "./context/SecurityContext";

const Home = lazy(() => import("./pages/Home"));
const Assets = lazy(() => import("./pages/Assets"));
const AddAsset = lazy(() => import("./pages/AddAsset"));
const AssetDetail = lazy(() => import("./pages/AssetDetail"));
const Alerts = lazy(() => import("./pages/Alerts"));
const Drivers = lazy(() => import("./pages/Drivers"));
const DriverLive = lazy(() => import("./pages/DriverLive"));
const DriverMode = lazy(() => import("./pages/DriverMode"));
const Family = lazy(() => import("./pages/Family"));
const FamilyLive = lazy(() => import("./pages/FamilyLive"));
const DriverPass = lazy(() => import("./pages/DriverPass"));

/**
 * QR Security — owner and driver app, mounted at /security/* behind login and
 * the module switch (see app/routes.jsx). The public scan pages (/s/…) live
 * outside this router on purpose: they need no login and must stay tiny.
 */
export default function SecurityApp() {
  return (
    <SecurityProvider>
      <Suspense fallback={<AppShellSkeleton />}>
        <Routes>
          <Route index element={<Home />} />
          <Route path="tags" element={<Assets />} />
          <Route path="tags/new" element={<AddAsset />} />
          <Route path="tags/:id" element={<AssetDetail />} />
          <Route path="alerts" element={<Alerts />} />
          <Route path="drivers" element={<Drivers />} />
          <Route path="drivers/:linkId" element={<DriverLive />} />
          {["family", "school", "office"].map((g) => (
            <React.Fragment key={g}>
              <Route path={g} element={<Family group={g} />} />
              <Route path={`${g}/:linkId`} element={<FamilyLive group={g} />} />
            </React.Fragment>
          ))}
          <Route path="driver" element={<DriverMode />} />
          <Route path="driver/pass/:linkId" element={<DriverPass />} />
          <Route path="*" element={<Navigate to="/security" replace />} />
        </Routes>
      </Suspense>
    </SecurityProvider>
  );
}
