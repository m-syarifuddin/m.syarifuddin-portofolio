const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createServer } = require("node:http");
const os = require("node:os");
const path = require("node:path");
const { after, test } = require("node:test");

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "portfolio-api-test-"));
fs.writeFileSync(path.join(dataDir, "profile.json"), JSON.stringify({ name: "Test Portfolio" }));
fs.writeFileSync(path.join(dataDir, "skills.json"), "[]");
fs.writeFileSync(path.join(dataDir, "education.json"), "[]");
fs.writeFileSync(path.join(dataDir, "projects.json"), "[]");
fs.writeFileSync(path.join(dataDir, "experience.json"), "[]");
fs.writeFileSync(path.join(dataDir, "contact.json"), JSON.stringify({
  email: "test@example.com",
  messages: [{
    id: "existing-message",
    name: "Previous Visitor",
    email: "previous@example.com",
    phone: "",
    message: "Existing contact message",
    createdAt: "2025-01-01T10:00:00.000Z"
  }]
}));
fs.writeFileSync(path.join(dataDir, "settings.json"), JSON.stringify({ title: "Test" }));

process.env.NODE_ENV = "test";
process.env.PORTFOLIO_DATA_DIR = dataDir;
process.env.SESSION_SECRET = "test-session-secret";
process.env.ADMIN_USERNAME = "test-admin";
process.env.ADMIN_PASSWORD = "test-password";
process.env.ADMIN_PASSWORD_HASH = "";
process.env.SUPABASE_URL = "";
process.env.SUPABASE_SERVICE_ROLE_KEY = "";
process.env.SUPABASE_ANON_KEY = "";

const handler = require("../api/index");
const server = createServer(handler).listen(0);
const serverReady = new Promise(resolve => server.once("listening", resolve));
async function getOrigin() {
  await serverReady;
  return `http://127.0.0.1:${server.address().port}`;
}

after(async () => {
  await serverReady;
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("public data, login, CSRF, protected writes, and logout keep working", async () => {
  const origin = await getOrigin();
  const publicResponse = await fetch(`${origin}/api/profile`);
  assert.equal(publicResponse.status, 200);
  assert.deepEqual(await publicResponse.json(), { name: "Test Portfolio" });

  const blockedWrite = await fetch(`${origin}/api/profile`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name: "Should not save" })
  });
  assert.equal(blockedWrite.status, 401);

  const loginResponse = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "test-admin", password: "test-password" })
  });
  assert.equal(loginResponse.status, 200);
  const login = await loginResponse.json();
  const cookie = loginResponse.headers.get("set-cookie").split(";")[0];
  assert.match(login.csrfToken, /^[a-f0-9]{64}$/);

  const csrfResponse = await fetch(`${origin}/api/csrf`, { headers: { cookie } });
  assert.equal(csrfResponse.status, 200);
  assert.equal((await csrfResponse.json()).csrfToken, login.csrfToken);

  const csrfBlockedWrite = await fetch(`${origin}/api/profile`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ name: "Should not save" })
  });
  assert.equal(csrfBlockedWrite.status, 403);

  const savedResponse = await fetch(`${origin}/api/profile`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json", "x-csrf-token": login.csrfToken },
    body: JSON.stringify({ name: "Saved Portfolio" })
  });
  assert.equal(savedResponse.status, 200);
  assert.deepEqual(await savedResponse.json(), { name: "Saved Portfolio" });

  const logoutResponse = await fetch(`${origin}/api/auth/logout`, {
    method: "POST",
    headers: { cookie, "x-csrf-token": login.csrfToken }
  });
  assert.equal(logoutResponse.status, 200);
  assert.match(logoutResponse.headers.get("set-cookie"), /Expires=Thu, 01 Jan 1970/i);
});

test("contact messages stay private and are available to authenticated admins", async () => {
  const origin = await getOrigin();
  const publicContactResponse = await fetch(`${origin}/api/contact`);
  assert.equal(publicContactResponse.status, 200);
  assert.deepEqual(await publicContactResponse.json(), { email: "test@example.com" });

  const blockedMessages = await fetch(`${origin}/api/contact/messages`);
  assert.equal(blockedMessages.status, 401);

  const submitResponse = await fetch(`${origin}/api/contact/messages`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name: "New Visitor",
      email: "new@example.com",
      phone: "08123456789",
      message: "Hello from the contact form"
    })
  });
  assert.equal(submitResponse.status, 201);

  const loginResponse = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "test-admin", password: "test-password" })
  });
  const login = await loginResponse.json();
  const cookie = loginResponse.headers.get("set-cookie").split(";")[0];

  const inboxResponse = await fetch(`${origin}/api/contact/messages`, { headers: { cookie } });
  assert.equal(inboxResponse.status, 200);
  const messages = await inboxResponse.json();
  assert.equal(messages.length, 2);
  assert.deepEqual(messages.map(message => message.name).sort(), ["New Visitor", "Previous Visitor"]);

  const contactUpdateResponse = await fetch(`${origin}/api/contact`, {
    method: "PUT",
    headers: { cookie, "content-type": "application/json", "x-csrf-token": login.csrfToken },
    body: JSON.stringify({ email: "updated@example.com", phone: "123", address: "Test address" })
  });
  assert.equal(contactUpdateResponse.status, 200);

  const updatedPublicContact = await fetch(`${origin}/api/contact`);
  assert.deepEqual(await updatedPublicContact.json(), {
    email: "updated@example.com",
    phone: "123",
    address: "Test address"
  });
  const inboxAfterContactUpdate = await fetch(`${origin}/api/contact/messages`, { headers: { cookie } });
  assert.equal((await inboxAfterContactUpdate.json()).length, 2);
});

test("Vercel rewrite restores the original API path and query", async () => {
  const origin = await getOrigin();
  const response = await fetch(
    `${origin}/api/index?__vercel_path=%2Fapi%2Fauth%2Fsession&source=test`
  );
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { authenticated: false, username: null });
});

test("upload validation accepts image metadata and rejects SVG", async () => {
  const origin = await getOrigin();
  const loginResponse = await fetch(`${origin}/api/auth/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ username: "test-admin", password: "test-password" })
  });
  const login = await loginResponse.json();
  const cookie = loginResponse.headers.get("set-cookie").split(";")[0];

  const accepted = await fetch(`${origin}/api/upload/experience`, {
    method: "POST",
    headers: { cookie, "x-csrf-token": login.csrfToken, "content-type": "application/json" },
    body: JSON.stringify({ originalName: "photo.avif", mimeType: "image/avif" })
  });
  assert.equal(accepted.status, 200);
  assert.deepEqual(await accepted.json(), { directUpload: false });

  const rejected = await fetch(`${origin}/api/upload/experience`, {
    method: "POST",
    headers: { cookie, "x-csrf-token": login.csrfToken, "content-type": "application/json" },
    body: JSON.stringify({ originalName: "photo.svg", mimeType: "image/png" })
  });
  assert.equal(rejected.status, 400);
});
