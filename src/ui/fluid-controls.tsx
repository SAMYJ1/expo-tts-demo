import { BlurView } from "expo-blur";
import { GlassView, isGlassEffectAPIAvailable, isLiquidGlassAvailable } from "expo-glass-effect";
import type { ReactNode } from "react";
import { createContext, use, useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Pressable,
  type PressableProps,
  type StyleProp,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

export const fluidSpring = {
  damping: 24,
  mass: 0.82,
  reduceMotion: ReduceMotion.System,
  stiffness: 260,
} as const;

export const momentumSpring = {
  damping: 21,
  mass: 0.86,
  reduceMotion: ReduceMotion.System,
  stiffness: 230,
} as const;

const GlassSurfaceContext = createContext(false);

export function AdaptiveGlass({
  children,
  interactive = false,
  style,
}: {
  children: ReactNode;
  interactive?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const insideGlassSurface = use(GlassSurfaceContext);
  const [reduceTransparency, setReduceTransparency] = useState(false);

  useEffect(() => {
    void AccessibilityInfo.isReduceTransparencyEnabled().then(setReduceTransparency);
    const subscription = AccessibilityInfo.addEventListener("reduceTransparencyChanged", setReduceTransparency);
    return () => subscription.remove();
  }, []);

  if (insideGlassSurface) {
    return <View style={[{ backgroundColor: "rgba(255,255,255,0.58)" }, style]}>{children}</View>;
  }

  if (reduceTransparency) {
    return <GlassSurfaceContext value><View style={[{ backgroundColor: "#FFFEFE" }, style]}>{children}</View></GlassSurfaceContext>;
  }

  if (isLiquidGlassAvailable() && isGlassEffectAPIAvailable()) {
    return (
      <GlassSurfaceContext value>
        <GlassView
          glassEffectStyle="regular"
          isInteractive={interactive}
          style={style}
          tintColor="rgba(255,250,250,0.22)"
        >
          {children}
        </GlassView>
      </GlassSurfaceContext>
    );
  }

  return <GlassSurfaceContext value><BlurView intensity={86} style={style} tint="systemMaterial">{children}</BlurView></GlassSurfaceContext>;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

export function FluidPressable({
  disabled,
  onPressIn,
  onPressOut,
  pressedScale = 0.97,
  style,
  ...props
}: Omit<PressableProps, "style"> & {
  pressedScale?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(event) => {
        scale.value = withTiming(pressedScale, {
          duration: 110,
          easing: Easing.out(Easing.cubic),
          reduceMotion: ReduceMotion.System,
        });
        onPressIn?.(event);
      }}
      onPressOut={(event) => {
        scale.value = withSpring(1, fluidSpring);
        onPressOut?.(event);
      }}
      style={[style, disabled && { opacity: 0.36 }, animatedStyle]}
      {...props}
    />
  );
}
