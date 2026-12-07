import { z } from "zod";

/** Body for a quantity change. `version` is the value the client last read. */
export const adjustInventorySchema = z.object({
  quantity: z.number().int().nonnegative(),
  version: z.number().int().positive(),
  actor: z.string().trim().min(1),
});

export type AdjustInventoryInput = z.infer<typeof adjustInventorySchema>;
