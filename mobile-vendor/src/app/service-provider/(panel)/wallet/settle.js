import SettlementRequest from "@/modules/homeService/modules/vendor/pages/Wallet/SettlementRequest";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(SettlementRequest, { guard: Protected });
