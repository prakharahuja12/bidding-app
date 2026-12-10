import { z } from "zod";

export const POINTS_ONLY_NOTICE = "Points only. Never real money.";

export const HelloStatusSchema = z.object({
  status: z.literal("Live"),
  serverTime: z.string(),
});

export type HelloStatus = z.infer<typeof HelloStatusSchema>;
