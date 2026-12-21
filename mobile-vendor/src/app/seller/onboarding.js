import Onboarding from "@/modules/seller/pages/Onboarding";
import { OnboardingGuard } from "@/modules/seller/SellerPanel";
import { screen } from "@/shell/screen";
export default screen(Onboarding, { guard: OnboardingGuard });
