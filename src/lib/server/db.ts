import { mkdir, readFile, rename, writeFile } from "fs/promises";
import path from "path";
import { AppDatabase, StoredUser } from "./types";
import { hashPassword, randomId } from "./crypto";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "app-data.json");
const TMP_PATH = path.join(DATA_DIR, "app-data.json.tmp");

let writeQueue: Promise<void> = Promise.resolve();

function emptyDb(): AppDatabase {
  return {
    users: [],
    projects: [],
    verification_tokens: [],
    mail_outbox: [],
    rate_limits: [],
  };
}

async function ensureDir() {
  await mkdir(DATA_DIR, { recursive: true });
}

async function readDb(): Promise<AppDatabase> {
  await ensureDir();
  try {
    const raw = await readFile(DB_PATH, "utf8");
    const parsed = JSON.parse(raw) as AppDatabase;
    return {
      users: parsed.users || [],
      projects: parsed.projects || [],
      verification_tokens: parsed.verification_tokens || [],
      mail_outbox: parsed.mail_outbox || [],
      rate_limits: parsed.rate_limits || [],
    };
  } catch {
    const db = emptyDb();
    await persist(db);
    return db;
  }
}

async function persist(db: AppDatabase) {
  await ensureDir();
  await writeFile(TMP_PATH, JSON.stringify(db, null, 2), "utf8");
  await rename(TMP_PATH, DB_PATH);
}

export function mutateDb<T>(fn: (db: AppDatabase) => T | Promise<T>): Promise<T> {
  const run = writeQueue.then(async () => {
    const db = await readDb();
    const result = await fn(db);
    await persist(db);
    return result;
  });
  writeQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

export function readDatabase(): Promise<AppDatabase> {
  return mutateDb((db) => db);
}

export function toPublicUser(user: StoredUser) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.full_name,
    company_name: user.company_name,
    role: user.role,
    avatar_url: user.avatar_url,
    created_at: user.created_at,
    email_verified: user.email_verified,
  };
}

