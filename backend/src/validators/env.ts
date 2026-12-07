import { z } from "zod";

export const envSchema = z.object({
  DATABASE_URL: z.string().min(1, "DATABASE_URL is required"),
  PORT: z.preprocess(
    (value) => (value === undefined || value === "" ? 4000 : value),
    z.coerce.number().int().positive(),
  ),
  CORS_ORIGIN: z.preprocess(
    (value) => (value === undefined || value === "" ? "http://localhost:5173" : value),
    z.string().min(1),
  ),
});

export type Env = z.infer<typeof envSchema>;
