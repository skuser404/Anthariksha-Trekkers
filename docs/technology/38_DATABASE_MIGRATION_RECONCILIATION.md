# 38 — Database Migration Reconciliation (Steps `102A` → `109`)

**Date:** 2026-12-23 · **Repository:** `D:\AT\Anthariksha-Trekkers\Anthariksha-Trekkers` (`main` @ `0aabbc870d21992ea209b6af5de8d0b00e285cc6`)
**Mode:** Strictly local reconciliation, PG `17.8.0` parser (`20/20` OK), and embedded PGlite simulations. **Zero hosted SQL executed on Staging or Production.**

---

## 1. Critical Reconciliation: SQL `106` vs Step `68` (SOLVED)

| Question | Verified Evidence | Resolution |
|---|---|---|
| Does `public.whatsapp_consents` exist? | **NO** — zero `CREATE TABLE` definitions across the entire repo SQL (`supabase/`, `ANTHARIKSHA_STAGING_SQL/`, `ANTHARIKSHA_PRODUCTION_SQL/`, `database-management/`). | Do **NOT** create a duplicate table. |
| Actual WhatsApp consent ledger | **`public.communication_consent_events`** (`68_COMMUNICATIONS_AND_WHATSAPP_MIGRATION.sql:404-497`), protected by append-only trigger `trg_communication_consent_events_append_only` (`BEFORE UPDATE OR DELETE`). | Preserved untouched. |
| Canonical Step `68` RPC signature | **`public.customer_set_enquiry_contact_channel(uuid, text, text, boolean, boolean, text, boolean)`** (7-arg, lines `1026-1127`, granted to `authenticated`, revoked from `public, anon` lines `1800, 1811`). Enforces `status IN ('new','in_review','quoted')`, `_e164()`, consent-version regex, `_record_consent()`, staff alerts, WhatsApp ack queueing, and click-to-chat handoff. | Kept as single canonical RPC. |
| Why draft `106` failed | Draft `106` introduced an **incompatible 6-arg overload** with different parameter names (`p_preferred_contact_channel`, `p_whatsapp_e164`, ...), checked nonexistent `public.whatsapp_consents`, dropped the status lock, and skipped staff alerts/queueing. | **Reconciled `106`** drops the 6-arg overload if present and re-affirms grants/search_path on the canonical 7-arg Step `68` RPC. |
| Frontend caller alignment | `src/lib/bookingService.js:254-261` previously sent the draft 6-arg parameter names. | **Updated** to call canonical Step `68` 7-arg names (`p_enquiry_id`, `p_channel`, `p_whatsapp_number`, `p_service_consent`, `p_marketing_consent`, `p_consent_version`, `p_notify_staff: true`). |
| Local Verification | `sim_106_reconciled.mjs` (PGlite): **4/4 PASS** (drops 6-arg, keeps 7-arg, idempotent, `106V` `4/4 ok=true`, `106R` non-destructive, Production abort gate). | `test_tech_completion_fixes` `13/13` & `test_phase2_hardening` `13/13` PASS. |

---

## 2. Migration Dependency Graph & Single Authoritative Execution Order

```mermaid
flowchart TD
  S96["Steps 96 / 98 / 103 (Installed on Staging)"] --> S104["104 → 104V (Reviews guard, body check, photo policies)"]
  S101["Step 101 (Installed on Staging)"] --> S105["105 → 105V (Cert batch lockdown & email validation)"]
  S68["Step 68 (Installed on Staging)"] --> S106["106 (reconciled) → 106V (Drop 6-arg overload; confirm 7-arg)"]
  S102["Step 102 (Installed on Staging)"] --> S102A["102A → 102V (Remove chr(0) runtime error if not already applied)"]
  S33["Steps 33 / 35 (Installed on Staging)"] --> S107["107 → 107V (Pin _mask_email_safe search_path + 7 FK indexes)"]
  S50["Steps 50 / 66 / 90 (Installed on Staging)"] --> S108["108 → 108V (Coupon CHECKs + partial idx + admin_diagnose_coupon)"]
  S33 --> S109["109 → 109V (Campaign processing, payment_id, cumulative refund guard)"]
```

