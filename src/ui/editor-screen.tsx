import * as Haptics from "expo-haptics";
import { MenuView } from "@expo/ui/community/menu";
import { router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import {
  KeyboardAvoidingView,
  Image,
  Platform,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useEffect, useMemo, useRef, useState } from "react";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  FadeIn,
  FadeOut,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

import {
  CHARACTER_LIMIT,
  createId,
  DEFAULT_SETTINGS,
  documentCharacterCount,
  trimToGraphemes,
  VOICES,
  voiceById,
  type GenerationSettings,
  type SpeakerSection,
  type VoiceId,
} from "@/domain/authoring";
import { useApp } from "@/state/app-context";
import { CircleButton, colors, CueText, Icon, VoiceAvatar } from "@/ui/components";
import { isTrailingVoiceShortcut } from "@/ui/editor-input";
import { AdaptiveGlass, FluidPressable, fluidSpring, momentumSpring } from "@/ui/fluid-controls";
import { FluidSheet, useFluidSheetDismiss } from "@/ui/fluid-sheet";
import { ResultSheet } from "@/ui/result-sheet";

type VoiceIntent =
  | { type: "append" }
  | { type: "replace"; sectionId: string }
  | { type: "at"; sectionId: string }
  | null;

type EditorSection = SpeakerSection & { data: SpeakerSection[] };

export function EditorScreen() {
  const {
    activeAudioId,
    audioPlaying,
    currentResult,
    draft,
    generate,
    generating,
    generationError,
    pauseAudio,
    setCurrentResult,
    setDraft,
    setGenerationError,
    setSettings,
    settings,
    stopPreview,
    storageReady,
    toggleAudio,
    toggleVoicePreview,
    voiceAvailability,
  } = useApp();
  const [voiceIntent, setVoiceIntent] = useState<VoiceIntent>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autoTagOpen, setAutoTagOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const inputRefs = useRef<Record<string, TextInput | null>>({});
  const count = documentCharacterCount(draft.sections);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 1900);
    return () => clearTimeout(timer);
  }, [toast]);

  const listSections = useMemo<EditorSection[]>(
    () => draft.sections.map((section) => ({ ...section, data: [section] })),
    [draft.sections],
  );

  const updateSection = (sectionId: string, text: string) => {
    setDraft((current) => {
      const currentSection = current.sections.find((section) => section.id === sectionId);
      if (!currentSection) return current;
      const usedByOthers = current.sections.reduce(
        (total, section) => total + (section.id === sectionId ? 0 : documentCharacterCount([section])),
        0,
      );
      const nextText = trimToGraphemes(text, Math.max(0, CHARACTER_LIMIT - usedByOthers));
      return {
        ...current,
        focusedSectionId: sectionId,
        sections: current.sections.map((section) =>
          section.id === sectionId ? { ...section, text: nextText } : section,
        ),
        updatedAt: Date.now(),
      };
    });
  };

  const deleteEmptySection = (sectionId: string) => {
    setDraft((current) => {
      const index = current.sections.findIndex((section) => section.id === sectionId);
      if (index <= 0 || current.sections[index].text.length > 0) return current;
      const previous = current.sections[index - 1];
      setTimeout(() => inputRefs.current[previous.id]?.focus(), 0);
      return {
        ...current,
        focusedSectionId: previous.id,
        sections: current.sections.filter((section) => section.id !== sectionId),
        updatedAt: Date.now(),
      };
    });
  };

  const selectVoice = (voiceId: VoiceId) => {
    const intent = voiceIntent;
    if (!intent) return;
    const nextId = createId("section");
    setDraft((current) => {
      if (intent.type === "replace") {
        return {
          ...current,
          sections: current.sections.map((section) =>
            section.id === intent.sectionId ? { ...section, voiceId } : section,
          ),
          updatedAt: Date.now(),
        };
      }

      if (intent.type === "at") {
        const sourceIndex = current.sections.findIndex((section) => section.id === intent.sectionId);
        if (sourceIndex < 0) return current;
        const sections = [...current.sections];
        const source = sections[sourceIndex];
        const cleaned = source.text.endsWith("\n@")
          ? source.text.slice(0, -2)
          : source.text.endsWith("@")
            ? source.text.slice(0, -1)
            : source.text;
        sections[sourceIndex] = { ...source, text: cleaned };
        sections.splice(sourceIndex + 1, 0, { id: nextId, text: "", voiceId });
        return {
          ...current,
          focusedSectionId: nextId,
          sections,
          updatedAt: Date.now(),
        };
      }

      return {
        ...current,
        focusedSectionId: nextId,
        sections: [...current.sections, { id: nextId, text: "", voiceId }],
        updatedAt: Date.now(),
      };
    });
    stopPreview();
    setTimeout(() => inputRefs.current[nextId]?.focus(), 520);
  };

  const runGeneration = async () => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    const success = await generate();
    if (success) pauseAudio();
  };

  if (!storageReady || !draft.sections.length) {
    return (
      <SafeAreaView style={styles.loadingRoot}>
        <Text style={styles.loadingText}>Opening editor…</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={Platform.OS === "android" ? ["top", "bottom"] : ["top"]} style={styles.root}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.root}>
        <View style={styles.header}>
          <AdaptiveGlass interactive style={styles.headerGlassButton}>
            <FluidPressable accessibilityLabel="Back" onPress={() => setToast("Editor back is unavailable in this demo")} style={styles.headerGlassContent}>
              <Image source={require("../../assets/back.png")} style={styles.headerIcon} />
            </FluidPressable>
          </AdaptiveGlass>
          <Text style={styles.title}>Text to Speech</Text>
          <AdaptiveGlass style={styles.headerCapsule}>
            <FluidPressable accessibilityLabel="Add speaker" hitSlop={6} onPress={() => setVoiceIntent({ type: "append" })} style={styles.headerAction}>
              <Image source={require("../../assets/new.png")} style={styles.headerIcon} />
            </FluidPressable>
            <MenuView
              actions={[{ id: "history", title: "History" }, { id: "help", title: "Editor help" }]}
              onPressAction={({ nativeEvent }) => {
                if (nativeEvent.event === "history") router.push("/history");
                else setToast("Editor help 暂未开放");
              }}
              style={styles.headerMenuHost}
            >
              <View accessibilityLabel="Document menu" style={styles.headerAction}><Text style={styles.ellipsis}>•••</Text></View>
            </MenuView>
          </AdaptiveGlass>
        </View>

        <SectionList
          contentContainerStyle={styles.editorContent}
          contentInsetAdjustmentBehavior="automatic"
          keyboardDismissMode="interactive"
          keyboardShouldPersistTaps="handled"
          keyExtractor={(item) => item.id}
          renderItem={({ item, section }) => (
            <HighlightedInput
              inputRef={(node) => { inputRefs.current[item.id] = node; }}
              isFirst={section.id === draft.sections[0]?.id}
              onAt={() => setVoiceIntent({ sectionId: item.id, type: "at" })}
              onChangeText={(text) => updateSection(item.id, text)}
              onEmptyBackspace={() => deleteEmptySection(item.id)}
              text={item.text}
            />
          )}
          renderSectionHeader={({ section }) => (
            <FluidPressable
              accessibilityLabel={`Change speaker ${voiceById(section.voiceId).name}`}
              onPress={() => setVoiceIntent({ sectionId: section.id, type: "replace" })}
              pressedScale={0.99}
              style={styles.speakerRow}
            >
              <VoiceAvatar size={24} voice={voiceById(section.voiceId)} />
              <Text style={styles.speakerName}>{voiceById(section.voiceId).name}</Text>
            </FluidPressable>
          )}
          sections={listSections}
          showsVerticalScrollIndicator={false}
          stickySectionHeadersEnabled
        />

        {generationError && (
          <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(120)} style={styles.errorBanner}>
            <Icon color="#A34E43" name="exclamationmark.triangle.fill" size={15} />
            <Text numberOfLines={2} style={styles.errorText}>{generationError}</Text>
            <FluidPressable hitSlop={8} onPress={() => setGenerationError(null)}><Icon name="xmark" size={13} /></FluidPressable>
          </Animated.View>
        )}

        <View style={styles.bottomToolbar}>
          <AdaptiveGlass interactive style={styles.toolbarGlassButton}>
            <FluidPressable accessibilityLabel="Auto Tag" onPress={() => setAutoTagOpen(true)} style={styles.toolbarGlassContent}>
              <Image source={require("../../assets/emoji.png")} style={styles.toolbarIcon} />
            </FluidPressable>
          </AdaptiveGlass>
          <AdaptiveGlass interactive style={styles.toolbarGlassButton}>
            <FluidPressable accessibilityLabel="Generation settings" onPress={() => setSettingsOpen(true)} style={styles.toolbarGlassContent}>
              <Image source={require("../../assets/setting.png")} style={styles.toolbarIcon} />
            </FluidPressable>
          </AdaptiveGlass>
          <FluidPressable accessibilityLabel={generating ? "Generating audio" : "Generate audio"} accessibilityRole="button" disabled={generating || count === 0} onPress={runGeneration} style={[styles.generateButton, (generating || count === 0) && styles.generateDisabled]}>
            <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(100)} key={generating ? "generating" : "ready"}>
              <Text style={styles.generateText}>{generating ? "Generating…" : "Generate"}</Text>
            </Animated.View>
            <Text style={[styles.characterCount, count >= CHARACTER_LIMIT && styles.counterLimit]}>{count.toLocaleString()}/{CHARACTER_LIMIT.toLocaleString()} characters</Text>
          </FluidPressable>
        </View>
      </KeyboardAvoidingView>

      {voiceIntent && (
        <VoiceSheet
          activeVoiceId={
            voiceIntent.type === "replace"
              ? draft.sections.find((section) => section.id === voiceIntent.sectionId)?.voiceId ?? null
              : null
          }
          activeAudioId={activeAudioId}
          audioPlaying={audioPlaying}
          onClose={() => setVoiceIntent(null)}
          onStopPreview={stopPreview}
          onSelect={selectVoice}
          onTogglePreview={toggleVoicePreview}
          availability={voiceAvailability}
        />
      )}
      {autoTagOpen && <AutoTagSheet onClose={() => setAutoTagOpen(false)} onSelect={() => setToast("Auto Tag 暂未开放")} />}
      {settingsOpen && <SettingsSheet initial={settings} onClose={() => setSettingsOpen(false)} onDone={setSettings} />}
      {currentResult && <ResultSheet onClose={() => { pauseAudio(); setCurrentResult(null); }} />}
      {toast && <Animated.View entering={FadeIn.duration(150)} exiting={FadeOut.duration(120)} style={styles.toast}><Text style={styles.toastText}>{toast}</Text></Animated.View>}
    </SafeAreaView>
  );
}

