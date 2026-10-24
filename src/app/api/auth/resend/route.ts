import { isValidEmail, normalizeEmail } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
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

    const user = await mutateDb((db) => db.users.find((u) => u.email === email) || null);
    if (user && !user.email_verified) {
      await issueVerification(user);
    }

    return json({
      ok: true,
      message: "If this account needs verification, a new email has been sent.",
    });
  } catch (error) {
    return errorResponse(error);
  }
}
