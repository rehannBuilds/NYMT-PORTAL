# NYMT Portal Preview End-to-End Test Plan

Run this plan only after Preview has a dedicated Neon branch/database and the two Resend variables. Never run write workflows against the Production database. Preview may continue using the existing private Blob store; keep all test files inside clearly labeled test project prefixes and do not delete or overwrite existing objects.

## Required setup

1. Create a dedicated Neon branch/database from the current schema. Do not point Preview at the Production connection string.
2. In Vercel Project Settings → Environment Variables, set `POSTGRES_URL` for **Preview only** to that isolated Neon branch. Keep the Production value unchanged.
3. Configure `RESEND_API_KEY` and `RESEND_FROM_EMAIL` for **Preview**. The sender domain/address must be verified in Resend.
4. Set Preview `NEXT_PUBLIC_APP_URL` to the Preview deployment's public origin so links resolve to Preview.
5. Use inboxes controlled by the tester for a new client and editor. Obtain admin access through the existing authorized admin account. Do not use real client addresses or production passwords.
6. Ensure the isolated Preview database contains no real user/project records. Create test accounts through the application and the admin's user-management flow.

## Test identities and data

- Client: unique `nymt.test+client-<date>@<controlled-domain>` address, public signup.
- Editor: unique controlled inbox, created by the authenticated admin with the Editor role.
- Admin: existing authorized admin account; never change its role or password for testing.
- Project: title prefixed `[E2E <date>]`, explicit test brief, and a small synthetic/non-confidential MP4/MOV asset. Do not upload client footage.
- Test all roles with separate browser profiles or isolated cookie jars; never share sessions.

## Workflow and evidence checklist

1. **Registration and verification:** submit malformed and valid addresses; malformed must be rejected. Register the test client, confirm it is unverified, check the controlled inbox for the actual Resend message, open its Preview link, verify once, and confirm reuse/expiry behavior is rejected. Record message arrival and verification time; HTTP acceptance alone is not proof of inbox delivery.
2. **Login and access gate:** verify unverified login and protected APIs are denied; verify the activated client can log in. Confirm the client cannot access another test user's project or internal fields.
3. **Project submission:** create one `[E2E]` request with description, preferences, an uploaded synthetic asset and an HTTP(S) reference. Confirm one persisted project in the isolated database after refresh/relogin and correct client ownership/details.
4. **Admin assignment:** confirm admin sees the request and all submission details, then assign the dedicated editor. Confirm assignment and status update persist after refresh.
5. **Editor isolation:** assigned editor sees and opens the project with assets/specifications. A second unassigned editor must receive no project in its list and must be denied project details, media reads, draft upload authorization, and project mutation. Client must not see internal editor/admin notes.
6. **Draft upload and history:** upload a small MP4 or MOV from the file picker and by drag/drop in separate runs. Confirm filename, size, progress, cancellation/retry behavior, then persisted version metadata and authenticated playback. Reject a wrong file type and an over-limit file before transferring it. Upload a second version and verify the first remains available.
7. **Client review and comments:** release a draft through the admin gate if needed. Client plays/seeks the video, creates a timestamp comment on that version, refreshes, and confirms it remains tied to the correct draft. Confirm editor sees it; another project/client cannot. Resolve it as editor and confirm the state persists.
8. **Subsequent revision:** upload a second editor version; ensure the client sees only client-ready versions, prior versions/comments remain, and status/update feeds agree across roles.
9. **Redeployment persistence:** redeploy the same Preview commit after the test write, then sign back in and confirm test project, versions, comments, assignment, and statuses remain. Confirm no session leakage across the redeployment.
10. **Security checks:** attempt unauthenticated and cross-role requests for project, upload, and media routes. Confirm rejection without exposing private Blob URLs or unrelated project data. Confirm there is no direct client-editor chat surface.

## Cleanup and safety

- Never delete or edit real user records. Keep test records clearly prefixed and identifiable.
- Do not reset, truncate, or reseed the database. If test data must later be removed, first verify the Preview database is isolated and delete only records whose IDs and `[E2E]` title were recorded during this run; otherwise leave the test records intact for review.
- Preserve all existing private Blob objects. Do not make the store public.
- Record each step as **pass**, **fail**, or **not run**, with deployment URL, commit, test account labels (not passwords/tokens), and observed result. Do not mark email delivered unless it arrived in the controlled inbox.
