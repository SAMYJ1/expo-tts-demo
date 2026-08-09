import { createRequestId, errorResponse, readJsonRequest } from "@/server/api-errors";
import { fishAudioFetch } from "@/server/fish-audio";
import { curatedVoiceIdSchema, fishVoiceSchema } from "@/server/voices";

export async function POST(request: Request) {
  const requestId = createRequestId();

  try {
    const body = (await readJsonRequest(request, 1_024)) as { id?: unknown };
    const id = curatedVoiceIdSchema.parse(body.id);
    const response = await fishAudioFetch(`/model/${id}`, {
      headers: { Accept: "application/json" },
    });
    const voice = fishVoiceSchema.parse(await response.json());
    const sampleUrl = validatedSampleUrl(voice.samples[0]?.audio);

    const sample = await fetch(sampleUrl, { headers: { Accept: "audio/mpeg" } });
    if (!sample.ok) {
      throw new Error("The curated voice preview could not be downloaded.");
    }

    return new Response(await sample.arrayBuffer(), {
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": sample.headers.get("Content-Type") ?? "audio/mpeg",
        "X-Request-Id": requestId,
      },
    });
  } catch (error) {
    return errorResponse(error, requestId);
  }
}

function validatedSampleUrl(value: string | undefined) {
  if (!value) throw new Error("The curated voice does not have a preview sample.");

  const url = new URL(value);
  if (url.protocol !== "https:" || !url.hostname.endsWith(".r2.cloudflarestorage.com")) {
    throw new Error("The curated voice preview URL is not trusted.");
  }
  return url;
}
