const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const multer = require("multer");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const fs = require("fs");
const fsp = fs.promises;

const app = express();
const root = path.resolve(__dirname, "..");
const dataDir = path.join(root, "data");
const uploadDir = path.join(root, "uploads");

for (const dir of [dataDir, uploadDir, path.join(uploadDir, "profile"), path.join(uploadDir, "skills"), path.join(uploadDir, "education"), path.join(uploadDir, "projects"), path.join(uploadDir, "experience"), path.join(uploadDir, "documents")]) {
  fs.mkdirSync(dir, { recursive: true });
}

app.set("trust proxy", 1);
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(session({
  name: "portfolio_admin",
  secret: process.env.SESSION_SECRET || "development-session-secret-change-me",
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "strict", secure: process.env.NODE_ENV === "production", maxAge: 8 * 60 * 60 * 1000 }
}));

const publicFiles = ["index.html", "404.html", "skills.json", "assets", "projects", "experience", "uploads"];
for (const file of publicFiles) app.use(file === "index.html" ? "/" : `/${file}`, express.static(path.join(root, file)));
app.use("/admin", express.static(path.join(root, "admin")));

async function readJson(name) {
  const file = path.join(dataDir, `${name}.json`);
  const text = await fsp.readFile(file, "utf8");
  return JSON.parse(text);
}

async function atomicWriteJson(name, value) {
  if (!/^[a-zA-Z0-9_-]+$/.test(name)) throw new Error("Invalid data name");
  const file = path.join(dataDir, `${name}.json`);
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fsp.writeFile(temp, JSON.stringify(value, null, 2), "utf8");
  await fsp.rename(temp, file);
}

function requireAuth(req, res, next) {
  if (req.session?.admin) return next();
  res.status(401).json({ error: "Autentikasi diperlukan" });
}

function csrf(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) return next();
  if (req.get("x-csrf-token") !== req.session?.csrfToken) return res.status(403).json({ error: "Token keamanan tidak valid" });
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

app.get("/api/csrf", requireAuth, (req, res) => res.json({ csrfToken: req.session.csrfToken }));
app.get("/api/auth/session", (req, res) => res.json({ authenticated: Boolean(req.session.admin), username: req.session.admin?.username || null }));

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  const username = String(req.body.username || "");
  const password = String(req.body.password || "");
  const configuredUser = process.env.ADMIN_USERNAME;
  const configuredHash = String(process.env.ADMIN_PASSWORD_HASH || "").trim();
  const configuredPassword = process.env.ADMIN_PASSWORD;
  if (!configuredUser || (!configuredHash && !configuredPassword)) return res.status(503).json({ error: "Akun admin belum dikonfigurasi" });
  if (username !== configuredUser) return res.status(401).json({ error: "Nama pengguna atau kata sandi salah" });

  let valid = false;
  if (configuredHash) {
    if (!/^\$2[aby]\$\d{2}\$/.test(configuredHash) || configuredHash.length !== 60) {
      return res.status(500).json({ error: "Konfigurasi kata sandi admin tidak valid" });
    }
    valid = await bcrypt.compare(password, configuredHash);
  } else {
    valid = password === configuredPassword;
  }
  if (!valid) return res.status(401).json({ error: "Nama pengguna atau kata sandi salah" });

  req.session.regenerate(error => {
    if (error) return res.status(500).json({ error: "Sesi tidak dapat dibuat" });
    req.session.admin = { username };
    req.session.csrfToken = crypto.randomBytes(32).toString("hex");
    res.json({ authenticated: true, csrfToken: req.session.csrfToken });
  });
});

app.post("/api/auth/logout", requireAuth, csrf, (req, res) => {
  req.session.destroy(() => res.json({ authenticated: false }));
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
    const contact = await readJson("contact");
    contact.messages = Array.isArray(contact.messages) ? contact.messages : [];
    contact.messages.unshift({ id: crypto.randomUUID(), name, email, phone, message, createdAt: new Date().toISOString() });
    await atomicWriteJson("contact", contact);
    res.status(201).json({ saved: true });
  } catch (error) { next(error); }
});

const collections = ["profile", "skills", "education", "projects", "experience", "contact", "settings"];
for (const name of collections) {
  app.get(`/api/${name}`, async (req, res, next) => {
    try { res.json(await readJson(name)); } catch (error) { next(error); }
  });
  app.put(`/api/${name}`, requireAuth, csrf, async (req, res, next) => {
    try { await atomicWriteJson(name, req.body); res.json(req.body); } catch (error) { next(error); }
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

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const category = ["profile", "skills", "education", "projects", "experience", "documents"].includes(req.params.category) ? req.params.category : null;
    cb(category ? null : new Error("Kategori unggahan tidak valid"), category ? path.join(uploadDir, category) : null);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    const category = req.params.category;
    const isDocument = category === "documents" && ext === ".pdf" && file.mimetype === "application/pdf";
    const isImage = category !== "documents" && /^image\/[a-z0-9.+-]+$/i.test(file.mimetype) && file.mimetype.toLowerCase() !== "image/svg+xml" && /^\.[a-z0-9]{1,10}$/.test(ext);
    const safeExt = isDocument || isImage ? ext : "";
    cb(safeExt ? null : new Error("Pilih file gambar atau PDF yang didukung"), `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${safeExt}`);
  }
});
const upload = multer({ storage });
const restoreUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 2 * 1024 * 1024 } });

app.post("/api/upload/:category", requireAuth, csrf, upload.single("file"), (req, res) => {
  if (!req.file) return res.status(400).json({ error: "File wajib dipilih" });
  res.status(201).json({ url: `/uploads/${req.params.category}/${req.file.filename}` });
});

app.post("/api/backups/restore", requireAuth, csrf, restoreUpload.single("file"), async (req, res, next) => {
  try {
    if (!req.file) return res.status(400).json({ error: "File cadangan wajib dipilih" });
    let backup;
    try { backup = JSON.parse(req.file.buffer.toString("utf8")); }
    catch (error) { return res.status(400).json({ error: "Cadangan harus berupa JSON yang valid" }); }
    for (const name of collections) {
      if (Object.prototype.hasOwnProperty.call(backup, name)) await atomicWriteJson(name, backup[name]);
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
  if (error?.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Isi JSON tidak valid" });
  }
  if (error instanceof multer.MulterError || /file type|upload category|upload/i.test(error.message)) {
    return res.status(400).json({ error: error.message });
  }
  res.status(500).json({ error: "Terjadi kesalahan pada server" });
});

app.get("/", (req, res) => res.sendFile(path.join(root, "index.html")));
app.get("/admin", (req, res) => res.sendFile(path.join(root, "admin", "index.html")));

const port = Number(process.env.PORT) || 3000;
app.listen(port, () => console.log(`Portfolio CMS running at http://localhost:${port}`));
