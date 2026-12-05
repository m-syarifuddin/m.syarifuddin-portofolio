const path = require("path");
const fs = require("fs/promises");
require("dotenv").config({ path: path.resolve(__dirname, "..", ".env") });
const mime = require("mime-types");
const { getSupabase, storageBucket } = require("../api/supabase");

const root = path.resolve(__dirname, "..");
const uploadDir = path.join(root, "uploads");
const collections = ["profile", "skills", "education", "projects", "experience", "contact", "settings"];

async function uploadLocalAsset(publicPath) {
  const relativePath = publicPath.slice("/uploads/".length);
  const segments = relativePath.split("/").map(segment => decodeURIComponent(segment));
  if (!segments.length || segments.some(segment => !segment || segment === "." || segment === "..")) {
    throw new Error(`Path upload lokal tidak valid: ${publicPath}`);
  }

  const localPath = path.resolve(uploadDir, ...segments);
  if (!localPath.startsWith(`${uploadDir}${path.sep}`)) {
    throw new Error(`Path upload keluar dari folder uploads: ${publicPath}`);
  }
  const file = await fs.readFile(localPath);
  const contentType = mime.lookup(localPath) || "application/octet-stream";
  const { error } = await getSupabase().storage.from(storageBucket).upload(relativePath, file, {
    contentType,
    upsert: true
  });
  if (error) throw new Error(`Gagal mengunggah ${publicPath}: ${error.message}`);
  return getSupabase().storage.from(storageBucket).getPublicUrl(relativePath).data.publicUrl;
}

async function rewriteUploadReferences(value) {
  if (typeof value === "string" && value.startsWith("/uploads/")) {
    return uploadLocalAsset(value);
  }
  if (Array.isArray(value)) {
    return Promise.all(value.map(rewriteUploadReferences));
  }
  if (value && typeof value === "object") {
    const entries = await Promise.all(Object.entries(value).map(async ([key, item]) => [
      key,
      await rewriteUploadReferences(item)
    ]));
    return Object.fromEntries(entries);
  }
  return value;
}

async function upsertContent(name, value) {
  const { error } = await getSupabase()
    .from("portfolio_content")
    .upsert({ key: name, value, updated_at: new Date().toISOString() }, { onConflict: "key" });
  if (error) throw new Error(`Gagal mengimpor ${name}: ${error.message}`);
}

async function importContactMessages(messages) {
  if (!Array.isArray(messages) || messages.length === 0) return;
  const rows = messages.map(message => ({
    id: message.id,
    name: message.name,
    email: message.email,
    phone: message.phone || "",
    message: message.message,
    created_at: message.createdAt || new Date().toISOString()
  }));
  const { error } = await getSupabase()
    .from("contact_messages")
    .upsert(rows, { onConflict: "id" });
  if (error) throw new Error(`Gagal mengimpor pesan kontak: ${error.message}`);
}

async function main() {
  if (!process.env.SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Isi SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY di .env terlebih dahulu.");
  }

  for (const name of collections) {
    const file = path.join(root, "data", `${name}.json`);
    const source = JSON.parse(await fs.readFile(file, "utf8"));
    const imported = await rewriteUploadReferences(source);
    if (name === "contact") {
      const { messages = [], ...contact } = imported;
      await upsertContent(name, contact);
      await importContactMessages(messages);
    } else {
      await upsertContent(name, imported);
    }
    console.log(`Imported ${name}`);
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
