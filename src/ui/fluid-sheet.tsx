import type { ReactNode } from "react";
import { createContext, use, useEffect, useRef } from "react";
import { Modal, Platform, Pressable, StyleSheet, type StyleProp, View, type ViewStyle } from "react-native";
import { Gesture, GestureDetector, GestureHandlerRootView } from "react-native-gesture-handler";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { AdaptiveGlass, momentumSpring } from "@/ui/fluid-controls";

const FluidSheetDismissContext = createContext<() => void>(() => undefined);

export function useFluidSheetDismiss() {
  return use(FluidSheetDismissContext);
}

export function FluidSheet({
  children,
  contentStyle,
  floating = false,
  minHeight,
  onClose,
  onDismissStart,
  solid = false,
}: {
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  floating?: boolean;
  minHeight: number;
  onClose: () => void;
  onDismissStart?: () => void;
  solid?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const dismissing = useRef(false);
  const dismissStarted = useRef(false);
  const bottomPadding = Math.max(floating ? 14 : 16, insets.bottom, Platform.OS === "android" ? 48 : 0);
  const travel = minHeight + 96;
  const translateY = useSharedValue(reduceMotion ? 0 : travel);
  const appearance = useSharedValue(0);
  const dragOrigin = useSharedValue(0);

  useEffect(() => {
    appearance.value = withTiming(1, {
      duration: 180,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
    if (!reduceMotion) translateY.value = withSpring(0, momentumSpring);
  }, [appearance, reduceMotion, translateY]);

  const finishClose = () => {
    if (dismissing.current) return;
    dismissing.current = true;
    onClose();
  };

  const dismiss = (velocity = 0) => {
    if (!dismissStarted.current) {
      dismissStarted.current = true;
      onDismissStart?.();
    }
    appearance.value = withTiming(0, {
      duration: 140,
      easing: Easing.out(Easing.cubic),
      reduceMotion: ReduceMotion.System,
    });
    if (reduceMotion) {
      appearance.value = withTiming(0, { duration: 140, reduceMotion: ReduceMotion.System }, (finished) => {
        if (finished) runOnJS(finishClose)();
      });
      return;
    }
    translateY.value = withSpring(travel, { ...momentumSpring, velocity: Math.max(velocity, 0) }, (finished) => {
      if (finished) runOnJS(finishClose)();
    });
  };

  const pan = Gesture.Pan()
    .activeOffsetY([-8, 8])
    .failOffsetX([-28, 28])
    .onBegin(() => {
      dragOrigin.value = translateY.value;
    })
    .onUpdate((event) => {
      const proposed = dragOrigin.value + event.translationY;
      if (proposed >= 0) {
        translateY.value = proposed;
        return;
      }
      const overshoot = Math.abs(proposed);
      translateY.value = -(overshoot * minHeight * 0.38) / (minHeight + overshoot * 0.38);
    })
    .onEnd((event) => {
      const projected = translateY.value + Math.max(0, event.velocityY) * 0.18;
      if (event.velocityY > 820 || projected > minHeight * 0.32) {
        runOnJS(dismiss)(event.velocityY);
        return;
      }
      translateY.value = withSpring(0, { ...momentumSpring, velocity: event.velocityY });
    });

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: appearance.value * interpolate(
      Math.max(0, translateY.value),
      [0, travel],
      [0.22, 0],
      Extrapolation.CLAMP,
    ),
  }));
  const sheetStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? appearance.value : 1,
    transform: [{ translateY: reduceMotion ? 0 : translateY.value }],
  }));

  return (
    <Modal animationType="none" hardwareAccelerated onRequestClose={() => dismiss()} transparent>
      <GestureHandlerRootView style={styles.root}>
        <View style={[styles.root, floating && styles.rootFloating]}>
          <Animated.View pointerEvents="none" style={[styles.scrim, scrimStyle]} />
          <Pressable accessibilityLabel="Close sheet" onPress={() => dismiss()} style={StyleSheet.absoluteFill} />
          <GestureDetector gesture={pan}>
            <Animated.View
              style={[
                styles.shell,
                floating ? styles.shellFloating : styles.shellEdge,
                { minHeight },
                sheetStyle,
              ]}
            >
              <FluidSheetDismissContext value={() => dismiss()}>
                {solid ? (
                  <View
                    style={[
                      styles.surface,
                      styles.surfaceSolid,
                      floating ? styles.surfaceFloating : styles.surfaceEdge,
                      contentStyle,
                      { paddingBottom: bottomPadding },
                    ]}
                  >
                    {children}
                  </View>
                ) : (
                  <AdaptiveGlass
                    style={[
                      styles.surface,
                      floating ? styles.surfaceFloating : styles.surfaceEdge,
                      contentStyle,
                      { paddingBottom: bottomPadding },
                    ]}
                  >
                    {children}
                  </AdaptiveGlass>
                )}
              </FluidSheetDismissContext>
            </Animated.View>
          </GestureDetector>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: "flex-end" },
  rootFloating: { padding: 8 },
  scrim: { backgroundColor: "#181414", bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  shell: { overflow: "hidden" },
  shellEdge: { borderTopLeftRadius: 36, borderTopRightRadius: 36 },
  shellFloating: { borderBottomLeftRadius: 50, borderBottomRightRadius: 50, borderTopLeftRadius: 34, borderTopRightRadius: 34, boxShadow: "0 20px 45px rgba(0,0,0,0.10)" },
  surface: { flex: 1, overflow: "hidden" },
  surfaceSolid: { backgroundColor: "#FFFFFF" },
  surfaceEdge: { borderTopLeftRadius: 36, borderTopRightRadius: 36, paddingHorizontal: 20, paddingTop: 14 },
  surfaceFloating: { borderBottomLeftRadius: 50, borderBottomRightRadius: 50, borderTopLeftRadius: 34, borderTopRightRadius: 34, paddingTop: 16 },
});
