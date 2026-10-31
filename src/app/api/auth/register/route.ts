import { hashPassword, isValidEmail, normalizeEmail, normalizeLoginId, randomId } from "@/lib/server/crypto";
import { ensureBootstrapAdmin, mutateDb, toPublicUser } from "@/lib/server/db";
import { checkRateLimit, issueVerification } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
    if (contentType !== "application/json") {
      return json({ error: "Send registration details as JSON." }, 415);
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return json({ error: "The registration request contains invalid JSON." }, 400);
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return json({ error: "The registration request must be a JSON object." }, 400);
    }

    const input = body as Record<string, unknown>;
    if (
      typeof input.fullName !== "string" ||
      typeof input.email !== "string" ||
      typeof input.password !== "string" ||
      (input.company !== undefined && typeof input.company !== "string")
    ) {
      return json({ error: "Name, email, and password must be text values." }, 400);
    }

    const fullName = input.fullName.trim();
    const company = (input.company as string | undefined)?.trim() || "";
    const email = normalizeEmail(input.email);
    const password = input.password;

    if (!fullName || fullName.length > 120 || !isValidEmail(email)) {
      return json({ error: "Please enter a valid name and email address." }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return json({ error: "Password must be between 8 and 128 characters." }, 400);
    }

    await ensureBootstrapAdmin();

    const allowed = await checkRateLimit(`register:${email}`);
    if (!allowed) {
      return json({ error: "Too many attempts. Please wait and try again." }, 429);
    }

    const created = await mutateDb(async (db) => {
      if (db.users.some((u) => u.email === email)) {
        return { duplicate: true as const, user: null };
      }
      const loginId = normalizeLoginId(`${email.split("@")[0]}-${randomId().slice(-8)}`);
      if (db.users.some((existing) => existing.login_id && normalizeLoginId(existing.login_id) === loginId)) {
        return { duplicate: true as const, user: null };
      }
      const user = {
        id: randomId("usr"),
        email,
        login_id: loginId,
        full_name: fullName,
        company_name: company || undefined,
        role: "client" as const,
        created_at: new Date().toISOString(),
        email_verified: false,
        password_hash: await hashPassword(password),
      };
      db.users.push(user);
      return { duplicate: false as const, user };
    });

    if (created.duplicate || !created.user) {
      return json({
        ok: true,
        message: "If this email can be registered, you will receive next steps. If you already have an account, sign in or request a new verification email.",
      });
    }

    const delivery = await issueVerification(created.user);
    return json({
      ok: true,
      email_status: delivery.accepted ? "accepted" : "rejected",
      message: delivery.accepted
        ? "Resend accepted the verification email request. Check your inbox and spam folder; the account remains unverified until you use the link."
        : `Your account was created but the verification email request failed. ${delivery.message} You can request another verification email after fixing the issue.`,
      user: toPublicUser(created.user),
    }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
