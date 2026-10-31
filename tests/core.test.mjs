import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";
import { OWNER_ACCOUNTS, hashProvisioningPassword, normalizeLoginId, reconcileOwnerAccounts } from "../scripts/provision-owner-accounts.mjs";
import { hashRotationPassword, rotateOwnerAccounts, validatedConnection } from "../scripts/rotate-owner-passwords.mjs";

const testDirectory = path.dirname(fileURLToPath(import.meta.url));

function loadTypeScript(relativePath) {
  const filename = path.resolve(testDirectory, "..", relativePath);
  const source = fs.readFileSync(filename, "utf8");
  const { outputText, diagnostics } = ts.transpileModule(source, {
    fileName: filename,
    reportDiagnostics: true,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
      strict: true,
    },
  });
  const errors = (diagnostics || []).filter((item) => item.category === ts.DiagnosticCategory.Error);
  assert.deepEqual(errors, [], `Could not compile ${relativePath}`);
  const parent = new Module(import.meta.url);
  const loaded = new Module(filename, parent);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(outputText, filename);
  return loaded.exports;
}

function loadTypeScriptWithMocks(relativePath, mocks) {
  const filename = path.resolve(testDirectory, "..", relativePath);
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === filename && Object.hasOwn(mocks, request)) return mocks[request];
    return originalLoad.call(this, request, parent, isMain);
  };
  try {
    return loadTypeScript(relativePath);
  } finally {
    Module._load = originalLoad;
  }
}

const responseHelpers = {
  json(data, status = 200, headers = {}) {
    return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", ...headers } });
  },
  errorResponse(error) {
    return responseHelpers.json({ error: error.message || "Request failed" }, error.status || 500);
  },
};

const access = loadTypeScript("src/lib/server/access.ts");
const crypto = loadTypeScript("src/lib/server/crypto.ts");
const postgresUrl = loadTypeScript("src/lib/server/postgres-url.ts");
const authRouting = loadTypeScript("src/lib/auth-routing.ts");
const commentState = loadTypeScript("src/lib/comment-state.ts");

test("owner provisioning is allowlisted, idempotent, and preserves existing passwords and project history", async () => {
  const state = {
    users: [{ id: "existing-admin", email: "videosnymt@gmail.com", full_name: "Original Name", role: "client", email_verified: false, password_hash: "scrypt$existing$hash", created_at: "2020-01-01T00:00:00.000Z" }],
    projects: [{ id: "historic-project", client_id: "existing-admin" }],
  };
  const supplied = Object.fromEntries(OWNER_ACCOUNTS.map((account) => [account.email, hashProvisioningPassword("initial-password-123", "fixed-test-salt") ]));
  let nextId = 0;
  const first = reconcileOwnerAccounts(state, supplied, "2026-10-27T00:00:00.000Z", () => `new-user-${++nextId}`);
  assert.deepEqual(OWNER_ACCOUNTS.map(({ email, role }) => ({ email, role })), [
    { email: "videosnymt@gmail.com", role: "admin" },
    { email: "neymattstudios@gmail.com", role: "editor" },
    { email: "r9606063@gmail.com", role: "client" },
  ]);
  assert.equal(state.users.length, 3);
  assert.equal(state.users[0].role, "admin");
  assert.equal(state.users[0].email_verified, true);
  assert.equal(state.users[0].login_id, "REHAN-ADMIN");
  assert.equal(state.users[0].full_name, "Rehan");
  assert.equal(state.users[0].password_hash, "scrypt$existing$hash");
  assert.equal(state.projects[0].client_id, "existing-admin");
  assert.equal(state.users[1].email_verified, true);
  assert.match(state.users[1].password_hash, /^scrypt\$/);
  assert.equal(state.users[1].password_hash.includes("initial-password-123"), false);
  assert.equal(await crypto.verifyPassword("initial-password-123", state.users[1].password_hash), true);
  assert.equal(first.filter((item) => item.created).length, 2);

  const ids = state.users.map((user) => user.id);
  const hashes = state.users.map((user) => user.password_hash);
  const second = reconcileOwnerAccounts(state, Object.fromEntries(OWNER_ACCOUNTS.map((account) => [account.email, "scrypt$new$hash"])), "2026-10-28T00:00:00.000Z");
  assert.equal(state.users.length, 3);
  assert.deepEqual(state.users.map((user) => user.id), ids);
  assert.deepEqual(state.users.map((user) => user.password_hash), hashes);
  assert.equal(second.every((item) => !item.created && item.passwordPreserved), true);
});

test("login role routing selects the dashboard from the server-returned role", () => {
  assert.equal(authRouting.dashboardForRole("admin"), "/admin");
  assert.equal(authRouting.dashboardForRole("editor"), "/editor");
  assert.equal(authRouting.dashboardForRole("client"), "/dashboard");
});

