import { hashPassword, randomId, randomToken, sha256 } from "./crypto";
import { mutateDb } from "./db";
import { StoredUser } from "./types";

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;
const PASSWORD_RESET_TTL_MS = 1000 * 60 * 30;

export function appUrl() {
  const deploymentUrl = process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000";
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL;
  const selectedUrl = process.env.VERCEL_ENV === "preview"
    ? deploymentUrl
    : configuredUrl || deploymentUrl;
  return selectedUrl.replace(/\/$/, "");
}

export async function issueVerification(user: StoredUser) {
  const token = randomToken();
  const now = new Date();
  const record = {
    id: randomId("verif"),
    user_id: user.id,
    token_hash: sha256(token),
    expires_at: new Date(now.getTime() + TOKEN_TTL_MS).toISOString(),
    created_at: now.toISOString(),
  };
  const url = `${appUrl()}/verify?token=${encodeURIComponent(token)}`;

  await mutateDb((db) => {
    db.verification_tokens = db.verification_tokens.filter(
      (previous) => new Date(previous.expires_at).getTime() > now.getTime()
    );
    db.verification_tokens.push(record);
    db.mail_outbox.unshift({
      id: randomId("mail"),
      to: user.email,
      subject: "Verify your NYMT Videos account",
      text: "Verification email queued.",
      created_at: new Date().toISOString(),
    });
    db.mail_outbox = db.mail_outbox.slice(0, 50);
  });

  const delivery = await deliverEmail(
    user.email,
    "Verify your NYMT Videos account",
    `Confirm your email to activate your NYMT Videos portal.\n\n${url}\n\nThis link expires in 24 hours.`
  );
  await mutateDb((db) => {
    for (const previous of db.verification_tokens) {
      if (previous.user_id === user.id && previous.id !== record.id && !previous.used_at && delivery.accepted) {
        previous.used_at = new Date().toISOString();
      }
      if (previous.id === record.id && !delivery.accepted && !previous.used_at) {
        previous.used_at = new Date().toISOString();
      }
    }
  }).catch(() => console.error("Verification token cleanup failed"));
  return delivery;
}

/** Create an admin-issued, single-use activation link; activation sets the user's own password. */
export async function issueAccountActivation(user: StoredUser) {
  const token = randomToken();
  const now = new Date();
  const record = {
    id: randomId("activate"),
    user_id: user.id,
    token_hash: sha256(token),
    expires_at: new Date(now.getTime() + TOKEN_TTL_MS).toISOString(),
    created_at: now.toISOString(),
    purpose: "account_activation" as const,
  };
  const url = `${appUrl()}/activate-account?token=${encodeURIComponent(token)}`;

  await mutateDb((db) => {
    db.verification_tokens = db.verification_tokens.filter(
      (previous) => new Date(previous.expires_at).getTime() > now.getTime()
    );
    db.verification_tokens.push(record);
  });

  const delivery = await deliverEmail(
    user.email,
    "Activate your NYMT Videos account",
    `Your NYMT Videos account was prepared by the studio. Confirm your email and choose a password using this one-time link:\n\n${url}\n\nThis link expires in 24 hours.`
  );
  await mutateDb((db) => {
    for (const previous of db.verification_tokens) {
      if (previous.user_id === user.id && previous.id !== record.id && previous.purpose === "account_activation" && !previous.used_at && delivery.accepted) {
        previous.used_at = new Date().toISOString();
      }
      if (previous.id === record.id && !delivery.accepted && !previous.used_at) previous.used_at = new Date().toISOString();
    }
  }).catch(() => console.error("Activation token cleanup failed"));
  return delivery;
}

export async function consumeAccountActivation(token: string, password: string): Promise<string | null> {
  const tokenHash = sha256(token);
  const now = new Date();
  return mutateDb(async (db) => {
    const record = db.verification_tokens.find((item) => item.token_hash === tokenHash);
    if (!record || record.purpose !== "account_activation" || record.used_at || new Date(record.expires_at).getTime() <= now.getTime()) return null;
    const user = db.users.find((item) => item.id === record.user_id);
    if (!user || user.email_verified || user.password_hash) return null;
    user.password_hash = await hashPassword(password);
    user.email_verified = true;
    record.used_at = now.toISOString();
    for (const other of db.verification_tokens) {
      if (other.user_id === user.id && !other.used_at) other.used_at = now.toISOString();
    }
    return user.id;
  });
}

