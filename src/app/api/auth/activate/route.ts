import { consumeAccountActivation } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";
import { createSession } from "@/lib/server/session";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") return json({ error: "Send activation details as JSON." }, 415);
    let body: unknown;
    try { body = await request.json(); } catch { return json({ error: "The activation request contains invalid JSON." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "The activation request must be a JSON object." }, 400);
    const input = body as Record<string, unknown>;
    if (typeof input.token !== "string" || !input.token || typeof input.password !== "string" || input.password.length < 8 || input.password.length > 128) {
      return json({ error: "A valid activation link and a password between 8 and 128 characters are required." }, 400);
    }
    const userId = await consumeAccountActivation(input.token, input.password);
    if (!userId) return json({ error: "This activation link is invalid, expired, or already used." }, 400);
    await createSession(userId);
    return json({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
