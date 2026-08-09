export const CHARACTER_LIMIT = 30_000;

export type VoiceId =
  | "536d3a5e000945adb7038665781a4aca"
  | "933563129e564b19a115bedd57b7406a"
  | "b347db033a6549378b48d00acb0d06cd";

export type SpeakerSection = {
  id: string;
  voiceId: VoiceId;
  text: string;
};

export type DocumentDraft = {
  sections: SpeakerSection[];
  focusedSectionId: string | null;
  updatedAt: number;
};

export type GenerationSettings = {
  model: "s2.1-pro" | "s2-pro";
  volume: number;
  speed: number;
  loudnessNormalization: boolean;
  textNormalization: boolean;
  latency: "normal" | "balanced";
};

export type CuratedVoice = {
  id: VoiceId;
  name: string;
  subtitle: string;
  colors: readonly [string, string];
};

export const VOICES: readonly CuratedVoice[] = [
  {
    id: "536d3a5e000945adb7038665781a4aca",
    name: "ETHAN",
    subtitle: "Male · Middle Aged · Clear · Warm",
    colors: ["#7059FF", "#47B8FF"],
  },
  {
    id: "933563129e564b19a115bedd57b7406a",
    name: "SARAH",
    subtitle: "Female · Middle Aged · Clear · Natural",
    colors: ["#F2A13A", "#F8D56B"],
  },
  {
    id: "b347db033a6549378b48d00acb0d06cd",
    name: "SELENE",
    subtitle: "Female · Young Adult · Soft · Expressive",
    colors: ["#7DCCEB", "#C68EE8"],
  },
] as const;

export const DEFAULT_SETTINGS: GenerationSettings = {
  model: "s2.1-pro",
  volume: 0,
  speed: 1,
  loudnessNormalization: true,
  textNormalization: true,
  latency: "normal",
};

export function createEmptyDraft(): DocumentDraft {
  const id = createId("section");
  return {
    focusedSectionId: id,
    sections: [{ id, text: "", voiceId: VOICES[0].id }],
    updatedAt: Date.now(),
  };
}

export function createId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function countGraphemes(value: string) {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value)).length;
  }

  return Array.from(value).length;
}

export function documentCharacterCount(sections: SpeakerSection[]) {
  return sections.reduce((total, section) => total + countGraphemes(section.text), 0);
}

export function trimToGraphemes(value: string, max: number) {
  if (countGraphemes(value) <= max) return value;
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });
    return Array.from(segmenter.segment(value), (item) => item.segment).slice(0, max).join("");
  }
  return Array.from(value).slice(0, max).join("");
}

export function compileDocument(sections: SpeakerSection[]) {
  const meaningful = sections.filter((section) => section.text.trim().length > 0);
  const referenceIds: VoiceId[] = [];
  const indexByVoice = new Map<VoiceId, number>();

  const text = meaningful
    .map((section) => {
      let index = indexByVoice.get(section.voiceId);
      if (index === undefined) {
        index = referenceIds.length;
        indexByVoice.set(section.voiceId, index);
        referenceIds.push(section.voiceId);
      }
      return `<|speaker:${index}|>${section.text.trim()}`;
    })
    .join("\n");

  return { referenceIds, text };
}

export function voiceById(id: string) {
  return VOICES.find((voice) => voice.id === id) ?? VOICES[0];
}
