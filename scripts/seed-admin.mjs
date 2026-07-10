// ═══════════════════════════════════════════════════════════════
// Admin Seed Script (Node.js)
// Auto-runs on dev via "predev" hook.
// Creates the admin user (bonibridge@gmail.com / bonibridge) if not found.
//
// Requires these env vars (set in .env.local):
//   NEXT_PUBLIC_SUPABASE_URL   — your Supabase project URL
//   SUPABASE_SERVICE_ROLE_KEY  — your Supabase service_role key
// ═══════════════════════════════════════════════════════════════

import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_ROLE_KEY) {
  console.log("⚠️  Skipping admin seed: NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env.local");
  process.exit(0);
}

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
});

const ADMIN_EMAIL = "bonibridge@gmail.com";
const ADMIN_PASSWORD = "bonibridge";

async function seedAdmin() {
  // 1. Check if admin already exists
  const { data: users, error: listError } = await supabase.auth.admin.listUsers();

  if (listError) {
    console.error("❌ Failed to list users:", listError.message);
    process.exit(1);
  }

  const existingAdmin = users.users.find((u) => u.email === ADMIN_EMAIL);

  if (existingAdmin) {
    console.log(`✅ Admin already exists: ${ADMIN_EMAIL}`);
    return;
  }

  // 2. Create admin user
  const { data, error } = await supabase.auth.admin.createUser({
    email: ADMIN_EMAIL,
    password: ADMIN_PASSWORD,
    email_confirm: true,
    user_metadata: {
      full_name: "Boni Bridge",
      role: "admin",
    },
  });

  if (error) {
    console.error("❌ Failed to create admin:", error.message);
    process.exit(1);
  }

  console.log(`✅ Admin created: ${ADMIN_EMAIL} / ${ADMIN_PASSWORD}`);
  console.log(`   User ID: ${data.user.id}`);
}

seedAdmin();
