import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { StatusBar } from "expo-status-bar";
import {
  ActionSheetIOS,
  ActivityIndicator,
  Alert,
  FlatList,
  RefreshControl,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, { FadeIn, FadeOut, runOnJS, useAnimatedStyle, useSharedValue, withSpring } from "react-native-reanimated";

import type { HistoryRecord } from "@/domain/history";
import { saveAudioToFiles, shareAudio } from "@/services/export-audio";
import { useApp } from "@/state/app-context";
import { AvatarStack, CircleButton, colors, formatHistoryTime, Icon, Waveform } from "@/ui/components";
import { AdaptiveGlass, FluidPressable, fluidSpring, momentumSpring } from "@/ui/fluid-controls";

export function HistoryScreen() {
  const {
    activeAudioId,
    audioPlaying,
    audioProgress,
    backupWarning,
    deleteHistory,
    hasMoreHistory,
    history,
    historyLoading,
    loadMoreHistory,
    pauseAudio,
    refreshHistory,
    seekAudio,
    toggleAudio,
  } = useApp();
  const [refreshing, setRefreshing] = useState(false);
  const [banner, setBanner] = useState<string | null>(null);

  const refresh = async () => {
    setRefreshing(true);
    try { await refreshHistory(); }
    catch { setBanner("Refresh failed · Showing saved history"); }
    finally { setRefreshing(false); }
  };

  const utility = async (record: HistoryRecord, action: "save" | "share") => {
    pauseAudio();
    try {
      if (action === "save") await saveAudioToFiles(record.audioUri, record.createdAt);
      else await shareAudio(record.audioUri, record.createdAt);
    } catch {
      setBanner("Audio export is unavailable for this item.");
    }
  };

  const confirmDelete = (record: HistoryRecord) => {
    Alert.alert("Delete generation?", "The local audio file and generation details will be removed.", [
      { style: "cancel", text: "Cancel" },
      { style: "destructive", text: "Delete", onPress: () => void deleteHistory(record).catch(() => setBanner("Delete failed. The item was kept.")) },
    ]);
  };

  const more = (record: HistoryRecord) => {
    if (Platform.OS === "android") {
      Alert.alert("Generation", undefined, [
        { text: "Share", onPress: () => void utility(record, "share") },
        { style: "destructive", text: "Delete", onPress: () => confirmDelete(record) },
        { style: "cancel", text: "Cancel" },
      ]);
      return;
    }
    ActionSheetIOS.showActionSheetWithOptions(
      { cancelButtonIndex: 2, destructiveButtonIndex: 1, options: ["Share", "Delete", "Cancel"], title: "Generation" },
      (index) => {
        if (index === 0) void utility(record, "share");
        if (index === 1) confirmDelete(record);
      },
    );
  };

  const header = <View style={styles.header}><CircleButton accessibilityLabel="Back to editor" icon="chevron.left" onPress={() => { pauseAudio(); router.back(); }} /><Text style={styles.title}>History</Text><View style={{ flex: 1 }} /><View accessibilityState={{ disabled: true }} style={styles.sort}><Icon color="#B8AEAE" name="arrow.up.arrow.down" size={15} /><Text style={styles.sortText}>Sort</Text></View></View>;

  if (historyLoading && history.length === 0) {
    return <SafeAreaView edges={["top", "bottom"]} style={styles.root}><StatusBar style="dark" />{header}<View style={styles.center}><ActivityIndicator color="#706464" size="large" style={styles.loadingIndicator} /><Text style={styles.stateTitle}>Loading history…</Text><Text style={styles.stateBody}>Scanning generations stored on this device.</Text></View></SafeAreaView>;
  }

  if (!history.length) {
    return <SafeAreaView edges={["top", "bottom"]} style={styles.root}><StatusBar style="dark" />{header}<View style={styles.center}><View style={styles.emptyIcon}><Icon color={colors.muted} name="waveform" size={34} /></View><Text style={styles.stateTitle}>No generations yet</Text><Text style={styles.stateBody}>Successful audio generations stay on this device and remain available offline.</Text><FluidPressable onPress={() => router.back()} style={styles.backButton}><Text style={styles.backButtonText}>Back to Editor</Text></FluidPressable></View></SafeAreaView>;
  }

  return (
    <SafeAreaView edges={["top", "bottom"]} style={styles.root}>
      <StatusBar style="dark" />
      {header}
      {(banner || backupWarning) && <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)}><FluidPressable onPress={() => setBanner(null)} pressedScale={0.99} style={styles.banner}><Icon color="#9A501E" name="exclamationmark.triangle.fill" size={15} /><Text style={styles.bannerText}>{banner ?? backupWarning}</Text></FluidPressable></Animated.View>}
      <FlatList
        contentContainerStyle={styles.list}
        data={history}
        keyExtractor={(item) => item.id}
        onEndReached={() => { if (hasMoreHistory) void loadMoreHistory(); }}
        onEndReachedThreshold={0.35}
        refreshControl={<RefreshControl onRefresh={refresh} refreshing={refreshing} tintColor="#716767" />}
        renderItem={({ item }) => (
          <HistoryRow
            item={item}
            onDelete={() => confirmDelete(item)}
            onMore={() => more(item)}
            onPlay={() => void toggleAudio(item.id, item.audioUri)}
            onSave={() => void utility(item, "save")}
            onSeek={(progress) => { if (activeAudioId !== item.id) void toggleAudio(item.id, item.audioUri).then(() => seekAudio(progress)); else void seekAudio(progress); }}
            playing={activeAudioId === item.id && audioPlaying}
            progress={activeAudioId === item.id ? audioProgress : 0}
          />
        )}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

function HistoryRow({ item, onDelete, onMore, onPlay, onSave, onSeek, playing, progress }: { item: HistoryRecord; onDelete: () => void; onMore: () => void; onPlay: () => void; onSave: () => void; onSeek: (progress: number) => void; playing: boolean; progress: number }) {
  const translateX = useSharedValue(0);
  const dragOrigin = useSharedValue(0);
  const reveal = 132;
  const closeActions = () => {
    translateX.value = withSpring(0, fluidSpring);
  };
  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .failOffsetY([-30, 30])
    .maxPointers(1)
    .onBegin(() => {
      dragOrigin.value = translateX.value;
    })
    .onUpdate((event) => {
      const proposed = dragOrigin.value + event.translationX;
      if (proposed < -reveal) {
        const overshoot = -reveal - proposed;
        translateX.value = -reveal - (overshoot * reveal * 0.42) / (reveal + overshoot * 0.42);
        return;
      }
      if (proposed > 0) {
        translateX.value = (proposed * reveal * 0.32) / (reveal + proposed * 0.32);
        return;
      }
      translateX.value = proposed;
    })
    .onEnd((event) => {
      const projected = translateX.value + event.velocityX * 0.18;
      const target = event.velocityX < -420 || (event.velocityX <= 420 && projected < -reveal / 2) ? -reveal : 0;
      translateX.value = withSpring(target, { ...momentumSpring, velocity: event.velocityX });
      runOnJS(triggerSwipeFeedback)();
    });
  const animatedStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }));

  return (
    <View style={styles.swipeShell}>
      <View style={styles.revealedActions}>
        <AdaptiveGlass interactive style={[styles.swipeActionGlass, item.unavailable && styles.disabled]}>
          <FluidPressable accessibilityLabel="Download audio" disabled={item.unavailable} onPress={() => { closeActions(); onSave(); }} style={styles.swipeAction}>
            <Icon name="arrow.down.to.line" size={17} />
            <Text style={styles.swipeLabel}>Download</Text>
          </FluidPressable>
        </AdaptiveGlass>
        <AdaptiveGlass interactive style={styles.swipeActionGlass}>
          <FluidPressable accessibilityLabel="More actions" onPress={() => { closeActions(); onMore(); }} style={styles.swipeAction}>
            <Icon name="ellipsis" size={18} />
            <Text style={styles.swipeLabel}>More</Text>
          </FluidPressable>
        </AdaptiveGlass>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.row, animatedStyle]}>
          <View style={styles.rowHeader}><AvatarStack voiceIds={item.voiceIds} /><Text numberOfLines={1} style={styles.voices}>{voiceLabel(item)}</Text><Text style={styles.time}>{formatHistoryTime(item.createdAt)}</Text></View>
          <Text numberOfLines={2} style={styles.preview}>{item.preview}</Text>
          <View style={styles.transport}>
            <Waveform bars={item.waveform} onSeek={onSeek} playing={playing} progress={progress} />
            <CircleButton accessibilityLabel={playing ? "Pause audio" : "Play audio"} disabled={item.unavailable} filled={playing} icon={playing ? "pause.fill" : "play.fill"} onPress={onPlay} size={44} />
          </View>
          {item.unavailable && <View style={styles.unavailableRow}><Icon color="#A34E43" name="exclamationmark.triangle" size={14} /><Text style={styles.unavailableText}>Audio unavailable</Text><FluidPressable onPress={onDelete}><Text style={styles.deleteText}>Delete</Text></FluidPressable></View>}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

