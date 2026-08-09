import { router } from "expo-router";
import { Platform, ScrollView, StyleSheet, Text, useWindowDimensions, View } from "react-native";
import { useEffect, useMemo, useState } from "react";
import Animated, { FadeIn, FadeOut } from "react-native-reanimated";

import type { HistoryRecord, PendingGeneration } from "@/domain/history";
import { saveAudioToFiles, shareAudio } from "@/services/export-audio";
import { useApp } from "@/state/app-context";
import { AvatarStack, CircleButton, colors, formatHistoryTime, Icon, Waveform } from "@/ui/components";
import { AdaptiveGlass, FluidPressable } from "@/ui/fluid-controls";
import { FluidSheet, useFluidSheetDismiss } from "@/ui/fluid-sheet";

export function ResultSheet({ onClose }: { onClose: () => void }) {
  const { width } = useWindowDimensions();
  const {
    activeAudioId,
    audioPlaying,
    audioProgress,
    currentResult,
    history,
    pauseAudio,
    seekAudio,
    toggleAudio,
  } = useApp();
  const [toast, setToast] = useState<string | null>(null);
  const cardWidth = Math.min(338, width - 64);
  const allItems = useMemo(() => {
    if (!currentResult) return [];
    return [currentResult, ...history.filter((item) => item.id !== currentResult.id)];
  }, [currentResult, history]);
  const items = allItems.slice(0, 3);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 1900);
    return () => clearTimeout(timer);
  }, [toast]);

  if (!currentResult) return null;

  const runUtility = async (action: "save" | "share", item: PendingGeneration | HistoryRecord) => {
    pauseAudio();
    try {
      if (action === "save") await saveAudioToFiles(item.audioUri, item.createdAt);
      else await shareAudio(item.audioUri, item.createdAt);
    } catch {
      setToast("Audio export is unavailable for this result.");
    }
  };

  return (
    <FluidSheet floating minHeight={364} onClose={onClose} solid={Platform.OS === "android"}>
          <View style={styles.header}>
            <ResultCloseButton />
            <Text style={styles.title}>Generation</Text>
            <View style={styles.headerSpacer} />
          </View>
          {currentResult.persistenceWarning && <View style={styles.warning}><Icon color="#9A501E" name="exclamationmark.triangle.fill" size={15} /><Text style={styles.warningText}>{currentResult.persistenceWarning}</Text></View>}
          <ScrollView
            contentContainerStyle={styles.rail}
            decelerationRate="fast"
            horizontal
            onScrollEndDrag={(event) => {
              const beyondLast = event.nativeEvent.contentOffset.x > (cardWidth + 8) * 2 + 24;
              if (beyondLast && allItems.length > 3) {
                pauseAudio();
                onClose();
                router.push("/history");
              }
            }}
            pagingEnabled={false}
            scrollEventThrottle={16}
            showsHorizontalScrollIndicator={false}
            snapToInterval={cardWidth + 8}
          >
            {items.map((item) => {
              const current = activeAudioId === item.id;
              const playing = current && audioPlaying;
              return (
                <View key={item.id} style={[styles.card, { width: cardWidth }]}>
                  <View style={styles.cardHeader}>
                    <AvatarStack voiceIds={item.voiceIds} />
                    <Text numberOfLines={1} style={styles.voices}>{voiceLabel(item)}</Text>
                    <Text style={styles.time}>{formatHistoryTime(item.createdAt)}</Text>
                  </View>
                  <Text numberOfLines={3} style={styles.preview}>{item.preview}</Text>
                  <View style={styles.transport}>
                    <Waveform bars={item.waveform} onSeek={(progress) => { if (!current) void toggleAudio(item.id, item.audioUri).then(() => seekAudio(progress)); else void seekAudio(progress); }} playing={playing} progress={current ? audioProgress : 0} />
                    <CircleButton accessibilityLabel={playing ? "Pause audio" : "Play audio"} filled={playing} icon={playing ? "pause.fill" : "play.fill"} onPress={() => void toggleAudio(item.id, item.audioUri)} size={44} />
                  </View>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.actions}>
            <AdaptiveGlass interactive style={styles.actionGlass}><FluidPressable onPress={() => void runUtility("share", currentResult)} style={styles.action}><Icon name="square.and.arrow.up" size={18} /><Text style={styles.actionText}>Share</Text></FluidPressable></AdaptiveGlass>
            <AdaptiveGlass interactive style={styles.actionGlass}><FluidPressable onPress={() => void runUtility("save", currentResult)} style={styles.action}><Icon name="folder" size={18} /><Text style={styles.actionText}>Save</Text></FluidPressable></AdaptiveGlass>
          </View>
          {toast && <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.toast}><Text style={styles.toastText}>{toast}</Text></Animated.View>}
    </FluidSheet>
  );
}

function ResultCloseButton() {
  const dismiss = useFluidSheetDismiss();
  return <CircleButton accessibilityLabel="Close result" icon="xmark" onPress={dismiss} size={40} solid />;
}

function voiceLabel(item: PendingGeneration | HistoryRecord) {
  const first = item.voiceIds[0];
  const name = item.document.sections.find((section) => section.voiceId === first)?.voiceId;
  const display = name === "536d3a5e000945adb7038665781a4aca" ? "ETHAN" : name === "933563129e564b19a115bedd57b7406a" ? "SARAH" : "SELENE";
  return item.voiceIds.length > 1 ? `${display} +${item.voiceIds.length - 1}` : display;
}

const styles = StyleSheet.create({
  header: { alignItems: "center", flexDirection: "row", minHeight: 58, paddingHorizontal: 16 },
  title: { color: colors.ink, fontSize: 20, fontWeight: "700", letterSpacing: -0.25, marginLeft: 12 },
  headerSpacer: { flex: 1 },
  warning: { alignItems: "center", backgroundColor: "#FFF0E3", flexDirection: "row", gap: 8, marginHorizontal: 20, padding: 10 },
  warningText: { color: "#86451C", flex: 1, fontSize: 11, lineHeight: 16 },
  rail: { gap: 8, paddingHorizontal: 24, paddingVertical: 8 },
  card: { backgroundColor: "rgba(96,0,0,0.035)", borderRadius: 24, gap: 8, minHeight: 184, padding: 12 },
  cardHeader: { alignItems: "center", flexDirection: "row", gap: 9 },
  voices: { color: "#161616", flex: 1, fontSize: 13, fontWeight: "500", letterSpacing: -0.15 },
  time: { color: "#9F928E", fontSize: 13 },
  preview: { color: "#2B2828", fontSize: 13, lineHeight: 20, minHeight: 60 },
  transport: { alignItems: "center", flexDirection: "row", gap: 12 },
  actions: { flexDirection: "row", gap: 16, paddingHorizontal: 24, paddingTop: 8 },
  actionGlass: { backgroundColor: "rgba(96,32,0,0.06)", borderRadius: 26, flex: 1, height: 50, overflow: "hidden" },
  action: { alignItems: "center", borderRadius: 26, flex: 1, flexDirection: "row", gap: 8, height: 50, justifyContent: "center" },
  actionText: { color: "#242121", fontSize: 16, fontWeight: "500" },
  toast: { alignSelf: "center", backgroundColor: colors.ink, borderRadius: 16, bottom: 80, paddingHorizontal: 14, paddingVertical: 9, position: "absolute" },
  toastText: { color: "#FFFFFF", fontSize: 12 },
});
