import PackageRequestDetail from "@/modules/construction/contractor/pages/PackageRequestDetail";
import { Approved } from "@/modules/construction/contractor/guards";
import { screen } from "@/shell/screen";
export default screen(PackageRequestDetail, { guard: Approved });
