# 45 — Staging Security & Privacy Report

**Date:** 2026-12-23 · **Staging Ref:** `uygidabjpzbcmmgwnrku` · **Zero destructive tests run against hosted systems.**

| Security / Privacy Control | Local / Static Status | Live Staging Status | Exact Evidence / Remaining Risk |
|---|:---:|:---:|---|
| **100% RLS on Staging public tables** | **PASS** | **PASS** | Live read-only query confirmed **`164 / 164`** public tables have `rowsecurity = true` |
| **Cross-customer / IDOR / RPC auth** | **PASS** (`test:iam` `55/55`, `test:auth` `19/19`) | **NOT TESTED** | Synthetic multi-account live Staging test queued post-deploy |
| **Storage `ops-evidence` path safety (`102A`)** | **PASS** | **FAIL (pending `102A`)** | Live Staging `fn_ops_evidence_plan_id` **still contains `chr(0)`** (`ERROR 54000` at runtime!) until `102A` executes |
| **Upload validation & CSV zip-bomb cap** | **PASS** | **NOT TESTED** | Magic bytes, streaming zip cap, pre-read 5 MB CSV cap, UUID-safe Trek Lead path |
| **XSS, CRLF header injection, open redirects** | **PASS** | **NOT TESTED** | `0` dangerous sinks, `escapeHtml`, post-render CRLF strip, `safeInternalPath` |
| **Payment tampering / webhook replay / over-refund** | **PASS** (mocked + PGlite `109`) | **BLOCKED** | `payment-gateway` undeployed & `OFF`; `109` `trg_refunds_no_overrefund` pending |
| **Marketing suppression (fail-closed)** | **PASS** (`test_phase2_hardening` #9) | **BLOCKED** | Requires `admin-secure-ops` redeploy + SQL `109` (`is_marketing`) |
| **Secret hygiene** | **PASS** (`scan:secrets` exit 0) | **PASS** | Zero secrets printed; only public anon key in bundle |
| **Staging Advisor `0011` (`_mask_email_safe`)** | **PASS** (`107` ready) | **FAIL (pending `107`)** | Live `s107_mask_email_cfg = null` until `107` runs |
| **Auth Leaked Password Protection** | N/A | **FAIL (owner Dashboard)** | Must be toggled ON in Staging Auth Dashboard |
| **Dependency Advisories (`npm audit`)** | `4` classified (`vite` Crit, `react-router` High, 2 Mod) | **NOT TESTED** | Major-upgrade branches pending approval (`package.json` protected) |
