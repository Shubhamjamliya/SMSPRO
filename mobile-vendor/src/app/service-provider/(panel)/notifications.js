import Notifications from "@/modules/homeService/modules/vendor/pages/Notifications";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Notifications, { guard: Protected });
