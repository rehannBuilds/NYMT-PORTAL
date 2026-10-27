import { isValidEmail, normalizeEmail } from "@/lib/server/crypto";
import { readDb } from "@/lib/server/db";
import { checkRateLimit, issuePasswordReset } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";

const GENERIC_RESPONSE = {
  ok: true,
  message: "If an account matches that address, a reset link will be sent when email delivery is available. Check your inbox and spam folder.",
};

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return json({ error: "Send your email address as JSON." }, 415);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "The request contains invalid JSON." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || typeof (body as Record<string, unknown>).email !== "string") {
      return json({ error: "Enter a valid email address." }, 400);
    }

    const email = normalizeEmail((body as { email: string }).email);
    if (!isValidEmail(email)) return json({ error: "Enter a valid email address." }, 400);
    if (!(await checkRateLimit(`password-reset:${email}`))) {
      return json({ error: "Too many attempts. Please wait and try again." }, 429);
    }

    const user = await readDb((db) => db.users.find((candidate) => candidate.email === email) || null);
    if (user?.email_verified) await issuePasswordReset(user);

    return json(GENERIC_RESPONSE);
  } catch (error) {
    return errorResponse(error);
  }
}