function HighlightedInput({
  inputRef,
  isFirst,
  onAt,
  onChangeText,
  onEmptyBackspace,
  text,
}: {
  inputRef: (node: TextInput | null) => void;
  isFirst: boolean;
  onAt: () => void;
  onChangeText: (text: string) => void;
  onEmptyBackspace: () => void;
  text: string;
}) {
  const [contentHeight, setContentHeight] = useState(24);
  const showLineHint = text.endsWith("\n");
  const explicitLineHeight = Math.max(24, text.split("\n").length * 24);
  const shellHeight = !text && isFirst ? 72 : Math.max(40, Math.max(contentHeight, explicitLineHeight) + 16);
  return (
    <View style={[styles.inputShell, { height: shellHeight }]}>
      {text ? (
        <View
          onLayout={(event) => setContentHeight(Math.max(24, Math.ceil(event.nativeEvent.layout.height)))}
          pointerEvents="none"
          style={styles.highlightLayer}
        >
          <CueText
            style={styles.editorText}
            trailing={showLineHint ? <Text style={styles.inlinePlaceholder}>Type `@` to choose a new speaker</Text> : null}
          >
            {text}
          </CueText>
        </View>
      ) : (
        <View pointerEvents="none" style={styles.placeholderWrap}>
          <Text style={styles.placeholder}>{isFirst ? "Start typing or Paste from clipboard" : "Start typing…"}</Text>
          {isFirst && <Text style={styles.placeholderHint}>Type `@` to choose a new speaker</Text>}
        </View>
      )}
      <TextInput
        accessibilityLabel="Speaker section text"
        autoCorrect
        cursorColor={colors.ink}
        multiline
        onChangeText={(nextText) => {
          const opensVoiceSheet = isTrailingVoiceShortcut(text, nextText);
          onChangeText(nextText);
          if (opensVoiceSheet) setTimeout(onAt, 0);
        }}
        onKeyPress={(event) => {
          if (event.nativeEvent.key === "Backspace" && text.length === 0) onEmptyBackspace();
        }}
        ref={inputRef}
        scrollEnabled={false}
        selectionColor="rgba(103,108,246,0.24)"
        style={styles.editorInput}
        value={text}
      />
    </View>
  );
}

