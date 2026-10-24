"use client";

import { DEMO_USERS, INITIAL_PROJECTS } from "./demo-data";
import {
  FeedbackComment,
  InternalAdminMessage,
  Project,
  ProjectAsset,
  ProjectStatus,
  ProjectUpdate,
  ProjectUpdateType,
  ProjectVersion,
  UserProfile,
  UserRole,
} from "./types";

const STORAGE_KEY_PROJECTS = "nymt_videos_projects_v2";
const STORAGE_KEY_USER = "nymt_videos_current_user_v2";

export function isSupabaseConfigured(): boolean {
  return (
    !!process.env.NEXT_PUBLIC_SUPABASE_URL &&
    !!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "" &&
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY !== ""
  );
}

// User session management
export function getCurrentUser(): UserProfile {
  if (typeof window === "undefined") return DEMO_USERS.client;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_USER);
    if (saved) return JSON.parse(saved);
  } catch (e) {
    console.warn("Error reading current user:", e);
  }
  return DEMO_USERS.client;
}

export function setCurrentUser(user: UserProfile) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(user));
  window.dispatchEvent(new Event("nymt_user_changed"));
}

export function switchRole(role: UserRole): UserProfile {
  const user = DEMO_USERS[role] || DEMO_USERS.client;
  setCurrentUser(user);
  return user;
}

function getStoredProjects(): Project[] {
  if (typeof window === "undefined") return INITIAL_PROJECTS;
  try {
    const saved = localStorage.getItem(STORAGE_KEY_PROJECTS);
    if (saved) {
      return JSON.parse(saved);
    }
  } catch (e) {
    console.error("Error reading stored projects:", e);
  }
  localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(INITIAL_PROJECTS));
  return INITIAL_PROJECTS;
}

function saveProjectsRaw(projects: Project[]) {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(projects));
  window.dispatchEvent(new Event("nymt_projects_changed"));
}

// Strict Server/Store-level Role-Based Access Control
export function getAllProjects(currentUser?: UserProfile): Project[] {
  const user = currentUser || getCurrentUser();
  const rawProjects = getStoredProjects();

  // 1. CLIENT: Can see ONLY their own projects.
  // Must NOT see internal costs, internal notes, editor details, or internal admin messages.
  if (user.role === "client") {
    return rawProjects
      .filter((p) => p.client_id === user.id)
      .map((p) => ({
        ...p,
        editor_cost: undefined,
        internal_notes: undefined,
        assigned_editor_id: undefined,
        assigned_editor_name: undefined,
        versions: (p.versions || []).filter((v) => v.is_client_ready),
        internal_messages: [], // Strictly hidden from client
      }));
  }

  // 2. EDITOR: Can see ONLY projects assigned to them.
  // Must NOT see other editors' projects or unassigned projects.
  if (user.role === "editor") {
    return rawProjects
      .filter(
        (p) =>
          p.assigned_editor_id === user.id ||
          p.assigned_editor_name === user.full_name
      )
      .map((p) => ({
        ...p,
        editor_cost: undefined, // Editor doesn't see profit margins
      }));
  }

  // 3. ADMIN: Full platform access to all projects, internal notes, and messages.
  return rawProjects;
}

export function getProjectById(
  id: string,
  currentUser?: UserProfile
): Project | null {
  const user = currentUser || getCurrentUser();
  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === id);

  if (!project) return null;

  // Strict authorization check for Client
  if (user.role === "client") {
    if (project.client_id !== user.id) {
      return null; // Forbidden: Client cannot access another client's project
    }
    return {
      ...project,
      editor_cost: undefined,
      internal_notes: undefined,
      assigned_editor_id: undefined,
      assigned_editor_name: undefined,
      versions: (project.versions || []).filter((v) => v.is_client_ready),
      internal_messages: [], // Forbidden
    };
  }

  // Strict authorization check for Editor
  if (user.role === "editor") {
    if (
      project.assigned_editor_id !== user.id &&
      project.assigned_editor_name !== user.full_name
    ) {
      return null; // Forbidden: Editor cannot access unassigned projects
    }
    return {
      ...project,
      editor_cost: undefined,
    };
  }

  // Admin has full access
  return project;
}

