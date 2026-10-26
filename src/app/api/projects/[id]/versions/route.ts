import { canMutateProject, httpError, sanitizeProject } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { ProjectVersion } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    if (user.role === "client") throw httpError(403, "Clients cannot upload drafts.");
    const { id } = await context.params;
    const body = await request.json();
    const storageKey = typeof body.storage_key === "string" ? body.storage_key : "";
    if (!storageKey.startsWith(`${id}/draft/`) || storageKey.includes("..") || storageKey.includes("\\")) {
      return json({ error: "Upload a video draft file before saving this version." }, 400);
    }
    const videoUrl = `/api/media?key=${encodeURIComponent(storageKey)}`;

    const result = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canMutateProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      if (user.role === "editor" && !project.assigned_editor_id) {
        project.assigned_editor_id = user.id;
        project.assigned_editor_name = user.full_name;
      }
      project.versions = project.versions || [];
      const versionNumber =
        Math.max(0, ...project.versions.map((version) => version.version_number)) + 1;
      const isFinal = !!body.is_final_deliverable;
      const isClientReady = user.role === "admin" ? !!body.is_client_ready : true;
      const version: ProjectVersion = {
        id: randomId("ver"),
        project_id: id,
        version_number: versionNumber,
        version_title: String(body.version_title || `Draft ${versionNumber}`),
        video_url: videoUrl,
        thumbnail_url: body.thumbnail_url,
        duration_seconds: Number(body.duration_seconds || 0),
        is_approved_by_admin: user.role === "admin",
        is_client_ready: isClientReady,
        is_final_deliverable: isFinal,
        changelog: body.changelog || "",
        created_at: new Date().toISOString(),
        file_name: body.file_name,
        file_size: body.file_size,
        storage_key: storageKey,
      };
      project.versions.push(version);
      project.updates = project.updates || [];
      project.updates.push({
        id: randomId("upd"),
        project_id: id,
        author_id: user.id,
        author_name: user.full_name,
        author_role: user.role as "admin" | "editor",
        title: isFinal ? "Final deliverable uploaded" : `Draft ${versionNumber} uploaded`,
        message: body.changelog
          ? `Changes: ${body.changelog}`
          : `A new version “${version.version_title}” is ready.`,
        update_type: isFinal
          ? "final_uploaded"
          : versionNumber === 1
          ? "first_draft_uploaded"
          : "revised_draft_uploaded",
        created_at: new Date().toISOString(),
      });
      if (isFinal) project.status = "delivered";
      else if (isClientReady) project.status = "ready_for_review";
      else project.status = "internal_review";
      project.updated_at = new Date().toISOString();
      return { project: sanitizeProject(user, project), version };
    });

    return json(result, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
