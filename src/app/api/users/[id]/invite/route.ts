import { httpError } from "@/lib/server/access";
import { checkRateLimit, issueAccountActivation } from "@/lib/server/email";
import { readDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const admin = await requireUser();
    if (admin.role !== "admin") throw httpError(403, "Admin access required.");
    const { id } = await context.params;
    const user = await readDb((db) => db.users.find((item) => item.id === id) || null);
    if (!user || user.email_verified || user.password_hash) throw httpError(404, "Pending account not found.");
    if (!(await checkRateLimit(`provision:${user.email}`))) throw httpError(429, "Too many attempts. Please wait and try again.");
    const delivery = await issueAccountActivation(user);
    return json({
      email_status: delivery.accepted ? "accepted" : "rejected",
      message: delivery.accepted
        ? "Resend accepted the activation request; delivery is not confirmed."
        : delivery.message,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
