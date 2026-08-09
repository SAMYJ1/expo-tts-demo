import { z } from "zod";

export const CURATED_VOICE_IDS = [
  "536d3a5e000945adb7038665781a4aca",
  "933563129e564b19a115bedd57b7406a",
  "b347db033a6549378b48d00acb0d06cd",
] as const;

export const curatedVoiceIdSchema = z.enum(CURATED_VOICE_IDS);

export const voicesQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(20).default(10),
    self: z
      .enum(["true", "false"])
      .default("false")
      .transform((value) => value === "true"),
    sortBy: z.enum(["score", "task_count", "created_at"]).default("score"),
    title: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

const fishSampleSchema = z.object({
  audio: z.string(),
  task_id: z.string(),
  text: z.string(),
  title: z.string(),
});

export const fishVoiceSchema = z.object({
  _id: z.string(),
  cover_image: z.string().default(""),
  languages: z.array(z.string()).default([]),
  samples: z.array(fishSampleSchema).default([]),
  tags: z.array(z.string()).default([]),
  title: z.string(),
  visibility: z.enum(["public", "unlist", "private"]),
});

export const fishVoicesResponseSchema = z.object({
  has_more: z.boolean().nullable().optional(),
  items: z.array(fishVoiceSchema),
  total: z.number().int().nonnegative(),
});

export function toVoiceListItem(voice: z.infer<typeof fishVoiceSchema>) {
  return {
    id: voice._id,
    coverUrl: voice.cover_image || null,
    languages: voice.languages,
    samples: voice.samples.map((sample) => ({
      audioUrl: sample.audio,
      text: sample.text,
      title: sample.title,
    })),
    tags: voice.tags,
    title: voice.title,
    visibility: voice.visibility,
  };
}
