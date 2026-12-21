import EditProfile from "@/modules/homeService/modules/vendor/pages/Profile/EditProfile";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(EditProfile, { guard: Protected });