export async function ensureBootstrapAdmin(): Promise<void> {
  await mutateDb(async (db) => {
    // 1. Bootstrap Admin
    const adminEmail = (
      process.env.ADMIN_BOOTSTRAP_EMAIL || "admin@nymtvideos.com"
    ).toLowerCase();
    const adminPassword =
      process.env.ADMIN_BOOTSTRAP_PASSWORD || "Admin_NYMT_2026!";
    const existingAdmin = db.users.find((u) => u.email === adminEmail);
    if (!existingAdmin) {
      db.users.push({
        id: randomId("usr_admin"),
        email: adminEmail,
        full_name: "Marcus Cole",
        company_name: "NYMT Agency HQ",
        role: "admin",
        created_at: new Date().toISOString(),
        email_verified: true,
        password_hash: await hashPassword(adminPassword),
      });
    } else {
      existingAdmin.role = "admin";
      existingAdmin.email_verified = true;
    }

    // 2. Bootstrap Lead Editor
    const editorEmail = (
      process.env.EDITOR_BOOTSTRAP_EMAIL || "editor@nymtvideos.com"
    ).toLowerCase();
    const editorPassword =
      process.env.EDITOR_BOOTSTRAP_PASSWORD || "Editor_NYMT_2026!";
    const existingEditor = db.users.find((u) => u.email === editorEmail);
    if (!existingEditor) {
      db.users.push({
        id: randomId("usr_editor"),
        email: editorEmail,
        full_name: "Sarah Lin",
        company_name: "NYMT Post-Production",
        role: "editor",
        created_at: new Date().toISOString(),
        email_verified: true,
        password_hash: await hashPassword(editorPassword),
      });
    } else {
      existingEditor.role = "editor";
      existingEditor.email_verified = true;
    }

    // 3. Ensure sample projects exist so the studio is populated
    if (db.projects.length === 0) {
      const client = db.users.find((u) => u.role === "client") || {
        id: "usr_c2a35306a539759d02281360",
        full_name: "Rehan Siddiqui",
        email: "studyrehan1@gmail.com",
        company_name: "YTREP",
      };
      const editor = db.users.find((u) => u.role === "editor") || {
        id: "usr_editor_001",
        full_name: "Sarah Lin",
      };

      db.projects.push(
        {
          id: "proj_acme_q3_01",
          client_id: client.id,
          client_name: client.full_name,
          client_email: client.email,
          client_company: client.company_name || "YTREP",
          title: "SaaS Product Launch Explainer — 60s Dynamic Cut",
          description: "High-energy product reveal video showcasing AI workflow automation features. Needs snappy motion graphics, kinetic typography, and clear audio balance.",
          video_type: "commercial_ad",
          aspect_ratio: "16:9",
          target_duration: "60 seconds",
          subtitle_style: "Dynamic bold kinetic captions with highlighted keywords",
          reference_links: [
            "https://youtube.com/watch?v=sample-apple-style-reveal",
            "https://vimeo.com/sample-linear-app-promo",
          ],
          preferred_font_style: "Modern Sans-Serif (Geist / Inter Bold), clean uppercase headers",
          music_preference: "Upbeat modern electronic with heavy drop at product reveal",
          extra_preferences: "Please blur client emails shown in the UI screen recording at timestamp 00:15.",
          additional_notes: "Primary launch date is next week. ProRes 4K master needed.",
          status: "ready_for_review",
          price: 1850,
          editor_cost: 650,
          assigned_editor_id: editor.id,
          assigned_editor_name: editor.full_name,
          internal_notes: "Client is high-value. Ensure audio ducking under VO is -18dB. Target final approval by Thursday.",
          assets: [
            {
              id: "asset_001",
              project_id: "proj_acme_q3_01",
              file_name: "Voiceover_Final_Master_WAV_v2.wav",
              file_type: "voiceover",
              file_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/sample_audio.mp3",
              file_size: 14200000,
              uploaded_at: "2026-10-22T14:20:00Z",
            },
            {
              id: "asset_002",
              project_id: "proj_acme_q3_01",
              file_name: "Raw_Footage_GoogleDrive_Folder",
              file_type: "footage",
              file_url: "https://drive.google.com/drive/folders/sample-acme-footage",
              is_external_link: true,
              uploaded_at: "2026-10-22T14:25:00Z",
            },
            {
              id: "asset_003",
              project_id: "proj_acme_q3_01",
              file_name: "Acme_Brand_Kit_SVG_Logos.zip",
              file_type: "logo",
              file_url: "https://assets.nymtvideos.com/samples/acme_brand_kit.zip",
              file_size: 28500000,
              uploaded_at: "2026-10-22T14:26:00Z",
            },
          ],
          versions: [
            {
              id: "ver_001",
              project_id: "proj_acme_q3_01",
              version_number: 1,
              version_title: "Draft 1 — Assembly Cut",
              video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4",
              thumbnail_url: "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?w=600&auto=format&fit=crop&q=80",
              duration_seconds: 58,
              is_approved_by_admin: true,
              is_client_ready: true,
              is_final_deliverable: false,
              changelog: "Initial rough cut with voiceover sync and preliminary motion graphics.",
              created_at: "2026-10-23T11:00:00Z",
            },
            {
              id: "ver_002",
              project_id: "proj_acme_q3_01",
              version_number: 2,
              version_title: "Draft 2 — Polished VFX & Color Grade",
              video_url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/TearsOfSteel.mp4",
              thumbnail_url: "https://images.unsplash.com/photo-1579546929518-9e396f3cc809?w=600&auto=format&fit=crop&q=80",
              duration_seconds: 60,
              is_approved_by_admin: true,
              is_client_ready: true,
              is_final_deliverable: false,
              changelog: "Added kinetic typography, sound effects, updated hero transition, and color grade.",
              created_at: "2026-10-24T09:30:00Z",
            },
          ],
          comments: [
            {
              id: "comm_001",
              project_id: "proj_acme_q3_01",
              version_id: "ver_002",
              user_id: client.id,
              author_name: client.full_name,
              author_role: "client",
              author_avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
              timestamp_seconds: 12,
              timestamp_formatted: "00:12",
              comment: "Can we emphasize our company logo transition here with punchier sound whoosh?",
              is_resolved: false,
              created_at: "2026-10-24T10:15:00Z",
            },
            {
              id: "comm_002",
              project_id: "proj_acme_q3_01",
              version_id: "ver_002",
              user_id: client.id,
              author_name: client.full_name,
              author_role: "client",
              author_avatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80",
              timestamp_seconds: 27,
              timestamp_formatted: "00:27",
              comment: "The subtitle text says Seamless but the voiceover says Effortless — please adjust caption wording.",
              is_resolved: true,
              resolved_by: "Sarah Lin",
              resolved_at: "2026-10-24T12:00:00Z",
              created_at: "2026-10-24T10:18:00Z",
            },
          ],
          updates: [
            {
              id: "upd_001",
              project_id: "proj_acme_q3_01",
              author_id: "usr_admin_001",
              author_name: "Marcus Cole",
              author_role: "admin",
              title: "Project Scope Confirmed & Editor Assigned",
              message: "Your project has been confirmed and assigned to Lead Editor Sarah Lin. Editing has commenced.",
              update_type: "work_started",
              created_at: "2026-10-22T15:00:00Z",
            },
            {
              id: "upd_003",
              project_id: "proj_acme_q3_01",
              author_id: editor.id,
              author_name: editor.full_name,
              author_role: "editor",
              title: "Draft 2 Ready for Client Review",
              message: "Applied kinetic typography, sound effects, updated hero transition, and final color grade. Ready for your review and timestamped notes!",
              update_type: "ready_for_review",
              created_at: "2026-10-24T09:35:00Z",
            },
          ],
          internal_messages: [
            {
              id: "im_001",
              project_id: "proj_acme_q3_01",
              sender_id: editor.id,
              sender_name: editor.full_name,
              sender_role: "editor",
              message: "Marcus, note at 00:12 regarding logo whoosh. I can apply a heavier bass impact to match the beat drop.",
              created_at: "2026-10-24T10:30:00Z",
            },
          ],
          created_at: "2026-10-22T14:15:00Z",
          updated_at: "2026-10-24T10:18:00Z",
        },
        {
          id: "proj_acme_reels_02",
          client_id: client.id,
          client_name: client.full_name,
          client_email: client.email,
          client_company: client.company_name || "YTREP",
          title: "10x Viral TikTok & Reels Growth Pack (Batch #1)",
          description: "Repurposing keynote speech into 10 high-retention short vertical videos (9:16) with hook zooms, dynamic B-roll, and bold subtitles.",
          video_type: "tiktok_reel_short",
          aspect_ratio: "9:16",
          target_duration: "30-45 seconds each",
          subtitle_style: "Dynamic bold captions with keyword highlights",
          reference_links: ["https://tiktok.com/@sample-viral-format"],
          preferred_font_style: "Montserrat / Bold Condensed with yellow key phrase highlights",
          music_preference: "Subtle lo-fi hip-hop background bed",
          extra_preferences: "Focus on revenue growth quotes between min 14 and 22 of keynote.",
          status: "in_production",
          price: 1400,
          editor_cost: 500,
          assigned_editor_id: editor.id,
          assigned_editor_name: editor.full_name,
          internal_notes: "First 3 reels cut and sent to internal review. Pacing is fast.",
          assets: [
            {
              id: "asset_010",
              project_id: "proj_acme_reels_02",
              file_name: "Keynote_4K_Recording.mp4",
              file_type: "footage",
              file_url: "https://dropbox.com/sample-keynote-link",
              is_external_link: true,
              uploaded_at: "2026-10-23T16:00:00Z",
            },
          ],
          versions: [],
          comments: [],
          updates: [
            {
              id: "upd_010",
              project_id: "proj_acme_reels_02",
              author_id: editor.id,
              author_name: editor.full_name,
              author_role: "editor",
              title: "Raw Footage Ingested & Rough Cuts Underway",
              message: "Keynote footage ingested. Editor is currently selecting high-retention hooks for the 10 reels.",
              update_type: "editing_progress",
              created_at: "2026-10-24T08:00:00Z",
            },
          ],
          internal_messages: [],
          created_at: "2026-10-23T15:45:00Z",
          updated_at: "2026-10-24T08:00:00Z",
        }
      );
    }
  });
}