function triggerSwipeFeedback() {
  void Haptics.selectionAsync();
}

function voiceLabel(item: HistoryRecord) {
  const first = item.voiceIds[0];
  const name = first === "536d3a5e000945adb7038665781a4aca" ? "ETHAN" : first === "933563129e564b19a115bedd57b7406a" ? "SARAH" : "SELENE";
  return item.voiceIds.length > 1 ? `${name} +${item.voiceIds.length - 1}` : name;
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
  header: { alignItems: "center", flexDirection: "row", minHeight: 66, paddingHorizontal: 16 },
  title: { color: colors.ink, fontSize: 20, fontWeight: "700", marginLeft: 16 },
  sort: { alignItems: "center", flexDirection: "row", gap: 5, opacity: 0.62, padding: 8 },
  sortText: { color: "#A79B9B", fontSize: 12 },
  banner: { alignItems: "center", backgroundColor: "#FFF0E3", flexDirection: "row", gap: 8, marginHorizontal: 20, padding: 10 },
  bannerText: { color: "#86451C", flex: 1, fontSize: 11, lineHeight: 16 },
  list: { paddingBottom: 36, paddingHorizontal: 20 },
  swipeShell: { minHeight: 142, overflow: "hidden", position: "relative" },
  revealedActions: { alignItems: "center", bottom: 0, flexDirection: "row", gap: 8, justifyContent: "flex-end", paddingRight: 4, position: "absolute", right: 0, top: 0, width: 132 },
  row: { backgroundColor: colors.background, gap: 7, minHeight: 142, paddingVertical: 10 },
  rowHeader: { alignItems: "center", flexDirection: "row", gap: 9 },
  voices: { color: "#161616", flex: 1, fontSize: 13, fontWeight: "500", letterSpacing: -0.15 },
  time: { color: "#9F928E", fontSize: 13 },
  preview: { color: "#2C2828", fontSize: 13, lineHeight: 20, minHeight: 40 },
  transport: { alignItems: "center", flexDirection: "row", gap: 12 },
  swipeActionGlass: { borderCurve: "continuous", borderRadius: 20, height: 62, overflow: "hidden", width: 56 },
  swipeAction: { alignItems: "center", height: 62, justifyContent: "center", width: 56 },
  swipeLabel: { color: "#3A3434", fontSize: 9, fontWeight: "600", letterSpacing: 0.05, marginTop: 5 },
  disabled: { opacity: 0.36 },
  unavailableRow: { alignItems: "center", flexDirection: "row", gap: 7, minHeight: 18 },
  unavailableText: { color: "#A34E43", flex: 1, fontSize: 12 },
  deleteText: { color: colors.danger, fontSize: 12, fontWeight: "600", padding: 8 },
  center: { alignItems: "center", flex: 1, justifyContent: "center", paddingBottom: 80, paddingHorizontal: 48 },
  loadingIndicator: { height: 36, marginBottom: 18, width: 36 },
  emptyIcon: { alignItems: "center", backgroundColor: colors.subtle, borderRadius: 34, height: 68, justifyContent: "center", marginBottom: 20, width: 68 },
  stateTitle: { color: colors.ink, fontSize: 20, fontWeight: "600", textAlign: "center" },
  stateBody: { color: colors.muted, fontSize: 14, lineHeight: 20, marginTop: 8, textAlign: "center" },
  backButton: { backgroundColor: colors.ink, borderRadius: 24, marginTop: 22, paddingHorizontal: 24, paddingVertical: 13 },
  backButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
});
