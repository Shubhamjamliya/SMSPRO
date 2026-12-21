import AboutCleaningExpert from "@/modules/homeService/modules/vendor/pages/AboutCleaningExpert";
import { Protected } from "@/modules/homeService/guards";
import { screen } from "@/shell/screen";
export default screen(AboutCleaningExpert, { guard: Protected });
