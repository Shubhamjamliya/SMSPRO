import AmcJobs from "@/modules/construction/contractor/pages/AmcJobs";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(AmcJobs, { guard: Approved });
