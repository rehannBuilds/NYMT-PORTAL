import { canMutateProject, httpError } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { InternalAdminMessage } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    if (user.role === "client") throw httpError(403, "Not permitted.");
    const { id } = await context.params;
    const body = await request.json();
    const message = String(body.message || "").trim();
    if (!message) return json({ error: "Message is required." }, 400);

    const item = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canMutateProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      const msg: InternalAdminMessage = {
        id: randomId("im"),
        project_id: id,
        sender_id: user.id,
        sender_name: user.full_name,
        sender_role: user.role as "admin" | "editor",
        message,
        created_at: new Date().toISOString(),
      };
      project.internal_messages = project.internal_messages || [];
      project.internal_messages.push(msg);
      project.updated_at = new Date().toISOString();
      return msg;
    });

    return json({ message: item }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
