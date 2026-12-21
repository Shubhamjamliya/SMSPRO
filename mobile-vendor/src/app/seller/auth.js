import Auth from "@/modules/seller/pages/Auth";
import { SellerAuthGuard } from "@/modules/seller/SellerPanel";
import { screen } from "@/shell/screen";
export default screen(Auth, { guard: SellerAuthGuard, frame: { top: "#140b07", bottom: "#2a160c", light: true } });
