// @native
// Who may open which seller page (the web's SellerAccessRouter) and the panel around them.
import { useEffect, useState } from "react";
import { useAuth } from "@/core/context/AuthContext";
import ProtectedRoute from "@/core/guards/ProtectedRoute";
import { AuthPageGuard } from "@/core/guards/RouteGuard";
import { ThemeScope } from "@/theme/theme";
import { Div, Span } from "@/dom/elements";
import { Navigate } from "@/dom/router";
import DashboardLayout from "@/shared/layout/DashboardLayout";
import PanelStack from "@/shell/PanelStack";

const Loader = () => (
  <Div className="flex min-h-[50vh] items-center justify-center font-black text-slate-600">
    <Span>Loading seller workspace...</Span>
  </Div>
);

/** children: (access) => node, once the seller's profile is known. */
function SellerAccess({ children }) {
  const { user, refreshUser } = useAuth();
  const [checking, setChecking] = useState(!user);
  useEffect(() => {
    if (user) return undefined;
    let alive = true;
    refreshUser().catch(() => {}).finally(() => { if (alive) setChecking(false); });
    return () => { alive = false; };
  }, [refreshUser, user]);

  if (!user) return checking ? <Loader /> : <Navigate to="/seller/auth" replace />;
  const approved = user.approved !== false && (!user.approvalStatus || user.approvalStatus === "approved");
  const submitted = user.onboardingSubmitted === true;
  return children({ approved, submitted, requiresOnboarding: !approved && (!submitted || user.approvalStatus === "draft") });
}

export const OnboardingGuard = ({ children }) => (
  <ProtectedRoute><SellerAccess>{({ approved }) => (approved ? <Navigate to="/seller" replace /> : <ThemeScope name="seller-auth">{children}</ThemeScope>)}</SellerAccess></ProtectedRoute>
);
export const PendingGuard = ({ children }) => (
  <ProtectedRoute>
    <SellerAccess>{({ approved, submitted }) => (approved ? <Navigate to="/seller" replace /> : submitted ? <ThemeScope name="seller-auth">{children}</ThemeScope> : <Navigate to="/seller/onboarding" replace />)}</SellerAccess>
  </ProtectedRoute>
);
export default function SellerPanel() {
  return (
    <ProtectedRoute>
      <SellerAccess>
        {({ approved, requiresOnboarding }) => (approved
          ? <DashboardLayout title="Seller Panel"><PanelStack background="#E2E8F0" /></DashboardLayout>
          : <Navigate to={requiresOnboarding ? "/seller/onboarding" : "/seller/pending"} replace />)}
      </SellerAccess>
    </ProtectedRoute>
  );
}
/** The panel's page margin. */
export const inPanel = (Page) => function SellerPage(props) {
  return <Div className="w-full px-3 py-4"><Page {...props} /></Div>;
};
export const SellerAuthGuard = ({ children }) => (
  <AuthPageGuard module="seller" home="/seller"><ThemeScope name="partner-auth">{children}</ThemeScope></AuthPageGuard>
);
