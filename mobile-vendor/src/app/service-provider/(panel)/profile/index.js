import Profile from "@/modules/homeService/modules/vendor/pages/Profile";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Profile, { guard: Protected });
