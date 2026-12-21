// One partner role: its theme and its stack of screens.
import { ThemeScope } from "@/theme/theme";
import PanelStack from "./PanelStack";
export default function RoleStack({ theme }) {
  return <ThemeScope name={theme}><PanelStack /></ThemeScope>;
}
