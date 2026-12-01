# Stage 5 Notes — Public CMS Architecture

- **Original Production-Targeted Reference:** [`ORIGINAL_SOURCE__20261126_stage5_public_cms_architecture.sql`](./ORIGINAL_SOURCE__20261126_stage5_public_cms_architecture.sql) (`nyeuhreixmpajemmhhwb` — DO NOT RUN).
- **Staging-Ready Candidate:** [`STAGE5_CMS_MIGRATION_STAGING.sql`](./STAGE5_CMS_MIGRATION_STAGING.sql) (`MIGRATION` — wrapped in `BEGIN..COMMIT` + Stage 1 prerequisite gate).
- **Status on Staging (`uygidabjpzbcmmgwnrku`):** `0/8` tables (**NOT YET APPLIED**).
- **Gate Condition:** Apply **after** Stage 4 completes and passes `03_STAGE_VERIFICATION/04_STAGE4_VERIFICATION.sql`, and after confirming `treks_stage5_slug_ready = true` in Stage 1–3 deep verification.
