import Dashboard from "@/modules/homeService/modules/vendor/pages/Dashboard";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Dashboard, { guard: Protected });
