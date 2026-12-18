import { useEffect, useState } from "react";
import { Keyboard } from "react-native";

export default function useKeyboardOpen() {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    const a = Keyboard.addListener("keyboardDidShow", () => setShown(true));
    const b = Keyboard.addListener("keyboardDidHide", () => setShown(false));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  return shown;
}
