import MyServices from "@/modules/homeService/modules/vendor/pages/MyServices";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(MyServices, { guard: Protected });
