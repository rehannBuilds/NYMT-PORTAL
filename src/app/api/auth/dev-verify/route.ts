import { mutateDb, toPublicUser } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { createSession, getSessionUser } from "@/lib/server/session";

export async function POST(request: Request) {
  try {
    if (process.env.NODE_ENV === "production") {
      return json({ error: "Not available in production" }, 403);
    }

    const body = await request.json().catch(() => ({}));
    const reqEmail = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    const sessionUser = await getSessionUser();

    const targetUser = await mutateDb((db) => {
      let u = null;
      if (reqEmail) {
        u = db.users.find((x) => x.email.toLowerCase() === reqEmail) || null;
      }
      if (!u && sessionUser) {
        u = db.users.find((x) => x.id === sessionUser.id) || null;
      }
      if (!u) {
        // Last registered user that is unverified
        const unverified = db.users.filter((x) => !x.email_verified);
        u = unverified[unverified.length - 1] || null;
      }
      if (u) {
        u.email_verified = true;
      }
      return u;
    });

    if (!targetUser) {
      return json({ error: "No user found to verify" }, 404);
    }

    await createSession(targetUser.id);
    return json({ ok: true, user: toPublicUser(targetUser) });
  } catch (error) {
    return errorResponse(error);
  }
}
