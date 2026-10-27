import { Project, ProjectStatus, UserProfile } from "@/lib/types";
import { canMutateProject, canViewProject, httpError, sanitizeProject } from "./access";
import { randomId } from "./crypto";
import { mutateDb, readDb } from "./db";

export async function listProjects(user: UserProfile) {
  return readDb((db) =>
    db.projects
      .filter((p) => canViewProject(user, p))
      .map((p) => sanitizeProject(user, p))
      .sort((a, b) => +new Date(b.updated_at) - +new Date(a.updated_at))
  );
}

export async function getProject(user: UserProfile, id: string) {
  return readDb((db) => {
    const project = db.projects.find((p) => p.id === id);
    if (!project || !canViewProject(user, project)) return null;
    return sanitizeProject(user, project);
  });
}

export async function createProject(
  user: UserProfile,
  input: Partial<Project> & { title: string }
) {
  if (user.role !== "client" && user.role !== "admin") {
    throw httpError(403, "Only clients can submit projects.");
  }
  if (user.role === "client" && !user.email_verified) {
    throw httpError(403, "Verify your email before submitting a project.");
  }

  const now = new Date().toISOString();
  const id = randomId("proj");
  const project: Project = {
    id,
    client_id: user.role === "client" ? user.id : input.client_id || user.id,
    client_name: user.full_name,
    client_email: user.email,
    client_company: user.company_name,
    title: input.title.trim(),
    description: input.description || "",
    video_type: input.video_type || "other",
    aspect_ratio: input.aspect_ratio || "16:9",
    target_duration: input.target_duration,
    subtitle_style: input.subtitle_style,
    reference_links: input.reference_links || [],
    preferred_font_style: input.preferred_font_style,
    music_preference: input.music_preference,
    extra_preferences: input.extra_preferences,
    additional_notes: input.additional_notes,
    status: "submitted",
    assets: (input.assets || [])
      .filter((asset) => {
        if (!asset.is_external_link || !asset.file_url) return false;
        try {
          const protocol = new URL(asset.file_url).protocol;
          return protocol === "https:" || protocol === "http:";
        } catch {
          return false;
        }
      })
      .map((asset) => ({
        ...asset,
        id: asset.id || randomId("asset"),
        project_id: id,
        uploaded_by: user.id,
        is_external_link: true,
      })),
    versions: [],
    comments: [],
    updates: [
      {
        id: randomId("upd"),
        project_id: id,
        author_id: user.id,
        author_name: "NYMT Studio",
        author_role: "admin",
        title: "Project request submitted",
        message:
          "Your brief and assets were received. The studio will review the request and assign an editor.",
        update_type: "status_change",
        created_at: now,
      },
    ],
    internal_messages: [],
    created_at: now,
    updated_at: now,
  };

  await mutateDb((db) => {
    db.projects.unshift(project);
  });
  return project;
}

export async function updateProject(
  user: UserProfile,
  id: string,
  patch: Partial<Project>
) {
  const allowedStatuses: ProjectStatus[] = [
    "submitted", "awaiting_info", "confirmed", "in_production", "internal_review",
    "ready_for_review", "revision_requested", "finalizing", "delivered", "completed",
  ];
  if (patch.status && !allowedStatuses.includes(patch.status)) {
    throw httpError(400, "Invalid project status.");
  }

  return mutateDb((db) => {
    const project = db.projects.find((p) => p.id === id);
    if (!project) throw httpError(404, "Project not found.");
    if (!canMutateProject(user, project) && !(user.role === "client" && project.client_id === user.id && patch.status)) {
      throw httpError(403, "You cannot update this project.");
    }

    if (user.role === "client") {
      if (patch.status === "completed") throw httpError(403, "Approve a specific released final version to complete this project.");
      // Completion must go through the version-specific approval endpoint.
      const allowedStatus = ["revision_requested"];
      if (patch.status && allowedStatus.includes(patch.status)) {
        project.status = patch.status;
      }
      project.updated_at = new Date().toISOString();
      return sanitizeProject(user, project);
    }

    if (user.role === "editor" && patch.status) {
      const editorStatuses: ProjectStatus[] = [
        "awaiting_info", "in_production", "internal_review", "ready_for_review",
        "revision_requested", "finalizing",
      ];
      if (!editorStatuses.includes(patch.status)) {
        throw httpError(403, "Editors cannot set that project status.");
      }
    }

    if (user.role === "admin") {
      if (patch.price !== undefined) project.price = patch.price;
      if (patch.editor_cost !== undefined) project.editor_cost = patch.editor_cost;
      if (patch.internal_notes !== undefined) project.internal_notes = patch.internal_notes;
      if (patch.assigned_editor_id !== undefined) {
        const editor = db.users.find((u) => u.id === patch.assigned_editor_id && u.role === "editor");
        const prev = project.assigned_editor_id;
        if (patch.assigned_editor_id === "") {
          project.assigned_editor_id = undefined;
          project.assigned_editor_name = undefined;
        } else if (editor) {
          project.assigned_editor_id = editor.id;
          project.assigned_editor_name = editor.full_name;
          if (editor.id !== prev) {
            project.status = project.status === "submitted" ? "confirmed" : project.status;
            project.updates = project.updates || [];
            project.updates.push({
              id: randomId("upd"),
              project_id: project.id,
              author_id: user.id,
              author_name: user.full_name,
              author_role: "admin",
              title: "Editor assigned",
              message: `This project is now with ${editor.full_name}. Production is underway.`,
              update_type: "work_started",
              created_at: new Date().toISOString(),
            });
          }
        }
      }
    }

    if (patch.status) {
      project.status = patch.status as ProjectStatus;
      project.updates = project.updates || [];
      project.updates.push({
        id: randomId("upd"),
        project_id: project.id,
        author_id: user.id,
        author_name: user.full_name,
        author_role: user.role,
        title: `Status: ${String(patch.status).replace(/_/g, " ")}`,
        message: `Project status is now "${String(patch.status).replace(/_/g, " ")}".`,
        update_type: "status_change",
        created_at: new Date().toISOString(),
      });
    }

    project.updated_at = new Date().toISOString();
    return sanitizeProject(user, project);
  });
}