function SheetFrame({ children, contentStyle, floating = false, onClose, onDismissStart, height, solid = false }: { children: React.ReactNode; contentStyle?: React.ComponentProps<typeof FluidSheet>["contentStyle"]; floating?: boolean; onClose: () => void; onDismissStart?: () => void; height: number; solid?: boolean }) {
  return <FluidSheet contentStyle={contentStyle} floating={floating} minHeight={height} onClose={onClose} onDismissStart={onDismissStart} solid={solid}>{children}</FluidSheet>;
}

function SheetHeader({ title }: { title: string }) {
  const dismiss = useFluidSheetDismiss();
  return <View style={styles.sheetHeader}><CircleButton accessibilityLabel="Close" icon="xmark" onPress={dismiss} size={40} solid /><Text style={styles.sheetTitle}>{title}</Text><View style={styles.sheetHeaderSpacer} /></View>;
}

function VoiceSheet({ activeAudioId, activeVoiceId, audioPlaying, availability, onClose, onSelect, onStopPreview, onTogglePreview }: {
  activeAudioId: string | null;
  activeVoiceId: VoiceId | null;
  audioPlaying: boolean;
  availability: Record<string, { available: boolean; previewAvailable: boolean }>;
  onClose: () => void;
  onStopPreview: () => void;
  onSelect: (id: VoiceId) => void;
  onTogglePreview: (id: VoiceId) => Promise<void>;
}) {
  return (
    <SheetFrame contentStyle={styles.formSheetContent} floating height={370} onClose={onClose} onDismissStart={onStopPreview} solid>
      <SheetHeader title="Choose speaker voice" />
      <View style={styles.voiceList}>
        {VOICES.map((voice) => {
          const state = availability[voice.id];
          const unavailable = state?.available === false;
          const previewDisabled = unavailable || !state?.previewAvailable;
          const previewing = activeAudioId === `preview:${voice.id}` && audioPlaying;
          return (
            <View key={voice.id} style={[styles.voiceRow, unavailable && styles.unavailable]}>
              <FluidPressable
                accessibilityLabel={previewDisabled ? `${voice.name} preview unavailable` : `${previewing ? "Pause" : "Preview"} ${voice.name}`}
                disabled={previewDisabled}
                onPress={() => state?.previewAvailable && void onTogglePreview(voice.id)}
                pressedScale={0.99}
                style={styles.voiceMain}
              >
                <VoiceAvatar size={44} voice={voice} />
                <View style={styles.voiceCopy}><View style={styles.voiceNameLine}><Text style={styles.voiceName}>{voice.name}</Text><Text>🇺🇸</Text>{previewing && <Text style={styles.previewBadge}>PLAYING</Text>}</View><Text numberOfLines={1} style={styles.voiceSubtitle}>{unavailable ? "Voice unavailable" : voice.subtitle}</Text></View>
              </FluidPressable>
              <VoiceSelectAction active={activeVoiceId === voice.id} disabled={unavailable} name={voice.name} onSelect={() => onSelect(voice.id)} />
            </View>
          );
        })}
      </View>
      <View accessibilityState={{ disabled: true }} style={styles.professional}><Text style={styles.professionalText}>Professional voice · Coming later</Text></View>
    </SheetFrame>
  );
}

