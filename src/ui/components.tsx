import { SymbolView, type SFSymbol } from "expo-symbols";
import MaterialIcons from "@expo/vector-icons/MaterialIcons";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { ComponentProps, ReactNode } from "react";
import { useEffect } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  cancelAnimation,
  Easing,
  interpolate,
  runOnJS,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import { voiceById, type CuratedVoice } from "@/domain/authoring";
import { AdaptiveGlass, FluidPressable, fluidSpring } from "@/ui/fluid-controls";

export const colors = {
  background: "#FAF7F7",
  card: "#FFFEFE",
  ink: "#1D1B1B",
  muted: "#938989",
  subtle: "#F0EAEA",
  line: "#E8E0E0",
  cue: "#676CF6",
  danger: "#C93D35",
} as const;

type MaterialIconName = ComponentProps<typeof MaterialIcons>["name"];

const androidIconNames = {
  "arrow.down.to.line": "file-download",
  "arrow.up.arrow.down": "sort",
  "chevron.left": "chevron-left",
  "chevron.right": "chevron-right",
  "doc.text": "description",
  ellipsis: "more-horiz",
  "exclamationmark.triangle": "warning-amber",
  "exclamationmark.triangle.fill": "warning",
  folder: "folder",
  "pause.fill": "pause",
  "play.fill": "play-arrow",
  "slider.horizontal.3": "tune",
  "square.and.arrow.up": "share",
  "text.alignleft": "format-align-left",
  "wand.and.stars": "auto-fix-high",
  waveform: "graphic-eq",
  xmark: "close",
} satisfies Partial<Record<SFSymbol, MaterialIconName>>;

export function Icon({ name, size = 20, color = colors.ink }: { name: SFSymbol; size?: number; color?: string }) {
  if (Platform.OS === "android") {
    const androidName = androidIconNames[name as keyof typeof androidIconNames] ?? "help-outline";
    return <MaterialIcons color={color} name={androidName} size={size} />;
  }
  return <SymbolView name={name} resizeMode="scaleAspectFit" size={size} tintColor={color} weight="medium" />;
}

export function CircleButton({
  accessibilityLabel,
  disabled,
  filled,
  icon,
  onPress,
  size = 44,
  solid = false,
}: {
  accessibilityLabel: string;
  disabled?: boolean;
  filled?: boolean;
  icon: SFSymbol;
  onPress: () => void;
  size?: number;
  solid?: boolean;
}) {
  const fillProgress = useSharedValue(filled ? 1 : 0);
  useEffect(() => {
    fillProgress.value = withSpring(filled ? 1 : 0, fluidSpring);
  }, [fillProgress, filled]);
  const fillStyle = useAnimatedStyle(() => ({ opacity: fillProgress.value }));
  const iconStyle = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(fillProgress.value, [0, 0.5, 1], [1, 0.88, 1]) }],
  }));

  return (
    <View style={[styles.circleShell, { borderRadius: size / 2, height: size, width: size }, disabled && styles.disabled]}>
      {solid ? (
        <View style={[styles.circleGlass, styles.circleSolid, { borderRadius: size / 2 }]} />
      ) : (
        <AdaptiveGlass interactive style={[styles.circleGlass, { borderRadius: size / 2 }]}><View /></AdaptiveGlass>
      )}
      <Animated.View pointerEvents="none" style={[styles.circleFill, { borderRadius: size / 2 }, fillStyle]} />
      <FluidPressable
        accessibilityLabel={accessibilityLabel}
        accessibilityRole="button"
        disabled={disabled}
        hitSlop={8}
        onPress={onPress}
        style={[styles.circleControl, { borderRadius: size / 2, height: size, width: size }]}
      >
        <Animated.View style={iconStyle}><Icon color={filled ? "#FFFFFF" : colors.ink} name={icon} size={Math.round(size * 0.42)} /></Animated.View>
      </FluidPressable>
    </View>
  );
}

export function VoiceAvatar({ voice, size = 30 }: { voice: CuratedVoice; size?: number }) {
  return (
    <View
      accessibilityElementsHidden
      style={[styles.avatar, { backgroundColor: voice.colors[0], borderRadius: size / 2, height: size, width: size }]}
    >
      <View
        style={[
          styles.avatarStripe,
          {
            backgroundColor: voice.colors[1],
            height: size * 0.48,
            right: -size * 0.08,
            top: size * 0.18,
            width: size * 1.12,
          },
        ]}
      />
    </View>
  );
}

export function AvatarStack({ voiceIds, size = 24 }: { voiceIds: string[]; size?: number }) {
  const ids = voiceIds.slice(0, 3);
  const overlap = size * 0.62;
  return (
    <View style={{ height: size, width: size + Math.max(0, ids.length - 1) * overlap }}>
      {ids.map((id, index) => (
        <View key={id} style={{ left: index * overlap, position: "absolute", zIndex: ids.length - index }}>
          <VoiceAvatar size={size} voice={voiceById(id)} />
        </View>
      ))}
    </View>
  );
}

