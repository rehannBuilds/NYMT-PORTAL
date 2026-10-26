
import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { canMutateProject, canViewProject, httpError } from "@/lib/server/access";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import {
  MAX_ASSET_BYTES,
  MAX_VIDEO_BYTES,
} from "@/lib/server/media";
import { requireUser } from "@/lib/server/session";

const videoExtensions = new Set(["mp4", "mov", "webm", "m4v"]);
const assetExtensions = new Set([
  ...videoExtensions, "png", "jpg", "jpeg", "webp", "gif", "svg", "pdf",
  "wav", "mp3", "m4a", "aac", "txt", "rtf", "doc", "docx", "ppt", "pptx",
  "xls", "xlsx", "zip", "ai", "psd", "eps", "aep", "prproj", "srt", "csv",
]);

export async function POST(request: Request) {
  try {
    const user = await requireUser();

    if (!user.email_verified) {
      throw httpError(403, "Verify your email to continue.");
    }

    const body = (await request.json()) as HandleUploadBody;

    const result = await handleUpload({
      body,
      request,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        let payload: { projectId?: string; kind?: string };

        try {
          payload = JSON.parse(clientPayload || "{}");
        } catch {
          throw new Error("Invalid upload details.");
        }

        const projectId = payload.projectId || "";
        const kind = payload.kind || "asset";

        if (!projectId || !["draft", "asset"].includes(kind)) {
          throw new Error("Invalid project or upload type.");
        }

        const expectedPrefix = `${projectId}/${kind}/`;

        if (!pathname.startsWith(expectedPrefix) || pathname.includes("..") || pathname.includes("\\")) {
          throw new Error("Invalid file path.");
        }

        await mutateDb((db) => {
          const project = db.projects.find((p) => p.id === projectId);

          if (!project || !canViewProject(user, project)) {
            throw httpError(404, "Project not found.");
          }

          if (kind === "draft" && !canMutateProject(user, project)) {
            throw httpError(403, "You cannot upload drafts for this project.");
          }
        });

        const extension = pathname.split(".").pop()?.toLowerCase() || "";
        const allowedExtensions = kind === "draft" ? videoExtensions : assetExtensions;

        if (!allowedExtensions.has(extension)) {
          throw new Error("This file format is not supported.");
        }

        return {
          allowedContentTypes:
            kind === "draft"
              ? ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"]
              : ["image/*", "video/*", "audio/*", "application/pdf", "application/zip", "application/msword", "application/vnd.openxmlformats-officedocument.*", "text/*", "application/postscript", "application/octet-stream"],
          maximumSizeInBytes:
            kind === "draft" ? MAX_VIDEO_BYTES : MAX_ASSET_BYTES,
          addRandomSuffix: true,
          tokenPayload: JSON.stringify({ projectId, kind }),
        };
      },
    });

    return json(result);
  } catch (error) {
    return errorResponse(error);
  }
}
