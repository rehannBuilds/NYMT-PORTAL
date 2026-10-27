import { isValidEmail, normalizeEmail, verifyPassword } from "@/lib/server/crypto";
import { ensureBootstrapAdmin, mutateDb, toPublicUser } from "@/lib/server/db";
import { checkRateLimit } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";
import { createSession } from "@/lib/server/session";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") return json({ error: "Send login details as JSON." }, 415);
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "The login request contains invalid JSON." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "The login request must be a JSON object." }, 400);
    }
    const input = body as Record<string, unknown>;
    if (typeof input.email !== "string" || typeof input.password !== "string") {
      return json({ error: "Email and password must be text values." }, 400);
    }
    const email = normalizeEmail(input.email);
    const password = input.password;

    if (!isValidEmail(email) || !password) {
      return json({ error: "Invalid email or password." }, 400);
    }

    await ensureBootstrapAdmin();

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

    await createSession(user.id, user.session_version ?? 0);
    return json({ ok: true, user: toPublicUser(user) });
  } catch (error) {
    return errorResponse(error);
  }
}
