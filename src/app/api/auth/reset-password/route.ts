import { consumePasswordResetToken } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return json({ error: "Send the reset details as JSON." }, 415);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "The request contains invalid JSON." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "The request must be a JSON object." }, 400);
    }

    const input = body as Record<string, unknown>;
    if (typeof input.token !== "string" || typeof input.password !== "string") {
      return json({ error: "A valid reset link and new password are required." }, 400);
    }
    if (input.password.length < 8 || input.password.length > 128) {
      return json({ error: "Password must be between 8 and 128 characters." }, 400);
    }
    if (!(await consumePasswordResetToken(input.token, input.password))) {
      return json({ error: "This reset link is invalid, expired, or already used." }, 400);
    }

    return json({ ok: true, message: "Password updated. Sign in with your new password." });
  } catch (error) {
    return errorResponse(error);
  }
}
