import { File, Paths } from "expo-file-system";
import * as Sharing from "expo-sharing";

export async function shareAudio(uri: string, createdAt: number) {
  const source = new File(uri);
  if (!source.exists) throw new Error("Audio unavailable");
  if (!(await Sharing.isAvailableAsync())) throw new Error("Sharing is unavailable");

  const exported = new File(Paths.cache, exportFilename(createdAt));
  if (exported.exists) exported.delete();
  await source.copy(exported);
  await Sharing.shareAsync(exported.uri, {
    UTI: "public.mp3",
    dialogTitle: "Share Fish Audio generation",
    mimeType: "audio/mpeg",
  });
}

export async function saveAudioToFiles(uri: string, createdAt: number) {
  // On iOS the native share sheet provides the system “Save to Files” action.
  await shareAudio(uri, createdAt);
}

function exportFilename(timestamp: number) {
  const date = new Date(timestamp);
  const part = (value: number) => String(value).padStart(2, "0");
  return `Fish-TTS-${date.getFullYear()}-${part(date.getMonth() + 1)}-${part(date.getDate())}-${part(date.getHours())}${part(date.getMinutes())}${part(date.getSeconds())}.mp3`;
}
