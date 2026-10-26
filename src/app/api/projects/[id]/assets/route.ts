import { httpError } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { canViewProject } from "@/lib/server/access";
import { ProjectAsset } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const { id } = await context.params;
    const body = await request.json();
    const submittedFileUrl = String(body.file_url || "").trim();
    const storageKey = typeof body.storage_key === "string" ? body.storage_key : undefined;
    let safeExternalUrl = false;
    if (body.is_external_link === true) {
      try {
        const parsed = new URL(submittedFileUrl);
        safeExternalUrl = parsed.protocol === "https:" || parsed.protocol === "http:";
      } catch {
        safeExternalUrl = false;
      }
    }
    if ((!safeExternalUrl && (!storageKey || !storageKey.startsWith(`${id}/asset/`) || storageKey.includes("..") || storageKey.includes("\\"))) || (safeExternalUrl && !submittedFileUrl)) {
      return json({ error: "Choose an uploaded file or provide a valid reference link." }, 400);
    }
    const fileUrl = safeExternalUrl ? submittedFileUrl : `/api/media?key=${encodeURIComponent(storageKey!)}`;

    const asset = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canViewProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      const item: ProjectAsset = {
        id: randomId("asset"),
        project_id: id,
        file_name: String(body.file_name || "Untitled"),
        file_type: body.file_type || "other",
        file_url: fileUrl,
        file_size: body.file_size,
        uploaded_by: user.id,
        uploaded_at: new Date().toISOString(),
        is_external_link: safeExternalUrl,
        storage_key: storageKey,
      };
      project.assets = project.assets || [];
      project.assets.push(item);
      project.updated_at = new Date().toISOString();
      return item;
    });

    return json({ asset }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
