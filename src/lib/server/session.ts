import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "crypto";
import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { ensureBootstrapAdmin, mutateDb, toPublicUser } from "./db";
import { PublicUser } from "./types";

const COOKIE = "nymt_session";
const MAX_AGE = 60 * 60 * 24 * 14;

async function getSecret(): Promise<string> {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  const dir = path.join(process.cwd(), "data");
  const secretPath = path.join(dir, ".session-secret");
  await mkdir(dir, { recursive: true });
  try {
    return (await readFile(secretPath, "utf8")).trim();
  } catch {
    const generated = createHmac("sha256", "nymt").update(Date.now().toString()).digest("hex") + Date.now().toString(16);
    await writeFile(secretPath, generated, "utf8");
    return generated;
  }
}

function sign(payload: string, secret: string) {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function createSession(userId: string) {
  const secret = await getSecret();
  const exp = Date.now() + MAX_AGE * 1000;
  const payload = Buffer.from(JSON.stringify({ userId, exp })).toString("base64url");
  const token = `${payload}.${sign(payload, secret)}`;
  const jar = await cookies();
  jar.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE,
  });
}

export async function clearSession() {
  const jar = await cookies();
  jar.delete(COOKIE);
}

export async function getSessionUser(): Promise<PublicUser | null> {
  await ensureBootstrapAdmin();
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const secret = await getSecret();
  const expected = sign(payload, secret);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;

  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      userId: string;
      exp: number;
    };
    if (!data.exp || data.exp < Date.now()) return null;
    const user = await mutateDb((db) => db.users.find((u) => u.id === data.userId) || null);
    if (!user) return null;
    return toPublicUser(user);
  } catch {
    return null;
  }
}

export async function requireUser() {
  const user = await getSessionUser();
  if (!user) {
    const err = new Error("Unauthorized");
    (err as Error & { status: number }).status = 401;
    throw err;
  }
  return user;
}