const clientA = { id: "client-a", role: "client", email_verified: true };
const clientB = { id: "client-b", role: "client", email_verified: true };
const editorA = { id: "editor-a", role: "editor", email_verified: true };
const editorB = { id: "editor-b", role: "editor", email_verified: true };
const admin = { id: "admin", role: "admin", email_verified: true };
const project = {
  id: "project-a",
  client_id: "client-a",
  assigned_editor_id: "editor-a",
  editor_cost: 400,
  internal_notes: "private notes",
  versions: [
    { id: "v1", version_number: 1, is_client_ready: true },
    { id: "v2", version_number: 2, is_client_ready: false },
  ],
  comments: [],
  updates: [],
  internal_messages: [{ message: "private" }],
  assets: [],
};

test("project visibility enforces client ownership and editor assignment", () => {
  assert.equal(access.canViewProject(clientA, project), true);
  assert.equal(access.canViewProject(clientB, project), false);
  assert.equal(access.canViewProject(editorA, project), true);
  assert.equal(access.canViewProject(editorB, project), false);
  assert.equal(access.canViewProject(admin, project), true);
});

test("project service assigns projects only through admin and ignores client ownership overrides", async () => {
  const state = {
    users: [{ id: editorA.id, full_name: "Assigned Editor", role: "editor" }],
    projects: [
      { ...structuredClone(project), id: "project-a", client_id: clientA.id, assigned_editor_id: undefined, status: "submitted", updates: [] },
      { ...structuredClone(project), id: "project-b", client_id: clientB.id, assigned_editor_id: undefined, status: "submitted", updates: [] },
    ],
  };
  const projectsModule = loadTypeScriptWithMocks("src/lib/server/projects.ts", {
    "./access": access,
    "./crypto": crypto,
    "./db": {
      mutateDb: async (callback) => callback(state),
      readDb: async (callback) => callback(state),
    },
  });

  await projectsModule.updateProject(admin, "project-a", { assigned_editor_id: editorA.id });
  const assignedProjects = await projectsModule.listProjects(editorA);
  assert.deepEqual(assignedProjects.map((item) => item.id), ["project-a"]);
  const clientProjects = await projectsModule.listProjects(clientA);
  assert.deepEqual(clientProjects.map((item) => item.id), ["project-a"]);

  const created = await projectsModule.createProject(clientA, {
    title: "My private brief",
    client_id: clientB.id,
    assigned_editor_id: editorB.id,
    status: "completed",
  });
  assert.equal(created.client_id, clientA.id);
  assert.equal(created.status, "submitted");
  assert.equal(created.assigned_editor_id, undefined);
});

test("admin provisioning creates an unverified passwordless account and only admin can invoke it", async () => {
  const state = { users: [] };
  let activationCalls = 0;
  const route = loadTypeScriptWithMocks("src/app/api/users/route.ts", {
    "@/lib/server/access": { httpError: access.httpError },
    "@/lib/server/crypto": { ...crypto, randomId: () => "usr-invited" },
    "@/lib/server/db": {
      readDb: async (callback) => callback(state),
      mutateDb: async (callback) => callback(state),
      toPublicUser: (user) => ({ ...user }),
    },
    "@/lib/server/email": {
      checkRateLimit: async () => true,
      issueAccountActivation: async (user) => { activationCalls += 1; assert.equal(user.email_verified, false); return { accepted: true }; },
    },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => admin },
  });
  const request = (payload) => new Request("https://preview.example.invalid/api/users", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const response = await route.POST(request({ fullName: "Test Editor", email: "editor@example.test", role: "editor" }));
  assert.equal(response.status, 201);
  assert.equal(state.users[0].role, "editor");
  assert.equal(state.users[0].email_verified, false);
  assert.equal(state.users[0].password_hash, undefined);
  assert.equal(activationCalls, 1);

  const deniedRoute = loadTypeScriptWithMocks("src/app/api/users/route.ts", {
    "@/lib/server/access": { httpError: access.httpError },
    "@/lib/server/crypto": crypto,
    "@/lib/server/db": { readDb: async (callback) => callback(state), mutateDb: async (callback) => callback(state), toPublicUser: (user) => user },
    "@/lib/server/email": { checkRateLimit: async () => true, issueAccountActivation: async () => { activationCalls += 1; return { accepted: true }; } },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => editorA },
  });
  const denied = await deniedRoute.POST(request({ fullName: "Admin", email: "admin@example.test", role: "admin" }));
  assert.equal(denied.status, 403);
  assert.equal(state.users.length, 1);
  assert.equal(activationCalls, 1);
});

