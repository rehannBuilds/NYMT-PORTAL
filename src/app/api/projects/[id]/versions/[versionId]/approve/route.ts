import { canViewProject, httpError, sanitizeProject } from "@/lib/server/access";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";

export async function POST(_request: Request, context: { params: Promise<{ id: string; versionId: string }> }) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    if (user.role !== "client") throw httpError(403, "Only the project client can approve the final version.");
    const { id, versionId } = await context.params;
    const project = await mutateDb((db) => {
      const item = db.projects.find((candidate) => candidate.id === id);
      if (!item || !canViewProject(user, item)) throw httpError(404, "Project not found.");
      const version = (item.versions || []).find((candidate) => candidate.id === versionId);
      if (!version || !version.is_client_ready || !version.is_final_deliverable || !version.is_approved_by_admin) {
        throw httpError(409, "Only an admin-released final version can be approved.");
      }
      item.status = "completed";
      item.updated_at = new Date().toISOString();
      return sanitizeProject(user, item);
    });
    return json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
