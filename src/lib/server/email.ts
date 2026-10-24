import { randomId, randomToken, sha256 } from "./crypto";
import { mutateDb } from "./db";
import { StoredUser } from "./types";

const TOKEN_TTL_MS = 1000 * 60 * 60 * 24;

export function appUrl() {
  return process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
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
    db.verification_tokens.push(record);
    db.mail_outbox.unshift({
      id: randomId("mail"),
      to: user.email,
      subject: "Verify your NYMT Videos account",
      text: `Confirm your email to activate your NYMT Videos portal.\n\n${url}\n\nThis link expires in 24 hours.`,
      verification_url: url,
      token,
      created_at: new Date().toISOString(),
    });
    db.mail_outbox = db.mail_outbox.slice(0, 50);
  });

  await deliverEmail(user.email, "Verify your NYMT Videos account", url);
  return token;
}

async function deliverEmail(to: string, subject: string, verificationUrl: string) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM_EMAIL || "NYMT Videos <noreply@nymtvideos.com>";
  if (!key) return;

  try {
    await fetch("https://api.resend.com/emails", {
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
  } catch (error) {
    console.error("Email delivery failed", error);
  }
}

export async function consumeVerificationToken(token: string): Promise<string | null> {
  const hash = sha256(token);
  return mutateDb((db) => {
    const record = db.verification_tokens.find((t) => t.token_hash === hash);
    if (!record) return null;
    if (new Date(record.expires_at).getTime() < Date.now()) return null;
    record.used_at = record.used_at || new Date().toISOString();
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