test("registration validates input, persists an unverified client, and does not resend for duplicates", async () => {
  const state = { users: [] };
  let providerCalls = 0;
  let bootstrapCalls = 0;
  let mutationCalls = 0;
  const registerRoute = loadTypeScriptWithMocks("src/app/api/auth/register/route.ts", {
    "@/lib/server/crypto": crypto,
    "@/lib/server/db": {
      ensureBootstrapAdmin: async () => { bootstrapCalls += 1; },
      mutateDb: async (callback) => { mutationCalls += 1; return callback(state); },
      toPublicUser: (user) => ({ id: user.id, email: user.email, full_name: user.full_name, role: user.role, email_verified: user.email_verified }),
    },
    "@/lib/server/email": {
      checkRateLimit: async () => true,
      issueVerification: async () => { providerCalls += 1; return { accepted: true }; },
    },
    "@/lib/server/http": responseHelpers,
  });
  const makeRequest = (body) => new Request("https://preview.example.invalid/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  });

  const malformed = await registerRoute.POST(makeRequest("not-json"));
  assert.equal(malformed.status, 400);
  assert.equal(bootstrapCalls, 0);
  assert.equal(mutationCalls, 0);

  const payload = JSON.stringify({ fullName: "Test Client", email: "client@example.invalid", password: "sample-test-password-42", role: "admin", email_verified: true });
  const created = await registerRoute.POST(makeRequest(payload));
  const createdBody = await created.json();
  assert.equal(created.status, 201);
  assert.equal(createdBody.email_status, "accepted");
  assert.equal(createdBody.user.role, "client");
  assert.equal(createdBody.user.email_verified, false);
  assert.equal(createdBody.user.role, "client");
  assert.equal(state.users[0].password_hash.startsWith("scrypt$"), true);
  assert.equal(JSON.stringify(createdBody).includes("password_hash"), false);
  assert.equal(providerCalls, 1);

  const duplicate = await registerRoute.POST(makeRequest(payload));
  assert.equal(duplicate.status, 200);
  assert.equal(providerCalls, 1);
});

test("login rejects unverified users and creates sessions only for verified credentials", async () => {
  const passwordHash = await crypto.hashPassword("sample-test-password-42");
  const state = { users: [{ id: "client-a", email: "client@example.invalid", login_id: "TEST-CLIENT", full_name: "Test", role: "client", email_verified: true, password_hash: passwordHash, session_version: 7 }] };
  let bootstrapCalls = 0;
  let session;
  const loginRoute = loadTypeScriptWithMocks("src/app/api/auth/login/route.ts", {
    "@/lib/server/crypto": crypto,
    "@/lib/server/db": {
      ensureBootstrapAdmin: async () => { bootstrapCalls += 1; },
      readDb: async (callback) => callback(state),
      toPublicUser: (user) => ({ id: user.id, email: user.email, role: user.role, email_verified: user.email_verified }),
    },
    "@/lib/server/email": { checkRateLimit: async () => true },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { createSession: async (userId, version) => { session = { userId, version }; } },
  });
  const makeRequest = (password) => new Request("https://preview.example.invalid/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ login_id: "  test-client  ", password }),
  });

  const success = await loginRoute.POST(makeRequest("sample-test-password-42"));
  assert.equal(success.status, 200);
  assert.deepEqual(session, { userId: "client-a", version: 7 });
  assert.equal(bootstrapCalls, 1);

  state.users[0].email_verified = false;
  const unverified = await loginRoute.POST(makeRequest("sample-test-password-42"));
  assert.equal(unverified.status, 403);
  assert.equal(bootstrapCalls, 2);
  assert.deepEqual(session, { userId: "client-a", version: 7 });
});

test("login IDs normalize case and whitespace and owner IDs are unique", () => {
  assert.equal(normalizeLoginId("  omniCapital-editor "), "OMNICAPITAL-EDITOR");
  assert.equal(new Set(OWNER_ACCOUNTS.map((account) => account.login_id)).size, 3);
});

test("Mark Done resolves optimistically, accepts server state, and rolls back a failed request", () => {
  const note = {
    id: "comment-1", project_id: "project-a", version_id: "v1", user_id: clientA.id,
    author_name: "Client", author_role: "client", timestamp_seconds: 5, timestamp_formatted: "0:05",
    comment: "Please tighten this cut", is_resolved: false, created_at: "2026-10-31T00:00:00.000Z",
  };
  const state = { ...structuredClone(project), comments: [note] };
  const optimistic = commentState.optimisticallyToggleComment(state, note.id, "Lead Editor", "2026-10-31T00:01:00.000Z");
  assert.equal(optimistic.project.comments[0].is_resolved, true);
  assert.equal(optimistic.project.comments[0].resolved_by, "Lead Editor");
  assert.equal(optimistic.project.comments[0].resolved_at, "2026-10-31T00:01:00.000Z");

  const authoritative = { ...optimistic.project.comments[0], resolved_by: "Verified Editor" };
  assert.equal(commentState.replaceComment(optimistic.project, authoritative).comments[0].resolved_by, "Verified Editor");
  const rolledBack = commentState.restoreComment(optimistic.project, optimistic.previous);
  assert.equal(rolledBack.comments[0].is_resolved, false);
  assert.equal(rolledBack.comments[0].resolved_by, undefined);
});

