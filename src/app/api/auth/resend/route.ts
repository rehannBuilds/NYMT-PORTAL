import { isValidEmail, normalizeEmail } from "@/lib/server/crypto";
import { readDb } from "@/lib/server/db";
import { checkRateLimit, issueVerification } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";
import { getSessionUser } from "@/lib/server/session";

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => ({}));
    const session = await getSessionUser();
    const email = normalizeEmail(String(body.email || session?.email || ""));

    if (!isValidEmail(email)) {
      return json({ error: "Please enter a valid email address." }, 400);
    }

    const allowed = await checkRateLimit(`resend:${email}`);
    if (!allowed) {
      return json({ error: "Too many attempts. Please wait and try again." }, 429);
    }

    const user = await readDb((db) => db.users.find((u) => u.email === email) || null);
    if (user && !user.email_verified) await issueVerification(user);

    return json({
      ok: true,
      message: "If an unverified account exists for this address, a verification request was processed. A message will arrive only if Resend accepts the request; if it does not arrive, check the Resend Logs before retrying.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
