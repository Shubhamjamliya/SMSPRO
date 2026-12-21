import Login from "@/modules/homeService/modules/vendor/pages/login";
import { SignedOut } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Login, { guard: SignedOut, frame: { top: "#140b07", bottom: "#2a160c", light: true } });
