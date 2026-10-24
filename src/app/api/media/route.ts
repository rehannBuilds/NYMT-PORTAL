import { canViewProject, httpError } from "@/lib/server/access";
import { mutateDb } from "@/lib/server/db";
import { errorResponse } from "@/lib/server/http";
import { guessMime, readUpload } from "@/lib/server/media";
import { requireUser } from "@/lib/server/session";

export async function GET(request: Request) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const url = new URL(request.url);
    const key = url.searchParams.get("key") || "";
    if (!key || key.includes("..")) throw httpError(400, "Invalid file.");

    const projectId = key.split("/")[0];
    await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === projectId);
      if (!project || !canViewProject(user, project)) {
        throw httpError(403, "You do not have access to this file.");
      }
      if (user.role === "client") {
        const version = (project.versions || []).find((v) => v.storage_key === key);
        if (version && !version.is_client_ready) {
          throw httpError(403, "This draft is not available yet.");
        }
      }
    });

    const data = await readUpload(key);
    return new Response(data, {
      headers: {
        "Content-Type": guessMime(key),
        "Cache-Control": "private, max-age=60",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
