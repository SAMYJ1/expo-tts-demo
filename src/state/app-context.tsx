import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import { AppState, Platform } from "react-native";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  createId,
  type DocumentDraft,
  type GenerationSettings,
  type VoiceId,
} from "@/domain/authoring";
import type { HistoryRecord, PendingGeneration } from "@/domain/history";
import {
  deleteHistoryRecord,
  historyCount,
  initializeStorage,
  listHistoryPage,
  loadDraft,
  loadSettings,
  persistGeneration,
  saveDraft,
  saveSettings,
  saveTemporaryGeneration,
  updateHistoryDuration,
} from "@/data/storage";
import {
  AppApiError,
  fetchCuratedVoices,
  fetchVoicePreview,
  synthesize,
  type VoiceAvailability,
} from "@/services/api-client";
import {
  clearPlaybackCommand,
  didPlaybackJustFinish,
  INITIAL_PLAYBACK_COMMAND_STATE,
  isCurrentPlaybackCommand,
  nextPlaybackCommand,
  pausePlaybackCommand,
} from "@/state/playback-command";

type AppContextValue = {
  activeAudioId: string | null;
  audioDuration: number;
  audioPlaying: boolean;
  audioProgress: number;
  backupWarning: string | null;
  currentResult: PendingGeneration | null;
  deleteHistory: (record: HistoryRecord) => Promise<void>;
  draft: DocumentDraft;
  generate: () => Promise<boolean>;
  generating: boolean;
  generationError: string | null;
  hasMoreHistory: boolean;
  history: HistoryRecord[];
  historyLoading: boolean;
  loadMoreHistory: () => Promise<void>;
  pauseAudio: () => void;
  refreshHistory: () => Promise<void>;
  seekAudio: (progress: number) => Promise<void>;
  setCurrentResult: (result: PendingGeneration | null) => void;
  setDraft: React.Dispatch<React.SetStateAction<DocumentDraft>>;
  setGenerationError: (message: string | null) => void;
  setSettings: (settings: GenerationSettings) => void;
  settings: GenerationSettings;
  stopPreview: () => void;
  storageReady: boolean;
  toggleAudio: (id: string, uri: string) => Promise<void>;
  toggleVoicePreview: (id: VoiceId) => Promise<void>;
  voiceAvailability: Record<string, VoiceAvailability>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [draft, setDraft] = useState<DocumentDraft>(() => ({
    focusedSectionId: null,
    sections: [],
    updatedAt: Date.now(),
  }));
  const [settings, setSettingsState] = useState<GenerationSettings | null>(null);
  const [history, setHistory] = useState<HistoryRecord[]>([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [storageReady, setStorageReady] = useState(false);
  const [backupWarning, setBackupWarning] = useState<string | null>(null);
  const [voiceAvailability, setVoiceAvailability] = useState<Record<string, VoiceAvailability>>({});
  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState<string | null>(null);
  const [currentResult, setCurrentResult] = useState<PendingGeneration | null>(null);
  const [activeAudioId, setActiveAudioId] = useState<string | null>(null);
  const playbackCommand = useRef(INITIAL_PLAYBACK_COMMAND_STATE);
  const previousDidJustFinish = useRef(false);
  const savedPositions = useRef<Record<string, number>>({});
  const previewAudioUris = useRef<Record<string, string>>({});
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    let mounted = true;
    void (async () => {
      try {
        const readiness = await initializeStorage();
        const [savedDraft, savedSettings, firstPage, total] = await Promise.all([
          loadDraft(),
          loadSettings(),
          listHistoryPage(),
          historyCount(),
        ]);
        if (!mounted) return;
        setDraft(savedDraft);
        setSettingsState(savedSettings);
        setHistory(firstPage);
        setHistoryTotal(total);
        if (!readiness.backupExclusionAvailable) {
          setBackupWarning(
            Platform.OS === "android"
              ? "Android backup exclusion is unavailable; local history may be included in device backup."
              : "Development Build is required to verify backup exclusion.",
          );
        } else if (!readiness.backupExcluded) {
          setBackupWarning("Local history could not be excluded from device backup.");
        }
      } catch {
        if (mounted) setGenerationError("Local storage could not be opened.");
      } finally {
        if (mounted) {
          setHistoryLoading(false);
          setStorageReady(true);
        }
      }
    })();
    void setAudioModeAsync({
      interruptionMode: "doNotMix",
      playsInSilentMode: true,
      shouldPlayInBackground: false,
    });
    void fetchCuratedVoices()
      .then((items) => {
        if (!mounted) return;
        setVoiceAvailability(Object.fromEntries(items.map((item) => [item.id, item])));
      })
      .catch(() => undefined);

    const subscription = AppState.addEventListener("change", (next) => {
      if (next !== "active") {
        playbackCommand.current = pausePlaybackCommand(playbackCommand.current);
        player.pause();
      }
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, [player]);

  useEffect(() => {
    if (!storageReady || !draft.sections.length) return;
    const timer = setTimeout(() => {
      void saveDraft({ ...draft, updatedAt: Date.now() }).catch(() => undefined);
    }, 350);
    return () => clearTimeout(timer);
  }, [draft, storageReady]);

  useEffect(() => {
    const playbackFinished = didPlaybackJustFinish(
      previousDidJustFinish.current,
      status.didJustFinish,
    );
    previousDidJustFinish.current = status.didJustFinish;

    const activeId = playbackCommand.current.activeId;
    if (!activeId) return;
    if (!status.didJustFinish) savedPositions.current[activeId] = status.currentTime;
    if (playbackFinished) {
      savedPositions.current[activeId] = 0;
      playbackCommand.current = clearPlaybackCommand(playbackCommand.current);
      setActiveAudioId(null);
    }
  }, [status.currentTime, status.didJustFinish]);

  useEffect(() => {
    if (!activeAudioId || status.duration <= 0 || activeAudioId.startsWith("preview:")) return;
    setHistory((current) =>
      current.map((record) =>
        record.id === activeAudioId ? { ...record, duration: status.duration } : record,
      ),
    );
    setCurrentResult((current) =>
      current?.id === activeAudioId ? { ...current, duration: status.duration } : current,
    );
    void updateHistoryDuration(activeAudioId, status.duration).catch(() => undefined);
  }, [activeAudioId, status.duration]);

  const pauseAudio = useCallback(() => {
    playbackCommand.current = pausePlaybackCommand(playbackCommand.current);
    player.pause();
  }, [player]);

  const stopPreview = useCallback(() => {
    const activeId = playbackCommand.current.activeId;
    if (!activeId?.startsWith("preview:")) return;
    playbackCommand.current = clearPlaybackCommand(playbackCommand.current);
    player.pause();
    savedPositions.current[activeId] = 0;
    void player.seekTo(0);
    setActiveAudioId(null);
  }, [player]);

  const toggleAudio = useCallback(
    async (id: string, uri: string) => {
      const next = nextPlaybackCommand(playbackCommand.current, id);
      playbackCommand.current = next.state;
      setActiveAudioId(next.state.activeId);

      if (next.command === "pause") {
        player.pause();
        return;
      }
      if (next.command === "play") {
        player.play();
        return;
      }

      player.pause();
      player.replace({ uri });
      const saved = savedPositions.current[id] ?? 0;
      if (saved > 0) await player.seekTo(saved);
      if (!isCurrentPlaybackCommand(playbackCommand.current, next.state.revision, id)) return;
      player.play();
    },
    [player],
  );

  const toggleVoicePreview = useCallback(async (voiceId: VoiceId) => {
    const id = `preview:${voiceId}`;
    const next = nextPlaybackCommand(playbackCommand.current, id);
    playbackCommand.current = next.state;
    setActiveAudioId(next.state.activeId);

    if (next.command === "pause") {
      player.pause();
      return;
    }

    const cachedUri = previewAudioUris.current[id];
    if (next.command === "play" && cachedUri) {
      player.play();
      return;
    }

    try {
      const bytes = await fetchVoicePreview(voiceId);
      if (!isCurrentPlaybackCommand(playbackCommand.current, next.state.revision, id)) return;
      const uri = saveTemporaryGeneration(`voice-preview-${voiceId}`, bytes);
      previewAudioUris.current[id] = uri;
      player.pause();
      player.replace({ uri });
      player.play();
    } catch {
      if (!isCurrentPlaybackCommand(playbackCommand.current, next.state.revision, id)) return;
      playbackCommand.current = clearPlaybackCommand(playbackCommand.current);
      setActiveAudioId(null);
    }
  }, [player]);

  const seekAudio = useCallback(
    async (progress: number) => {
      if (!playbackCommand.current.activeId || status.duration <= 0) return;
      await player.seekTo(Math.max(0, Math.min(1, progress)) * status.duration);
    },
    [player, status.duration],
  );

  const refreshHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const [items, total] = await Promise.all([listHistoryPage(), historyCount()]);
      setHistory(items);
      setHistoryTotal(total);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  const loadMoreHistory = useCallback(async () => {
    if (historyLoading || history.length >= historyTotal) return;
    setHistoryLoading(true);
    try {
      const next = await listHistoryPage(history.length);
      setHistory((current) => [...current, ...next]);
    } finally {
      setHistoryLoading(false);
    }
  }, [history.length, historyLoading, historyTotal]);

  const deleteHistory = useCallback(async (record: HistoryRecord) => {
    if (playbackCommand.current.activeId === record.id) {
      playbackCommand.current = clearPlaybackCommand(playbackCommand.current);
      player.pause();
      setActiveAudioId(null);
    }
    await deleteHistoryRecord(record);
    setHistory((current) => current.filter((item) => item.id !== record.id));
    setHistoryTotal((current) => Math.max(0, current - 1));
  }, [player]);

  const setSettings = useCallback((next: GenerationSettings) => {
    setSettingsState(next);
    void saveSettings(next).catch(() => undefined);
  }, []);

  const generate = useCallback(async () => {
    if (!settings || generating) return false;
    const snapshot: DocumentDraft = JSON.parse(JSON.stringify({ ...draft, updatedAt: Date.now() }));
    const settingsSnapshot: GenerationSettings = { ...settings };
    setGenerationError(null);
    setGenerating(true);
    try {
      const bytes = await synthesize(snapshot.sections, settingsSnapshot);
      const id = createId("generation");
      const createdAt = Date.now();
      try {
        const record = await persistGeneration({
          bytes,
          createdAt,
          document: snapshot,
          duration: 0,
          id,
          settings: settingsSnapshot,
        });
        setHistory((current) => [record, ...current]);
        setHistoryTotal((current) => current + 1);
        setCurrentResult(record);
      } catch {
        const audioUri = saveTemporaryGeneration(id, bytes);
        const voiceIds = Array.from(new Set(snapshot.sections.map((section) => section.voiceId)));
        setCurrentResult({
          audioUri,
          createdAt,
          document: snapshot,
          duration: 0,
          id,
          persistenceWarning: "This result is temporary because it could not be saved to History.",
          preview: snapshot.sections.map((section) => section.text.trim()).filter(Boolean).join(" "),
          settings: settingsSnapshot,
          voiceIds,
          waveform: Array.from({ length: 48 }, (_, index) => 0.28 + ((index * 17) % 61) / 100),
        });
      }
      return true;
    } catch (error) {
      setGenerationError(
        error instanceof AppApiError
          ? error.message
          : "Generation failed. Check your connection and try again.",
      );
      return false;
    } finally {
      setGenerating(false);
    }
  }, [draft, generating, settings]);

  const value = useMemo<AppContextValue>(() => ({
    activeAudioId,
    audioDuration: status.duration,
    audioPlaying: status.playing,
    audioProgress: status.duration > 0 ? status.currentTime / status.duration : 0,
    backupWarning,
    currentResult,
    deleteHistory,
    draft,
    generate,
    generating,
    generationError,
    hasMoreHistory: history.length < historyTotal,
    history,
    historyLoading,
    loadMoreHistory,
    pauseAudio,
    refreshHistory,
    seekAudio,
    setCurrentResult,
    setDraft,
    setGenerationError,
    setSettings,
    settings: settings ?? {
      model: "s2.1-pro",
      volume: 0,
      speed: 1,
      loudnessNormalization: true,
      textNormalization: true,
      latency: "normal",
    },
    stopPreview,
    storageReady,
    toggleAudio,
    toggleVoicePreview,
    voiceAvailability,
  }), [
    activeAudioId, backupWarning, currentResult, deleteHistory, draft, generate,
    generating, generationError, history, historyLoading, historyTotal, loadMoreHistory,
    pauseAudio, refreshHistory, seekAudio, settings, status.currentTime, status.duration, status.playing,
    stopPreview, storageReady, toggleAudio, toggleVoicePreview, voiceAvailability,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
