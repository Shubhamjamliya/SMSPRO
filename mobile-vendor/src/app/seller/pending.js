import PendingApproval from "@/modules/seller/pages/PendingApproval";
import { PendingGuard } from "@/modules/seller/SellerPanel";
import { screen } from "@/shell/screen";
export default screen(PendingApproval, { guard: PendingGuard });
