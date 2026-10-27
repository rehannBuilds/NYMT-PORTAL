import { randomId, randomToken, sha256 } from "./crypto";
import { mutateDb } from "./db";
import { StoredUser } from "./types";

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;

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
  const record = {
    id: randomId("verif"),
    user_id: user.id,
    token_hash: sha256(token),
    expires_at: new Date(Date.now() + TOKEN_TTL_MS).toISOString(),
    created_at: new Date().toISOString(),
  };
  const url = `${appUrl()}/verify?token=${encodeURIComponent(token)}`;

  await mutateDb((db) => {
    for (const previous of db.verification_tokens) {
      if (previous.user_id === user.id && !previous.used_at) {
        previous.used_at = new Date().toISOString();
      }
    }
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

  const delivery = await deliverEmail(user.email, "Verify your NYMT Videos account", url);
  return delivery;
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

async function deliverEmail(to: string, subject: string, verificationUrl: string): Promise<EmailDeliveryResult> {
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
        text: `Confirm your email to activate your NYMT Videos portal.\n\n${verificationUrl}\n\nThis link expires in 24 hours.`,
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
    if (!record) return null;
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
