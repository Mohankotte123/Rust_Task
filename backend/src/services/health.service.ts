import { prisma } from "../lib/prisma";

export type HealthStatus = {
  status: "ok";
  database: "connected";
};

export async function getHealth(): Promise<HealthStatus> {
  await prisma.$queryRaw`SELECT 1`;
  return { status: "ok", database: "connected" };
}
