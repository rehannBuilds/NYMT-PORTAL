import { hashPassword, isValidEmail, normalizeEmail, randomId } from "@/lib/server/crypto";
import { ensureBootstrapAdmin, mutateDb, toPublicUser } from "@/lib/server/db";
import { checkRateLimit, issueVerification } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";

export async function POST(request: Request) {
  try {
    await ensureBootstrapAdmin();
    const body = await request.json();
    const fullName = String(body.fullName || "").trim();
    const company = String(body.company || "").trim();
    const email = normalizeEmail(String(body.email || ""));
    const password = String(body.password || "");

    if (!fullName || fullName.length > 120 || !isValidEmail(email)) {
      return json({ error: "Please enter a valid name and email address." }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return json({ error: "Password must be between 8 and 128 characters." }, 400);
    }

    const allowed = await checkRateLimit(`register:${email}`);
    if (!allowed) {
      return json({ error: "Too many attempts. Please wait and try again." }, 429);
    }

    const created = await mutateDb(async (db) => {
      if (db.users.some((u) => u.email === email)) {
        return { duplicate: true as const, user: null };
      }
      const user = {
        id: randomId("usr"),
        email,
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
