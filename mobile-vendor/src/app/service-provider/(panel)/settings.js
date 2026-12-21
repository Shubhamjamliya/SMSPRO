import Settings from "@/modules/homeService/modules/vendor/pages/Settings";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Settings, { guard: Protected });
