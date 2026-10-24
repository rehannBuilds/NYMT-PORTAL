import { errorResponse, json } from "@/lib/server/http";
import { getProject, updateProject } from "@/lib/server/projects";
import { requireUser } from "@/lib/server/session";
import { httpError } from "@/lib/server/access";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const { id } = await context.params;
    const project = await getProject(user, id);
    if (!project) return json({ error: "Project not found." }, 404);
    return json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const { id } = await context.params;
    const body = await request.json();
    const project = await updateProject(user, id, body);
    return json({ project });
  } catch (error) {
    return errorResponse(error);
  }
}