test("owner password rotation deliberately replaces hashes while preserving account IDs and related state", async () => {
  const state = {
    users: OWNER_ACCOUNTS.map((account, index) => ({ id: `preserved-${index}`, email: account.email, full_name: "Old name", role: "client", password_hash: "scrypt$old$hash", session_version: 9 })),
    projects: [{ id: "keep-project" }],
  };
  const hashes = Object.fromEntries(OWNER_ACCOUNTS.map((account) => [account.email, hashRotationPassword("new-test-password-42", `fixed-salt-${account.role}`)]));
  rotateOwnerAccounts(state, hashes);
  assert.deepEqual(state.users.map((user) => user.id), ["preserved-0", "preserved-1", "preserved-2"]);
  assert.deepEqual(state.users.map((user) => user.login_id), ["REHAN-ADMIN", "OMNICAPITAL-EDITOR", "OMNICAPITAL-CLIENT"]);
  assert.equal(state.users[0].password_hash, hashes[OWNER_ACCOUNTS[0].email]);
  assert.equal(state.users[0].session_version, 10);
  assert.deepEqual(state.projects, [{ id: "keep-project" }]);
  assert.equal(await crypto.verifyPassword("new-test-password-42", state.users[0].password_hash), true);
  assert.throws(() => validatedConnection("postgres://u:p@wrong.example/db", "expected.example", "db"), /hostname mismatch/);
  assert.throws(() => rotateOwnerAccounts(state, {}), /secure hash/);
});

test("verification tokens are hashed, expire, activate once, and establish a session", async () => {
  const token = crypto.randomToken();
  const expiredToken = crypto.randomToken();
  const state = {
    users: [{ id: "client-a", email_verified: false }],
    verification_tokens: [
      { id: "valid", user_id: "client-a", token_hash: crypto.sha256(token), expires_at: new Date(Date.now() + 60_000).toISOString() },
      { id: "expired", user_id: "client-a", token_hash: crypto.sha256(expiredToken), expires_at: new Date(Date.now() - 60_000).toISOString() },
    ],
  };
  const emailPath = path.resolve(testDirectory, "../src/lib/server/email.ts");
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === emailPath && request === "./crypto") return crypto;
    if (parent?.filename === emailPath && request === "./db") return { mutateDb: async (callback) => callback(state) };
    return originalLoad.call(this, request, parent, isMain);
  };
  let sessionUserId;
  const verifyRoute = loadTypeScriptWithMocks("src/app/api/auth/verify/route.ts", {
    "@/lib/server/email": { consumeVerificationToken: async (value) => value === "route-token" ? "client-a" : null },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { createSession: async (userId) => { sessionUserId = userId; } },
  });

  try {
    const emailModule = loadTypeScript("src/lib/server/email.ts");
    assert.equal(await emailModule.consumeVerificationToken(expiredToken), null);
    assert.equal(await emailModule.consumeVerificationToken(token), "client-a");
    assert.equal(state.users[0].email_verified, true);
    assert.ok(state.verification_tokens[0].used_at);
    assert.equal(await emailModule.consumeVerificationToken(token), null);
  } finally {
    Module._load = originalLoad;
  }

  const response = await verifyRoute.POST(new Request("https://preview.example.invalid/api/auth/verify", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: "route-token" }),
  }));
  assert.equal(response.status, 200);
  assert.equal(sessionUserId, "client-a");
});

test("account activation sets a user-chosen password and consumes the invite token once", async () => {
  const user = { id: "invite-user", email: "invite@example.test", email_verified: false };
  const token = "activation-token";
  const state = { users: [user], verification_tokens: [{ id: "invite", user_id: user.id, token_hash: crypto.sha256(token), expires_at: new Date(Date.now() + 60_000).toISOString(), created_at: new Date().toISOString(), purpose: "account_activation" }] };
  const email = loadTypeScriptWithMocks("src/lib/server/email.ts", {
    "./crypto": crypto,
    "./db": { mutateDb: async (callback) => callback(state) },
  });
  const activated = await email.consumeAccountActivation(token, "User chosen password 88");
  assert.equal(activated, user.id);
  assert.equal(user.email_verified, true);
  assert.match(user.password_hash, /^scrypt\$/);
  assert.equal(user.password_hash.includes("User chosen password 88"), false);
  assert.ok(state.verification_tokens[0].used_at);
  assert.equal(await email.consumeAccountActivation(token, "another password 88"), null);
});

test("client project serialization excludes private notes, editor identity, and unreleased drafts", () => {
  const safe = access.sanitizeProject(clientA, project);
  assert.equal(safe.editor_cost, undefined);
  assert.equal(safe.internal_notes, undefined);
  assert.equal(safe.assigned_editor_id, undefined);
  assert.deepEqual(safe.internal_messages, []);
  assert.deepEqual(safe.versions.map((version) => version.id), ["v1"]);
});

test("only admins and assigned editors can mutate; session versions revoke old cookies", () => {
  assert.equal(access.canMutateProject(clientA, project), false);
  assert.equal(access.canMutateProject(editorA, project), true);
  assert.equal(access.canMutateProject(editorB, project), false);
  assert.equal(access.canMutateProject(admin, project), true);
  assert.equal(access.isSessionVersionCurrent(undefined, 0), true);
  assert.equal(access.isSessionVersionCurrent(2, 2), true);
  assert.equal(access.isSessionVersionCurrent(2, 3), false);
});