export function CueText({ children, style, trailing }: { children: string; style?: object; trailing?: ReactNode }) {
  const pieces = children.split(/(\[[^\]\n]+\])/g);
  return (
    <Text style={style}>
      {pieces.map((piece, index) =>
        /^\[[^\]\n]+\]$/.test(piece) ? (
          <Text key={`${piece}-${index}`} style={styles.cue}>{piece}</Text>
        ) : (
          <Text key={`${piece}-${index}`}>{piece}</Text>
        ),
      )}
      {trailing}
    </Text>
  );
}

export function Waveform({
  bars,
  playing = false,
  progress,
  onSeek,
}: {
  bars: number[];
  playing?: boolean;
  progress: number;
  onSeek: (progress: number) => void;
}) {
  const width = useSharedValue(1);
  const activity = useSharedValue(playing ? 1 : 0);
  const phase = useSharedValue(0);

  useEffect(() => {
    if (playing) {
      activity.value = withTiming(1, { duration: 160, easing: Easing.out(Easing.cubic) });
      phase.value = 0;
      phase.value = withRepeat(withTiming(1, { duration: 920, easing: Easing.linear }), -1, false);
      return;
    }
    cancelAnimation(phase);
    activity.value = withTiming(0, { duration: 180, easing: Easing.out(Easing.cubic) });
  }, [activity, phase, playing]);

  const seekAt = (x: number) => onSeek(Math.max(0, Math.min(1, x / width.value)));
  const pan = Gesture.Pan()
    .activeOffsetX([-4, 4])
    .failOffsetY([-14, 14])
    .maxPointers(1)
    .onUpdate((event) => runOnJS(seekAt)(event.x));
  const tap = Gesture.Tap().maxDistance(8).onEnd((event) => runOnJS(seekAt)(event.x));
  const gesture = Gesture.Race(pan, tap);

  return (
    <GestureDetector gesture={gesture}>
    <Animated.View
      accessibilityActions={[{ name: "decrement" }, { name: "increment" }]}
      accessibilityLabel="Audio position"
      accessibilityRole="adjustable"
      accessibilityValue={{ max: 100, min: 0, now: Math.round(progress * 100) }}
      accessible
      onAccessibilityAction={(event) => onSeek(Math.max(0, Math.min(1, progress + (event.nativeEvent.actionName === "increment" ? 0.05 : -0.05))))}
      onLayout={(event) => { width.value = event.nativeEvent.layout.width; }}
      style={styles.waveform}
    >
      {bars.map((height, index) => (
        <WaveBar
          activity={activity}
          color={progress > 0 && (index + 1) / bars.length <= progress ? colors.ink : "#B9AEAE"}
          height={7 + height * 28}
          index={index}
          key={index}
          phase={phase}
        />
      ))}
    </Animated.View>
    </GestureDetector>
  );
}

function WaveBar({ activity, color, height, index, phase }: { activity: SharedValue<number>; color: string; height: number; index: number; phase: SharedValue<number> }) {
  const animatedStyle = useAnimatedStyle(() => {
    const oscillation = Math.sin(phase.value * Math.PI * 2 + index * 0.84);
    return {
      transform: [{ scaleY: 1 + activity.value * (oscillation * 0.13 - 0.07) }],
    };
  });

  return <Animated.View style={[styles.waveBar, { backgroundColor: color, height }, animatedStyle]} />;
}

export function formatDuration(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return "--:--";
  const minutes = Math.floor(seconds / 60);
  return `${minutes}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

export function formatHistoryTime(timestamp: number) {
  const date = new Date(timestamp);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })
    : date.toLocaleDateString([], { day: "numeric", month: "short" });
}

const styles = StyleSheet.create({
  avatar: { overflow: "hidden" },
  avatarStripe: { borderRadius: 999, opacity: 0.92, position: "absolute", transform: [{ rotate: "-18deg" }] },
  circleShell: { position: "relative" },
  circleGlass: { bottom: 0, left: 0, overflow: "hidden", position: "absolute", right: 0, top: 0 },
  circleSolid: { backgroundColor: "#FFFFFF", borderColor: "rgba(70,55,55,0.05)", borderWidth: 1, boxShadow: "0 2px 9px rgba(50,35,35,0.10)" },
  circleFill: { backgroundColor: colors.ink, bottom: 0, left: 0, position: "absolute", right: 0, top: 0 },
  circleControl: { alignItems: "center", justifyContent: "center" },
  cue: { color: "#8B7D7D" },
  disabled: { opacity: 0.35 },
  pressed: { opacity: 0.65, transform: [{ scale: 0.97 }] },
  waveBar: { borderRadius: 99, flex: 1, maxWidth: 3, minWidth: 2 },
  waveform: { alignItems: "center", flex: 1, flexDirection: "row", gap: 2, height: 44, overflow: "hidden" },
});
