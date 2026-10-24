import { mutateDb, toPublicUser } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";

export async function PATCH(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    const updated = await mutateDb((db) => {
      const target = db.users.find((u) => u.id === user.id);
      if (!target) throw new Error("User missing");
      if (typeof body.full_name === "string" && body.full_name.trim()) {
        target.full_name = body.full_name.trim();
      }
      if (typeof body.company_name === "string") {
        target.company_name = body.company_name.trim();
      }
      return toPublicUser(target);
    });
    return json({ user: updated });
  } catch (error) {
    return errorResponse(error);
  }
}
