export type RecommendationStatus = "PENDING" | "APPROVED" | "DECLINED" | "SYNCED";

export type HealthResponse = {
  status: "ok";
  database: "connected";
};

export type Store = {
  id: string;
  name: string;
  code: string;
  location: string;
  /** Decimal serialized as a string so currency units stay exact. */
  remainingOtb: string;
  createdAt: string;
};

export type InventoryItem = {
  id: string;
  sku: string;
  title: string;
  size: string;
  storeId: string;
  quantity: number;
  version: number;
  updatedAt: string;
};

export type Recommendation = {
  id: string;
  storeId: string;
  sku: string;
  suggestedQty: number;
  status: RecommendationStatus;
  createdAt: string;
  decidedAt: string | null;
};

export type AuditLog = {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  actor: string;
  details: string;
  createdAt: string;
};

export type ApiErrorBody = {
  error: string;
  message: string;
  issues?: Array<{
    path: string;
    message: string;
  }>;
};
