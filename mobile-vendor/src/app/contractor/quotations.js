import Quotations from "@/modules/construction/contractor/pages/Quotations";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(Quotations, { guard: Approved });