// Client Project Creation
export function createProject(
  data: Omit<
    Project,
    | "id"
    | "created_at"
    | "updated_at"
    | "status"
    | "assets"
    | "versions"
    | "comments"
    | "updates"
    | "internal_messages"
  > & {
    assets?: ProjectAsset[];
  }
): Project {
  const user = getCurrentUser();
  const rawProjects = getStoredProjects();

  const newId = `proj_${Date.now().toString(36)}_${Math.random()
    .toString(36)
    .substr(2, 5)}`;
  const now = new Date().toISOString();

  const newProject: Project = {
    ...data,
    id: newId,
    client_id: user.id,
    client_name: user.full_name,
    client_email: user.email,
    client_company: user.company_name || "",
    status: "submitted",
    assets: data.assets || [],
    versions: [],
    comments: [],
    updates: [
      {
        id: `upd_${Date.now()}`,
        project_id: newId,
        author_id: user.id,
        author_name: user.full_name,
        author_role: "admin",
        title: "Project Request Submitted",
        message: "Your project request and assets were successfully submitted. Our team will review the brief and assign a lead editor.",
        update_type: "status_change",
        created_at: now,
      },
    ],
    internal_messages: [],
    created_at: now,
    updated_at: now,
  };

  rawProjects.unshift(newProject);
  saveProjectsRaw(rawProjects);
  return newProject;
}

// Project Status Updates
export function updateProjectStatus(
  projectId: string,
  newStatus: ProjectStatus,
  author?: UserProfile
): boolean {
  const user = author || getCurrentUser();
  const rawProjects = getStoredProjects();
  const index = rawProjects.findIndex((p) => p.id === projectId);
  if (index === -1) return false;

  const now = new Date().toISOString();
  rawProjects[index].status = newStatus;
  rawProjects[index].updated_at = now;

  // Add structured update
  rawProjects[index].updates = rawProjects[index].updates || [];
  rawProjects[index].updates.push({
    id: `upd_${Date.now()}`,
    project_id: projectId,
    author_id: user.id,
    author_name: user.full_name,
    author_role: user.role === "client" ? "admin" : (user.role as "admin" | "editor"),
    title: `Project Status: ${newStatus.replace(/_/g, " ").toUpperCase()}`,
    message: `Project status has been updated to "${newStatus.replace(/_/g, " ")}"`,
    update_type: "status_change",
    created_at: now,
  });

  saveProjectsRaw(rawProjects);
  return true;
}

// Add structured client-visible progress update (Admin or Editor)
export function addProjectUpdate(
  projectId: string,
  update: {
    title: string;
    message: string;
    update_type: ProjectUpdateType;
  }
): ProjectUpdate | null {
  const user = getCurrentUser();
  if (user.role !== "admin" && user.role !== "editor") return null;

  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return null;

  const newUpdate: ProjectUpdate = {
    id: `upd_${Date.now()}`,
    project_id: projectId,
    author_id: user.id,
    author_name: user.full_name,
    author_role: user.role,
    title: update.title,
    message: update.message,
    update_type: update.update_type,
    created_at: new Date().toISOString(),
  };

  project.updates = project.updates || [];
  project.updates.push(newUpdate);
  project.updated_at = new Date().toISOString();

  saveProjectsRaw(rawProjects);
  return newUpdate;
}

// Private Editor-Admin Communication Channel
export function sendInternalAdminMessage(
  projectId: string,
  messageText: string
): InternalAdminMessage | null {
  const user = getCurrentUser();
  if (user.role !== "admin" && user.role !== "editor") return null;

  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return null;

  const newMsg: InternalAdminMessage = {
    id: `im_${Date.now()}`,
    project_id: projectId,
    sender_id: user.id,
    sender_name: user.full_name,
    sender_role: user.role,
    message: messageText,
    created_at: new Date().toISOString(),
  };

  project.internal_messages = project.internal_messages || [];
  project.internal_messages.push(newMsg);
  project.updated_at = new Date().toISOString();

  saveProjectsRaw(rawProjects);
  return newMsg;
}

