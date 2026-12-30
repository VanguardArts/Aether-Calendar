import { useMemo } from "react";
import { Gesture } from "react-native-gesture-handler";

/** Horizontal swipes that leave vertical scrolling alone. */
export function useSwipe(onSwipe: (dir: 1 | -1) => void) {
  return useMemo(
    () =>
      Gesture.Pan()
        .runOnJS(true)
        .activeOffsetX([-28, 28])
        .failOffsetY([-14, 14])
        .onEnd((e) => {
          if (Math.abs(e.translationX) > 44) onSwipe(e.translationX < 0 ? 1 : -1);
        }),
    [onSwipe],
  );
}
