import BookingAlerts from "@/modules/homeService/modules/vendor/pages/BookingAlerts";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(BookingAlerts, { guard: Protected });
