import type { ApiErrorBody, HealthResponse } from "../types";

const API_BASE_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:4000").replace(/\/$/, "");

export class ApiError extends Error {
  readonly status: number;
  readonly details: ApiErrorBody | null;

  constructor(status: number, message: string, details: ApiErrorBody | null = null) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

async function parseError(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as Partial<ApiErrorBody>;
    const message = typeof body.message === "string" ? body.message : response.statusText;
    const details: ApiErrorBody = {
      error: typeof body.error === "string" ? body.error : "REQUEST_FAILED",
      message,
      ...(body.issues ? { issues: body.issues } : {}),
    };
    return new ApiError(response.status, message, details);
  } catch {
    return new ApiError(response.status, response.statusText || "Request failed");
  }
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  headers.set("Accept", "application/json");
  if (init?.body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      headers,
    });
  } catch {
    throw new ApiError(0, "Network request failed. Is the API running?");
  }

  if (!response.ok) {
    throw await parseError(response);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

export function getHealth(): Promise<HealthResponse> {
  return apiRequest<HealthResponse>("/health");
}
