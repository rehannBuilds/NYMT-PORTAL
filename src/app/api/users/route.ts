import { httpError } from "@/lib/server/access";
import { isValidEmail, normalizeEmail, normalizeLoginId, randomId } from "@/lib/server/crypto";
import { readDb, mutateDb, toPublicUser } from "@/lib/server/db";
import { issueAccountActivation, checkRateLimit } from "@/lib/server/email";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { UserRole } from "@/lib/types";

export async function GET() {
  try {
    const user = await requireUser();
    if (user.role !== "admin") throw httpError(403, "Admin access required.");
    const users = await readDb((db) => db.users.map(toPublicUser));
    return json({ users });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireUser();
    if (admin.role !== "admin") throw httpError(403, "Admin access required.");
    let body: unknown;
    try { body = await request.json(); } catch { return json({ error: "The provisioning request contains invalid JSON." }, 400); }
    if (!body || typeof body !== "object" || Array.isArray(body)) return json({ error: "The provisioning request must be a JSON object." }, 400);
    const input = body as Record<string, unknown>;
    if (typeof input.email !== "string" || typeof input.fullName !== "string" || typeof input.role !== "string") {
      return json({ error: "Name, email, and role are required." }, 400);
    }
    const email = normalizeEmail(input.email);
    const fullName = input.fullName.trim();
    const role = input.role as UserRole;
    const company = typeof input.company === "string" ? input.company.trim().slice(0, 120) : "";
    if (!isValidEmail(email) || !fullName || fullName.length > 120 || !["client", "editor", "admin"].includes(role)) {
      return json({ error: "Enter a valid name, email, and role." }, 400);
    }
    if (!(await checkRateLimit(`provision:${email}`))) return json({ error: "Too many attempts. Please wait and try again." }, 429);

    const created = await mutateDb((db) => {
      if (db.users.some((u) => u.email === email)) {
        throw httpError(409, "Unable to create that account.");
      }
      const loginId = normalizeLoginId(`${email.split("@")[0]}-${randomId().slice(-8)}`);
      if (db.users.some((existing) => existing.login_id && normalizeLoginId(existing.login_id) === loginId)) {
        throw httpError(409, "Unable to create that account.");
      }
      const user = {
        id: randomId("usr"),
        email,
        login_id: loginId,
        full_name: fullName,
        company_name: company || undefined,
        role,
        created_at: new Date().toISOString(),
        email_verified: false,
      };
      db.users.push(user);
      return toPublicUser(user);
    });

    const pendingUser = await readDb((db) => db.users.find((user) => user.id === created.id) || null);
    if (!pendingUser) throw new Error("Provisioned account could not be reloaded.");
    const delivery = await issueAccountActivation(pendingUser);
    return json({
      user: created,
      email_status: delivery.accepted ? "accepted" : "rejected",
      message: delivery.accepted
        ? "The account is pending email activation. Resend accepted the activation request; delivery is not confirmed."
        : `The account is pending activation, but the activation email request failed. ${delivery.message}`,
    }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
