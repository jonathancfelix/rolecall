import { ApiError, errorResponse, json } from "@/lib/errors";
import { deleteRoom, getRoomStateByCode } from "@/lib/rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ code: string }>;
}

export async function GET(request: Request, context: Context): Promise<Response> {
  try {
    const { code } = await context.params;
    const token = request.headers.get("x-rolecall-token")?.trim() || undefined;
    const state = await getRoomStateByCode(code, token);
    return json(state);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  request: Request,
  context: Context,
): Promise<Response> {
  try {
    const { code } = await context.params;
    const token = request.headers.get("x-rolecall-token")?.trim() || undefined;
    if (!token) {
      throw new ApiError("INVALID_TOKEN", "The host key is missing.");
    }
    await deleteRoom(code, token);
    return new Response(null, {
      status: 204,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
