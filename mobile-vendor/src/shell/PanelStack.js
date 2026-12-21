// The pages of one panel. Screens change at once, as on the website.
import { Stack } from "expo-router";

const OPTIONS = { headerShown: false, animation: "none", contentStyle: { backgroundColor: "#FFFFFF" } };
export default function PanelStack({ background }) {
  return <Stack screenOptions={background ? { ...OPTIONS, contentStyle: { backgroundColor: background } } : OPTIONS} />;
}