function AutoTagSheet({ onClose, onSelect }: { onClose: () => void; onSelect: () => void }) {
  return (
    <SheetFrame contentStyle={styles.formSheetContent} floating height={286} onClose={onClose} solid>
      <SheetHeader title="Auto Tag" />
      <Text style={styles.autoTagIntro}>Choose which text should receive delivery cues.</Text>
      <View style={styles.autoTagList}>
        <AutoTagAction
          description="Add cues to the paragraph you’re editing"
          icon="text.alignleft"
          label="Auto tag current paragraph"
          onSelect={onSelect}
        />
        <AutoTagAction
          description="Add cues throughout this document"
          icon="doc.text"
          label="Auto tag all"
          onSelect={onSelect}
        />
      </View>
    </SheetFrame>
  );
}

function AutoTagAction({ description, icon, label, onSelect }: { description: string; icon: React.ComponentProps<typeof Icon>["name"]; label: string; onSelect: () => void }) {
  const dismiss = useFluidSheetDismiss();
  return (
    <FluidPressable
      accessibilityLabel={label}
      onPress={() => {
        onSelect();
        dismiss();
      }}
      pressedScale={0.985}
      style={styles.autoTagAction}
    >
      <View style={styles.autoTagIcon}><Icon name={icon} size={18} /></View>
      <View style={styles.autoTagCopy}>
        <Text style={styles.autoTagLabel}>{label}</Text>
        <Text style={styles.autoTagDescription}>{description}</Text>
      </View>
      <Icon color="#A89D9D" name="chevron.right" size={13} />
    </FluidPressable>
  );
}

function VoiceSelectAction({ active, disabled, name, onSelect }: { active: boolean; disabled: boolean; name: string; onSelect: () => void }) {
  const dismiss = useFluidSheetDismiss();
  return (
    <FluidPressable
      accessibilityLabel={`Use ${name}`}
      disabled={disabled}
      hitSlop={8}
      onPress={() => {
        onSelect();
        dismiss();
      }}
      style={styles.voiceSelect}
    >
      <Text style={[styles.voiceCheck, active && styles.voiceCheckActive]}>{active ? "✓" : "›"}</Text>
    </FluidPressable>
  );
}

function SettingsSheet({ initial, onClose, onDone }: { initial: GenerationSettings; onClose: () => void; onDone: (settings: GenerationSettings) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <SheetFrame contentStyle={styles.formSheetContent} floating height={746} onClose={onClose} solid>
      <SheetHeader title="Generation Settings" />
      <Text style={styles.groupTitle}>Model</Text>
      <ModelSelector onChange={(model) => setValue((current) => ({ ...current, model }))} selected={value.model} />
      <Text style={styles.groupTitle}>Audio Controls</Text>
      <ValueTrack leftLabel="Quiet" max={6} min={-6} onChange={(volume) => setValue((current) => ({ ...current, volume }))} rightLabel="Loud" step={0.1} suffix="" value={value.volume} />
      <ValueTrack leftLabel="Slow" max={1.3} min={0.7} onChange={(speed) => setValue((current) => ({ ...current, speed }))} rightLabel="Fast" step={0.1} suffix="x" value={value.speed} />
      <ToggleRow label="Loudness Normalization" onChange={(loudnessNormalization) => setValue((current) => ({ ...current, loudnessNormalization }))} value={value.loudnessNormalization} />
      <ToggleRow label="Text Normalization" onChange={(textNormalization) => setValue((current) => ({ ...current, textNormalization }))} value={value.textNormalization} />
      <ToggleRow disabled help="S2 models always support tags" label="Tag Compatible" onChange={() => undefined} value />
      <View style={styles.settingRow}><Text style={styles.settingLabel}>Latency</Text><Segmented labels={["Normal", "Balanced"]} onChange={(index) => setValue((current) => ({ ...current, latency: index ? "balanced" : "normal" }))} selected={value.latency === "balanced" ? 1 : 0} /></View>
      <SettingsFooter onReset={() => setValue(DEFAULT_SETTINGS)} onSave={() => onDone(value)} />
    </SheetFrame>
  );
}