test("only admins can publish or mark uploaded versions as final", () => {
  assert.deepEqual(access.getVersionReleaseFlags("editor", { isClientReady: true, isFinalDeliverable: true }), {
    isClientReady: false,
    isFinalDeliverable: false,
  });
  assert.deepEqual(access.getVersionReleaseFlags("admin", { isClientReady: false, isFinalDeliverable: true }), {
    isClientReady: true,
    isFinalDeliverable: true,
  });
  assert.deepEqual(access.getVersionReleaseFlags("admin", { isClientReady: "true", isFinalDeliverable: 1 }), {
    isClientReady: false,
    isFinalDeliverable: false,
  });
});

test("timestamp comments format from validated numeric seconds", () => {
  assert.equal(access.formatVideoTimestamp(0), "0:00");
  assert.equal(access.formatVideoTimestamp(65.9), "1:05");
  assert.equal(access.formatVideoTimestamp(3600), "60:00");
  assert.equal(access.isValidTimestampSeconds(65), true);
  assert.equal(access.isValidTimestampSeconds(-1), false);
  assert.equal(access.isValidTimestampSeconds(Number.NaN), false);
});

test("private upload keys stay scoped to one project and upload kind", () => {
  assert.equal(access.isValidProjectStorageKey("project-a", "draft", "project-a/draft/cut-2.mp4"), true);
  assert.equal(access.isValidProjectStorageKey("project-a", "draft", "project-b/draft/cut.mp4"), false);
  assert.equal(access.isValidProjectStorageKey("project-a", "asset", "project-a/draft/cut.mp4"), false);
  assert.equal(access.isValidProjectStorageKey("project-a", "draft", "project-a/draft/../private.mp4"), false);
  assert.equal(access.isValidProjectStorageKey("project-a", "draft", "project-a/draft/"), false);
});

test("draft history increments versions and clients can review only released versions", () => {
  assert.equal(access.nextVersionNumber([]), 1);
  assert.equal(access.nextVersionNumber([{ version_number: 1 }, { version_number: 3 }]), 4);
  assert.equal(access.canReviewVersion(clientA, { is_client_ready: true }), true);
  assert.equal(access.canReviewVersion(clientA, { is_client_ready: false }), false);
  assert.equal(access.canReviewVersion(editorA, { is_client_ready: false }), true);
  assert.equal(access.canReviewVersion(clientA, undefined), false);
});

test("comment API persists version-specific timestamps and rejects unreleased drafts and other clients", async () => {
  const state = {
    projects: [{ ...structuredClone(project), status: "ready_for_review" }],
  };
  let currentUser = clientA;
  const commentRoute = loadTypeScriptWithMocks("src/app/api/projects/[id]/comments/route.ts", {
    "@/lib/server/access": access,
    "@/lib/server/crypto": crypto,
    "@/lib/server/db": { mutateDb: async (callback) => callback(state) },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => currentUser },
  });

  const makeRequest = (payload) => new Request("https://preview.example.invalid/api/projects/project-a/comments", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const context = { params: Promise.resolve({ id: "project-a" }) };
  const payload = { version_id: "v1", comment: "Trim this cut", timestamp_seconds: 65.9, client_request_id: "req-1" };
  const created = await commentRoute.POST(makeRequest(payload), context);
  const createdBody = await created.json();
  assert.equal(created.status, 201);
  assert.equal(createdBody.comment.version_id, "v1");
  assert.equal(createdBody.comment.timestamp_seconds, 65);
  assert.equal(createdBody.comment.timestamp_formatted, "1:05");
  assert.equal(state.projects[0].status, "revision_requested");
  const retry = await commentRoute.POST(makeRequest(payload), context);
  assert.equal(retry.status, 201);
  assert.equal((await retry.json()).comment.id, createdBody.comment.id);
  assert.equal(state.projects[0].comments.length, 1);

  const unreleased = await commentRoute.POST(makeRequest({ version_id: "v2", comment: "Private draft", timestamp_seconds: 2 }), context);
  assert.equal(unreleased.status, 403);
  assert.equal(state.projects[0].comments.length, 1);

  currentUser = clientB;
  const otherClient = await commentRoute.POST(makeRequest({ version_id: "v1", comment: "Not mine", timestamp_seconds: 2 }), context);
  assert.equal(otherClient.status, 404);
  assert.equal(state.projects[0].comments.length, 1);
});

test("Mark Done PATCH returns authoritative state with timing and preserves assignment permissions", async () => {
  const note = {
    id: "comment-resolve", project_id: "project-a", version_id: "v1", user_id: clientA.id,
    author_name: "Client", author_role: "client", timestamp_seconds: 10, timestamp_formatted: "0:10",
    comment: "Adjust this transition", is_resolved: false, created_at: new Date().toISOString(),
  };
  const state = { projects: [{ ...structuredClone(project), comments: [note] }] };
  let currentUser = { ...editorA, full_name: "Editor One" };
  const route = loadTypeScriptWithMocks("src/app/api/projects/[id]/comments/[commentId]/route.ts", {
    "@/lib/server/access": access,
    "@/lib/server/db": { mutateDb: async (callback) => callback(state) },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => currentUser },
  });
  const context = { params: Promise.resolve({ id: "project-a", commentId: note.id }) };
  const response = await route.PATCH(new Request("https://preview.example.invalid"), context);
  const body = await response.json();
  assert.equal(body.comment.is_resolved, true);
  assert.equal(body.comment.resolved_by, "Editor One");
  assert.match(response.headers.get("Server-Timing"), /state-mutate;dur=/);
  currentUser = editorB;
  const denied = await route.PATCH(new Request("https://preview.example.invalid"), context);
  assert.equal(denied.status, 404);
  assert.equal(state.projects[0].comments[0].is_resolved, true);
});

