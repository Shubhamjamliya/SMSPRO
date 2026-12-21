import OTP from "@/modules/Food/pages/restaurant/auth/OTP";
import { RestaurantAuthGuard } from "@/modules/Food/guards";
import { screen } from "@/shell/screen";
export default screen(OTP, { guard: RestaurantAuthGuard });
