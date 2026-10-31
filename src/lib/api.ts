
import { upload as blobUpload } from "@vercel/blob/client";
import { InternalAdminMessage, Project, ProjectAsset, UserProfile, UserRole } from "./types";

let activeUploadController: AbortController | null = null;

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    credentials: "include",
    headers: {
      ...(init?.body instanceof FormData
        ? {}
        : { "Content-Type": "application/json" }),
      ...(init?.headers || {}),
    },
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(data.error || "Request failed");
  }

  return data as T;
}

export const api = {
  me: () => request<{ user: UserProfile | null }>("/api/auth/me"),

  login: (loginId: string, password: string) =>
    request<{ user: UserProfile }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ login_id: loginId, password }),
    }),

  register: (payload: {
    fullName: string;
    email: string;
    password: string;
    company?: string;
  }) =>
    request<{ ok: boolean; message: string }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  logout: () => request("/api/auth/logout", { method: "POST" }),

  verify: (token: string) =>
    request("/api/auth/verify", {
      method: "POST",
      body: JSON.stringify({ token }),
    }),

  activateAccount: (token: string, password: string) =>
    request<{ ok: boolean }>("/api/auth/activate", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),

  resend: (email?: string) =>
    request<{ message: string }>("/api/auth/resend", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  requestPasswordReset: (email: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/forgot-password", {
      method: "POST",
      body: JSON.stringify({ email }),
    }),

  resetPassword: (token: string, password: string) =>
    request<{ ok: boolean; message: string }>("/api/auth/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, password }),
    }),

  projects: () => request<{ projects: Project[] }>("/api/projects"),

  project: (id: string) =>
    request<{ project: Project }>(`/api/projects/${id}`),

  createProject: (payload: Partial<Project> & { title: string }) =>
    request<{ project: Project }>("/api/projects", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  patchProject: (id: string, payload: Partial<Project>) =>
    request<{ project: Project }>(`/api/projects/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  addAsset: (id: string, payload: Partial<ProjectAsset>) =>
    request<{ asset: ProjectAsset }>(`/api/projects/${id}/assets`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  addVersion: (id: string, payload: Record<string, unknown>) =>
    request<{ project: Project }>(`/api/projects/${id}/versions`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  addComment: (
    id: string,
    payload: {
      version_id: string;
      comment: string;
      timestamp_seconds: number;
      timestamp_formatted: string;
      client_request_id?: string;
    }
  ) =>
    request<{ comment: import("./types").FeedbackComment }>(`/api/projects/${id}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  toggleComment: (projectId: string, commentId: string) =>
    request<{ comment: import("./types").FeedbackComment }>(`/api/projects/${projectId}/comments/${commentId}`, {
      method: "PATCH",
    }),

  addUpdate: (
    id: string,
    payload: {
      title: string;
      message: string;
      update_type: string;
    }
  ) =>
    request(`/api/projects/${id}/updates`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  addMessage: (id: string, message: string, clientRequestId?: string) =>
    request<{ message: InternalAdminMessage }>(`/api/projects/${id}/messages`, {
      method: "POST",
      body: JSON.stringify({ message, client_request_id: clientRequestId }),
    }),

  messages: (id: string, cursor?: { after?: string; before?: string }) => {
    const params = new URLSearchParams();
    if (cursor?.after) params.set("after", cursor.after);
    if (cursor?.before) params.set("before", cursor.before);
    const query = params.toString();
    return request<{ messages: InternalAdminMessage[]; has_more: boolean }>(`/api/projects/${id}/messages${query ? `?${query}` : ""}`);
  },

  releaseVersion: (projectId: string, versionId: string) =>
    request(`/api/projects/${projectId}/versions/${versionId}/release`, {
      method: "POST",
    }),

  approveVersion: (projectId: string, versionId: string) =>
    request(`/api/projects/${projectId}/versions/${versionId}/approve`, { method: "POST" }),

  users: () => request<{ users: UserProfile[] }>("/api/users"),

  createUser: (payload: {
    fullName: string;
    email: string;
    role: UserRole;
    company?: string;
  }) =>
    request<{ user: UserProfile; email_status: string; message: string }>("/api/users", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  resendUserActivation: (id: string) =>
    request<{ email_status: string; message: string }>(`/api/users/${id}/invite`, { method: "POST" }),

  patchUser: (id: string, payload: Partial<UserProfile>) =>
    request(`/api/users/${id}`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  patchProfile: (payload: {
    full_name?: string;
    company_name?: string;
  }) =>
    request<{ user: UserProfile }>("/api/profile", {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  upload: async (
    projectId: string,
    file: File,
    kind: "draft" | "asset",
    onProgress?: (pct: number) => void
  ) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const pathname = `${projectId}/${kind}/${Date.now()}-${safeName}`;
    const controller = new AbortController();

    activeUploadController = controller;

    try {
      const blob = await blobUpload(pathname, file, {
        access: "private",
        handleUploadUrl: "/api/uploads",
        clientPayload: JSON.stringify({ projectId, kind }),
        multipart: true,
        abortSignal: controller.signal,
        onUploadProgress: ({ percentage }) => {
          onProgress?.(Math.round(percentage));
        },
      });

      return {
        storage_key: blob.pathname,
        file_url: `/api/media?key=${encodeURIComponent(blob.pathname)}`,
        file_name: file.name,
        file_size: file.size,
        mime: file.type || "application/octet-stream",
      };
    } finally {
      if (activeUploadController === controller) {
        activeUploadController = null;
      }
    }
  },
};

export function abortUpload() {
  activeUploadController?.abort();
}
