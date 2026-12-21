// Web /food/delivery/login. A signed-in partner skips it (AuthPageGuard).
import { Redirect } from "expo-router";
import { useAuth } from "../context/AuthContext";
import SignInScreen from "../screens/auth/SignInScreen";

export default function Login() {
  const { ready, isAuthenticated } = useAuth();
  if (ready && isAuthenticated) return <Redirect href="/" />;
  return <SignInScreen />;
}
