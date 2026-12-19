// Web /food/delivery/verification.
import { Redirect } from "expo-router";
import { useAuth } from "../context/AuthContext";
import VerificationScreen from "../screens/auth/VerificationScreen";

export default function Verification() {
  const { ready, isAuthenticated } = useAuth();
  if (ready && !isAuthenticated) return <Redirect href="/login" />;
  return <VerificationScreen />;
}
