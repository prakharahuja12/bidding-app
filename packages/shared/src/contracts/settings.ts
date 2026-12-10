import { z } from "zod";
import { OrderModeSchema, UnsoldPolicySchema } from "./enums.js";

export const EventSettingsSchema = z.object({
  timerSeconds: z.number().int().min(5).max(300).default(30),
  antiSnipeWindowSeconds: z.number().int().min(0).max(60).default(5),
  antiSnipeExtendSeconds: z.number().int().min(0).max(60).default(3),
  antiSnipeMaxExtensions: z.number().int().min(0).max(20).default(5),
  budgetsVisible: z.boolean().default(false),
  queueVisible: z.boolean().default(false),
  orderMode: OrderModeSchema.default("SHUFFLED_WITHIN_RANK"),
  unsoldPolicy: UnsoldPolicySchema.default("SECOND_ROUND_HALF"),
  healthyBandMin: z.number().positive().default(1.3),
  healthyBandMax: z.number().positive().default(1.8),
  largeBidConfirmThreshold: z.number().int().positive().nullable().default(null),
  autoAdvanceSeconds: z.number().int().min(0).max(60).default(0),
});

export type EventSettings = z.infer<typeof EventSettingsSchema>;

export const DEFAULT_EVENT_SETTINGS: EventSettings = EventSettingsSchema.parse({});
