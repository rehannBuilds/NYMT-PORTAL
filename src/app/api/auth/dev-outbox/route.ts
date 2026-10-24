import { mutateDb } from "@/lib/server/db";
import { json } from "@/lib/server/http";
import { getSessionUser } from "@/lib/server/session";

export async function GET() {
  if (process.env.NODE_ENV === "production") {
    return json({ error: "Not available" }, 404);
  }

  const user = await getSessionUser();
  const email = user?.email;
  const messages = await mutateDb((db) => {
    const list = email
      ? db.mail_outbox.filter((m) => m.to === email)
      : db.mail_outbox.slice(0, 5);
    return list.slice(0, 5).map((m) => ({
      to: m.to,
      subject: m.subject,
      verification_url: m.verification_url,
      token: m.token || (m.verification_url ? m.verification_url.split("token=")[1] : undefined),
      created_at: m.created_at,
    }));
  });

  return json({ messages, emailConfigured: !!process.env.RESEND_API_KEY });
}
