import { z } from "zod";

const referenceIdSchema = z.string().trim().min(1).max(160);

const prosodySchema = z
  .object({
    normalize_loudness: z.boolean(),
    speed: z.number().min(0.5).max(2),
    volume: z.number().min(-20).max(20),
  })
  .strict();

const fishTtsRequestSchema = z
  .object({
    chunk_length: z.number().int().min(100).max(300),
    condition_on_previous_chunks: z.boolean(),
    early_stop_threshold: z.number().min(0).max(1),
    format: z.literal("mp3"),
    latency: z.enum(["normal", "balanced", "low"]),
    max_new_tokens: z.number().int().min(1).max(4096),
    min_chunk_length: z.number().int().min(0).max(100),
    mp3_bitrate: z.union([z.literal(64), z.literal(128), z.literal(192)]),
    normalize: z.boolean(),
    prosody: prosodySchema,
    reference_id: z.union([
      referenceIdSchema,
      z.array(referenceIdSchema).min(1).max(100),
    ]),
    repetition_penalty: z.number().min(0.1).max(10),
    sample_rate: z.union([z.literal(32000), z.literal(44100)]),
    temperature: z.number().min(0).max(1),
    text: z.string().min(1).max(120_000),
    top_p: z.number().min(0).max(1),
  })
  .strict();

export const ttsProxyRequestSchema = z
  .object({
    model: z.enum(["s2-pro", "s2.1-pro", "s2.1-pro-free"]),
    request: fishTtsRequestSchema,
  })
  .strict();

export type TtsProxyRequest = z.infer<typeof ttsProxyRequestSchema>;
