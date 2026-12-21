import PackageRequests from "@/modules/construction/contractor/pages/PackageRequests";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(PackageRequests, { guard: Approved });
