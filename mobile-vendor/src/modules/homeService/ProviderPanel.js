// @native
// Provider pages with the bottom tabs.
import { View } from "react-native";
import CashLimitModal from "@/modules/homeService/modules/vendor/components/common/CashLimitModal";
import BottomNav from "@/modules/homeService/modules/vendor/components/layout/BottomNav";
import PanelStack from "@/shell/PanelStack";
import { Frame, PanelContext } from "@/shell/screen";
const PANEL = { padBottom: 56 };
export default function ProviderPanel() {
  return (
    <PanelContext.Provider value={PANEL}>
      <Frame>
        <View style={{ flex: 1 }}><PanelStack /></View>
        <BottomNav />
        <CashLimitModal />
      </Frame>
    </PanelContext.Provider>
  );
}
