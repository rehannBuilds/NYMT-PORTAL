import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import Module from "node:module";
import test from "node:test";
import ts from "typescript";
import { fileURLToPath } from "node:url";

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

const access = loadTypeScript("src/lib/server/access.ts");
const crypto = loadTypeScript("src/lib/server/crypto.ts");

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
    { id: "v1", is_client_ready: true },
    { id: "v2", is_client_ready: false },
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
  assert.deepEqual(access.getVersionReleaseFlags("admin", { isClientReady: true, isFinalDeliverable: true }), {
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

test("one-time token primitives use unpredictable values and irreversible digests", () => {
  const first = crypto.randomToken();
  const second = crypto.randomToken();
  assert.notEqual(first, second);
  assert.equal(crypto.sha256(first).length, 64);
  assert.notEqual(crypto.sha256(first), first);
});
