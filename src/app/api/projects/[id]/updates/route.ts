import { canMutateProject, httpError } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { ProjectUpdate } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    if (user.role === "client") throw httpError(403, "Clients cannot post studio updates.");
    const { id } = await context.params;
    const body = await request.json();
    const title = String(body.title || "").trim();
    const message = String(body.message || "").trim();
    if (!title || !message) return json({ error: "Title and message are required." }, 400);

    const update = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canMutateProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      const item: ProjectUpdate = {
        id: randomId("upd"),
        project_id: id,
        author_id: user.id,
        author_name: user.full_name,
        author_role: user.role as "admin" | "editor",
        title,
        message,
        update_type: body.update_type || "editing_progress",
        created_at: new Date().toISOString(),
      };
      project.updates = project.updates || [];
      project.updates.push(item);
      project.updated_at = new Date().toISOString();
      return item;
    });

    return json({ update }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
