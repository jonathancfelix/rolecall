import { errorResponse, json, parseJson } from "@/lib/errors";
import { createRoom } from "@/lib/rooms";
import { createRoomSchema, toValidationError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const body = await parseJson(request);
    const parsed = createRoomSchema.safeParse(body);
    if (!parsed.success) throw toValidationError(parsed.error);

    const result = await createRoom(parsed.data);
    return json(result, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
