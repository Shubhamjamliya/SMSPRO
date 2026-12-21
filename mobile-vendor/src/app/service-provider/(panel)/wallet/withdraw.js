import WithdrawalRequest from "@/modules/homeService/modules/vendor/pages/WithdrawalRequest";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(WithdrawalRequest, { guard: Protected });
