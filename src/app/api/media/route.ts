
import { get } from "@vercel/blob";
import { canViewProject, httpError } from "@/lib/server/access";
import { readDb } from "@/lib/server/db";
import { errorResponse } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";

export async function GET(request: Request) {
  try {
    const user = await requireUser();

    if (!user.email_verified) {
      throw httpError(403, "Verify your email to continue.");
    }

    const url = new URL(request.url);
    const key = url.searchParams.get("key") || "";

    if (!key || key.includes("..") || key.startsWith("/")) {
      throw httpError(400, "Invalid file.");
    }

    const parts = key.split("/");

    if (parts.length < 3 || parts.some((part) => !part)) {
      throw httpError(400, "Invalid file.");
    }

    const projectId = parts[0];

    await readDb((db) => {
      const project = db.projects.find((p) => p.id === projectId);

      if (!project || !canViewProject(user, project)) {
        throw httpError(403, "You do not have access to this file.");
      }

      const asset = (project.assets || []).find((item) => item.storage_key === key);
      const version = (project.versions || []).find((item) => item.storage_key === key);
      if (!asset && !version) {
        throw httpError(404, "File not found.");
      }

      if (user.role === "client" && version && !version.is_client_ready) {
        throw httpError(403, "This draft is not available yet.");
      }
    });

    const result = await get(key, {
      access: "private",
      ifNoneMatch: request.headers.get("if-none-match") ?? undefined,
      headers: request.headers.get("range")
        ? { Range: request.headers.get("range") as string }
        : undefined,
    });

    if (!result) {
      throw httpError(404, "File not found.");
    }

    if (result.statusCode === 304) {
      return new Response(null, {
        status: 304,
        headers: {
          ETag: result.blob.etag,
          "Cache-Control": "private, no-cache",
        },
      });
    }

    const contentRange = result.headers.get("content-range");
    return new Response(result.stream, {
      status: contentRange ? 206 : 200,
      headers: {
        "Content-Type":
          result.blob.contentType || "application/octet-stream",
        "Content-Disposition": result.blob.contentDisposition,
        "X-Content-Type-Options": "nosniff",
        ETag: result.blob.etag,
        "Content-Length": result.headers.get("content-length") || String(result.blob.size),
        ...(contentRange ? { "Content-Range": contentRange, "Accept-Ranges": "bytes" } : {}),
        "Cache-Control": "private, no-cache",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
