import Login from "@/modules/Food/pages/restaurant/auth/Login";
import { RestaurantAuthGuard } from "@/modules/Food/guards";
import { screen } from "@/shell/screen";
export default screen(Login, { guard: RestaurantAuthGuard });
