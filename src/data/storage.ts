import { Directory, File, Paths } from "expo-file-system";
import * as SQLite from "expo-sqlite";

import { excludeFromBackup } from "../../modules/backup-exclusion";
import {
  createEmptyDraft,
  DEFAULT_SETTINGS,
  type DocumentDraft,
  type GenerationSettings,
  type VoiceId,
} from "@/domain/authoring";
import type { HistoryRecord } from "@/domain/history";

const HISTORY_PAGE_SIZE = 20;
const rootDirectory = new Directory(Paths.document, "fish-tts-local");
const audioDirectory = new Directory(rootDirectory, "audio");
let databasePromise: Promise<SQLite.SQLiteDatabase> | null = null;

type StateRow = { value: string };
type HistoryRow = {
  id: string;
  created_at: number;
  audio_uri: string;
  duration: number;
  document_json: string;
  settings_json: string;
  waveform_json: string;
  preview: string;
  voice_ids_json: string;
  unavailable: number;
};

export type StorageReadiness = {
  backupExclusionAvailable: boolean;
  backupExcluded: boolean;
};

export async function initializeStorage(): Promise<StorageReadiness> {
  if (!rootDirectory.exists) rootDirectory.create({ idempotent: true, intermediates: true });
  if (!audioDirectory.exists) audioDirectory.create({ idempotent: true, intermediates: true });

  const backup = await excludeFromBackup(rootDirectory.uri);
  const db = await getDatabase();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY NOT NULL,
      value TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS history (
      id TEXT PRIMARY KEY NOT NULL,
      created_at INTEGER NOT NULL,
      audio_uri TEXT NOT NULL,
      duration REAL NOT NULL DEFAULT 0,
      document_json TEXT NOT NULL,
      settings_json TEXT NOT NULL,
      waveform_json TEXT NOT NULL,
      preview TEXT NOT NULL,
      voice_ids_json TEXT NOT NULL,
      unavailable INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS history_created_at ON history(created_at DESC);
  `);
  cleanupTombstones();

  return {
    backupExclusionAvailable: backup.available,
    backupExcluded: backup.excluded,
  };
}

export async function loadDraft() {
  const value = await loadState<DocumentDraft>("draft");
  return value?.sections?.length ? value : createEmptyDraft();
}

export async function saveDraft(draft: DocumentDraft) {
  await saveState("draft", draft);
}

export async function loadSettings() {
  return (await loadState<GenerationSettings>("settings")) ?? DEFAULT_SETTINGS;
}

export async function saveSettings(settings: GenerationSettings) {
  await saveState("settings", settings);
}

export async function persistGeneration(input: {
  id: string;
  createdAt: number;
  bytes: Uint8Array;
  document: DocumentDraft;
  settings: GenerationSettings;
  duration: number;
}): Promise<HistoryRecord> {
  const db = await getDatabase();
  const temporary = new File(audioDirectory, `${input.id}.writing`);
  const audio = new File(audioDirectory, `${input.id}.mp3`);
  temporary.create({ overwrite: true });

  try {
    temporary.write(input.bytes);
    await temporary.move(audio);

    const voiceIds = uniqueVoiceIds(input.document);
    const record: HistoryRecord = {
      audioUri: audio.uri,
      createdAt: input.createdAt,
      document: input.document,
      duration: input.duration,
      id: input.id,
      preview: previewFor(input.document),
      settings: input.settings,
      unavailable: false,
      voiceIds,
      waveform: waveformFor(input.bytes),
    };

    await db.runAsync(
      `INSERT INTO history (
        id, created_at, audio_uri, duration, document_json, settings_json,
        waveform_json, preview, voice_ids_json, unavailable
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
      record.id,
      record.createdAt,
      record.audioUri,
      record.duration,
      JSON.stringify(record.document),
      JSON.stringify(record.settings),
      JSON.stringify(record.waveform),
      record.preview,
      JSON.stringify(record.voiceIds),
    );

    return record;
  } catch (error) {
    if (temporary.exists) temporary.delete();
    if (audio.exists) audio.delete();
    throw error;
  }
}

