import BookingAlert from "@/modules/homeService/modules/vendor/pages/BookingAlert";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(BookingAlert, { guard: Protected });
