import { Redirect } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { SPLoginScreen } from "../../screens/serviceProvider/SPAuthScreens";

export default function ServiceProviderLogin() {
  const { ready, role } = useAuth();
  if (ready && role === "service_provider") return <Redirect href="/service-provider" />;
  return <SPLoginScreen />;
}
