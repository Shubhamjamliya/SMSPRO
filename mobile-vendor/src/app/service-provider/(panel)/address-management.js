import AddressManagement from "@/modules/homeService/modules/vendor/pages/AddressManagement";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(AddressManagement, { guard: Protected });
