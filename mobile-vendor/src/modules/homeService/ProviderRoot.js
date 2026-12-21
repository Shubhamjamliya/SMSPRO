// @native
// Service provider app: language, socket, and the new-booking alert over every page.
import GlobalBookingAlert from "@/modules/homeService/modules/vendor/components/common/GlobalBookingAlert";
import { LanguageProvider } from "@/modules/homeService/context/LanguageContext";
import { SocketProvider } from "@/modules/homeService/context/SocketContext";
import PanelStack from "@/shell/PanelStack";
import { layout } from "@/shell/screen";
import { ThemeScope } from "@/theme/theme";
export default layout(function ProviderRoot() {
  return (
    <ThemeScope name="provider">
      <LanguageProvider>
        <SocketProvider>
          <PanelStack />
          <GlobalBookingAlert />
        </SocketProvider>
      </LanguageProvider>
    </ThemeScope>
  );
});
