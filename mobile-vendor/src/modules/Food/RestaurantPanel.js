// @native
import ProtectedRoute from "@/modules/Food/components/ProtectedRoute";
import RestaurantLayout from "@/modules/Food/components/restaurant/RestaurantLayout";
import { ThemeScope } from "@/theme/theme";
import { layout } from "@/shell/screen";
export default layout(function RestaurantPanel() {
  return <ProtectedRoute requiredRole="restaurant" loginPath="/food/restaurant/login"><ThemeScope name="partner"><RestaurantLayout /></ThemeScope></ProtectedRoute>;
});
