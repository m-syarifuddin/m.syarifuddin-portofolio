const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });
const express = require("express");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const fs = require("fs");
const fsp = fs.promises;
const { getSupabase, isSupabaseConfigured, storageBucket } = require("./supabase");

const app = express();
const root = path.resolve(__dirname, "..");
const dataDir = process.env.PORTFOLIO_DATA_DIR || path.join(root, "data");
const uploadDir = path.join(root, "uploads");
const collections = ["profile", "skills", "education", "projects", "experience", "contact", "settings"];
const uploadCategories = ["profile", "skills", "education", "projects", "experience", "documents"];
const sessionCookieName = "portfolio_admin";
const sessionDurationMs = 8 * 60 * 60 * 1000;

if (process.env.NODE_ENV !== "production") {
  for (const dir of [dataDir, uploadDir, ...uploadCategories.map(category => path.join(uploadDir, category))]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
const publicFiles = ["index.html", "404.html", "skills.json", "assets", "projects", "experience", "uploads"];
for (const file of publicFiles) app.use(file === "index.html" ? "/" : `/${file}`, express.static(path.join(root, file)));
app.use("/admin", express.static(path.join(root, "admin")));

async function readJson(name, { includeMessages = true } = {}) {
  if (!collections.includes(name)) throw new Error("Invalid data name");
  if (isSupabaseConfigured()) {
    const client = getSupabase();
    const { data, error } = await client.from("portfolio_content").select("value").eq("key", name).maybeSingle();
    if (error) throw error;
    if (!data) {
      const missing = new Error(`Konten ${name} belum diimpor ke Supabase`);
      missing.statusCode = 503;
      throw missing;
    }
    if (name !== "contact") return data.value;
    if (!includeMessages) {
      const { messages, ...contactSettings } = data.value || {};
      return contactSettings;
    }
    const { data: messages, error: messageError } = await client
      .from("contact_messages")
      .select("id,name,email,phone,message,created_at")
      .order("created_at", { ascending: false });
    if (messageError) throw messageError;
    return {
      ...data.value,
      messages: (messages || []).map(({ created_at, ...message }) => ({ ...message, createdAt: created_at }))
    };
  }
  if (process.env.NODE_ENV === "production") {
    const missing = new Error("Konfigurasi Supabase belum tersedia");
    missing.statusCode = 503;
    throw missing;
  }
  const file = path.join(dataDir, `${name}.json`);
  const text = await fsp.readFile(file, "utf8");
  const value = JSON.parse(text);
  if (name === "contact" && !includeMessages && value && typeof value === "object" && !Array.isArray(value)) {
    const { messages, ...contactSettings } = value;
    return contactSettings;
  }
  return value;
}

async function atomicWriteJson(name, value) {
  if (!collections.includes(name)) throw new Error("Invalid data name");
  if (isSupabaseConfigured()) {
    const storedValue = name === "contact" && value && typeof value === "object"
      ? Object.fromEntries(Object.entries(value).filter(([key]) => key !== "messages"))
      : value;
    const { error } = await getSupabase()
      .from("portfolio_content")
      .upsert({ key: name, value: storedValue, updated_at: new Date().toISOString() }, { onConflict: "key" });
    if (error) throw error;
    return;
  }
  if (process.env.NODE_ENV === "production") {
    const missing = new Error("Konfigurasi Supabase belum tersedia");
    missing.statusCode = 503;
    throw missing;
  }
  const file = path.join(dataDir, `${name}.json`);
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await fsp.rename(temp, file);
}

async function appendContactMessage(message) {
  if (isSupabaseConfigured()) {
    const { error } = await getSupabase().from("contact_messages").insert({
      id: message.id,
      name: message.name,
      email: message.email,
      phone: message.phone,
      message: message.message,
      created_at: message.createdAt
    });
    if (error) throw error;
    return;
  }
  const contact = await readJson("contact");
  contact.messages = Array.isArray(contact.messages) ? contact.messages : [];
  contact.messages.unshift(message);
  await atomicWriteJson("contact", contact);
}

async function replaceContactMessages(messages) {
  if (isSupabaseConfigured()) {
    const client = getSupabase();
    const { error: deleteError } = await client.from("contact_messages").delete().not("id", "is", null);
    if (deleteError) throw deleteError;
    if (!Array.isArray(messages) || messages.length === 0) return;
    const rows = messages.map(message => ({
      id: String(message.id || crypto.randomUUID()),
      name: String(message.name || ""),
      email: String(message.email || ""),
      phone: String(message.phone || ""),
      message: String(message.message || ""),
      created_at: message.createdAt || new Date().toISOString()
    }));
    const { error } = await client.from("contact_messages").insert(rows);
    if (error) throw error;
    return;
  }
  const contact = await readJson("contact");
  contact.messages = Array.isArray(messages) ? messages : [];
  await atomicWriteJson("contact", contact);
}

function getSessionSecret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === "production") {
    const error = new Error("SESSION_SECRET belum dikonfigurasi");
    error.statusCode = 503;
    throw error;
  }
  return "development-session-secret-change-me";
}

