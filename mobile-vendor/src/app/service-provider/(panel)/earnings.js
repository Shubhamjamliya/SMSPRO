import Earnings from "@/modules/homeService/modules/vendor/pages/Earnings";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Earnings, { guard: Protected });
