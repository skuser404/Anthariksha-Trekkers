# Stage 1 — Complete Existing Database & Backend Audit

**Audit Date:** 2026-11-26  
**Inspected Project Ref:** `nyeuhreixmpajemmhhwb` (Region: `ap-southeast-2`, Postgres `17.11.0.003`, Org Plan: `free` / `tier_free`)  
**Method:** Live read-only SQL queries against PostgreSQL catalog (`pg_class`, `pg_stat_user_tables`, `pg_policies`, `pg_proc`, `information_schema`, `storage.buckets`), `supabase_mcp:get_advisors`, `list_edge_functions`, and repository inspection (`src/`, `supabase/`).

---

## 1. Existing System Architecture Diagram

```mermaid
flowchart LR
  Visitor["Public Visitor Browser (React 18 + Vite SPA)"] -->|"HTTPS / Anon Key"| SupaAuth["Supabase Auth (Email/PKCE)"]
  Visitor -->|"PostgREST + Realtime"| SupaDB["Supabase PostgreSQL 17 (ap-southeast-2)"]
  Admin["Admin Browser (/control-room, MFA TOTP)"] -->|"Authenticated JWT + profiles.role='admin'"| SupaDB
  Admin -->|"Upload / Manage"| SupaStorage["Supabase Storage (3 Public Buckets)"]
  Visitor -->|"Image URLs (no-referrer)"| Drive["Google Drive / Local /images/web WebP"]
  Visitor -->|"Outbound Handoff (Click Only)"| WhatsApp["WhatsApp wa.me/919902704361"]
  Vercel["Vercel Static CDN + CSP Headers"] --> Visitor
```

---

## 2. Live PostgreSQL Table Inventory (Measured 2026-11-26)

| Table (`public.*`) | Domain | RLS Enabled | Est. Live Rows | Measured Total Size | Purpose |
|---|---|---|---|---|---|
| `announcements` | Anthariksha | `true` | `0` | `24 kB` | Top bar / popup seasonal announcements |
| `audit_log` | Anthariksha | `true` | `0` | `16 kB` | Admin action trace (`actor`, `action`, `entity`) |
| `batches` | Anthariksha | `true` | `0` | `64 kB` | Upcoming trek batch start/end schedules |
| `bookings` | Anthariksha | `true` | `0` | `64 kB` | Trek booking enquiries (`trek_id` FK) |
| `contact_messages` | Anthariksha | `true` | `0` | `24 kB` | Contact form & newsletter inbox |
| `gallery_images` | Anthariksha | `true` | `0` | `32 kB` | Gallery photography & hover videos (`trek_id` FK) |
| `homepage_settings` | Anthariksha | `true` | `0` | `32 kB` | Singleton hero copy, WhatsApp number, featured IDs |
| `nearby_places` | Anthariksha | `true` | `0` | `48 kB` | Nearby attractions (`trek_id` FK) |
| `park_info` | Anthariksha | `true` | `0` | `32 kB` | Kudremukh National Park metadata |
| `park_trails` | Anthariksha | `true` | `0` | `88 kB` | Trailhead points (`slug` unique) |
| `park_wildlife` | Anthariksha | `true` | `0` | `48 kB` | Regional flora & fauna items |
| `planning_requests` | Anthariksha | `true` | `0` | `24 kB` | Custom trip planner leads |
| `profiles` | Anthariksha | `true` | **`2`** | `32 kB` | Auth-linked user profiles (`role`: `user` / `admin`) |
| `social_links` | Anthariksha | `true` | `0` | `32 kB` | Instagram, WhatsApp, phone, Google links |
| `terms_documents` | Anthariksha | `true` | `0` | `48 kB` | Terms, Privacy, Cancellation, Safety bodies (`kind` unique) |
| `testimonials` | Anthariksha | `true` | `0` | `16 kB` | Traveller feedback (`trek_id` FK) |
| `trek_guidelines` | Anthariksha | `true` | `0` | `32 kB` | Mandatory lunchbox rule, Do's & Don'ts |
| `treks` | Anthariksha | `true` | `0` | `96 kB` | Live trek overrides (`id` PK) |
| `trip_categories` | Anthariksha | `true` | `0` | `48 kB` | Search tabs (`cat_key` unique) |
| `attendance_audit` | **Unrelated (Non-AT)** | `true` | `0` | `24 kB` | Clinical rotation audit table present in same schema |
| `attendance_logs` | **Unrelated (Non-AT)** | `true` | `0` | `48 kB` | Clinical student/rotation log |
| `extension_completion_logs` | **Unrelated (Non-AT)** | `true` | `0` | `24 kB` | Clinical rotation extension completion |
| `institution_holidays` | **Unrelated (Non-AT)** | `true` | `0` | `64 kB` | Clinical holiday calendar |
| `rotation_extensions` | **Unrelated (Non-AT)** | `true` | `0` | `32 kB` | Clinical extensions |
| `rotation_schedule_import_rows` | **Unrelated (Non-AT)** | `true` | `0` | `24 kB` | Clinical import rows |
| `rotation_schedule_imports` | **Unrelated (Non-AT)** | `true` | `0` | `16 kB` | Clinical import header |

