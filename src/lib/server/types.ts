import {
  FeedbackComment,
  InternalAdminMessage,
  Project,
  ProjectAsset,
  ProjectUpdate,
  ProjectVersion,
  UserProfile,
  UserRole,
} from "@/lib/types";

export interface StoredUser extends UserProfile {
  password_hash?: string;
  session_version?: number;
}

export interface VerificationRecord {
  id: string;
  user_id: string;
  token_hash: string;
  expires_at: string;
  used_at?: string;
  created_at: string;
  purpose?: "email_verification" | "account_activation";
}

export type PasswordResetRecord = VerificationRecord;

export interface MailMessage {
  id: string;
  to: string;
  subject: string;
  text: string;
  verification_url?: string;
  token?: string;
  created_at: string;
}

export interface RateLimitBucket {
  key: string;
  timestamps: number[];
}

export interface AppDatabase {
  users: StoredUser[];
  projects: Project[];
  verification_tokens: VerificationRecord[];
  password_reset_tokens: PasswordResetRecord[];
  mail_outbox: MailMessage[];
  rate_limits: RateLimitBucket[];
}

export type PublicUser = UserProfile;

export type SanitizedProject = Project;

export type { UserRole, ProjectAsset, ProjectVersion, FeedbackComment, ProjectUpdate, InternalAdminMessage };
