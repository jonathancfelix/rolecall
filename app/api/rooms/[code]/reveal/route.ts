import { ApiError, errorResponse, json } from "@/lib/errors";
import { forceReveal } from "@/lib/rooms";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ code: string }>;
}

export async function POST(
  request: Request,
  context: Context,
): Promise<Response> {
  try {
    const { code } = await context.params;
    const token = request.headers.get("x-rolecall-token")?.trim() || undefined;
    if (!token) {
      throw new ApiError("INVALID_TOKEN", "The host key is missing.");
    }

    const state = await forceReveal(code, token);
    return json(state);
  } catch (error) {
    return errorResponse(error);
  }
}
