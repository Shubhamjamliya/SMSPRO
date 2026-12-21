import VerificationPage from "@/modules/homeService/modules/vendor/pages/VerificationPage";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(VerificationPage, { guard: Protected });
