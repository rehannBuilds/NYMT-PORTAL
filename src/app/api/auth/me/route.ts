import { json } from "@/lib/server/http";
import { getSessionUser } from "@/lib/server/session";

export async function GET() {
  const user = await getSessionUser();
  return json({ user });
}