function getCookie(req, name) {
  for (const item of (req.headers.cookie || "").split(";")) {
    const separator = item.indexOf("=");
    if (separator < 0 || item.slice(0, separator).trim() !== name) continue;
    try { return decodeURIComponent(item.slice(separator + 1).trim()); }
    catch { return ""; }
  }
  return "";
}

function readAdminSession(req) {
  const token = getCookie(req, sessionCookieName);
  const separator = token.lastIndexOf(".");
  if (separator < 1) return null;
  const payload = token.slice(0, separator);
  let signature;
  try { signature = Buffer.from(token.slice(separator + 1), "base64url"); }
  catch { return null; }
  let expected;
  try { expected = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest(); }
  catch { return null; }
  if (signature.length !== expected.length || !crypto.timingSafeEqual(signature, expected)) return null;
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

function createAdminSession(username) {
  const session = {
    username,
    csrfToken: crypto.randomBytes(32).toString("hex"),
    expiresAt: Date.now() + sessionDurationMs
  };
  const payload = Buffer.from(JSON.stringify(session)).toString("base64url");
  const signature = crypto.createHmac("sha256", getSessionSecret()).update(payload).digest("base64url");
  return { session, token: `${payload}.${signature}` };
}

function sessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
    maxAge: sessionDurationMs,
    path: "/"
  };
}

function requireAuth(req, res, next) {
  const session = readAdminSession(req);
  if (session) {
    req.adminSession = session;
    return next();
  }
  res.status(401).json({ error: "Autentikasi diperlukan" });
}

function csrf(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  const session = req.adminSession || readAdminSession(req);
  if (!session || req.get("x-csrf-token") !== session.csrfToken) return res.status(403).json({ error: "Token keamanan tidak valid" });
  next();
}

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  message: { error: "Terlalu banyak percobaan masuk. Silakan tunggu 15 menit lalu coba lagi." }
});

app.get("/api/csrf", requireAuth, (req, res) => res.json({ csrfToken: req.adminSession.csrfToken }));
app.get("/api/auth/session", (req, res) => {
  const session = readAdminSession(req);
  res.json({ authenticated: Boolean(session), username: session?.username || null });
});

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const username = String(req.body.username || "");
  const password = String(req.body.password || "");
  const configuredUser = process.env.ADMIN_USERNAME;
  const configuredHash = String(process.env.ADMIN_PASSWORD_HASH || "").trim();
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (!configuredUser || (!configuredHash && !configuredPassword)) return res.status(503).json({ error: "Akun admin belum dikonfigurasi" });
  try { getSessionSecret(); }
  catch (error) { return res.status(error.statusCode || 500).json({ error: error.message }); }
  if (username !== configuredUser) return res.status(401).json({ error: "Nama pengguna atau kata sandi salah" });

  let valid = false;
  if (configuredHash) {
    if (!/^\$2[aby]\$\d{2}\$/.test(configuredHash) || configuredHash.length !== 60) {
      return res.status(500).json({ error: "Konfigurasi kata sandi admin tidak valid" });
    }
    valid = await bcrypt.compare(password, configuredHash);
  } else {
    const supplied = Buffer.from(password);
    const expected = Buffer.from(configuredPassword);
    valid = supplied.length === expected.length && crypto.timingSafeEqual(supplied, expected);
  }
  if (!valid) return res.status(401).json({ error: "Nama pengguna atau kata sandi salah" });

  const { session, token } = createAdminSession(username);
  res.cookie(sessionCookieName, token, sessionCookieOptions());
  res.json({ authenticated: true, csrfToken: session.csrfToken });
});

app.post("/api/auth/logout", requireAuth, csrf, (req, res) => {
  res.clearCookie(sessionCookieName, sessionCookieOptions());
  res.json({ authenticated: false });
});

app.post("/api/contact/messages", async (req, res, next) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim();
  const phone = String(req.body.phone || "").trim();
  const message = String(req.body.message || "").trim();
  if (!name || !email || !message || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: "Nama, email yang valid, dan pesan wajib diisi" });
  }
  try {
    await appendContactMessage({ id: crypto.randomUUID(), name, email, phone, message, createdAt: new Date().toISOString() });
    res.status(201).json({ saved: true });
  } catch (error) { next(error); }
});

app.get("/api/contact/messages", requireAuth, async (req, res, next) => {
  try {
    const contact = await readJson("contact");
    res.json(Array.isArray(contact.messages) ? contact.messages : []);
  } catch (error) { next(error); }
});

for (const name of collections) {
  app.get(`/api/${name}`, async (req, res, next) => {
    try { res.json(await readJson(name, { includeMessages: name !== "contact" })); } catch (error) { next(error); }
  });
  app.put(`/api/${name}`, requireAuth, csrf, async (req, res, next) => {
    try {
      let value = req.body;
      if (name === "contact") {
        const contact = await readJson("contact");
        value = { ...req.body, messages: Array.isArray(contact.messages) ? contact.messages : [] };
      }
      await atomicWriteJson(name, value);
      res.json(req.body);
    } catch (error) { next(error); }
  });
}

