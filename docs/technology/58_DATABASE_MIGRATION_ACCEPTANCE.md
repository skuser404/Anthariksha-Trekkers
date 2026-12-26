# 58 — Database Migration Acceptance Package

**Status:** Local package **`COMPLETE`** (`PG 17.8` parsed + PGlite verified + 7-marker gates on ALL 7 pending migrations); Hosted Staging execution **`BLOCKED`** (owner approval).

| # | Migration / Verify / Rollback | Objects Affected | Expected Change | Data-Loss Risk | TX Safe | Rerun Safe | PG 17.8 Parse |
|---:|---|---|---|---|:---:|:---:|:---:|
| 1 | `102A` / `102V` / (`102R`) | `fn_ops_evidence_plan_id(text)` | Removes fatal `chr(0)` call (`ERROR 54000`); **Phase 5 added explicit 7-marker Production abort gate** | None (pure helper) | YES | YES | **OK** (`6`/`1` stmts) |
| 2 | `104` / `104V` / `104R` | `testimonials`, `fn_testimonials_guard`, `submit_open_trek_review`, `moderate_trek_review`, `get_my_reviews`, `review_photos` | Drops wrapped body CHECKs, restores moderator revoke, hardens photo policies | None (`testimonials=1` preserved) | YES | YES | **OK** (`28`/`1`/`9`) |
| 3 | `105` / `105V` / `105R` | `certificate_batches`, `certificate_batch_items`, `admin_approve_certificate_batch` | Revokes broad `UPDATE`, adds guard trigger + `review_id` FK + valid-email check | None (`cert_batches=0`) | YES | YES | **OK** (`13`/`1`/`7`) |
| 4 | `106` / `106V` / `106R` | Canonical Step `68` 7-arg `customer_set_enquiry_contact_channel` | Drops draft 6-arg overload if any; pins `search_path` + grants on 7-arg RPC | None (`consent_events=0`) | YES | YES | **OK** (`8`/`1`/`4`) |
| 5 | `107` / `107V` / `107R` | `_mask_email_safe(text)` + 7 FK indexes | Resolves live Advisor `0011` (`WARN: function_search_path_mutable`) + adds 7 covering FK indexes | None | YES | YES | **OK** (`9`/`1`/`9`) |
| 6 | `108` / `108V` / `108R` | `coupon_redemptions`, `admin_diagnose_coupon(text)` | 2 CHECKs (`discount<=subtotal`, `final_math`), partial idx, admin-only diagnostics | None (`coupons=3`) | YES | YES | **OK** (`7`/`1`/`4`) |
| 7 | `109` / `109V` / `109R` | `email_campaign_recipients`, `group_communication_campaigns`, `email_events`, `refunds` | Adds `'processing'`, `claimed_at`, `updated_at`, `is_marketing`, `category`, `payment_id`+`'delivered'`/`'bounced'`, `trg_refunds_no_overrefund` | Rollback `109R` drops new columns (snapshot first) | YES | YES | **OK** (`13`/`1`/`11`) |

**Rollback inventory confirmed:** All 24 rollback scripts exist under `ANTHARIKSHA_STAGING_SQL/PENDING_EXECUTION/ROLLBACKS/` (`100R`–`109R` complete).