test("internal messages are idempotent, role-limited, and sync incrementally in chronological order", async () => {
  const state = { projects: [{ ...structuredClone(project), internal_messages: [] }] };
  let currentUser = editorA;
  const messagesRoute = loadTypeScriptWithMocks("src/app/api/projects/[id]/messages/route.ts", {
    "@/lib/server/access": access,
    "@/lib/server/crypto": { ...crypto, randomId: () => "message-1" },
    "@/lib/server/db": {
      mutateDb: async (callback) => callback(state),
      readDb: async (callback) => callback(state),
    },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => currentUser },
  });
  const context = { params: Promise.resolve({ id: "project-a" }) };
  const payload = { message: "Review is ready", client_request_id: "message-request-1" };
  const makePost = () => new Request("https://preview.example.invalid/api/projects/project-a/messages", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload),
  });
  const first = await messagesRoute.POST(makePost(), context);
  const firstBody = await first.json();
  assert.equal(first.status, 201);
  const retry = await messagesRoute.POST(makePost(), context);
  assert.equal((await retry.json()).message.id, firstBody.message.id);
  assert.equal(state.projects[0].internal_messages.length, 1);

  const since = new Date(Date.now() - 60_000).toISOString();
  const update = await messagesRoute.GET(new Request(`https://preview.example.invalid/api/projects/project-a/messages?after=${encodeURIComponent(since)}`), context);
  assert.deepEqual((await update.json()).messages.map((message) => message.id), [firstBody.message.id]);
  assert.ok(update.headers.get("Server-Timing"));
  currentUser = clientA;
  const denied = await messagesRoute.GET(new Request("https://preview.example.invalid/api/projects/project-a/messages"), context);
  assert.equal(denied.status, 403);
});

test("version API preserves history, keeps editor drafts internal, and releases admin finals", async () => {
  const state = { projects: [{ ...structuredClone(project), status: "in_production" }] };
  let currentUser = editorA;
  const versionsRoute = loadTypeScriptWithMocks("src/app/api/projects/[id]/versions/route.ts", {
    "@/lib/server/access": access,
    "@/lib/server/crypto": crypto,
    "@/lib/server/db": { mutateDb: async (callback) => callback(state) },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => currentUser },
  });
  const makeRequest = (payload) => new Request("https://preview.example.invalid/api/projects/project-a/versions", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const context = { params: Promise.resolve({ id: "project-a" }) };
  const editorResult = await versionsRoute.POST(makeRequest({
    storage_key: "project-a/draft/cut-2.mp4",
    is_client_ready: true,
    is_final_deliverable: true,
  }), context);
  const editorBody = await editorResult.json();
  assert.equal(editorResult.status, 201);
  assert.equal(editorBody.version.version_number, 3);
  assert.equal(editorBody.version.is_client_ready, false);
  assert.equal(editorBody.version.is_final_deliverable, false);
  assert.equal(state.projects[0].versions.length, 3);

  currentUser = admin;
  const adminResult = await versionsRoute.POST(makeRequest({
    storage_key: "project-a/draft/final.mp4",
    is_final_deliverable: true,
  }), context);
  const adminBody = await adminResult.json();
  assert.equal(adminResult.status, 201);
  assert.equal(adminBody.version.version_number, 4);
  assert.equal(adminBody.version.is_final_deliverable, true);
  assert.equal(adminBody.version.is_client_ready, true);
  assert.equal(state.projects[0].status, "delivered");
  assert.equal(state.projects[0].versions.length, 4);
});

test("only the owning client can approve an admin-released final version, and arbitrary completion is rejected", async () => {
  const approvedFinal = { id: "final-v", version_number: 3, is_client_ready: true, is_final_deliverable: true, is_approved_by_admin: true };
  const state = { projects: [{ ...structuredClone(project), status: "ready_for_review", versions: [approvedFinal] }] };
  let currentUser = clientA;
  const route = loadTypeScriptWithMocks("src/app/api/projects/[id]/versions/[versionId]/approve/route.ts", {
    "@/lib/server/access": access,
    "@/lib/server/db": { mutateDb: async (callback) => callback(state) },
    "@/lib/server/http": responseHelpers,
    "@/lib/server/session": { requireUser: async () => currentUser },
  });
  const context = { params: Promise.resolve({ id: "project-a", versionId: "final-v" }) };
  const response = await route.POST(new Request("https://preview.example.invalid"), context);
  assert.equal(response.status, 200);
  assert.equal(state.projects[0].status, "completed");

  state.projects[0].status = "ready_for_review";
  currentUser = clientB;
  const crossClient = await route.POST(new Request("https://preview.example.invalid"), context);
  assert.equal(crossClient.status, 404);
  assert.equal(state.projects[0].status, "ready_for_review");

  const projectsModule = loadTypeScriptWithMocks("src/lib/server/projects.ts", {
    "./access": access,
    "./crypto": crypto,
    "./db": { mutateDb: async (callback) => callback(state), readDb: async (callback) => callback(state) },
  });
  await assert.rejects(() => projectsModule.updateProject(clientA, "project-a", { status: "completed" }), /specific released final version/);
});

