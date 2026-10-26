import { httpError } from "@/lib/server/access";
import { hashPassword, isValidEmail, normalizeEmail, randomId } from "@/lib/server/crypto";
import { readDb, mutateDb, toPublicUser } from "@/lib/server/db";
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
    const body = await request.json();
    const email = normalizeEmail(String(body.email || ""));
    const fullName = String(body.fullName || "").trim();
    const password = String(body.password || "");
    const role = (body.role === "editor" ? "editor" : "client") as UserRole;
    if (!isValidEmail(email) || !fullName || password.length < 8) {
      return json({ error: "Name, valid email, and an 8+ character password are required." }, 400);
    }

    const created = await mutateDb(async (db) => {
      if (db.users.some((u) => u.email === email)) {
        throw httpError(400, "Unable to create that account.");
      }
      const user = {
        id: randomId("usr"),
        email,
        full_name: fullName,
        company_name: String(body.company || "NYMT Videos"),
        role,
        created_at: new Date().toISOString(),
        email_verified: true,
        password_hash: await hashPassword(password),
      };
      db.users.push(user);
      return toPublicUser(user);
    });

    return json({ user: created }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
