import Earnings from "@/modules/construction/contractor/pages/Earnings";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Earnings, { guard: Approved });
