import { ApiRouteError } from "@/server/api-errors";

const FISH_API_ORIGIN = "https://api.fish.audio";
const UPSTREAM_TIMEOUT_MS = 10 * 60 * 1000;

export async function fishAudioFetch(
  path: "/model" | `/model/${string}` | "/v1/tts",
  init?: RequestInit,
) {
  const token = process.env.FISH_API_TOKEN;

  if (!token) {
    throw new ApiRouteError(
      500,
      "SERVER_MISCONFIGURED",
      "The local Fish Audio credential is not configured.",
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const response = await fetch(`${FISH_API_ORIGIN}${path}`, {
      ...init,
      headers: {
        ...init?.headers,
        Authorization: `Bearer ${token}`,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw mapUpstreamError(response.status);
    }

    return response;
  } finally {
    clearTimeout(timeout);
  }
}

function mapUpstreamError(status: number) {
  if (status === 401 || status === 403) {
    return new ApiRouteError(
      502,
      "FISH_AUTH_FAILED",
      "Fish Audio rejected the server credential.",
    );
  }

  if (status === 402) {
    return new ApiRouteError(
      402,
      "FISH_PAYMENT_REQUIRED",
      "Fish Audio requires available API credit for this request.",
    );
  }

  if (status === 429) {
    return new ApiRouteError(
      429,
      "FISH_RATE_LIMITED",
      "Fish Audio is rate limiting this demo.",
      true,
    );
  }

  if (status >= 500) {
    return new ApiRouteError(
      502,
      "FISH_UNAVAILABLE",
      "Fish Audio is currently unavailable.",
      true,
    );
  }

  return new ApiRouteError(
    422,
    "FISH_REQUEST_FAILED",
    "Fish Audio rejected the synthesis request.",
  );
}
