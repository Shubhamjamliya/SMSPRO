import AmcVisits from "@/modules/construction/contractor/pages/AmcVisits";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(AmcVisits, { guard: Approved });
