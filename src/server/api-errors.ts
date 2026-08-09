import { ZodError } from "zod";

export type ApiErrorCode =
  | "FISH_AUTH_FAILED"
  | "FISH_PAYMENT_REQUIRED"
  | "FISH_RATE_LIMITED"
  | "FISH_REQUEST_FAILED"
  | "FISH_UNAVAILABLE"
  | "INVALID_REQUEST"
  | "METHOD_NOT_ALLOWED"
  | "SERVER_MISCONFIGURED"
  | "UPSTREAM_TIMEOUT";

type ErrorBody = {
  error: {
    code: ApiErrorCode;
    message: string;
    requestId: string;
    retryable: boolean;
  };
};

export class ApiRouteError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: ApiErrorCode,
    message: string,
    public readonly retryable = false,
  ) {
    super(message);
    this.name = "ApiRouteError";
  }
}

export function createRequestId() {
  return crypto.randomUUID();
}

export async function readJsonRequest(request: Request, maxBytes: number) {
  const contentLength = request.headers.get("Content-Length");
  if (contentLength) {
    const declaredBytes = Number(contentLength);
    if (!Number.isSafeInteger(declaredBytes) || declaredBytes < 0 || declaredBytes > maxBytes) {
      throw requestTooLarge();
    }
  }

  if (!request.body) return JSON.parse("") as unknown;

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let totalBytes = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    totalBytes += value.byteLength;
    if (totalBytes > maxBytes) {
      await reader.cancel();
      throw requestTooLarge();
    }
    chunks.push(value);
  }

  const body = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }

  return JSON.parse(new TextDecoder().decode(body)) as unknown;
}

export function errorResponse(error: unknown, requestId: string) {
  const normalized = normalizeError(error);
  const body: ErrorBody = {
    error: {
      code: normalized.code,
      message: normalized.message,
      requestId,
      retryable: normalized.retryable,
    },
  };

  return Response.json(body, {
    headers: { "X-Request-Id": requestId },
    status: normalized.status,
  });
}

function normalizeError(error: unknown) {
  if (error instanceof ApiRouteError) {
    return error;
  }

  if (error instanceof ZodError || error instanceof SyntaxError) {
    return new ApiRouteError(
      400,
      "INVALID_REQUEST",
      "The request does not match the supported demo contract.",
    );
  }

  if (error instanceof Error && error.name === "AbortError") {
    return new ApiRouteError(
      504,
      "UPSTREAM_TIMEOUT",
      "Fish Audio did not complete the request in time.",
      true,
    );
  }

  return new ApiRouteError(
    500,
    "FISH_UNAVAILABLE",
    "The Fish Audio service is currently unavailable.",
    true,
  );
}

function requestTooLarge() {
  return new ApiRouteError(
    413,
    "INVALID_REQUEST",
    "The request exceeds the local demo limit.",
  );
}
