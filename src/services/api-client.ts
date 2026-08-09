import type { GenerationSettings, SpeakerSection, VoiceId } from "@/domain/authoring";
import { compileDocument } from "@/domain/authoring";

export type VoiceAvailability = {
  id: VoiceId;
  available: boolean;
  previewAvailable: boolean;
};

type ApiErrorEnvelope = {
  error?: {
    code?: string;
    message?: string;
    retryable?: boolean;
    requestId?: string;
  };
};

export class AppApiError extends Error {
  constructor(
    message: string,
    public readonly code = "REQUEST_FAILED",
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "AppApiError";
  }
}

export async function fetchCuratedVoices(): Promise<VoiceAvailability[]> {
  const response = await fetch("/api/voices/curated");
  if (!response.ok) throw await toApiError(response);
  const payload = (await response.json()) as { items: VoiceAvailability[] };
  return payload.items;
}

export async function fetchVoicePreview(id: VoiceId) {
  const response = await fetch("/api/voices/preview", {
    body: JSON.stringify({ id }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });
  if (!response.ok) throw await toApiError(response);
  return new Uint8Array(await response.arrayBuffer());
}

export async function synthesize(
  sections: SpeakerSection[],
  settings: GenerationSettings,
) {
  const compiled = compileDocument(sections);
  if (!compiled.text) {
    throw new AppApiError("Add some text before generating.", "EMPTY_DOCUMENT");
  }

  const response = await fetch("/api/tts", {
    body: JSON.stringify({
      model: settings.model,
      request: {
        chunk_length: 300,
        condition_on_previous_chunks: true,
        early_stop_threshold: 1,
        format: "mp3",
        latency: settings.latency,
        max_new_tokens: 1024,
        min_chunk_length: 50,
        mp3_bitrate: 128,
        normalize: settings.textNormalization,
        prosody: {
          normalize_loudness: settings.loudnessNormalization,
          speed: settings.speed,
          volume: settings.volume,
        },
        reference_id:
          compiled.referenceIds.length === 1
            ? compiled.referenceIds[0]
            : compiled.referenceIds,
        repetition_penalty: 1.2,
        sample_rate: 44100,
        temperature: 0.7,
        text: compiled.text,
        top_p: 0.7,
      },
    }),
    headers: { "Content-Type": "application/json" },
    method: "POST",
  });

  if (!response.ok) throw await toApiError(response);
  return new Uint8Array(await response.arrayBuffer());
}

async function toApiError(response: Response) {
  let body: ApiErrorEnvelope = {};
  try {
    body = (await response.json()) as ApiErrorEnvelope;
  } catch {
    // The UI receives a stable local fallback when the server body is unreadable.
  }
  return new AppApiError(
    body.error?.message ?? "The request could not be completed.",
    body.error?.code,
    body.error?.retryable,
  );
}
