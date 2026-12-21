import Profile from "@/modules/construction/contractor/pages/Profile";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Profile, { guard: Approved });
