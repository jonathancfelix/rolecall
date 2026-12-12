import { ApiError, errorResponse } from "@/lib/errors";
import { removeMember } from "@/lib/rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ code: string; memberId: string }>;
}

export async function DELETE(
  request: Request,
  context: Context,
): Promise<Response> {
  try {
    const { code, memberId } = await context.params;
    const token = request.headers.get("x-rolecall-token")?.trim() || undefined;
    if (!token) {
      throw new ApiError("INVALID_TOKEN", "The host key is missing.");
    }

    await removeMember(code, token, memberId);
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
