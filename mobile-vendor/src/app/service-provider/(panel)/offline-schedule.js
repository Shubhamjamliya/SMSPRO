import OfflineSchedule from "@/modules/homeService/modules/vendor/pages/OfflineSchedule";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(OfflineSchedule, { guard: Protected });
