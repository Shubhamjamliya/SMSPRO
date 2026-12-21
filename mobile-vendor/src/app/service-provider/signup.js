import Signup from "@/modules/homeService/modules/vendor/pages/signup";
import { SignedOut } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Signup, { guard: SignedOut });
