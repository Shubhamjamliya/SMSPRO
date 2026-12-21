import BookingMap from "@/modules/homeService/modules/vendor/pages/BookingMap";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(BookingMap, { guard: Protected });
