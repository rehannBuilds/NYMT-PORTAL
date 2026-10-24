import { canMutateProject, canViewProject, httpError } from "@/lib/server/access";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";

export async function PATCH(
  _request: Request,
  context: { params: Promise<{ id: string; commentId: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const { id, commentId } = await context.params;

    const comment = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canViewProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      if (user.role === "client" && !canMutateProject(user, project)) {
        // clients may not resolve others' comments except their own toggle is editor/admin
      }
      if (user.role === "client") throw httpError(403, "Only the editor or studio can resolve notes.");
      const item = (project.comments || []).find((c) => c.id === commentId);
      if (!item) throw httpError(404, "Comment not found.");
      item.is_resolved = !item.is_resolved;
      if (item.is_resolved) {
        item.resolved_by = user.full_name;
        item.resolved_at = new Date().toISOString();
      } else {
        item.resolved_by = undefined;
        item.resolved_at = undefined;
      }
      project.updated_at = new Date().toISOString();
      return item;
    });

    return json({ comment });
  } catch (error) {
    return errorResponse(error);
  }
}
