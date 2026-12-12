import { errorResponse, json, parseJson } from "@/lib/errors";
import { joinRoom } from "@/lib/rooms";
import { joinRoomSchema, toValidationError } from "@/lib/validation";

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
    const body = await parseJson(request);
    const parsed = joinRoomSchema.safeParse(body);
    if (!parsed.success) throw toValidationError(parsed.error);

    const result = await joinRoom(code, parsed.data.name);
    return json(result, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
