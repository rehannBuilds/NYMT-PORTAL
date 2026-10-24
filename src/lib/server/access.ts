import { Project, UserProfile } from "@/lib/types";

export function canViewProject(user: UserProfile, project: Project) {
  if (user.role === "admin") return true;
  if (user.role === "client") return project.client_id === user.id;
  if (user.role === "editor") return !project.assigned_editor_id || project.assigned_editor_id === user.id;
  return false;
}

export function sanitizeProject(user: UserProfile, project: Project): Project {
  if (user.role !== "client") {
    return {
      ...project,
      versions: [...(project.versions || [])],
      comments: [...(project.comments || [])],
      updates: [...(project.updates || [])],
      internal_messages: [...(project.internal_messages || [])],
      assets: [...(project.assets || [])],
    };
  }

  return {
    ...project,
    editor_cost: undefined,
    internal_notes: undefined,
    assigned_editor_id: undefined,
    assigned_editor_name: undefined,
    versions: (project.versions || []).filter((v) => v.is_client_ready),
    internal_messages: [],
    comments: [...(project.comments || [])],
    updates: [...(project.updates || [])],
    assets: [...(project.assets || [])],
  };
}

export function canMutateProject(user: UserProfile, project: Project) {
  if (user.role === "admin") return true;
  if (user.role === "editor") return !project.assigned_editor_id || project.assigned_editor_id === user.id;
  return false;
}

export function canComment(user: UserProfile, project: Project) {
  return canViewProject(user, project);
}

export function httpError(status: number, message: string) {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}
