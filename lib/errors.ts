export type ErrorCode =
  | "INVALID_INPUT"
  | "INVALID_TOKEN"
  | "NOT_HOST"
  | "ROOM_NOT_FOUND"
  | "MEMBER_NOT_FOUND"
  | "ROOM_FULL"
  | "NAME_TAKEN"
  | "ROOM_CLOSED"
  | "ROOM_NOT_FULL"
  | "PICKS_INVALID"
  | "RATE_LIMITED"
  | "INTERNAL";

const STATUS: Record<ErrorCode, number> = {
  INVALID_INPUT: 400,
  INVALID_TOKEN: 401,
  NOT_HOST: 403,
  ROOM_NOT_FOUND: 404,
  MEMBER_NOT_FOUND: 404,
  ROOM_FULL: 409,
  NAME_TAKEN: 409,
  ROOM_CLOSED: 409,
  ROOM_NOT_FULL: 409,
  PICKS_INVALID: 400,
  RATE_LIMITED: 429,
  INTERNAL: 500,
};

export const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, max-age=0",
} as const;

export class ApiError extends Error {
  readonly status: number;

  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details: unknown = null,
    status?: number,
  ) {
    super(message);
    this.name = "ApiError";
    this.status = status ?? STATUS[code];
  }
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, { status, headers: NO_STORE_HEADERS });
}

export function errorResponse(error: unknown): Response {
  if (error instanceof ApiError) {
    return Response.json(
      { error: { code: error.code, message: error.message, details: error.details } },
      { status: error.status, headers: NO_STORE_HEADERS },
    );
  }

  console.error("[rolecall] unhandled error", error);
  return Response.json(
    {
      error: {
        code: "INTERNAL",
        message: "Something went wrong on our side. Please try again.",
        details: null,
      },
    },
    { status: 500, headers: NO_STORE_HEADERS },
  );
}

export async function parseJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new ApiError("INVALID_INPUT", "Send a valid JSON request body.");
  }
}

/** Postgres unique-violation check (23505), with an optional constraint match. */
export function isUniqueViolation(error: unknown, constraint?: string): boolean {
  if (!error || typeof error !== "object") return false;
  const candidate = error as { code?: string; constraint?: string; constraint_name?: string };
  if (candidate.code !== "23505") return false;
  if (!constraint) return true;
  return (
    candidate.constraint === constraint ||
    candidate.constraint_name === constraint
  );
}

/** Postgres check-violation check (23514). */
export function isCheckViolation(error: unknown): boolean {
  return Boolean(
    error && typeof error === "object" && (error as { code?: string }).code === "23514",
  );
}
