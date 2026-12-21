import SettlementHistory from "@/modules/homeService/modules/vendor/pages/Wallet/SettlementHistory";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(SettlementHistory, { guard: Protected });