test("passwords are salted, hashed, and verified without storing plaintext", async () => {
  const password = "sample-test-password-42";
  const hashA = await crypto.hashPassword(password);
  const hashB = await crypto.hashPassword(password);
  assert.match(hashA, /^scrypt\$/);
  assert.notEqual(hashA, hashB);
  assert.equal(hashA.includes(password), false);
  assert.equal(await crypto.verifyPassword(password, hashA), true);
  assert.equal(await crypto.verifyPassword("wrong-password", hashA), false);
});

test("database transactions persist projects, uploads, versions, and comments across reads", async () => {
  class MemoryPool {
    data = null;

    async query(sql) {
      if (sql.startsWith("SELECT data FROM app_state")) {
        return { rows: this.data === null ? [] : [{ data: structuredClone(this.data) }] };
      }
      return { rows: [] };
    }

    async connect() {
      let transactionData = null;
      return {
        query: async (sql, params = []) => {
          if (sql === "BEGIN") transactionData = structuredClone(this.data);
          else if (sql.startsWith("INSERT INTO app_state")) {
            if (transactionData === null) transactionData = JSON.parse(params[0]);
          } else if (sql.includes("FOR UPDATE")) {
            return { rows: transactionData === null ? [] : [{ data: structuredClone(transactionData) }] };
          } else if (sql.startsWith("UPDATE app_state")) {
            transactionData = JSON.parse(params[0]);
          } else if (sql === "COMMIT") this.data = structuredClone(transactionData);
          else if (sql === "ROLLBACK") transactionData = null;
          return { rows: [] };
        },
        release() {},
      };
    }
  }

  const fakePool = new MemoryPool();
  const dbPath = path.resolve(testDirectory, "../src/lib/server/db.ts");
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === dbPath && request === "./crypto") return crypto;
    if (parent?.filename === dbPath && request === "./postgres") {
      return { pool: fakePool, assertDatabaseConfigured() {} };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const dbModule = loadTypeScript("src/lib/server/db.ts");
    await dbModule.mutateDb((db) => {
      db.users.push({ id: "client-a", email: "test@example.invalid", role: "client", full_name: "Test", email_verified: true, password_hash: "scrypt$test" });
      db.projects.push({
        id: "project-a",
        client_id: "client-a",
        assets: [{ id: "asset-a", storage_key: "project-a/asset/source.mp4" }],
        versions: [{ id: "version-a", version_number: 1, storage_key: "project-a/draft/cut.mp4" }],
        comments: [{ id: "comment-a", version_id: "version-a", timestamp_seconds: 12 }],
      });
    });

    const stored = await dbModule.readDb((db) => db.projects[0]);
    assert.equal(stored.assets[0].storage_key, "project-a/asset/source.mp4");
    assert.equal(stored.versions[0].version_number, 1);
    assert.equal(stored.comments[0].version_id, stored.versions[0].id);

    await assert.rejects(dbModule.mutateDb((db) => {
      db.projects[0].versions.push({ id: "version-2", version_number: 2 });
      throw new Error("simulated transaction failure");
    }));
    const afterRollback = await dbModule.readDb((db) => db.projects[0]);
    assert.equal(afterRollback.versions.length, 1);
  } finally {
    Module._load = originalLoad;
  }
});

test("password reset tokens expire, are single-use, hash new passwords, and revoke sessions", async () => {
  const rawToken = crypto.randomToken();
  const expiredToken = crypto.randomToken();
  const state = {
    users: [{ id: "client-a", password_hash: await crypto.hashPassword("old-password"), session_version: 4 }],
    password_reset_tokens: [
      { id: "reset-a", user_id: "client-a", token_hash: crypto.sha256(rawToken), expires_at: new Date(Date.now() + 60_000).toISOString(), created_at: new Date().toISOString() },
      { id: "reset-b", user_id: "client-a", token_hash: crypto.sha256(expiredToken), expires_at: new Date(Date.now() - 60_000).toISOString(), created_at: new Date().toISOString() },
    ],
  };
  const emailPath = path.resolve(testDirectory, "../src/lib/server/email.ts");
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (parent?.filename === emailPath && request === "./crypto") return crypto;
    if (parent?.filename === emailPath && request === "./db") {
      return { mutateDb: async (callback) => callback(state) };
    }
    return originalLoad.call(this, request, parent, isMain);
  };

  try {
    const emailModule = loadTypeScript("src/lib/server/email.ts");
    assert.equal(await emailModule.consumePasswordResetToken(expiredToken, "new-password-42"), false);
    assert.equal(await emailModule.consumePasswordResetToken(rawToken, "new-password-42"), true);
    assert.equal(await emailModule.consumePasswordResetToken(rawToken, "another-password"), false);
    assert.equal(await crypto.verifyPassword("new-password-42", state.users[0].password_hash), true);
    assert.equal(await crypto.verifyPassword("old-password", state.users[0].password_hash), false);
    assert.equal(state.users[0].session_version, 5);
    assert.equal(state.password_reset_tokens.every((token) => token.used_at), true);
  } finally {
    Module._load = originalLoad;
  }
});

