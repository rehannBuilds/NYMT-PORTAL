import { consumeVerificationToken } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";
import { createSession } from "@/lib/server/session";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const token = String(body.token || "");
    if (!token) return json({ error: "This verification link is invalid." }, 400);

    const userId = await consumeVerificationToken(token);
    if (!userId) {
      return json(
        { error: "This verification link is invalid or has expired." },
        400
      );
    }

    await createSession(userId);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