**Authoritative Staging Execution Order (Owner-Approved Only):**
1. **`102A` → `102V`** *(only if `chr(0)` runtime fix wasn't already applied — idempotent either way)*
2. **`104` → `104V`** *(fixes Step `98` review guard & body-length CHECK regressions; requires `96/98/103`)*
3. **`105` → `105V`** *(locks down direct `UPDATE` on `certificate_batches`; requires `101`)* — **Note:** `105:99` checks `has_admin_permission('reviews', 'approve')` which does not exist in `iamPolicy.js` (only `bookings.approve` / `fn_can_manage_trek_operations()` match — safe fail-closed, worth aligning later if `content_admin` needs approval rights).
4. **`106` (reconciled) → `106V`** *(drops erroneous 6-arg overload; verifies canonical Step `68` 7-arg RPC + `communication_consent_events`)*
5. **`107` → `107V`** *(fixes Staging Advisor `0011` `_mask_email_safe` + 7 FK indexes)*
6. **`108` → `108V`** *(additive coupon arithmetic CHECKs + active user partial index + `admin_diagnose_coupon`)*
7. **`109` → `109V`** *(fixes campaign `'processing'`/`claimed_at`/`updated_at`, `is_marketing`/`category`, `email_events.payment_id` + `'delivered'`/`'bounced'`, and `trg_refunds_no_overrefund`)*

---

## 3. Complete Migration Audit Table (`102A` → `109`)

| Step | Preconditions | Prod 7-Marker Gate? | DDL / DML Scope | Idempotent? | Transaction Safe? | Rollback Script & Limitations | PG 17.8 Parse |
|---|---|:---:|---|:---:|:---:|---|:---:|
| **`102A` / `102V`** | Step `102` installed | Implicit (function replace only; **note:** no explicit 7-marker block) | Replaces pure `fn_ops_evidence_plan_id(text)` only; no data changes | YES | YES (`begin`/`commit`) | No `102AR` needed (`102R` reverts Step `102`); never re-introduce `chr(0)` | **OK** (`5`/`1` stmts) |
| **`104` / `104V` / `104R`** | Steps `96`, `98`, `103` | **YES** | Drops wrapped body-length CHECKs, replaces `fn_testimonials_guard`, `submit_open_trek_review`, `moderate_trek_review`, adds `get_my_reviews`, hardens `review_photos` policies | YES | YES (`begin`/`commit`) | `104R` restores Step `103` guard (cannot restore dropped legacy CHECK names automatically) | **OK** (`28`/`1`/`9` stmts) |
| **`105` / `105V` / `105R`** | Step `101` | **YES** | Column-level `UPDATE` revoke on `certificate_batches`, guard trigger, `review_id` FK (aborts if orphans), hardens `admin_approve_certificate_batch` | YES | YES (`begin`/`commit`) | `105R` restores broad `UPDATE` & drops trigger/FK (preserves rows) | **OK** (`13`/`1`/`7` stmts) |
| **`106` / `106V` / `106R`** *(reconciled)* | Step `68` (`booking_enquiries`, `communication_consent_events`, 7-arg RPC) | **YES** | Drops 6-arg overload only; re-affirms `search_path` + grants on canonical 7-arg RPC; zero data changes | YES | YES (`begin`/`commit`) | `106R` is intentionally non-destructive (keeps Step `68` RPC & consent records) | **OK** (`8`/`1`/`4` stmts) |
| **`107` / `107V` / `107R`** | `public._mask_email_safe(text)` + Step `33`/`35`/`101` tables | **YES** | `ALTER FUNCTION ... SET search_path`; 7 `CREATE INDEX IF NOT EXISTS` | YES | YES (no `CONCURRENTLY`, runs in TX) | `107R` drops 7 indexes & resets function config | **OK** (`9`/`1`/`9` stmts) |
| **`108` / `108V` / `108R`** | Steps `50`/`66`/`90` (`coupons`, `coupon_redemptions`, `_can_manage_coupons`) | **YES** | 2 `NOT VALID` + guarded `VALIDATE` CHECKs on `coupon_redemptions`, 1 partial index, `admin_diagnose_coupon(text)` RPC | YES | YES (single PG transaction) | `108R` drops RPC, index, and 2 CHECKs only | **OK** (`7`/`1`/`4` stmts) |
| **`109` / `109V` / `109R`** | Steps `33`/`35` (`bookings`, `booking_payments`, `refunds`, `email_events`, `group_communication_campaigns`, `email_campaign_recipients`) | **YES** | Adds `'processing'`, `claimed_at`, `updated_at`, `is_marketing`, `category`, `email_events.payment_id` + index + `'delivered'`/`'bounced'`, and `trg_refunds_no_overrefund` (`FOR UPDATE` booking lock) | YES | YES | `109R` drops trigger/fn/columns/index (**note:** rolling back drops `payment_id`/`is_marketing`/`category`/`claimed_at` values — take snapshot first!) | **OK** (`13`/`1`/`11` stmts) |

*Note on `109` specific checks:*
- `email_events.payment_id` is nullable UUID FK (`ON DELETE SET NULL`) → existing rows stay valid (`NULL`).
- `email_campaign_recipients.claimed_at` is nullable; `updated_at` defaults `now()` → existing rows unaffected.
- `group_communication_campaigns.is_marketing` defaults `false` → existing operational updates never accidentally blocked as marketing.
- `trg_refunds_no_overrefund` locks `public.bookings` row `FOR UPDATE` inside `BEFORE INSERT OR UPDATE` → serializes concurrent partial refunds per booking so two simultaneous 60% refunds cannot exceed 100% paid.