function SettingsFooter({ onReset, onSave }: { onReset: () => void; onSave: () => void }) {
  const dismiss = useFluidSheetDismiss();
  return (
    <View style={styles.settingsFooter}>
      <FluidPressable onPress={onReset} style={styles.reset}><Text style={styles.resetText}>Reset settings</Text></FluidPressable>
      <FluidPressable onPress={() => { onSave(); dismiss(); }} style={styles.done}><Text style={styles.doneText}>Save</Text></FluidPressable>
    </View>
  );
}

function ModelSelector({ onChange, selected }: { onChange: (model: "s2.1-pro" | "s2-pro") => void; selected: "s2.1-pro" | "s2-pro" }) {
  const [width, setWidth] = useState(0);
  const selection = useSharedValue(selected === "s2-pro" ? 1 : 0);
  useEffect(() => {
    selection.value = withSpring(selected === "s2-pro" ? 1 : 0, fluidSpring);
  }, [selected, selection]);
  const cardWidth = width > 0 ? (width - 8) / 2 : 0;
  const selectionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: selection.value * cardWidth }],
  }));

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.modelRow}>
      {cardWidth > 0 && <Animated.View pointerEvents="none" style={[styles.modelSelectionLayer, { width: cardWidth }, selectionStyle]} />}
      {(["s2.1-pro", "s2-pro"] as const).map((model) => (
        <FluidPressable
          accessibilityRole="button"
          accessibilityState={{ selected: selected === model }}
          key={model}
          onPress={() => {
            if (selected !== model) void Haptics.selectionAsync();
            onChange(model);
          }}
          pressedScale={0.985}
          style={styles.modelCard}
        >
          <Text style={model === "s2.1-pro" ? styles.modelBadge : styles.modelBadgeSpacer}>{model === "s2.1-pro" ? "✦ Latest" : " "}</Text>
          <Text style={styles.modelName}>{model === "s2.1-pro" ? "S2.1 Pro" : "S2 Pro"}</Text>
          <Text style={styles.modelHelp}>{model === "s2.1-pro" ? "Improved quality, latency, and throughput" : "Stable and proven for production"}</Text>
        </FluidPressable>
      ))}
    </View>
  );
}

