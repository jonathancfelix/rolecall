import { timingSafeEqual } from "node:crypto";
import { ApiError, errorResponse, json } from "@/lib/errors";
import { cleanupRooms, retentionDays } from "@/lib/rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function assertCronSecret(request: Request): void {
  const secret = process.env.CRON_SECRET?.trim();
  if (!secret) {
    throw new ApiError(
      "INTERNAL",
      "Cleanup is not configured. Set CRON_SECRET before calling this endpoint.",
    );
  }

  const expected = Buffer.from(`Bearer ${secret}`, "utf8");
  const provided = Buffer.from(request.headers.get("authorization") ?? "", "utf8");

  if (
    expected.length !== provided.length ||
    !timingSafeEqual(expected, provided)
  ) {
    throw new ApiError("INVALID_TOKEN", "Invalid cron secret.");
  }
}

export async function GET(request: Request): Promise<Response> {
  try {
    assertCronSecret(request);
    const deleted = await cleanupRooms();
    return json({ deleted, retentionDays: retentionDays() });
  } catch (error) {
    return errorResponse(error);
  }
}
