import Register from "@/modules/construction/contractor/pages/Register";
import { Onboarding } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Register, { guard: Onboarding });