function ValueTrack({ leftLabel, max, min, onChange, rightLabel, step, suffix, value }: { leftLabel: string; max: number; min: number; onChange: (value: number) => void; rightLabel: string; step: number; suffix: string; value: number }) {
  const bubbleWidth = 48;
  const edge = 74;
  const trackWidth = useSharedValue(346);
  const bubbleX = useSharedValue(edge + ((value - min) / (max - min)) * (346 - edge * 2 - bubbleWidth));
  const grabOffset = useSharedValue(bubbleWidth / 2);
  const interacting = useSharedValue(false);
  const lastReported = useRef(value);

  const reportRatio = (ratio: number) => {
    const raw = min + ratio * (max - min);
    const next = Math.max(min, Math.min(max, Math.round(raw / step) * step));
    const precision = step < 1 ? 10 : 1;
    const normalized = Math.round(next * precision) / precision;
    if (normalized === lastReported.current) return;
    lastReported.current = normalized;
    onChange(normalized);
  };

  useEffect(() => {
    lastReported.current = value;
    if (interacting.value) return;
    const available = Math.max(1, trackWidth.value - edge * 2 - bubbleWidth);
    const ratio = Math.max(0, Math.min(1, (value - min) / (max - min)));
    bubbleX.value = withSpring(edge + ratio * available, fluidSpring);
  }, [bubbleWidth, bubbleX, edge, interacting, max, min, trackWidth, value]);

  const pan = Gesture.Pan()
    .maxPointers(1)
    .minDistance(0)
    .onBegin((event) => {
      interacting.value = true;
      const current = bubbleX.value;
      grabOffset.value = event.x >= current && event.x <= current + bubbleWidth
        ? event.x - current
        : bubbleWidth / 2;
      const available = Math.max(1, trackWidth.value - edge * 2 - bubbleWidth);
      const next = Math.max(edge, Math.min(edge + available, event.x - grabOffset.value));
      bubbleX.value = next;
      runOnJS(reportRatio)((next - edge) / available);
    })
    .onUpdate((event) => {
      const available = Math.max(1, trackWidth.value - edge * 2 - bubbleWidth);
      const next = Math.max(edge, Math.min(edge + available, event.x - grabOffset.value));
      bubbleX.value = next;
      runOnJS(reportRatio)((next - edge) / available);
    })
    .onEnd((event) => {
      const available = Math.max(1, trackWidth.value - edge * 2 - bubbleWidth);
      const ratio = Math.max(0, Math.min(1, (bubbleX.value - edge) / available));
      const stepCount = Math.max(1, Math.round((max - min) / step));
      const snappedRatio = Math.round(ratio * stepCount) / stepCount;
      bubbleX.value = withSpring(edge + snappedRatio * available, { ...momentumSpring, velocity: event.velocityX });
      runOnJS(reportRatio)(snappedRatio);
      runOnJS(triggerSelectionFeedback)();
    })
    .onFinalize(() => {
      interacting.value = false;
    });
  const bubbleStyle = useAnimatedStyle(() => ({ transform: [{ translateX: bubbleX.value }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: bubbleX.value + bubbleWidth }));
  const formatted = `${Number.isInteger(value) ? value : value.toFixed(1)}${suffix}`;
  const adjust = (direction: -1 | 1) => {
    onChange(Math.max(min, Math.min(max, Math.round((value + direction * step) * 10) / 10)));
    void Haptics.selectionAsync();
  };

  return (
    <GestureDetector gesture={pan}>
      <Animated.View
        accessibilityActions={[{ name: "decrement" }, { name: "increment" }]}
        accessibilityRole="adjustable"
        accessibilityValue={{ max, min, now: value, text: formatted }}
        accessible
        onAccessibilityAction={(event) => adjust(event.nativeEvent.actionName === "increment" ? 1 : -1)}
        onLayout={(event) => {
          trackWidth.value = event.nativeEvent.layout.width;
          const available = Math.max(1, event.nativeEvent.layout.width - edge * 2 - bubbleWidth);
          bubbleX.value = edge + Math.max(0, Math.min(1, (value - min) / (max - min))) * available;
        }}
        style={styles.valueTrack}
      >
        <Animated.View pointerEvents="none" style={[styles.valueTrackFill, fillStyle]} />
        <Text pointerEvents="none" style={[styles.valueTrackLabel, styles.valueTrackLabelLeft]}>{leftLabel}</Text>
        <Text pointerEvents="none" style={[styles.valueTrackLabel, styles.valueTrackLabelRight]}>{rightLabel}</Text>
        <Animated.View style={[styles.valueBubble, bubbleStyle]}><Text style={styles.valueBubbleText}>{formatted}</Text></Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

function triggerSelectionFeedback() {
  void Haptics.selectionAsync();
}

function ToggleRow({ disabled, help, label, onChange, value }: { disabled?: boolean; help?: string; label: string; onChange: (value: boolean) => void; value: boolean }) {
  return <View style={styles.settingRow}><View style={styles.settingCopy}><Text style={[styles.settingLabel, disabled && styles.settingLabelDisabled]}>{label}</Text>{help && <Text style={styles.settingHelp}>{help}</Text>}</View><View pointerEvents={disabled ? "none" : "auto"} style={disabled && styles.disabledToggle}><Segmented labels={["Off", "On"]} onChange={(index) => onChange(Boolean(index))} selected={value ? 1 : 0} /></View></View>;
}

function Segmented({ labels, onChange, selected }: { labels: string[]; onChange: (index: number) => void; selected: number }) {
  const [width, setWidth] = useState(0);
  const selection = useSharedValue(selected);
  useEffect(() => {
    selection.value = withSpring(selected, fluidSpring);
  }, [selected, selection]);
  const segmentWidth = width > 0 ? (width - 6) / labels.length : 0;
  const selectionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: selection.value * segmentWidth }],
  }));

  return (
    <View onLayout={(event) => setWidth(event.nativeEvent.layout.width)} style={styles.segmented}>
      {segmentWidth > 0 && <Animated.View pointerEvents="none" style={[styles.segmentSelection, { width: segmentWidth }, selectionStyle]} />}
      {labels.map((label, index) => (
        <FluidPressable
          accessibilityRole="button"
          accessibilityState={{ selected: selected === index }}
          key={label}
          onPress={() => {
            if (selected !== index) void Haptics.selectionAsync();
            onChange(index);
          }}
          pressedScale={0.95}
          style={styles.segment}
        >
          <Text style={[styles.segmentText, selected === index && styles.segmentTextSelected]}>{label}</Text>
        </FluidPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: colors.background, flex: 1 },
  loadingRoot: { alignItems: "center", backgroundColor: colors.background, flex: 1, justifyContent: "center" },
  loadingText: { color: colors.muted, fontSize: 14 },
  header: { alignItems: "center", flexDirection: "row", height: 62, paddingHorizontal: 16 },
  headerGlassButton: { borderCurve: "continuous", borderRadius: 22, height: 44, overflow: "hidden", width: 44 },
  headerGlassContent: { alignItems: "center", height: 44, justifyContent: "center", width: 44 },
  headerIcon: { height: 24, resizeMode: "contain", width: 24 },
  title: { color: "#171515", flex: 1, fontSize: 20, fontWeight: "600", letterSpacing: -0.3, marginLeft: 16 },
  headerCapsule: { alignItems: "center", borderRadius: 24, flexDirection: "row", height: 44, overflow: "hidden", paddingHorizontal: 5, width: 100 },
  headerMenuHost: { height: 40, width: 44 },
  headerAction: { alignItems: "center", height: 40, justifyContent: "center", width: 44 },
  ellipsis: { color: "#171515", fontSize: 15, fontWeight: "700", letterSpacing: 1, marginBottom: 6 },
  editorContent: { paddingBottom: 164 },
  speakerRow: { alignItems: "center", backgroundColor: colors.background, flexDirection: "row", minHeight: 44, paddingHorizontal: 20, paddingVertical: 10 },
  speakerName: { color: "#201D1D", fontSize: 15, fontWeight: "500", marginLeft: 8 },
  inputShell: { minHeight: 40, position: "relative" },
  highlightLayer: { left: 20, position: "absolute", right: 20, top: 4 },
  editorText: { color: "#2A2525", fontSize: 17, letterSpacing: -0.12, lineHeight: 24 },
  editorInput: { bottom: 12, color: "rgba(42,37,37,0.015)", fontSize: 17, left: 20, letterSpacing: -0.12, lineHeight: 24, padding: 0, position: "absolute", right: 20, textAlignVertical: "top", top: 4 },
  placeholderWrap: { left: 20, position: "absolute", right: 20, top: 4 },
  placeholder: { color: "#B5AAAA", fontSize: 17, lineHeight: 25 },
  placeholderHint: { color: "#9F928E", fontSize: 15, lineHeight: 24, marginTop: 4 },
  inlinePlaceholder: { color: "#9F928E", fontSize: 17, fontWeight: "400" },
  counterLimit: { color: colors.danger, fontWeight: "700" },
  bottomToolbar: { alignItems: "center", backgroundColor: colors.background, flexDirection: "row", gap: 14, paddingBottom: 12, paddingHorizontal: 20, paddingTop: 8 },
  toolbarGlassButton: { borderRadius: 24, height: 48, overflow: "hidden", width: 48 },
  toolbarGlassContent: { alignItems: "center", height: 48, justifyContent: "center", width: 48 },
  toolbarIcon: { height: 26, resizeMode: "contain", width: 26 },
  generateButton: { alignItems: "center", backgroundColor: "#1C1B1B", borderRadius: 25, flex: 1, height: 48, justifyContent: "center", minWidth: 150 },
  generateText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  characterCount: { color: "#8D8585", fontSize: 10, marginTop: 1 },
  generateDisabled: { backgroundColor: "#DDD3D0" },
  pressed: { opacity: 0.68, transform: [{ scale: 0.985 }] },
  spinner: { borderColor: "rgba(255,255,255,0.4)", borderRadius: 9, borderTopColor: "#FFFFFF", borderWidth: 2, height: 18, width: 18 },
  errorBanner: { alignItems: "center", backgroundColor: "#FFF0ED", flexDirection: "row", gap: 8, marginHorizontal: 18, paddingHorizontal: 12, paddingVertical: 9 },
  errorText: { color: "#8F4037", flex: 1, fontSize: 12, lineHeight: 17 },
  sheetHeader: { alignItems: "center", flexDirection: "row", height: 54 },
  formSheetContent: { paddingBottom: 24, paddingHorizontal: 20 },
  sheetTitle: { color: colors.ink, fontSize: 20, fontWeight: "700", marginLeft: 12 },
  sheetHeaderSpacer: { flex: 1 },
  voiceList: { marginTop: 8 },
  voiceRow: { alignItems: "center", flexDirection: "row", minHeight: 64 },
  voiceMain: { alignItems: "center", flex: 1, flexDirection: "row", minHeight: 56 },
  voiceCopy: { flex: 1, marginLeft: 10 },
  voiceNameLine: { alignItems: "center", flexDirection: "row", gap: 7 },
  voiceName: { color: colors.ink, fontSize: 15.5, fontWeight: "600" },
  previewBadge: { color: "#7665E6", fontSize: 8, fontWeight: "800", letterSpacing: 0.4 },
  voiceSubtitle: { color: colors.muted, fontSize: 12, marginTop: 4 },
  voiceSelect: { alignItems: "center", height: 48, justifyContent: "center", width: 44 },
  voiceCheck: { color: "#AAA0A0", fontSize: 24 },
  voiceCheckActive: { color: "#4B4545", fontSize: 19, fontWeight: "700" },
  unavailable: { opacity: 0.38 },
  professional: { alignItems: "center", backgroundColor: "#F3EEEE", borderRadius: 24, justifyContent: "center", marginTop: 12, minHeight: 48 },
  professionalText: { color: "#A69B9B", fontSize: 15 },
  autoTagIntro: { color: colors.muted, fontSize: 13, lineHeight: 18, marginBottom: 12, marginTop: 4 },
  autoTagList: { backgroundColor: "#F8F4F4", borderRadius: 22, overflow: "hidden" },
  autoTagAction: { alignItems: "center", flexDirection: "row", minHeight: 76, paddingHorizontal: 14 },
  autoTagIcon: { alignItems: "center", backgroundColor: "#FFFFFF", borderRadius: 17, height: 34, justifyContent: "center", marginRight: 12, width: 34 },
  autoTagCopy: { flex: 1 },
  autoTagLabel: { color: colors.ink, fontSize: 15, fontWeight: "600" },
  autoTagDescription: { color: colors.muted, fontSize: 11.5, lineHeight: 16, marginTop: 3 },
  groupTitle: { color: "#665D5D", fontSize: 16, fontWeight: "500", marginBottom: 10, marginTop: 18 },
  modelRow: { backgroundColor: "#F8F4F4", borderRadius: 24, flexDirection: "row", padding: 4, position: "relative" },
  modelCard: { borderRadius: 20, flex: 1, minHeight: 126, padding: 12, zIndex: 1 },
  modelSelectionLayer: { backgroundColor: "#FFFFFF", borderRadius: 20, bottom: 4, boxShadow: "0 1px 3px rgba(0,0,0,0.04)", left: 4, position: "absolute", top: 4 },
  modelBadge: { alignSelf: "flex-start", backgroundColor: "#A183FF", borderRadius: 8, color: "#FFFFFF", fontSize: 9, fontStyle: "italic", fontWeight: "700", minHeight: 15, overflow: "hidden", paddingHorizontal: 6, paddingVertical: 1 },
  modelBadgeSpacer: { color: "transparent", height: 15 },
  modelName: { color: "#282323", fontSize: 16, fontWeight: "600", marginTop: 7 },
  modelHelp: { color: "#8D8181", fontSize: 12, lineHeight: 18, marginTop: 6 },
  valueTrack: { backgroundColor: "#F8F4F4", borderRadius: 24, height: 48, marginBottom: 8, overflow: "hidden", position: "relative" },
  valueTrackFill: { backgroundColor: "rgba(96,32,0,0.06)", borderRadius: 24, bottom: 0, left: 0, position: "absolute", top: 0 },
  valueTrackLabel: { color: "#292525", fontSize: 15, fontWeight: "500", position: "absolute", top: 14, zIndex: 1 },
  valueTrackLabelLeft: { left: 12 },
  valueTrackLabelRight: { right: 12 },
  valueBubble: { alignItems: "center", backgroundColor: "#FFFFFF", borderColor: "rgba(96,32,0,0.06)", borderRadius: 22, borderWidth: 0.5, boxShadow: "0 1px 3px rgba(0,0,0,0.04)", height: 44, justifyContent: "center", left: 0, position: "absolute", top: 2, width: 48, zIndex: 2 },
  valueBubbleText: { color: "#211F1F", fontSize: 15, fontVariant: ["tabular-nums"], fontWeight: "500" },
  settingRow: { alignItems: "center", flexDirection: "row", minHeight: 53, paddingHorizontal: 12 },
  settingCopy: { flex: 1 },
  settingLabel: { color: "#282424", flex: 1, fontSize: 15 },
  settingLabelDisabled: { color: "#9B9090" },
  settingHelp: { color: colors.muted, fontSize: 10, marginTop: 2 },
  segmented: { backgroundColor: "#F8F4F4", borderRadius: 24, flexDirection: "row", padding: 3, position: "relative" },
  segmentSelection: { backgroundColor: "#FFFFFF", borderRadius: 20, bottom: 3, boxShadow: "0 1px 3px rgba(102,89,89,0.08)", left: 3, position: "absolute", top: 3 },
  segment: { alignItems: "center", borderRadius: 20, justifyContent: "center", minWidth: 44, paddingHorizontal: 10, paddingVertical: 9, zIndex: 1 },
  segmentText: { color: "#756B6B", fontSize: 14, textAlign: "center" },
  segmentTextSelected: { color: "#332E2E", fontWeight: "500" },
  disabledToggle: { opacity: 0.48 },
  settingsFooter: { flexDirection: "row", gap: 16, marginTop: "auto", paddingTop: 16 },
  reset: { alignItems: "center", backgroundColor: "#F2EEEE", borderRadius: 25, height: 50, justifyContent: "center", minWidth: 164 },
  resetText: { color: "#272323", fontSize: 15 },
  done: { alignItems: "center", backgroundColor: colors.ink, borderRadius: 25, flex: 1, height: 50, justifyContent: "center" },
  doneText: { color: "#FFFFFF", fontSize: 15, fontWeight: "600" },
  toast: { alignSelf: "center", backgroundColor: "rgba(29,27,27,0.94)", borderRadius: 18, maxWidth: "86%", paddingHorizontal: 16, paddingVertical: 10, position: "absolute", top: 68, zIndex: 200 },
  toastText: { color: "#FFFFFF", fontSize: 13, textAlign: "center" },
});
