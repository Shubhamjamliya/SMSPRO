import Projects from "@/modules/construction/contractor/pages/Projects";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Projects, { guard: Approved });