app.get("/api/dashboard", requireAuth, async (req, res, next) => {
  try {
    const [profile, skills, education, projects, experience, contact, settings] = await Promise.all(
      collections.map(name => readJson(name))
    );
    res.json({
      totals: { projects: projects.length, skills: skills.length, education: education.length, experience: experience.length, contact: contact.messages?.length || 0 },
      profile, settings
    });
  } catch (error) { next(error); }
});

function uploadError(message) {
  const error = new Error(message);
  error.statusCode = 400;
  return error;
}

function getSafeUploadExtension(category, originalName, mimeType) {
  if (!uploadCategories.includes(category)) throw uploadError("Kategori unggahan tidak valid");
  const ext = path.extname(String(originalName || "")).toLowerCase();
  const isDocument = category === "documents" && ext === ".pdf" && mimeType === "application/pdf";
  const isImage = category !== "documents" &&
    /^image\/[a-z0-9.+-]+$/i.test(mimeType || "") &&
    String(mimeType).toLowerCase() !== "image/svg+xml" &&
    ext !== ".svg" &&
    /^\.[a-z0-9]{1,10}$/.test(ext);
  if (!isDocument && !isImage) throw uploadError("Pilih file gambar atau PDF yang didukung");
  return ext;
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const category = uploadCategories.includes(req.params.category) ? req.params.category : null;
    cb(category ? null : new Error("Kategori unggahan tidak valid"), category ? path.join(uploadDir, category) : null);
  },
  filename: (req, file, cb) => {
    try {
      const ext = getSafeUploadExtension(req.params.category, file.originalname, file.mimetype);
      cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`);
    } catch (error) {
      cb(error);
    }
  }
});
const upload = multer({ storage });
const restoreUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

function saveLocalUpload(req, res, next) {
  upload.single("file")(req, res, error => {
    if (error) return next(error);
    if (!req.file) return res.status(400).json({ error: "File wajib dipilih" });
    res.status(201).json({ url: `/uploads/${req.params.category}/${req.file.filename}` });
  });
}

app.post("/api/upload/:category", requireAuth, csrf, async (req, res, next) => {
  if (req.is("multipart/form-data")) {
    if (process.env.NODE_ENV === "production") {
      return res.status(400).json({ error: "Unggah file harus menggunakan URL unggah yang disediakan" });
    }
    return saveLocalUpload(req, res, next);
  }
  try {
    const { originalName, mimeType } = req.body || {};
    const ext = getSafeUploadExtension(req.params.category, originalName, mimeType);
    if (!isSupabaseConfigured()) {
      if (process.env.NODE_ENV === "production") {
        return res.status(503).json({ error: "Konfigurasi Supabase belum tersedia" });
      }
      return res.json({ directUpload: false });
    }
    if (!process.env.SUPABASE_ANON_KEY) {
      return res.status(503).json({ error: "SUPABASE_ANON_KEY belum dikonfigurasi untuk unggahan" });
    }
    const category = req.params.category;
    const filename = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`;
    const storagePath = `${category}/${filename}`;
    const client = getSupabase();
    const { data, error } = await client.storage.from(storageBucket).createSignedUploadUrl(storagePath);
    if (error) throw error;
    const { data: publicData } = client.storage.from(storageBucket).getPublicUrl(storagePath);
    res.json({
      directUpload: true,
      signedUrl: data.signedUrl,
      publicKey: process.env.SUPABASE_ANON_KEY,
      url: publicData.publicUrl
    });
  } catch (error) {
    next(error);
  }
});

app.post("/api/backups/restore", requireAuth, csrf, restoreUpload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "File cadangan wajib dipilih" });
    let backup;
    try { backup = JSON.parse(req.file.buffer.toString("utf8")); }
    catch (error) { return res.status(400).json({ error: "Cadangan harus berupa JSON yang valid" }); }
    for (const name of collections) {
      if (!Object.prototype.hasOwnProperty.call(backup, name)) continue;
      await atomicWriteJson(name, backup[name]);
      if (name === "contact") await replaceContactMessages(backup.contact?.messages);
    }
    res.json({ restored: true });
  } catch (error) { next(error); }
});

app.get("/api/backups", requireAuth, async (req, res, next) => {
  try {
    const backup = {};
    for (const name of collections) backup[name] = await readJson(name);
    res.setHeader("Content-Disposition", "attachment; filename=portfolio-backup.json");
    res.json(backup);
  } catch (error) { next(error); }
});

app.use((error, req, res, next) => {
  console.error(error);
  if (error?.statusCode) return res.status(error.statusCode).json({ error: error.message });
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Isi JSON tidak valid" });
  }
  if (error instanceof multer.MulterError || /file type|upload category|upload|file gambar/i.test(error?.message || "")) {
    return res.status(400).json({ error: error.message });
  }
  res.status(500).json({ error: "Terjadi kesalahan pada server" });
});

app.get("/", (req, res) => res.sendFile(path.join(root, "index.html")));
app.get("/admin", (req, res) => res.sendFile(path.join(root, "admin", "index.html")));

if (require.main === module) {
  const port = Number(process.env.PORT) || 3000;
  app.listen(port, () => console.log(`Portfolio CMS running at http://localhost:${port}`));
}

module.exports = app;
