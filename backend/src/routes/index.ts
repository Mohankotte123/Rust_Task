import { Router } from "express";
import { healthRouter } from "./health.routes";

export const apiRouter = Router();

apiRouter.use(healthRouter);

// Domain routers mount here:
// apiRouter.use("/stores", storeRouter);
// apiRouter.use("/inventory", inventoryRouter);
// apiRouter.use("/recommendations", recommendationRouter);
