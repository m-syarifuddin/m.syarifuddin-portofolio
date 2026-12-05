const { createClient } = require("@supabase/supabase-js");

let client;

function isSupabaseConfigured() {
  return Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

function getSupabase() {
  if (!isSupabaseConfigured()) {
    const error = new Error("Supabase belum dikonfigurasi");
    error.statusCode = 503;
    throw error;
  }
  if (!client) {
    client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false }
    });
  }
  return client;
}

module.exports = {
  getSupabase,
  isSupabaseConfigured,
  storageBucket: process.env.SUPABASE_STORAGE_BUCKET || "portfolio-uploads"
};
