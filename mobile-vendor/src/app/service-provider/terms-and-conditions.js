import TermsAndConditions from "@/modules/homeService/modules/user/pages/TermsAndConditions";
import { SignedOut } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(TermsAndConditions, { guard: SignedOut });
