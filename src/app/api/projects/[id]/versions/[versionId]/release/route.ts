import { httpError, sanitizeProject } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string; versionId: string }> }
) {
  try {
    const user = await requireUser();
    if (user.role !== "admin") throw httpError(403, "Only studio admins can release drafts.");
    const { id, versionId } = await context.params;
    const project = await mutateDb((db) => {
      const item = db.projects.find((p) => p.id === id);
      if (!item) throw httpError(404, "Project not found.");
      const version = (item.versions || []).find((v) => v.id === versionId);
      if (!version) throw httpError(404, "Draft not found.");
      version.is_approved_by_admin = true;
      version.is_client_ready = true;
      item.status = version.is_final_deliverable ? "delivered" : "ready_for_review";
      item.updates = item.updates || [];
      item.updates.push({
        id: randomId("upd"),
        project_id: id,
        author_id: user.id,
        author_name: user.full_name,
        author_role: "admin",
        title: `Released: ${version.version_title}`,
        message: "This cut is ready for client review and timestamped notes.",
        update_type: "ready_for_review",
        created_at: new Date().toISOString(),
      });
      item.updated_at = new Date().toISOString();
      return sanitizeProject(user, item);
    });
    return json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
