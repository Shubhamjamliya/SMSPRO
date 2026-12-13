// The one customer profile (web "/profile", GlobalProfilePage). Food's Profile tab shows the same screen.
import { withProtected } from "../../navigation/Protected";
import ProfileScreen from "../../screens/account/ProfileScreen";

export default withProtected(ProfileScreen);
