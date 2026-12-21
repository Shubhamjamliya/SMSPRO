import Status from "@/modules/construction/contractor/pages/Status";
import { Pending } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Status, { guard: Pending });
