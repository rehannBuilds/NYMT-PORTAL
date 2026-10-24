import { createProject, listProjects } from "@/lib/server/projects";
import { errorResponse, json } from "@/lib/server/http";
import { requireUser } from "@/lib/server/session";
import { httpError } from "@/lib/server/access";
import { ensureBootstrapAdmin } from "@/lib/server/db";

export async function GET() {
  try {
    await ensureBootstrapAdmin();
    const user = await requireUser();
    if (!user.email_verified) throw httpError(403, "Verify your email to continue.");
    const projects = await listProjects(user);
    return json({ projects });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const user = await requireUser();
    const body = await request.json();
    if (!body.title || !String(body.title).trim()) {
      return json({ error: "A project title is required." }, 400);
    }
    const project = await createProject(user, body);
    return json({ project }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
