import { isValidEmail, normalizeEmail, verifyPassword } from "@/lib/server/crypto";
import { ensureBootstrapAdmin, mutateDb, toPublicUser } from "@/lib/server/db";
import { checkRateLimit } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";
import { createSession } from "@/lib/server/session";

export async function POST(request: Request) {
  try {
    await ensureBootstrapAdmin();
    const body = await request.json();
    const email = normalizeEmail(String(body.email || ""));
    const password = String(body.password || "");

    if (!isValidEmail(email) || !password) {
      return json({ error: "Invalid email or password." }, 400);
    }

    const allowed = await checkRateLimit(`login:${email}`);
    if (!allowed) {
      return json({ error: "Too many attempts. Please wait and try again." }, 429);
    }

    const user = await mutateDb((db) => db.users.find((u) => u.email === email) || null);
    const valid = user ? await verifyPassword(password, user.password_hash) : false;
    if (!user || !valid) {
      return json({ error: "Invalid email or password." }, 401);
    }

    if (!user.email_verified) {
      return json({ error: "Please verify your email before signing in." }, 403);
    }

    await createSession(user.id);
    return json({ ok: true, user: toPublicUser(user) });
  } catch (error) {
    return errorResponse(error);
  }
}
