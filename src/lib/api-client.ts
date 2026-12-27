import type { ApiResponse } from "@/types/api";

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly details: { field: string; message: string }[] = [],
  ) {
    super(message);
    this.name = "ApiError";
  }
}

type QueryValue = string | number | boolean | undefined;

export function toSearchParams(params: Record<string, QueryValue>): URLSearchParams {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") search.set(key, String(value));
  }
  return search;
}

/** Calls the REST API and unwraps its envelope; throws ApiError on any failure. */
export async function api<T>(
  path: string,
  options: { method?: string; query?: Record<string, QueryValue>; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const search = options.query ? toSearchParams(options.query).toString() : "";
  let response: Response;
  try {
    response = await fetch(`/api/${path}${search ? `?${search}` : ""}`, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError("Could not reach the server. Check your connection and try again.", 0);
  }
  const payload = (await response.json().catch(() => null)) as ApiResponse<T> | null;
  if (!payload) throw new ApiError("The server sent an unexpected response.", response.status);
  if (!payload.success) {
    // The session ended: start again at sign-in, and come back to this page afterwards.
    if (payload.error.code === "UNAUTHENTICATED" && path !== "auth/login") {
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);
    }
    throw new ApiError(payload.error.message, response.status, payload.error.details);
  }
  return payload.data;
}

/** Saves a file from the API through the browser; returns the file name. */
export async function downloadFile(path: string, query: Record<string, QueryValue>): Promise<string> {
  let response: Response;
  try {
    response = await fetch(`/api/${path}?${toSearchParams(query)}`);
  } catch {
    throw new ApiError("Could not reach the server. Check your connection and try again.", 0);
  }
  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as ApiResponse<never> | null;
    const message =
      payload && !payload.success ? payload.error.message : "The export failed. Please try again.";
    throw new ApiError(message, response.status);
  }
  const fileName =
    /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1] ?? "report.xlsx";
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  // Give the browser time to start reading the file before releasing it.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
  return fileName;
}
