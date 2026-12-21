import TrustScore from "@/modules/construction/contractor/pages/TrustScore";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(TrustScore, { guard: Approved });
