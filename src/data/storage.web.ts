import {
  createEmptyDraft,
  DEFAULT_SETTINGS,
  type DocumentDraft,
  type GenerationSettings,
} from "@/domain/authoring";
import type { HistoryRecord } from "@/domain/history";

// The approved product is iOS-only. This lightweight adapter keeps Expo's web
// server export focused on API Routes without bundling the browser SQLite WASM.
let draft = createEmptyDraft();
let settings = DEFAULT_SETTINGS;
let history: HistoryRecord[] = [];

export async function initializeStorage() {
  return { backupExclusionAvailable: false, backupExcluded: false };
}

export async function loadDraft() { return draft; }
export async function saveDraft(value: DocumentDraft) { draft = value; }
export async function loadSettings() { return settings; }
export async function saveSettings(value: GenerationSettings) { settings = value; }
export async function listHistoryPage(offset = 0, limit = 20) { return history.slice(offset, offset + limit); }
export async function historyCount() { return history.length; }
export async function updateHistoryDuration(id: string, duration: number) { history = history.map((item) => item.id === id ? { ...item, duration } : item); }
export async function deleteHistoryRecord(record: HistoryRecord) { history = history.filter((item) => item.id !== record.id); }

export async function persistGeneration(input: {
  id: string;
  createdAt: number;
  bytes: Uint8Array;
  document: DocumentDraft;
  settings: GenerationSettings;
  duration: number;
}): Promise<HistoryRecord> {
  const voiceIds = Array.from(new Set(input.document.sections.map((section) => section.voiceId)));
  const record: HistoryRecord = {
    audioUri: "",
    createdAt: input.createdAt,
    document: input.document,
    duration: input.duration,
    id: input.id,
    preview: input.document.sections.map((section) => section.text.trim()).filter(Boolean).join(" "),
    settings: input.settings,
    unavailable: true,
    voiceIds,
    waveform: Array.from({ length: 48 }, () => 0.4),
  };
  history = [record, ...history];
  return record;
}

export function saveTemporaryGeneration() { return ""; }
