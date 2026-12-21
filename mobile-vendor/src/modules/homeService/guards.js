// @native
import ProtectedRoute from "@/modules/homeService/components/auth/ProtectedRoute";
import PublicRoute from "@/modules/homeService/components/auth/PublicRoute";
export const Protected = ({ children }) => <ProtectedRoute userType="vendor">{children}</ProtectedRoute>;
export const SignedOut = ({ children }) => <PublicRoute userType="vendor">{children}</PublicRoute>;
