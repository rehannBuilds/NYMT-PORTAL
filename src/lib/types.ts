export type UserRole = "client" | "admin" | "editor";

export interface UserProfile {
  id: string;
  email: string;
  login_id?: string;
  full_name: string;
  company_name?: string;
  role: UserRole;
  avatar_url?: string;
  created_at: string;
  email_verified: boolean;
  activation_pending?: boolean;
}

export type ProjectStatus =
  | "submitted"
  | "awaiting_info"
  | "confirmed"
  | "in_production"
  | "internal_review"
  | "ready_for_review"
  | "revision_requested"
  | "finalizing"
  | "delivered"
  | "completed";

export const PROJECT_STATUS_CONFIG: Record<
  ProjectStatus,
  {
    label: string;
    description: string;
    color: string;
    bgColor: string;
    borderColor: string;
    stepIndex: number;
  }
> = {
  submitted: {
    label: "Submitted",
    description: "Request received, waiting for agency review",
    color: "text-slate-300",
    bgColor: "bg-slate-800/80",
    borderColor: "border-slate-700",
    stepIndex: 1,
  },
  awaiting_info: {
    label: "Awaiting Info",
    description: "Action required from client (missing assets/details)",
    color: "text-amber-200",
    bgColor: "bg-amber-500/10",
    borderColor: "border-amber-500/25",
    stepIndex: 1,
  },
  confirmed: {
    label: "Confirmed",
    description: "Scope confirmed by agency & assigned to editor",
    color: "text-zinc-200",
    bgColor: "bg-zinc-800/80",
    borderColor: "border-zinc-600",
    stepIndex: 2,
  },
  in_production: {
    label: "In Production",
    description: "Video editor is actively cutting the project",
    color: "text-[#e4c15a]",
    bgColor: "bg-[#e4c15a]/10",
    borderColor: "border-[#e4c15a]/30",
    stepIndex: 3,
  },
  internal_review: {
    label: "Internal Review",
    description: "Agency supervisor QA check before client release",
    color: "text-amber-300",
    bgColor: "bg-amber-400/10",
    borderColor: "border-amber-400/30",
    stepIndex: 3,
  },
  ready_for_review: {
    label: "Ready for Client Review",
    description: "New draft uploaded! Client feedback needed",
    color: "text-[#e4c15a]",
    bgColor: "bg-[#e4c15a]/10",
    borderColor: "border-[#e4c15a]/30",
    stepIndex: 4,
  },
  revision_requested: {
    label: "Revision Requested",
    description: "Editor applying client feedback notes",
    color: "text-rose-400",
    bgColor: "bg-rose-500/10",
    borderColor: "border-rose-500/30",
    stepIndex: 4,
  },
  finalizing: {
    label: "Finalizing",
    description: "Color grading, sound mixing & mastering output",
    color: "text-zinc-200",
    bgColor: "bg-zinc-800/80",
    borderColor: "border-zinc-600",
    stepIndex: 5,
  },
  delivered: {
    label: "Delivered",
    description: "Final render ready for download & sign-off",
    color: "text-emerald-300",
    bgColor: "bg-emerald-400/20",
    borderColor: "border-emerald-400/40",
    stepIndex: 6,
  },
  completed: {
    label: "Completed",
    description: "Approved & finalized by client",
    color: "text-zinc-400",
    bgColor: "bg-zinc-800/40",
    borderColor: "border-zinc-700/40",
    stepIndex: 6,
  },
};

export type VideoType =
  | "youtube_long"
  | "tiktok_reel_short"
  | "commercial_ad"
  | "corporate_brand"
  | "vsl_sales"
  | "documentary"
  | "podcast_cut"
  | "other";

export type AspectRatio = "16:9" | "9:16" | "1:1" | "4:5";

export interface ProjectAsset {
  id: string;
  project_id: string;
  file_name: string;
  file_type: "voiceover" | "footage" | "logo" | "reference" | "script" | "deliverable" | "other";
  file_url: string;
  file_size?: number;
  uploaded_by?: string;
  uploaded_at: string;
  is_external_link?: boolean;
  storage_key?: string;
}

export interface ProjectVersion {
  id: string;
  project_id: string;
  version_number: number;
  version_title: string;
  video_url: string;
  thumbnail_url?: string;
  duration_seconds: number;
  file_name?: string;
  file_size?: number;
  storage_key?: string;
  is_approved_by_admin: boolean;
  is_client_ready: boolean;
  is_final_deliverable: boolean;
  changelog?: string;
  created_at: string;
}

export interface FeedbackComment {
  id: string;
  client_request_id?: string;
  project_id: string;
  version_id: string;
  user_id: string;
  author_name: string;
  author_role: UserRole;
  author_avatar?: string;
  timestamp_seconds: number;
  timestamp_formatted: string;
  comment: string;
  is_resolved: boolean;
  resolved_by?: string;
  resolved_at?: string;
  created_at: string;
}

export type ProjectUpdateType =
  | "work_started"
  | "editing_progress"
  | "first_draft_uploaded"
  | "revisions_in_progress"
  | "revised_draft_uploaded"
  | "ready_for_review"
  | "final_uploaded"
  | "status_change";

export interface ProjectUpdate {
  id: string;
  project_id: string;
  author_id: string;
  author_name: string;
  author_role: "admin" | "editor";
  title: string;
  message: string;
  update_type: ProjectUpdateType;
  created_at: string;
}

export interface InternalAdminMessage {
  id: string;
  client_request_id?: string;
  project_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: "admin" | "editor";
  message: string;
  created_at: string;
}

export interface Project {
  id: string;
  client_id: string;
  client_name: string;
  client_email: string;
  client_company?: string;
  title: string;
  description: string;
  video_type: VideoType;
  aspect_ratio: AspectRatio;
  target_duration?: string;
  subtitle_style?: string;
  // Step 3 Optional Fields
  reference_links?: string[];
  preferred_font_style?: string;
  music_preference?: string;
  extra_preferences?: string;
  additional_notes?: string;
  // Project Status
  status: ProjectStatus;
  price?: number;
  // Sensitive internal fields (Admin & Editor only - NEVER leaked to client)
  editor_cost?: number;
  assigned_editor_id?: string;
  assigned_editor_name?: string;
  internal_notes?: string;
  // Associated collections
  assets: ProjectAsset[];
  versions: ProjectVersion[];
  comments: FeedbackComment[];
  updates: ProjectUpdate[];
  internal_messages: InternalAdminMessage[];
  created_at: string;
  updated_at: string;
}
