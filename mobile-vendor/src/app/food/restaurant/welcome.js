import Welcome from "@/modules/Food/pages/restaurant/auth/Welcome";
import { RestaurantAuthGuard } from "@/modules/Food/guards";
import { screen } from "@/shell/screen";
export default screen(Welcome, { guard: RestaurantAuthGuard });
