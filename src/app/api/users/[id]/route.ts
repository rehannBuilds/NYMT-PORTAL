import { httpError } from "@/lib/server/access";
import { mutateDb, toPublicUser } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { UserRole } from "@/lib/types";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const admin = await requireUser();
    if (admin.role !== "admin") throw httpError(403, "Admin access required.");
    const { id } = await context.params;
    const body = await request.json();
    const role = body.role as UserRole | undefined;

    const user = await mutateDb((db) => {
      const target = db.users.find((u) => u.id === id);
      if (!target) throw httpError(404, "User not found.");
      if (role && ["client", "editor", "admin"].includes(role)) {
        if (target.role === "admin" && role !== "admin") {
          const adminCount = db.users.filter((u) => u.role === "admin").length;
          if (adminCount <= 1) throw httpError(400, "The last admin account cannot be demoted.");
        }
        target.role = role;
      }
      if (typeof body.full_name === "string" && body.full_name.trim()) {
        target.full_name = body.full_name.trim();
      }
      return toPublicUser(target);
    });

    return json({ user });
  } catch (error) {
    return errorResponse(error);
  }
}