test("password reset email requests store hashed tokens and preserve a prior link after provider rejection", async () => {
  async function invokeIssuePasswordReset(state, providerStatus) {
    const emailPath = path.resolve(testDirectory, "../src/lib/server/email.ts");
    const originalLoad = Module._load;
    const originalFetch = globalThis.fetch;
    const originalError = console.error;
    const previousEnv = {
      RESEND_API_KEY: process.env.RESEND_API_KEY,
      RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL,
      VERCEL_ENV: process.env.VERCEL_ENV,
      VERCEL_URL: process.env.VERCEL_URL,
    };
    let requestBody;
    Module._load = function (request, parent, isMain) {
      if (parent?.filename === emailPath && request === "./crypto") return crypto;
      if (parent?.filename === emailPath && request === "./db") {
        return { mutateDb: async (callback) => callback(state) };
      }
      return originalLoad.call(this, request, parent, isMain);
    };
    globalThis.fetch = async (_url, init) => {
      requestBody = JSON.parse(init.body);
      return new Response(JSON.stringify(providerStatus < 300 ? { id: "mock-resend-id" } : { name: "validation_error" }), {
        status: providerStatus,
        headers: { "Content-Type": "application/json" },
      });
    };
    console.error = () => {};
    process.env.RESEND_API_KEY = "unit-test-only";
    process.env.RESEND_FROM_EMAIL = "noreply@example.invalid";
    process.env.VERCEL_ENV = "preview";
    process.env.VERCEL_URL = "preview.example.invalid";

    try {
      const emailModule = loadTypeScript("src/lib/server/email.ts");
      const result = await emailModule.issuePasswordReset({ id: "client-a", email: "client@example.invalid" });
      return { result, requestBody };
    } finally {
      Module._load = originalLoad;
      globalThis.fetch = originalFetch;
      console.error = originalError;
      for (const [key, value] of Object.entries(previousEnv)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    }
  }

  const oldToken = crypto.randomToken();
  const acceptedState = {
    password_reset_tokens: [{ id: "old", user_id: "client-a", token_hash: crypto.sha256(oldToken), expires_at: new Date(Date.now() + 60_000).toISOString(), created_at: new Date().toISOString() }],
  };
  const accepted = await invokeIssuePasswordReset(acceptedState, 200);
  assert.equal(accepted.result.accepted, true);
  assert.equal(accepted.requestBody.to, "client@example.invalid");
  assert.match(accepted.requestBody.text, /reset-password\?token=/);
  assert.ok(acceptedState.password_reset_tokens[0].used_at);
  const sentToken = new URL(accepted.requestBody.text.match(/https:\/\/[^\s]+/)[0]).searchParams.get("token");
  assert.equal(acceptedState.password_reset_tokens[1].token_hash, crypto.sha256(sentToken));

  const stillValidToken = crypto.randomToken();
  const rejectedState = {
    password_reset_tokens: [{ id: "previous", user_id: "client-a", token_hash: crypto.sha256(stillValidToken), expires_at: new Date(Date.now() + 60_000).toISOString(), created_at: new Date().toISOString() }],
  };
  const rejected = await invokeIssuePasswordReset(rejectedState, 403);
  assert.equal(rejected.result.accepted, false);
  assert.equal(rejectedState.password_reset_tokens[0].used_at, undefined);
  assert.ok(rejectedState.password_reset_tokens[1].used_at);
});

test("one-time token primitives use unpredictable values and irreversible digests", () => {
  const first = crypto.randomToken();
  const second = crypto.randomToken();
  assert.notEqual(first, second);
  assert.equal(crypto.sha256(first).length, 64);
  assert.notEqual(crypto.sha256(first), first);
});

test("database connection strings explicitly require full TLS certificate and hostname verification", () => {
  const safe = postgresUrl.withFullSslVerification("postgresql://user:password@db.example.invalid/app?sslmode=require&application_name=n omt");
  const parsed = new URL(safe);
  assert.equal(parsed.searchParams.get("sslmode"), "verify-full");
  assert.equal(parsed.searchParams.get("application_name"), "n omt");
  assert.equal(parsed.username, "user");
  assert.equal(parsed.password, "password");
  assert.equal(postgresUrl.withFullSslVerification("https://example.invalid/db"), "https://example.invalid/db");
});
