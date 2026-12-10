import { z } from "zod";

export const JuniorCsvRowSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  rank: z.string().trim().min(1, "Rank is required").max(60),
  skills: z
    .string()
    .optional()
    .default("")
    .transform((val) =>
      val
        .split(/[;|,]/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
    ),
  branch: z
    .string()
    .trim()
    .max(80)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
  bio: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : null)),
});
export type JuniorCsvRow = z.infer<typeof JuniorCsvRowSchema>;

export const SeniorCsvRowSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(120),
  budget: z
    .union([z.number(), z.string()])
    .optional()
    .transform((val, ctx) => {
      if (val === undefined || val === "") return null;
      const parsed = typeof val === "number" ? val : Number(val.trim());
      if (!Number.isInteger(parsed) || parsed < 0) {
        ctx.addIssue({ code: "custom", message: "Budget must be a non-negative integer" });
        return z.NEVER;
      }
      return parsed;
    }),
});
export type SeniorCsvRow = z.infer<typeof SeniorCsvRowSchema>;
