import PrivacyPolicy from "@/modules/homeService/modules/user/pages/PrivacyPolicy";
import { SignedOut } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(PrivacyPolicy, { guard: SignedOut });
