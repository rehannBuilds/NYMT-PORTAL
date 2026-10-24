import { mkdir, readFile, writeFile } from "fs/promises";
import path from "path";
import { randomId } from "./crypto";

const UPLOAD_DIR = path.join(process.cwd(), "data", "uploads");
export const MAX_VIDEO_BYTES = 500 * 1024 * 1024;
export const MAX_ASSET_BYTES = 200 * 1024 * 1024;

const VIDEO_TYPES = new Set([
  "video/mp4",
  "video/quicktime",
  "video/webm",
  "video/x-m4v",
]);

const VIDEO_EXTS = new Set([".mp4", ".mov", ".webm", ".m4v"]);

export function isVideoFile(file: File) {
  const ext = path.extname(file.name).toLowerCase();
  return VIDEO_TYPES.has(file.type) || VIDEO_EXTS.has(ext);
}

export function extensionFor(file: File) {
  const ext = path.extname(file.name).toLowerCase();
  if (ext) return ext;
  if (file.type === "video/mp4") return ".mp4";
  if (file.type === "video/quicktime") return ".mov";
  if (file.type === "video/webm") return ".webm";
  return "";
}

export async function saveUpload(file: File, projectId: string, kind: string) {
  const ext = extensionFor(file) || ".bin";
  const key = `${projectId}/${kind}/${randomId("file")}${ext}`;
  const dest = path.join(UPLOAD_DIR, key);
  await mkdir(path.dirname(dest), { recursive: true });
  const buffer = Buffer.from(await file.arrayBuffer());
  await writeFile(dest, buffer);
  return { key, size: buffer.length, mime: file.type || "application/octet-stream" };
}

export async function readUpload(key: string) {
  const dest = path.join(UPLOAD_DIR, key);
  const data = await readFile(dest);
  return data;
}

export function mediaUrl(key: string) {
  return `/api/media?key=${encodeURIComponent(key)}`;
}

export function guessMime(key: string) {
  const ext = path.extname(key).toLowerCase();
  if (ext === ".mp4") return "video/mp4";
  if (ext === ".mov") return "video/quicktime";
  if (ext === ".webm") return "video/webm";
  if (ext === ".wav") return "audio/wav";
  if (ext === ".mp3") return "audio/mpeg";
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".pdf") return "application/pdf";
  return "application/octet-stream";
}