// Feedback Comments (Draft Timestamp Feedback)
export function addFeedbackComment(
  projectId: string,
  versionId: string,
  commentText: string,
  timestampSeconds: number,
  formattedTimestamp: string
): FeedbackComment | null {
  const user = getCurrentUser();
  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return null;

  const newComment: FeedbackComment = {
    id: `comm_${Date.now()}_${Math.random().toString(36).substr(2, 4)}`,
    project_id: projectId,
    version_id: versionId,
    user_id: user.id,
    author_name: user.full_name,
    author_role: user.role,
    author_avatar: user.avatar_url,
    timestamp_seconds: timestampSeconds,
    timestamp_formatted: formattedTimestamp,
    comment: commentText,
    is_resolved: false,
    created_at: new Date().toISOString(),
  };

  project.comments = project.comments || [];
  project.comments.push(newComment);
  project.updated_at = new Date().toISOString();

  // If client left feedback and draft was in review, update status to revision_requested
  if (user.role === "client" && project.status === "ready_for_review") {
    project.status = "revision_requested";
    project.updates = project.updates || [];
    project.updates.push({
      id: `upd_${Date.now()}`,
      project_id: projectId,
      author_id: user.id,
      author_name: user.full_name,
      author_role: "admin",
      title: "Revisions Requested",
      message: `Client submitted timestamped feedback notes on draft cut. Editor has been notified.`,
      update_type: "revisions_in_progress",
      created_at: new Date().toISOString(),
    });
  }

  saveProjectsRaw(rawProjects);
  return newComment;
}

export function toggleCommentResolved(
  projectId: string,
  commentId: string
): boolean {
  const user = getCurrentUser();
  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return false;

  const comment = (project.comments || []).find((c) => c.id === commentId);
  if (!comment) return false;

  comment.is_resolved = !comment.is_resolved;
  if (comment.is_resolved) {
    comment.resolved_by = user.full_name;
    comment.resolved_at = new Date().toISOString();
  } else {
    comment.resolved_by = undefined;
    comment.resolved_at = undefined;
  }

  project.updated_at = new Date().toISOString();
  saveProjectsRaw(rawProjects);
  return true;
}

// Upload new draft without overwriting previous versions!
export function addProjectVersion(
  projectId: string,
  versionData: {
    version_title: string;
    video_url: string;
    thumbnail_url?: string;
    duration_seconds: number;
    changelog?: string;
    is_client_ready?: boolean;
    is_final_deliverable?: boolean;
  }
): ProjectVersion | null {
  const user = getCurrentUser();
  if (user.role !== "admin" && user.role !== "editor") return null;

  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return null;

  project.versions = project.versions || [];
  const nextVerNumber = project.versions.length + 1;
  const isFinal = !!versionData.is_final_deliverable;
  // If uploaded by admin or editor, mark as client ready or supervisor QA
  const isClientReady = user.role === "admin" ? !!versionData.is_client_ready : true;

  const newVersion: ProjectVersion = {
    id: `ver_${Date.now()}`,
    project_id: projectId,
    version_number: nextVerNumber,
    version_title: versionData.version_title || `Draft ${nextVerNumber}`,
    video_url: versionData.video_url,
    thumbnail_url: versionData.thumbnail_url,
    duration_seconds: versionData.duration_seconds,
    is_approved_by_admin: user.role === "admin",
    is_client_ready: isClientReady,
    is_final_deliverable: isFinal,
    changelog: versionData.changelog || "",
    created_at: new Date().toISOString(),
  };

  project.versions.push(newVersion);

  // Post structured update
  project.updates = project.updates || [];
  project.updates.push({
    id: `upd_${Date.now()}`,
    project_id: projectId,
    author_id: user.id,
    author_name: user.full_name,
    author_role: user.role,
    title: isFinal
      ? "Final Deliverable Uploaded"
      : `Draft ${nextVerNumber} Uploaded`,
    message: versionData.changelog
      ? `Changes: ${versionData.changelog}`
      : `A new version "${newVersion.version_title}" is uploaded.`,
    update_type: isFinal
      ? "final_uploaded"
      : nextVerNumber === 1
      ? "first_draft_uploaded"
      : "revised_draft_uploaded",
    created_at: new Date().toISOString(),
  });

  if (isFinal) {
    project.status = "delivered";
  } else if (isClientReady) {
    project.status = "ready_for_review";
  } else {
    project.status = "internal_review";
  }

  project.updated_at = new Date().toISOString();
  saveProjectsRaw(rawProjects);
  return newVersion;
}

