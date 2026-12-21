import { Redirect } from "expo-router";
import { useAuth } from "../../context/AuthContext";
import { RestaurantLoginScreen } from "../../screens/restaurant/RestaurantAuthScreens";

export default function RestaurantLogin() {
  const { ready, role } = useAuth();
  if (ready && role === "restaurant") return <Redirect href="/restaurant" />;
  return <RestaurantLoginScreen />;
}
