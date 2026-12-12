import { ApiError, errorResponse, json, parseJson } from "@/lib/errors";
import { submitPreferences } from "@/lib/rooms";
import { preferencesSchema, toValidationError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface Context {
  params: Promise<{ code: string }>;
}

export async function PUT(
  request: Request,
  context: Context,
): Promise<Response> {
  try {
    const { code } = await context.params;
    const token = request.headers.get("x-rolecall-token")?.trim() || undefined;
    if (!token) {
      throw new ApiError("INVALID_TOKEN", "Join the room before picking roles.");
    }

    const body = await parseJson(request);
    const parsed = preferencesSchema.safeParse(body);
    if (!parsed.success) throw toValidationError(parsed.error);

    const state = await submitPreferences(code, token, parsed.data.roleIds);
    return json(state);
  } catch (error) {
    return errorResponse(error);
  }
}
