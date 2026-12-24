import { useEffect, useState } from "react";
import { Keyboard, Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

/** Space the keyboard takes from the bottom of the window (0 when hidden). */
export function useKeyboardSpace(): number {
  const [height, setHeight] = useState(0);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    const ios = Platform.OS === "ios";
    const a = Keyboard.addListener(ios ? "keyboardWillShow" : "keyboardDidShow", (e) => setHeight(e.endCoordinates.height));
    const b = Keyboard.addListener(ios ? "keyboardWillHide" : "keyboardDidHide", () => setHeight(0));
    return () => {
      a.remove();
      b.remove();
    };
  }, []);
  // Android reports the height without the navigation bar underneath it.
  return height ? height + (Platform.OS === "android" ? insets.bottom : 0) : 0;
}
