import { createRequestId, errorResponse } from "@/server/api-errors";
import { fishAudioFetch } from "@/server/fish-audio";
import { CURATED_VOICE_IDS, fishVoiceSchema } from "@/server/voices";

export async function GET() {
  const requestId = createRequestId();

  try {
    const items = await Promise.all(
      CURATED_VOICE_IDS.map(async (id) => {
        try {
          const response = await fishAudioFetch(`/model/${id}`, {
            headers: { Accept: "application/json" },
          });
          const voice = fishVoiceSchema.parse(await response.json());
          return {
            available: true,
            id,
            previewAvailable: Boolean(voice.samples[0]?.audio),
          };
        } catch {
          return { available: false, id, previewAvailable: false };
        }
      }),
    );

    return Response.json({ items }, { headers: { "X-Request-Id": requestId } });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
