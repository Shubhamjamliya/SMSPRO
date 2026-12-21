import Visits from "@/modules/construction/contractor/pages/Visits";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Visits, { guard: Approved });
