# Supabase Production Execution Guide (Reconciled Hold Package)

**Target Supabase Project:** **PRODUCTION ONLY** (`Anthariksha Trekkers`)  
**Project ID:** `nyeuhreixmpajemmhhwb`  
**Current Execution Status:** **STOPPED — DO NOT EXECUTE WITHOUT EXPLICIT OWNER APPROVAL & RECONCILED SCHEMA AUDIT**

> [!CAUTION]
> **Critical Divergence Warning:** Production (`nyeuhreixmpajemmhhwb`) has Steps `23–31` (29 published state-tourism itineraries across TN, KL, MH, AP) and **lacks Staging Step `43`** (`availability_status`, `bookable`, `state`, `district` on `public.treks`). Therefore, Staging migrations `50+` CANNOT be pasted blindly into Production until prerequisites are reconciled in order.

## 1. Mandatory Pre-Execution Safety Protocol

1. Open Supabase Dashboard and confirm the URL contains `nyeuhreixmpajemmhhwb`. Never confuse with `uygidabjpzbcmmgwnrku`.
2. Export a full logical database backup / snapshot via Supabase Dashboard before running any DDL in Production.
3. Verify baseline row count (`select count(*) from public.treks;` = `28`).
4. Execute **one script at a time** in SQL Editor, inspect full notice/table output, run its verification query, and STOP on any mismatch.

## 2. Reconciled Production Migration Sequence (Owner Approval Gate)

| Phase | Prepared SQL Asset | Target Purpose | Required Prerequisites & Notes | Rollback |
|---|---|---|---|---|
| **P-1** | Reconcile IAM (`15–19` prod package) & Editor (`20–22`) | Ensure `has_admin_permission`, `_audit`, `_require_admin_step_up` match Staging contracts | Run read-only audit first against `nyeuhreixmpajemmhhwb`; confirm zero duplicate trigger conflicts | Dependency-ordered rollback |
| **P-2** | Reconcile Ticketing (`33`), Operations (`35`), Security (`45`, `47`) | Install booking ledger, enquiries, manual payments, PDF documents & RLS fixes | Verify existing Production `bookings` / `user_legal_acceptances` columns first via read-only `48` inspection | `45R` / `47R` (non-destructive) |
| **P-3** | `docs/enterprise/sql_packages/PRODUCTION_43_CATALOGUE_AND_PRICING_MIGRATION.sql` | Add Step `43` unified catalogue columns, `trek_pricing_history`, 3-status pricing checks without altering `28` treks or deleting state itineraries | Must run **before** any `50` / `52` equivalent; follow with Step `44` verification | Preserve all rows; additive columns |
| **P-4** | Reconciled Production package derived from Staging `50`, `52`, `62`, `66` | States, coupons, campaigns, lifecycle guard, reporting RPCs, reusable campaign popup | **Deferred** until Staging runs cleanly through `67` verification AND Production passes `P-1`..`P-3` | `50R`, `52R`, `62R`, `66R` adapted for Prod |
| **P-5** | Payment Gateway (`60` adapted) | Future Razorpay schema (`online_payments_enabled = false`) | **Explicitly Deferred** until owner enables online payments & supplies merchant agreement | `60R` |
