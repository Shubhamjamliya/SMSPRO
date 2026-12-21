import ProjectWorkspace from "@/modules/construction/contractor/pages/ProjectWorkspace";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(ProjectWorkspace, { guard: Approved });
