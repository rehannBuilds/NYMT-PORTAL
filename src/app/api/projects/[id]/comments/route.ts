import { canComment, canReviewVersion, formatVideoTimestamp, httpError, isValidTimestampSeconds } from "@/lib/server/access";
import { randomId } from "@/lib/server/crypto";
import { mutateDb } from "@/lib/server/db";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { FeedbackComment } from "@/lib/types";

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const { id } = await context.params;
    const body = await request.json();
    const commentText = String(body.comment || "").trim();
    const versionId = String(body.version_id || "");
    const requestId = typeof body.client_request_id === "string" ? body.client_request_id.slice(0, 80) : undefined;
    const timestampSeconds = body.timestamp_seconds;
    if (!commentText || commentText.length > 5000 || !versionId) {
      return json({ error: "A comment and draft version are required." }, 400);
    }
    if (!isValidTimestampSeconds(timestampSeconds)) {
      return json({ error: "Choose a valid timestamp in the video." }, 400);
    }

    const comment = await mutateDb((db) => {
      const project = db.projects.find((p) => p.id === id);
      if (!project || !canComment(user, project)) {
        throw httpError(404, "Project not found.");
      }
      const version = (project.versions || []).find((v) => v.id === versionId);
      if (!version) throw httpError(400, "That draft version was not found.");
      if (!canReviewVersion(user, version)) {
        throw httpError(403, "This draft is not available for review yet.");
      }
      const duplicate = project.comments?.find((item) => requestId && item.client_request_id === requestId);
      if (duplicate) return duplicate;
      const item: FeedbackComment = {
        id: randomId("comm"),
        client_request_id: requestId,
        project_id: id,
        version_id: versionId,
        user_id: user.id,
        author_name: user.full_name,
        author_role: user.role,
        author_avatar: user.avatar_url,
        timestamp_seconds: Math.floor(timestampSeconds),
        timestamp_formatted: formatVideoTimestamp(timestampSeconds),
        comment: commentText,
        is_resolved: false,
        created_at: new Date().toISOString(),
      };
      project.comments = project.comments || [];
      project.comments.push(item);
      if (user.role === "client" && project.status === "ready_for_review") {
        project.status = "revision_requested";
        project.updates = project.updates || [];
        project.updates.push({
          id: randomId("upd"),
          project_id: id,
          author_id: user.id,
          author_name: user.full_name,
          author_role: "admin",
          title: "Revisions requested",
          message: "Timestamped notes were added on the current draft.",
          update_type: "revisions_in_progress",
          created_at: new Date().toISOString(),
        });
      }
      project.updated_at = new Date().toISOString();
      return item;
    });

    return json({ comment }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
