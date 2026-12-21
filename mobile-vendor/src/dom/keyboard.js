import { useEffect, useState } from "react";
import { Keyboard, View } from "react-native";

export function useKeyboardHeight() {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setHeight(e.endCoordinates?.height || 0));
    const hide = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return height;
}

/** Pushes a modal's content above the keyboard. */
export function KeyboardSpacer() {
  const height = useKeyboardHeight();
  return height ? <View style={{ height }} /> : null;
}
