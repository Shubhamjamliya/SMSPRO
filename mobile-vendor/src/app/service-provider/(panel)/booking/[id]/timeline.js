import BookingTimeline from "@/modules/homeService/modules/vendor/pages/BookingTimeline";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(BookingTimeline, { guard: Protected });
