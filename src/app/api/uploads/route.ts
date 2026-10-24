import { canMutateProject, canViewProject, httpError } from "@/lib/server/access";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import {
  isVideoFile,
  MAX_ASSET_BYTES,
  MAX_VIDEO_BYTES,
  mediaUrl,
  saveUpload,
} from "@/lib/server/media";
import { requireUser } from "@/lib/server/session";

export const maxDuration = 120;

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");

    const form = await request.formData();
    const file = form.get("file");
    const projectId = String(form.get("projectId") || "");
    const kind = String(form.get("kind") || "asset");
    if (!(file instanceof File) || !projectId) {
      return json({ error: "A file and project are required." }, 400);
    }

    await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === projectId);
      if (!project || !canViewProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      if (kind === "draft") {
        if (!canMutateProject(user, project)) {
          throw httpError(403, "You cannot upload drafts for this project.");
        }
        if (!isVideoFile(file)) {
          throw httpError(400, "Please upload an MP4 or MOV video file.");
        }
        if (file.size > MAX_VIDEO_BYTES) {
          throw httpError(400, "Video files must be 500 MB or smaller.");
        }
      } else if (file.size > MAX_ASSET_BYTES) {
        throw httpError(400, "This file exceeds the 200 MB upload limit.");
      }
    });

    const saved = await saveUpload(file, projectId, kind);
    return json({
      storage_key: saved.key,
      file_url: mediaUrl(saved.key),
      file_name: file.name,
      file_size: saved.size,
      mime: saved.mime,
    });
  } catch (error) {
    return errorResponse(error);
  }
}
