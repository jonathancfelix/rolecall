export class ClientApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: unknown;

  constructor(
    code: string,
    message: string,
    status: number,
    details: unknown = null,
  ) {
    super(message);
    this.name = "ClientApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  token?: string | null;
}

export async function apiFetch<T>(
  path: string,
  { method = "GET", body, token }: RequestOptions = {},
): Promise<T> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers["x-rolecall-token"] = token;

  let response: Response;
  try {
    response = await fetch(path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: "no-store",
      // Never leave a button spinning forever if the server restarts or the
      // connection drops mid-request.
      signal: AbortSignal.timeout(30_000),
    });
  } catch (error) {
    if (
      error instanceof DOMException &&
      (error.name === "TimeoutError" || error.name === "AbortError")
    ) {
      throw new ClientApiError(
        "TIMEOUT",
        "The server took too long to respond. Check your connection and try again.",
        0,
      );
    }
    throw error;
  }

  if (response.status === 204) return undefined as T;

  const payload = (await response.json().catch(() => null)) as
    | {
        error?: { code?: string; message?: string; details?: unknown };
      }
    | null;

  if (!response.ok) {
    throw new ClientApiError(
      payload?.error?.code ?? "INTERNAL",
      payload?.error?.message ?? "Something went wrong. Please try again.",
      response.status,
      payload?.error?.details ?? null,
    );
  }

  return payload as T;
}
