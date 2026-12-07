import "dotenv/config";
import { PrismaClient, RecommendationStatus, type Prisma } from "@prisma/client";

const prisma = new PrismaClient();

type Size = "S" | "M" | "L" | "XL";

const SIZES: readonly Size[] = ["S", "M", "L", "XL"];

const CATALOG = [
  { skuPrefix: "MM-TEE-001", title: "Core Cotton Tee" },
  { skuPrefix: "MM-SHT-014", title: "Oxford Shirt" },
  { skuPrefix: "MM-JKT-208", title: "Lightweight Jacket" },
] as const;

const BASE_QTY: Record<Size, number> = {
  S: 16,
  M: 30,
  L: 24,
  XL: 12,
};

const STORES = [
  {
    name: "Harbourfront Flagship",
    code: "SYD-HF",
    location: "Sydney CBD",
    remainingOtb: "18500.00",
    demandFactor: 1,
  },
  {
    name: "Collins Street",
    code: "MEL-CS",
    location: "Melbourne",
    remainingOtb: "12450.75",
    demandFactor: 0.75,
  },
  {
    name: "Newmarket",
    code: "AKL-NM",
    location: "Auckland",
    remainingOtb: "8320.00",
    demandFactor: 0.5,
  },
] as const;

/** On-hand units that should trigger a replenishment recommendation. */
const LOW_STOCK: Record<string, number> = {
  "SYD-HF|MM-TEE-001-M": 3,
  "SYD-HF|MM-JKT-208-XL": 1,
  "MEL-CS|MM-SHT-014-L": 2,
  "MEL-CS|MM-TEE-001-S": 6,
  "AKL-NM|MM-JKT-208-M": 4,
};

const RECOMMENDATIONS: Array<{
  storeCode: string;
  sku: string;
  suggestedQty: number;
  status: RecommendationStatus;
  decidedAt: Date | null;
}> = [
  {
    storeCode: "SYD-HF",
    sku: "MM-TEE-001-M",
    suggestedQty: 36,
    status: RecommendationStatus.PENDING,
    decidedAt: null,
  },
  {
    storeCode: "MEL-CS",
    sku: "MM-SHT-014-L",
    suggestedQty: 18,
    status: RecommendationStatus.PENDING,
    decidedAt: null,
  },
  {
    storeCode: "AKL-NM",
    sku: "MM-JKT-208-M",
    suggestedQty: 12,
    status: RecommendationStatus.PENDING,
    decidedAt: null,
  },
  {
    storeCode: "SYD-HF",
    sku: "MM-JKT-208-XL",
    suggestedQty: 8,
    status: RecommendationStatus.APPROVED,
    decidedAt: new Date("2026-12-01T02:15:00.000Z"),
  },
  {
    storeCode: "MEL-CS",
    sku: "MM-TEE-001-S",
    suggestedQty: 10,
    status: RecommendationStatus.DECLINED,
    decidedAt: new Date("2026-12-02T06:40:00.000Z"),
  },
];

function skuFor(prefix: string, size: Size): string {
  return `${prefix}-${size}`;
}

function quantityFor(storeCode: string, sku: string, size: Size, demandFactor: number): number {
  const override = LOW_STOCK[`${storeCode}|${sku}`];
  if (override !== undefined) {
    return override;
  }
  return Math.max(1, Math.round(BASE_QTY[size] * demandFactor));
}

function auditFor(recommendation: (typeof RECOMMENDATIONS)[number]): {
  action: string;
  actor: string;
  details: string;
} {
  if (recommendation.status === RecommendationStatus.APPROVED) {
    return {
      action: "APPROVE",
      actor: "planner.ava",
      details: `Approved replenishment of ${recommendation.suggestedQty} units for ${recommendation.sku}.`,
    };
  }

  if (recommendation.status === RecommendationStatus.DECLINED) {
    return {
      action: "DECLINE",
      actor: "planner.ava",
      details: `Declined replenishment of ${recommendation.suggestedQty} units for ${recommendation.sku}. On-hand still covers the week.`,
    };
  }

  return {
    action: "CREATE",
    actor: "planner.nina",
    details: `Queued replenishment of ${recommendation.suggestedQty} units for ${recommendation.sku}. On-hand is below the size curve.`,
  };
}

async function main(): Promise<void> {
  await prisma.$transaction(async (tx) => {
    await tx.auditLog.deleteMany();
    await tx.recommendation.deleteMany();
    await tx.inventoryItem.deleteMany();
    await tx.store.deleteMany();

    const storeIdByCode = new Map<string, string>();

    for (const store of STORES) {
      const created = await tx.store.create({
        data: {
          name: store.name,
          code: store.code,
          location: store.location,
          remainingOtb: store.remainingOtb,
        },
      });
      storeIdByCode.set(store.code, created.id);
    }

    const inventoryRows: Prisma.InventoryItemCreateManyInput[] = [];

    for (const store of STORES) {
      const storeId = storeIdByCode.get(store.code);
      if (!storeId) {
        throw new Error(`Missing store id for ${store.code}`);
      }

      for (const product of CATALOG) {
        for (const size of SIZES) {
          const sku = skuFor(product.skuPrefix, size);
          inventoryRows.push({
            storeId,
            sku,
            title: product.title,
            size,
            quantity: quantityFor(store.code, sku, size, store.demandFactor),
          });
        }
      }
    }

    await tx.inventoryItem.createMany({ data: inventoryRows });

    const recommendationRows: Prisma.RecommendationCreateManyInput[] = RECOMMENDATIONS.map(
      (recommendation) => {
        const storeId = storeIdByCode.get(recommendation.storeCode);
        if (!storeId) {
          throw new Error(`Missing store id for ${recommendation.storeCode}`);
        }

        return {
          storeId,
          sku: recommendation.sku,
          suggestedQty: recommendation.suggestedQty,
          status: recommendation.status,
          decidedAt: recommendation.decidedAt,
        };
      },
    );

    const createdRecommendations = await tx.recommendation.createManyAndReturn({
      data: recommendationRows,
    });

    const auditRows: Prisma.AuditLogCreateManyInput[] = createdRecommendations.map(
      (recommendation) => {
        const source = RECOMMENDATIONS.find(
          (item) => item.sku === recommendation.sku && storeIdByCode.get(item.storeCode) === recommendation.storeId,
        );
        if (!source) {
          throw new Error(`Missing seed source for recommendation ${recommendation.id}`);
        }
        const audit = auditFor(source);
        return {
          entityType: "Recommendation",
          entityId: recommendation.id,
          action: audit.action,
          actor: audit.actor,
          details: audit.details,
        };
      },
    );

    await tx.auditLog.createMany({ data: auditRows });
  });

  const [stores, items, recommendations, audits] = await Promise.all([
    prisma.store.count(),
    prisma.inventoryItem.count(),
    prisma.recommendation.count(),
    prisma.auditLog.count(),
  ]);

  console.log(
    `Seeded ${stores} stores, ${items} inventory items, ${recommendations} recommendations, ${audits} audit logs.`,
  );
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed");
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
