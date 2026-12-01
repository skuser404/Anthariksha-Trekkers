# Stage 4 Notes — Privacy, Consent & Compliance

- **Original Production-Targeted Reference:** [`ORIGINAL_SOURCE__20261126_stage4_privacy_consent_compliance.sql`](./ORIGINAL_SOURCE__20261126_stage4_privacy_consent_compliance.sql) (`nyeuhreixmpajemmhhwb` — DO NOT RUN).
- **Staging-Ready Candidate:** [`STAGE4_PRIVACY_CONSENT_MIGRATION_STAGING.sql`](./STAGE4_PRIVACY_CONSENT_MIGRATION_STAGING.sql) (`MIGRATION` — wrapped in `BEGIN..COMMIT` + fail-fast Stage 1–3 preflight).
- **Status on Staging (`uygidabjpzbcmmgwnrku`):** `0/7` tables, `0/2` functions (**NOT YET APPLIED**).
- **Gate Condition:** Do **not** execute until `01_BASELINE/02_STAGE1_STAGE3_DEEP_VERIFICATION.sql` output is verified and owner gives explicit approval.
