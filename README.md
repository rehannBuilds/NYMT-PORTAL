# NYMT Videos — Client Portal, Editor Workspace & Review Suite

> A browser-based client portal and post-production management system for video editing agency **NYMT Videos**. Clients submit requests, stream draft cuts in the browser, leave frame-accurate timestamped feedback, and download 4K deliverables.

---

## 🌟 Architecture & Core Systems

### 1. Zero-Install Browser-Based Client Experience
- Clients open the URL in Chrome, Safari, Firefox, or Edge.
- **No desktop app, no iOS/Android app, and no software installation needed.**
- Full-stack Next.js App Router, TypeScript, Tailwind CSS, and Supabase PostgreSQL with private cloud storage.
- Strict dark, premium, minimal UI: dark charcoal foundations (`#090a0f`, `#12151f`), subtle `#1e2330` borders, clean typography, and muted teal accents. Zero purple/violet.

### 2. Streamlined Project Submission (`/projects/new`)
- **Step 1: Project Basics** — Title, video type (Commercial, Social/Reel/Short, YouTube, Brand Story, Documentary, Podcast), and detailed editing instructions.
- **Step 2: Asset Uploads** — Voiceovers, raw footage, brand kit logos, and cloud folder links (Google Drive, Dropbox, Frame.io).
- **Step 3: Creative Preferences (Streamlined & Clean)**:
  - *Reference Video Links* (optional, supports multiple URLs)
  - *Preferred Font Style* (optional typography specifications)
  - *Music Preference* (optional mood, genre, or track reference)
  - *Extra Preferences* (optional free-text instructions)
  - *Turnaround Time Preference removed completely* to keep the form clean and frictionless.

### 3. Client Portal (`/dashboard`, `/projects/[id]`)
- **Pipeline Overview**: Active projects, status indicators, ready reviews, and final deliverables.
- **Integrated Video Review Player**:
  - HTML5 video streaming with frame scrubbing, playback speeds (`0.5x`, `1x`, `1.5x`, `2x`), and shortcut controls.
  - **Timestamped Feedback Pins**: Clients leave comments at exact timestamps (e.g. `00:24 — cut this clip earlier`).
  - Clicking any timestamp in the comment list immediately seeks the video to that exact second.
  - Draft version switcher with preserved version history.
  - One-click version approval.
- **Project Updates Feed**: Dedicated updates section for status announcements, progress notifications, and draft releases.
- **Direct Client-Editor Chat Removed**: All client feedback happens strictly through timestamp-based draft comments, while progress is communicated through the updates feed.
- **4K Deliverables**: Stream and download high-resolution masters, ProRes/MP4 exports, and thumbnail assets.

### 4. Dedicated Editor Portal (`/editor`, `/editor/projects/[id]`)
- **Assigned Projects Isolation**: Editors see **only** the projects assigned to them.
- **Client Brief & Assets**: Complete access to client instructions, reference links, preferred font styles, music preferences, and raw files.
- **Integrated Review & Actionable Checklist**: View client timestamp comments with one-click "Mark as Resolved" toggles.
- **Draft Version Uploads**: Upload new draft iterations with changelog notes without overwriting previous versions.
- **Structured Progress Updates**: Post milestone notifications directly to the client's updates feed.
- **Private Editor-Admin Channel**: Direct internal communication between the editor and agency admin, strictly isolated and hidden from clients.

### 5. Agency Admin Control Center (`/admin`, `/admin/clients/[id]`, `/admin/projects/[id]`)
- **Client Directory**: Track client accounts, total projects, active pipeline, awaiting review/revision counts, and lifetime value.
- **Client Detail View**: Switch between client projects, inspect full draft histories, review comments, and check client feeds.
- **Supervisor QA Release Gate**: Drafts uploaded by editors remain in "Internal Review" until agency owners review and click **"Release to Client"**.
- **Financial Protection**: Admin-only private editor cost, client billing, and net agency margin calculations (`$ & %`).
- **Editor Assignment**: Assign projects to specific editors (`usr_editor_001`, `usr_editor_002`) with automated isolation.
- **Deliverable Publisher**: Upload and release 4K master packages to clients.

