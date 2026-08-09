import { createRequestId, errorResponse, readJsonRequest } from "@/server/api-errors";
import { fishAudioFetch } from "@/server/fish-audio";
import { ttsProxyRequestSchema } from "@/server/tts-request";

const MAX_REQUEST_BYTES = 512_000;

export async function POST(request: Request) {
  const requestId = createRequestId();

  try {
    const payload = ttsProxyRequestSchema.parse(await readJsonRequest(request, MAX_REQUEST_BYTES));
    const upstream = await fishAudioFetch("/v1/tts", {
      body: JSON.stringify(payload.request),
      headers: {
        Accept: "audio/mpeg",
        "Content-Type": "application/json",
        model: payload.model,
      },
      method: "POST",
    });
    const audio = await upstream.arrayBuffer();

    return new Response(audio, {
      headers: {
        "Cache-Control": "no-store",
        "Content-Disposition": `attachment; filename="generation-${requestId}.mp3"`,
        "Content-Length": String(audio.byteLength),
        "Content-Type": "audio/mpeg",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
