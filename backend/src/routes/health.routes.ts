import { Router } from "express";
import { asyncHandler } from "../lib/asyncHandler";
import { getHealth } from "../services/health.service";

export const healthRouter = Router();

healthRouter.get(
  "/health",
  asyncHandler(async (_req, res) => {
    const health = await getHealth();
    res.status(200).json(health);
  }),
);
