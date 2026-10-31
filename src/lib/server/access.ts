import { Project, UserProfile } from "@/lib/types";

export function canViewProject(user: UserProfile, project: Project) {
  if (user.role === "admin") return true;
  if (user.role === "client") return project.client_id === user.id;
  if (user.role === "editor") return project.assigned_editor_id === user.id;
  return false;
}

export function sanitizeProject(user: UserProfile, project: Project): Project {
  if (user.role !== "client") {
    return {
      ...project,
      versions: [...(project.versions || [])],
      comments: [...(project.comments || [])],
      updates: [...(project.updates || [])],
      internal_messages: [...(project.internal_messages || [])].sort((a, b) => a.created_at.localeCompare(b.created_at)).slice(-50),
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
  if (user.role === "editor") return project.assigned_editor_id === user.id;
  return false;
}

export function canComment(user: UserProfile, project: Project) {
  return canViewProject(user, project);
}

export function getVersionReleaseFlags(
  role: UserProfile["role"],
  requested: { isClientReady?: unknown; isFinalDeliverable?: unknown }
) {
  const isAdmin = role === "admin";
  const isFinalDeliverable = isAdmin && requested.isFinalDeliverable === true;
  return {
    isClientReady: isAdmin && (requested.isClientReady === true || isFinalDeliverable),
    isFinalDeliverable,
  };
}

export function formatVideoTimestamp(seconds: number) {
  const safeSeconds = Math.floor(seconds);
  return `${Math.floor(safeSeconds / 60)}:${String(safeSeconds % 60).padStart(2, "0")}`;
}

export function isValidTimestampSeconds(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0;
}

export function isValidProjectStorageKey(projectId: string, kind: "draft" | "asset", key: string) {
  const prefix = `${projectId}/${kind}/`;
  return key.startsWith(prefix) && key.length > prefix.length && !key.includes("..") && !key.includes("\\");
}

export function nextVersionNumber(versions: Array<{ version_number: number }> = []) {
  return Math.max(0, ...versions.map((version) => version.version_number)) + 1;
}

export function canReviewVersion(user: UserProfile, version: { is_client_ready?: boolean } | undefined) {
  if (!version) return false;
  return user.role !== "client" || version.is_client_ready === true;
}

export function isSessionVersionCurrent(tokenVersion: number | undefined, storedVersion: number | undefined) {
  return (tokenVersion ?? 0) === (storedVersion ?? 0);
}

export function httpError(status: number, message: string) {
  const err = new Error(message) as Error & { status: number };
  err.status = status;
  return err;
}
