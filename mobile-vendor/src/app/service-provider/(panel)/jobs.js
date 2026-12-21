import ActiveJobs from "@/modules/homeService/modules/vendor/pages/ActiveJobs";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(ActiveJobs, { guard: Protected });
