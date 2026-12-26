import React, { Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Loader from "@/modules/Food/components/Loader";
import { SUPPLIER_LOGIN_PATH, getSupplier, hasSupplierSession, landingPath } from "./session";

const Login = React.lazy(() => import("./pages/Login"));
const Register = React.lazy(() => import("./pages/Register"));
const Status = React.lazy(() => import("./pages/Status"));
const Orders = React.lazy(() => import("./pages/Orders"));
const OrderDetail = React.lazy(() => import("./pages/OrderDetail"));
const Enquiry = React.lazy(() => import("./pages/Enquiry"));
const Prices = React.lazy(() => import("./pages/Prices"));
const Payments = React.lazy(() => import("./pages/Payments"));
const Profile = React.lazy(() => import("./pages/Profile"));

/** Sends a supplier to the screen that fits their approval. The server checks the same on every request. */
function Only({ when, children }) {
  const supplier = getSupplier();
  if (!hasSupplierSession() || !supplier) return <Navigate to={SUPPLIER_LOGIN_PATH} replace />;
  return when.includes(supplier.status) ? children : <Navigate to={landingPath(supplier)} replace />;
}

const working = (page) => <Only when={["approved"]}>{page}</Only>;

/** The Material Supplier app: shops the office buys construction material from. */
export default function MaterialSupplierRoutes() {
  return (
    <Suspense fallback={<Loader />}>
      <Routes>
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Only when={["registering", "rejected"]}><Register /></Only>} />
        <Route path="status" element={<Only when={["pending", "rejected"]}><Status /></Only>} />
        <Route path="orders" element={working(<Orders />)} />
        <Route path="orders/:id" element={working(<OrderDetail />)} />
        <Route path="enquiries/:id" element={working(<Enquiry />)} />
        <Route path="prices" element={working(<Prices />)} />
        <Route path="payments" element={working(<Payments />)} />
        <Route path="profile" element={working(<Profile />)} />
        <Route path="*" element={<Navigate to={SUPPLIER_LOGIN_PATH} replace />} />
      </Routes>
    </Suspense>
  );
}
