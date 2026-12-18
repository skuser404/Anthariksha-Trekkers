# 07 — Production reconciliation plan

Date: 15 December 2026. **Production** (project `nyeuhreixmpajemmhhwb`).

This is a plan. No production SQL was prepared or executed in this audit, and nothing was connected to. Staging and production are treated as **separate** environments; their schemas and histories are not assumed to match.

---

## 1. Known production state (from your R00 report)

| Item | Your report |
|---|---|
| Installed | 23, 32, 33, 35, 37, 39, 41 |
| Partial | 43: `trek_pricing_history` is missing (step 43 line 114 creates it) |
| Not installed | 45–76 |
| Migration history table | none |
| Step 33 ticket defect marker | **present** (CD-12) |
| Data | 28 treks, 1 booking, 1 enquiry, 1 coupon |
| Other-application tables | 7 tables with anonymous write access that belong to another application |

The production admin recovery packages `PRODUCTION_ADMIN_RECOVERY_00…17` are in `ANTHARIKSHA_PRODUCTION_SQL/`. That folder is git-ignored (`.gitignore:77`). This audit did not change them.

---

## 2. Production findings

| ID | Finding | Status | Where |
|---|---|---|---|
| CD-12 | Admin ticket creation fails for every ticket (step 33 idempotency defect) | Confirmed (your R00 marker) | 01 |
| CD-01 (prod) | Custom-trip tickets: the step 33 text stores `'custom'`, which the foreign key refuses | Confirmed (same text) | 01 |
| SF-13 | Step 47 hardening is missing; legacy `submit_booking_with_coupon` may be executable by `anon` | Confirmed not installed; grants need verification | 02 |
| SF-04 (prod) | `audit_admin_read` (recovery 04 line 1198) may combine with `audit_log_perm_select` (recovery 11, dynamic) | Needs verification | 02 |
| SF-05 (prod) | `profiles_admin_read` = `has_admin_role(null)` (recovery 04 line 1305) | Needs verification (same text as staging step 05) | 02 |
| SF-07 (prod) | `coupons_admin_write` / `coupon_redemptions_admin_write` (recovery 04 lines 1162, 1323) | Needs verification | 02 |
| PR-01 | Step 43 is partial (`trek_pricing_history` missing) | Confirmed (your report) | here |
| PR-02 | No migration history table, so "what is installed" can be inferred only from markers | Confirmed | here |
| PR-03 | 7 other-application tables accept anonymous writes in the same project | Confirmed (your report); **not touched** | here |

**Read-only policy check for SF-04, SF-05 and SF-07 on production.** It returns policy names and their conditions; no data rows.

```sql
select tablename, policyname, cmd, roles::text, qual
  from pg_policies
 where schemaname = 'public'
   and tablename in ('audit_log', 'profiles', 'coupons', 'coupon_redemptions')
 order by 1, 2;
```

---

## 3. Recommended production sequence

Each phase needs your go-ahead. Each phase gets its own production-specific files, with the production reference, preflight checks and md5 guards for the function bodies it replaces, plus a rollback and a verification. None of these files exists yet.

| Phase | What | Prerequisite | Notes |
|---|---|---|---|
| P-0 | Backup, and freeze schema changes made by hand | — | Confirm that a recent backup or point-in-time restore is available on the production plan (O-14) |
| P-1 | **Read-only fingerprint (R01, to be prepared)**: md5 of every Anthariksha function body and policy text, compared with the staging step files 23–43 | P-0 | Detects hand edits and differences between production and the staging files. Excludes the seven other-application tables. |
| P-2 | Complete step 43 (`trek_pricing_history`) | P-1 shows exactly what is missing | A production copy of the missing part of step 43 only |
| P-3 | Steps 45 → 76 adapted for production, in staging order. **Skip 60** (online payments, deferred), **64** (staging price reconciliation) and **65** (staging research data). Treat 55–58 (research import) as owner decisions. | Each step accepted on staging first | Step 47 first (SF-13). Steps 70 and 78 together fix CD-12 and CD-01. |
| P-4 | Steps 78, 80 and 82 adapted for production | P-3, and staging acceptance of 78/80/82 | — |
| P-5 | Deploy the frontend to production | P-3 includes 68 and 70 (see §5) | — |

**Alternative interim fix for CD-12 (owner decision O-13).** A single production-only, md5-guarded replacement of `admin_create_ticket`, combining the step 70 idempotency fix and the step 78 NULL handling.
- It would **not** include the step 78 schema change (NOT NULL stays), so custom trips stay unavailable until P-4.
- It unblocks catalogue tickets earlier.
- **Recommendation:** only if staff need to issue tickets on production before P-3. Production holds one booking today.

---

## 4. The seven other-application tables (PR-03)

- They are not created or used by any Anthariksha migration or by the Anthariksha frontend.
- They were excluded from the R00 anonymous-write count by name.
- **No step in this plan touches them.** Every future production file will list them as excluded, as `PRODUCTION_ADMIN_RECOVERY_05_LEAST_PRIVILEGE_ANTHARIKSHA_ONLY.sql` already does.
- **Owner action (O-15):** confirm which application owns them. Anonymous write access in a shared project is a risk to both applications, so consider moving that application to its own Supabase project. That change is outside this audit and needs its owner's agreement.

---

## 5. Frontend behaviour against production (until P-3)

See [04_FRONTEND_BACKEND_INTEGRATION.md](04_FRONTEND_BACKEND_INTEGRATION.md) §5.

| Screen | Committed code (HEAD `5387d89`, recorded as deployed) | Local build (not deployed) on production |
|---|---|---|
| Booking form | no contact-channel choice; nothing stored | the channel and WhatsApp choices are shown, but **not stored** on production (structured fields need 68/70); special requests stay clean |
| Ticket form | fails (CD-12), raw error | fails (CD-12) with a clear message |
| Operations reports screen | not in the committed code (the file is untracked local work) | banner; export disabled |

The channel choice was added locally (uncommitted Gemini work), so deploying the local build loses nothing compared with the live site. On production, however, customers would see a channel and consent choice that is not saved. **Recommendation:** deploy the booking-form change to production only after P-3 includes steps 68 and 70 (O-16).

---

## 6. What was not done, and why

| Item | Why |
|---|---|
| Production SQL files | The brief allows no execution. Production must first be fingerprinted (P-1), because there is no migration history and the state cannot be assumed from staging. |
| Any change to the seven other-application tables | Instruction: not without ownership confirmation |
| Razorpay (step 60) | Deferred by instruction |
