import { z } from "zod";

export const recommendationStatusSchema = z.enum(["PENDING", "APPROVED", "DECLINED", "SYNCED"]);

export const createRecommendationSchema = z.object({
  storeId: z.string().trim().min(1),
  sku: z.string().trim().min(1),
  suggestedQty: z.number().int().positive(),
});

export const decideRecommendationSchema = z.object({
  status: z.enum(["APPROVED", "DECLINED"]),
  actor: z.string().trim().min(1),
});

export type CreateRecommendationInput = z.infer<typeof createRecommendationSchema>;
export type DecideRecommendationInput = z.infer<typeof decideRecommendationSchema>;
