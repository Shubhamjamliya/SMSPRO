import BookingDetails from "@/modules/homeService/modules/vendor/pages/BookingDetails";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(BookingDetails, { guard: Protected });
