import ForgotPassword from "@/modules/Food/pages/restaurant/auth/ForgotPassword";
import { RestaurantAuthGuard } from "@/modules/Food/guards";
import { screen } from "@/shell/screen";
export default screen(ForgotPassword, { guard: RestaurantAuthGuard });
