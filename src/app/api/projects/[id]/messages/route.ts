import { canMutateProject, httpError } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb, readDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { InternalAdminMessage } from "@/lib/types";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  let stateReadMs = 0;
  try {
    const user = await requireUser();
    if (!user.email_verified || user.role === "client") throw httpError(403, "Not permitted.");
    const { id } = await context.params;
    const params = new URL(request.url).searchParams;
    const after = params.get("after");
    const before = params.get("before");
    const since = after && Number.isFinite(Date.parse(after)) ? Date.parse(after) : null;
    const olderThan = before && Number.isFinite(Date.parse(before)) ? Date.parse(before) : null;
    const readStarted = performance.now();
    const result = await readDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canMutateProject(user, project)) throw httpError(404, "Project not found.");
      const ordered = [...(project.internal_messages || [])].sort((a, b) => a.created_at.localeCompare(b.created_at));
      if (olderThan !== null) {
        const older = ordered.filter((message) => Date.parse(message.created_at) < olderThan);
        return { messages: older.slice(-50), has_more: older.length > 50 };
      }
      if (since !== null) {
        const newer = ordered.filter((message) => Date.parse(message.created_at) > since);
        return { messages: newer.slice(-100), has_more: newer.length > 100 };
      }
      return { messages: ordered.slice(-50), has_more: ordered.length > 50 };
    });
    stateReadMs = performance.now() - readStarted;
    return json(result, 200, { "Server-Timing": `state-read;dur=${stateReadMs.toFixed(1)}` });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    if (user.role === "client") throw httpError(403, "Not permitted.");
    const { id } = await context.params;
    const body = await request.json();
    const message = String(body.message || "").trim();
    const requestId = typeof body.client_request_id === "string" ? body.client_request_id.slice(0, 80) : undefined;
    if (!message) return json({ error: "Message is required." }, 400);

    const item = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canMutateProject(user, project)) {
        throw httpError(404, "Project not found.");
      }
      const duplicate = project.internal_messages?.find((item) => requestId && item.client_request_id === requestId);
      if (duplicate) return duplicate;
      const msg: InternalAdminMessage = {
        id: randomId("im"),
        client_request_id: requestId,
        project_id: id,
        sender_id: user.id,
        sender_name: user.full_name,
        sender_role: user.role as "admin" | "editor",
        message,
        created_at: new Date().toISOString(),
      };
      project.internal_messages = project.internal_messages || [];
      project.internal_messages.push(msg);
      project.updated_at = new Date().toISOString();
      return msg;
    });

    return json({ message: item }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
