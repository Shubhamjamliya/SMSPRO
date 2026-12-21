import MyRatings from "@/modules/homeService/modules/vendor/pages/MyRatings";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(MyRatings, { guard: Protected });
