import Wallet from "@/modules/homeService/modules/vendor/pages/Wallet";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Wallet, { guard: Protected });
