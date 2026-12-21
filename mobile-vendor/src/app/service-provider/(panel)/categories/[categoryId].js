import CategoryDetail from "@/modules/homeService/modules/vendor/pages/Categories/CategoryDetail";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(CategoryDetail, { guard: Protected });