export function saveTemporaryGeneration(id: string, bytes: Uint8Array) {
  const file = new File(Paths.cache, `${id}.mp3`);
  file.create({ overwrite: true });
  file.write(bytes);
  return file.uri;
}

export async function listHistoryPage(offset = 0, limit = HISTORY_PAGE_SIZE) {
  const db = await getDatabase();
  const rows = await db.getAllAsync<HistoryRow>(
    "SELECT * FROM history ORDER BY created_at DESC LIMIT ? OFFSET ?",
    limit,
    offset,
  );
  const records = rows.map(rowToRecord);

  await Promise.all(
    records.map(async (record) => {
      const missing = !new File(record.audioUri).exists;
      if (missing && !record.unavailable) {
        record.unavailable = true;
        await db.runAsync("UPDATE history SET unavailable = 1 WHERE id = ?", record.id);
      }
    }),
  );

  return records;
}

export async function historyCount() {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{ count: number }>("SELECT COUNT(*) AS count FROM history");
  return row?.count ?? 0;
}

export async function updateHistoryDuration(id: string, duration: number) {
  const db = await getDatabase();
  await db.runAsync("UPDATE history SET duration = ? WHERE id = ?", duration, id);
}

export async function deleteHistoryRecord(record: HistoryRecord) {
  const db = await getDatabase();
  const original = new File(record.audioUri);
  const tombstone = new File(audioDirectory, `${record.id}.deleting`);
  let moved = false;

  try {
    if (original.exists) {
      if (tombstone.exists) tombstone.delete();
      await original.move(tombstone);
      moved = true;
    }
    await db.runAsync("DELETE FROM history WHERE id = ?", record.id);
    if (tombstone.exists) tombstone.delete();
  } catch (error) {
    if (moved && tombstone.exists) {
      await tombstone.move(new File(record.audioUri));
    }
    throw error;
  }
}

function getDatabase() {
  databasePromise ??= SQLite.openDatabaseAsync("fish-tts.db", {}, rootDirectory.uri);
  return databasePromise;
}

async function loadState<T>(key: string): Promise<T | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<StateRow>("SELECT value FROM app_state WHERE key = ?", key);
  if (!row) return null;
  try {
    return JSON.parse(row.value) as T;
  } catch {
    return null;
  }
}

async function saveState<T>(key: string, value: T) {
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO app_state (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    key,
    JSON.stringify(value),
  );
}

function rowToRecord(row: HistoryRow): HistoryRecord {
  return {
    audioUri: row.audio_uri,
    createdAt: row.created_at,
    document: JSON.parse(row.document_json) as DocumentDraft,
    duration: row.duration,
    id: row.id,
    preview: row.preview,
    settings: JSON.parse(row.settings_json) as GenerationSettings,
    unavailable: Boolean(row.unavailable),
    voiceIds: JSON.parse(row.voice_ids_json) as VoiceId[],
    waveform: JSON.parse(row.waveform_json) as number[],
  };
}

function uniqueVoiceIds(document: DocumentDraft) {
  return Array.from(new Set(document.sections.map((section) => section.voiceId)));
}

function previewFor(document: DocumentDraft) {
  return document.sections
    .map((section) => section.text.trim())
    .filter(Boolean)
    .join(" ")
    .slice(0, 280);
}

function waveformFor(bytes: Uint8Array) {
  const count = 48;
  if (!bytes.length) return Array.from({ length: count }, () => 0.35);
  const stride = Math.max(1, Math.floor(bytes.length / count));
  return Array.from({ length: count }, (_, index) => {
    const start = Math.min(bytes.length - 1, index * stride);
    let sum = 0;
    const sampleCount = Math.min(32, bytes.length - start);
    for (let sample = 0; sample < sampleCount; sample += 1) {
      sum += Math.abs(bytes[start + sample] - 128);
    }
    return 0.22 + (sum / Math.max(1, sampleCount) / 128) * 0.78;
  });
}

function cleanupTombstones() {
  if (!audioDirectory.exists) return;
  for (const item of audioDirectory.list()) {
    if (item instanceof File && (item.name.endsWith(".writing") || item.name.endsWith(".deleting"))) {
      item.delete();
    }
  }
}
