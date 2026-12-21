// @native
import { AuthPageGuard } from "@/core/guards/RouteGuard";
export const RestaurantAuthGuard = ({ children }) => <AuthPageGuard module="restaurant" home="/food/restaurant">{children}</AuthPageGuard>;