export async function issuePasswordReset(user: StoredUser) {
  const token = randomToken();
  const now = new Date();
  const record = {
    id: randomId("reset"),
    user_id: user.id,
    token_hash: sha256(token),
    expires_at: new Date(now.getTime() + PASSWORD_RESET_TTL_MS).toISOString(),
    created_at: now.toISOString(),
  };
  const url = `${appUrl()}/reset-password?token=${encodeURIComponent(token)}`;

  await mutateDb((db) => {
    db.password_reset_tokens = db.password_reset_tokens.filter(
      (previous) => new Date(previous.expires_at).getTime() > now.getTime()
    );
    db.password_reset_tokens.push(record);
  });

  const delivery = await deliverEmail(
    user.email,
    "Reset your NYMT Videos password",
    `Use this link to reset your NYMT Videos password.\n\n${url}\n\nThis link expires in 30 minutes. If you did not request a reset, ignore this message.`
  );
  await mutateDb((db) => {
    for (const previous of db.password_reset_tokens) {
      if (previous.user_id === user.id && previous.id !== record.id && !previous.used_at && delivery.accepted) {
        previous.used_at = new Date().toISOString();
      }
      if (previous.id === record.id && !delivery.accepted && !previous.used_at) {
        previous.used_at = new Date().toISOString();
      }
    }
  }).catch(() => console.error("Password reset token cleanup failed"));
  return delivery;
}

export async function consumePasswordResetToken(token: string, password: string): Promise<boolean> {
  const tokenHash = sha256(token);
  const now = new Date();
  return mutateDb(async (db) => {
    const record = db.password_reset_tokens.find((item) => item.token_hash === tokenHash);
    if (!record || record.used_at || new Date(record.expires_at).getTime() <= now.getTime()) {
      return false;
    }

    const user = db.users.find((item) => item.id === record.user_id);
    if (!user) return false;

    user.password_hash = await hashPassword(password);
    user.session_version = (user.session_version ?? 0) + 1;
    record.used_at = now.toISOString();
    for (const other of db.password_reset_tokens) {
      if (other.user_id === user.id && !other.used_at) other.used_at = now.toISOString();
    }
    return true;
  });
}

type EmailDeliveryResult =
  | { accepted: true }
  | { accepted: false; message: string };

function resendFailureMessage(status: number) {
  if (status === 400) return "Resend rejected the request (HTTP 400). Check the Preview API key, sender address, and recipient format.";
  if (status === 401) return "Resend rejected the Preview API key (HTTP 401). Check the Preview RESEND_API_KEY.";
  if (status === 403) return "Resend rejected this sender or recipient (HTTP 403). With onboarding@resend.dev, the recipient must be the email address on the Resend account.";
  if (status === 422) return "Resend rejected the sender or email address (HTTP 422). Check RESEND_FROM_EMAIL and the recipient.";
  if (status === 429) return "Resend rate-limited the request (HTTP 429). Wait before trying again.";
  return `Resend did not accept the email request (HTTP ${status}). Check the Resend Logs for details.`;
}

async function deliverEmail(to: string, subject: string, text: string): Promise<EmailDeliveryResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL;
  if (!key || !from) {
    const message = "Email verification is not configured for this deployment. Set RESEND_API_KEY and RESEND_FROM_EMAIL.";
    console.error("Verification email configuration is incomplete", {
      hasApiKey: Boolean(key),
      hasFromAddress: Boolean(from),
      environment: process.env.VERCEL_ENV || "local",
    });
    return { accepted: false, message };
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to,
        subject,
        text,
      }),
    });
    const result = await response.json().catch(() => null) as { id?: unknown; name?: unknown } | null;
    if (!response.ok) {
      const message = resendFailureMessage(response.status);
      console.error("Resend rejected verification email", {
        status: response.status,
        code: typeof result?.name === "string" ? result.name : undefined,
      });
      return { accepted: false, message };
    }
    if (typeof result?.id !== "string" || !result.id) {
      console.error("Resend response did not include an email ID", { status: response.status });
      return { accepted: false, message: "Resend returned an unexpected response. Check the Resend Logs before retrying." };
    }
    return { accepted: true };
  } catch (error) {
    console.error("Verification email request failed", error instanceof Error ? error.message : "Unknown network error");
    return { accepted: false, message: "Could not reach Resend. Check the Preview deployment logs and try again later." };
  }
}

export async function consumeVerificationToken(token: string): Promise<string | null> {
  const hash = sha256(token);
  return mutateDb((db) => {
    const record = db.verification_tokens.find((t) => t.token_hash === hash);
    if (!record || record.purpose === "account_activation") return null;
    if (new Date(record.expires_at).getTime() < Date.now()) return null;
    if (record.used_at) return null;
    record.used_at = new Date().toISOString();
    const user = db.users.find((u) => u.id === record.user_id);
    if (!user) return null;
    user.email_verified = true;
    return user.id;
  });
}

const RATE_WINDOW_MS = 15 * 60 * 1000;
const RATE_MAX = 5;

export async function checkRateLimit(key: string): Promise<boolean> {
  const now = Date.now();
  return mutateDb((db) => {
    db.rate_limits = db.rate_limits.filter((bucket) =>
      bucket.timestamps.some((timestamp) => now - timestamp < RATE_WINDOW_MS)
    );
    let bucket = db.rate_limits.find((b) => b.key === key);
    if (!bucket) {
      bucket = { key, timestamps: [] };
      db.rate_limits.push(bucket);
    }
    bucket.timestamps = bucket.timestamps.filter((t) => now - t < RATE_WINDOW_MS);
    if (bucket.timestamps.length >= RATE_MAX) return false;
    bucket.timestamps.push(now);
    return true;
  });
}