**Total Measured Live Tables:** `26` (`19` Anthariksha tables + `7` unrelated tables sharing `public` schema). **Unapplied Repo Migrations (`supabase/migrations/`):** Stages 3, 4, 5, and Stage 6 (new) live in Git repo waiting for owner execution.

---

## 3. Entity Relationship Diagram (Anthariksha Core + Pending Stages 3–6)

```mermaid
erDiagram
  "auth.users" ||--|| "profiles" : "id"
  "treks" ||--o{ "bookings" : "trek_id"
  "treks" ||--o{ "batches" : "trek_id"
  "treks" ||--o{ "gallery_images" : "trek_id"
  "treks" ||--o{ "nearby_places" : "trek_id"
  "treks" ||--o{ "testimonials" : "trek_id"
  "treks" ||--o{ "trek_pricing" : "trek_id"
  "treks" ||--o{ "trek_images" : "trek_id"
  "treks" ||--o{ "trek_itinerary_days" : "trek_id"
  "coupons" ||--o{ "coupon_redemptions" : "coupon_id"
  "bookings" ||--o| "coupon_redemptions" : "booking_id"
  "destinations" ||--o{ "treks" : "destination_id"
```

---

## 4. Storage, Edge Functions & Advisors Findings

1. **Storage Buckets (`storage.buckets`):** `gallery-images`, `hero-images`, `trek-images` (all `public: true`, `5 MiB` max file size, MIME `image/jpeg`, `image/png`, `image/webp`; upload/update/delete restricted via RLS to `public.is_admin()`).
2. **Edge Functions Deployed:** `0` (`list_edge_functions` returned `[]`). All logic presently executes either client-side or via Postgres RLS / pending RPCs.
3. **Live Security Advisors (`get_advisors`):**
   - `WARN`: `public.fn_attendance_audit()` and `public.handle_new_user()` are trigger `SECURITY DEFINER` functions still executable via PostgREST `/rest/v1/rpc/*` by `anon`/`authenticated`! *(Fix included in Stage 6 migration: `revoke all on function public.handle_new_user() from public, anon, authenticated;`.)*
   - `WARN`: `public.is_admin()` is executable by `anon` and `authenticated` (`intended` because RLS policies evaluate `is_admin()`, returns boolean safely).
   - `WARN`: `auth_leaked_password_protection` (HaveIBeenPwned password check) is **Disabled** in Supabase Auth settings -> **Owner must enable in Dashboard -> Auth -> Providers/Security**.
4. **Backup & Recovery Assessment (`tier_free`):**
   - Supabase Free tier does **not** include automated daily point-in-time recovery (PITR) or automatic scheduled backups. Backups require explicit `pg_dump` or application-level JSON/CSV snapshots.
5. **Key Technical Debt & Migration Risks:**
   - **High Risk:** Shared `public` schema contains 7 unrelated attendance/rotation tables (`attendance_*`, `rotation_*`, `institution_holidays`) — migration tooling **must** filter cleanly to Anthariksha tables only.
   - **Medium Risk:** Public React components still import `@supabase/supabase-js` directly instead of abstract service interfaces (`src/services/platform/*` addresses this cleanly going forward).
   - **Medium Risk:** `supabase_migrations.schema_migrations` is empty (`[]`) — legacy SQL scripts (`SETUP_ALL.sql`) were pasted manually, so all new SQL migrations use additive idempotent `IF NOT EXISTS` + `DROP POLICY IF EXISTS` guards.
