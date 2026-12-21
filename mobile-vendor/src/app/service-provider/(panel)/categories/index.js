import Categories from "@/modules/homeService/modules/vendor/pages/Categories";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(Categories, { guard: Protected });
