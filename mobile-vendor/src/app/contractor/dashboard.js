import Dashboard from "@/modules/construction/contractor/pages/Dashboard";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Dashboard, { guard: Approved });
