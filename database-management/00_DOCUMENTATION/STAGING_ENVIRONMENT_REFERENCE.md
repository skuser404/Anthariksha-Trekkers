# Staging & Production Environment Reference

> [!CAUTION]
> **Never mix Staging and Production credentials, SQL Editor tabs, or deployment targets.**  
> All work in `database-management/` targets **STAGING ONLY** (`uygidabjpzbcmmgwnrku`).

---

## 1. Environment Separation Table

| Property | STAGING (Active Target) | PRODUCTION (Strictly Prohibited) |
|---|---|---|
| **Supabase Project Ref** | `uygidabjpzbcmmgwnrku` | `nyeuhreixmpajemmhhwb` |
| **API Base URL** | `https://uygidabjpzbcmmgwnrku.supabase.co` | `https://nyeuhreixmpajemmhhwb.supabase.co` |
| **Dashboard SQL Editor URL** | `https://supabase.com/dashboard/project/uygidabjpzbcmmgwnrku/sql` | `https://supabase.com/dashboard/project/nyeuhreixmpajemmhhwb/sql` |
| **PostgreSQL Engine** | PostgreSQL `17.12` | Out of scope |
| **Env Template in Repo** | [`.env.staging.example`](../../.env.staging.example) | [`.env.production.example`](../../.env.production.example) |
| **Scope in This Workspace** | **Allowed** (manual operator SQL only) | **STRICTLY OUT OF SCOPE / DO NOT TOUCH** |

---

## 2. Confirmed Staging Database Snapshot (`uygidabjpzbcmmgwnrku`)

From manual baseline execution + Round 6 read-only evidence (`2026-11-27`):

- **Stage 1 (`SETUP_ALL.sql`):** `16 / 16` tables present, `2 / 2` expected functions present (`is_admin()`, `handle_new_user()`), `28` trek rows present.
- **Stage 2 (`UPGRADE_PLATFORM.sql`):** `3 / 3` tables present (`trip_categories`, `planning_requests`, `contact_messages`).
- **Stage 3 (`20261126_stage3_profiles_bookings_coupons.sql`):** `2 / 2` tables present (`coupons`, `coupon_redemptions`), `4 / 4` expected functions present (`fn_profiles_guard()`, `fn_bookings_guard()`, `preview_booking_pricing(...)`, `submit_booking_with_coupon(...)`).
- **Stage 4:** `0 / 7` tables, `0 / 2` functions (**NOT YET APPLIED**).
- **Stage 5:** `0 / 8` tables (**NOT YET APPLIED**).
- **Stage 6:** `0 / 13` tables, `0 / 9` functions (**NOT YET APPLIED**).
- **RLS & Privileges:** `44` existing public RLS policies; broad default/table privileges require security hardening via `05_SECURITY_AUDIT/LEAST_PRIVILEGE_REMEDIATION.sql` **after** Stage 4–6 completion.
