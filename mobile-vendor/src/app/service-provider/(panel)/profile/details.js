import ProfileDetails from "@/modules/homeService/modules/vendor/pages/Profile/ProfileDetails";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(ProfileDetails, { guard: Protected });
