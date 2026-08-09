import type { DocumentDraft, GenerationSettings, VoiceId } from "@/domain/authoring";

export type HistoryRecord = {
  id: string;
  createdAt: number;
  audioUri: string;
  duration: number;
  document: DocumentDraft;
  settings: GenerationSettings;
  waveform: number[];
  preview: string;
  voiceIds: VoiceId[];
  unavailable: boolean;
};

export type PendingGeneration = Omit<HistoryRecord, "duration" | "unavailable"> & {
  duration: number;
  persistenceWarning?: string;
};