export function releaseVersionToClient(
  projectId: string,
  versionId: string
): boolean {
  const user = getCurrentUser();
  if (user.role !== "admin") return false;

  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return false;

  const version = (project.versions || []).find((v) => v.id === versionId);
  if (!version) return false;

  version.is_approved_by_admin = true;
  version.is_client_ready = true;

  if (version.is_final_deliverable) {
    project.status = "delivered";
  } else {
    project.status = "ready_for_review";
  }

  project.updates = project.updates || [];
  project.updates.push({
    id: `upd_${Date.now()}`,
    project_id: projectId,
    author_id: user.id,
    author_name: user.full_name,
    author_role: "admin",
    title: `Draft Released for Review: ${version.version_title}`,
    message: `Supervisor approved cut. Ready for client review and timestamped notes.`,
    update_type: "ready_for_review",
    created_at: new Date().toISOString(),
  });

  project.updated_at = new Date().toISOString();
  saveProjectsRaw(rawProjects);
  return true;
}

export function updateProjectFinancials(
  projectId: string,
  updates: {
    price?: number;
    editor_cost?: number;
    internal_notes?: string;
    assigned_editor_id?: string;
    assigned_editor_name?: string;
  }
): boolean {
  const user = getCurrentUser();
  if (user.role !== "admin") return false;

  const rawProjects = getStoredProjects();
  const index = rawProjects.findIndex((p) => p.id === projectId);
  if (index === -1) return false;

  const prevEditor = rawProjects[index].assigned_editor_name;
  rawProjects[index] = {
    ...rawProjects[index],
    ...updates,
    updated_at: new Date().toISOString(),
  };

  // If editor changed, record update
  if (
    updates.assigned_editor_name &&
    updates.assigned_editor_name !== prevEditor
  ) {
    rawProjects[index].updates = rawProjects[index].updates || [];
    rawProjects[index].updates.push({
      id: `upd_${Date.now()}`,
      project_id: projectId,
      author_id: user.id,
      author_name: user.full_name,
      author_role: "admin",
      title: "Lead Editor Assigned",
      message: `Project assigned to ${updates.assigned_editor_name}. Work is underway.`,
      update_type: "work_started",
      created_at: new Date().toISOString(),
    });
  }

  saveProjectsRaw(rawProjects);
  return true;
}

export function addProjectAsset(
  projectId: string,
  asset: Omit<ProjectAsset, "id" | "project_id" | "uploaded_at">
): ProjectAsset | null {
  const user = getCurrentUser();
  const rawProjects = getStoredProjects();
  const project = rawProjects.find((p) => p.id === projectId);
  if (!project) return null;

  const newAsset: ProjectAsset = {
    ...asset,
    id: `asset_${Date.now()}`,
    project_id: projectId,
    uploaded_by: user.id,
    uploaded_at: new Date().toISOString(),
  };

  project.assets = project.assets || [];
  project.assets.push(newAsset);
  project.updated_at = new Date().toISOString();
  saveProjectsRaw(rawProjects);
  return newAsset;
}

export function resetDemoData() {
  if (typeof window === "undefined") return;
  localStorage.setItem(STORAGE_KEY_PROJECTS, JSON.stringify(INITIAL_PROJECTS));
  localStorage.setItem(STORAGE_KEY_USER, JSON.stringify(DEMO_USERS.client));
  window.dispatchEvent(new Event("nymt_projects_changed"));
  window.dispatchEvent(new Event("nymt_user_changed"));
}
