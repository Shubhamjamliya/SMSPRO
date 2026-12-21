import Signup from "@/modules/Food/pages/restaurant/auth/Signup";
import { RestaurantAuthGuard } from "@/modules/Food/guards";
import { screen } from "@/shell/screen";
export default screen(Signup, { guard: RestaurantAuthGuard });
