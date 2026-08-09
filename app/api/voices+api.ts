import { createRequestId, errorResponse } from "@/server/api-errors";
import { fishAudioFetch } from "@/server/fish-audio";
import {
  fishVoicesResponseSchema,
  toVoiceListItem,
  voicesQuerySchema,
} from "@/server/voices";

export async function GET(request: Request) {
  const requestId = createRequestId();

  try {
    const url = new URL(request.url);
    const rawQuery = Object.fromEntries(url.searchParams.entries());
    const query = voicesQuerySchema.parse(rawQuery);
    const upstreamQuery = new URLSearchParams({
      page_number: String(query.page),
      page_size: String(query.pageSize),
      self: String(query.self),
      sort_by: query.sortBy,
    });

    if (query.title) {
      upstreamQuery.set("title", query.title);
    }

    const upstream = await fishAudioFetch(`/model?${upstreamQuery}` as "/model", {
      headers: { Accept: "application/json" },
    });
    const payload = fishVoicesResponseSchema.parse(await upstream.json());

    return Response.json(
      {
        hasMore: payload.has_more ?? null,
        items: payload.items.map(toVoiceListItem),
        total: payload.total,
      },
      { headers: { "Cache-Control": "no-store", "X-Request-Id": requestId } },
    );
  } catch (error) {
    return errorResponse(error, requestId);
  }
}