---

## 🚀 Quick Start (Local Development)

### 1. Install Dependencies
```bash
npm install
```

### 2. Run the Development Server
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 🔑 Instant Role Testing (Interactive Mode)

The portal includes an interactive **Role Switcher Bar** pinned at the top:

- **Client View** (`alex@acmebrand.com` — Acme Brand):
  - View client dashboard, submit new projects, review draft cuts, add timestamp comments, and download deliverables.
- **Editor View** (`sarah@nymtvideos.com` — Lead Editor):
  - Access assigned projects, client creative specs (fonts, music, reference links), resolve timestamped comment checklist, upload subsequent drafts, post updates, and communicate with admin.
  - *David Kim* (`usr_editor_002`) is assigned to NovaTech projects to test multi-editor isolation.
- **Admin View** (`marcus@nymtvideos.com` — NYMT Agency Owner):
  - Master pipeline control, supervisor QA release gate, client directory, private editor payouts and margins, and internal communications.
- **Reset Demo Data**: One-click restore to fresh sample projects and draft cuts.

---

## 🗄️ Supabase PostgreSQL Setup (Production)

The portal connects natively to Supabase PostgreSQL and Storage:

1. Create a project at [supabase.com](https://supabase.com).
2. Go to the **SQL Editor** in your Supabase dashboard and execute the SQL file:
   ```
   supabase/schema.sql
   ```
   This creates:
   - `profiles` table with role checking (`client`, `editor`, `admin`)
   - `projects` table with `preferred_font_style`, specs, and financial fields
   - `project_assets` and `project_versions` (with version history preservation)
   - `feedback_comments` with timestamp indices and resolution status
   - `project_updates` for structured client notifications
   - `internal_admin_messages` for private editor-admin communication
   - Storage bucket `nymt-assets` for private media files
   - Row Level Security (RLS) policies enforcing client and editor isolation
3. Copy your project credentials into `.env.local`:
   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
   SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
   ```
4. Deploy to Vercel or your preferred hosting platform!

---

## 🔒 Security & RBAC Guarantees

- **No Data Leakage**: Sensitive internal fields (`editor_cost`, `internal_notes`, internal messages) are protected by Row Level Security and never exposed in client queries or JSON payloads.
- **Editor Isolation**: Editors can only see projects assigned to them.
- **Client Isolation**: Clients can only see and access their own projects, assets, and approved drafts.
- **Direct Chat Elimination**: Replaced with asynchronous timestamp comments and structured project update feeds.
- **Private Cloud Media**: Files in private cloud storage are accessed via secure authenticated URLs.

## Production configuration

The server persists portal state in Neon PostgreSQL (`app_state`, JSONB). The table is created with `CREATE TABLE IF NOT EXISTS` on the first server request; existing state is not reset. Mutations run in a transaction with a row lock so concurrent Vercel instances cannot overwrite each other. Set `POSTGRES_URL` (pooled Neon connection), `BLOB_READ_WRITE_TOKEN` for the existing private `nymt-portal-files` store, `SESSION_SECRET`, and Resend's `RESEND_API_KEY` plus a verified `RESEND_FROM_EMAIL`. Set `NEXT_PUBLIC_APP_URL` to the site's public origin when it cannot be inferred from `VERCEL_URL`.

Generate a separate random `SESSION_SECRET` for local, preview, and production. Rotate any previously exposed value. Never commit `.env.local` or put server credentials in `NEXT_PUBLIC_*` variables. Public signups create unverified client accounts; editors should be created by an administrator and admins must be provisioned through an existing admin account or the optional one-time `ADMIN_BOOTSTRAP_EMAIL` / `ADMIN_BOOTSTRAP_PASSWORD` environment pair.

Vercel Blob uploads use the private client upload flow with multipart transfer, a 1 GB draft limit, and a 200 MB asset limit. Video and asset reads pass through the authenticated `/api/media` route. The database stores the Blob pathname and metadata; local filesystem uploads are not used.
