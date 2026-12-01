# Stage 6 Notes — Enterprise Admin Control Centre

- **Original Production-Targeted Reference:** [`ORIGINAL_SOURCE__20261126_stage6_enterprise_admin_control_centre.sql`](./ORIGINAL_SOURCE__20261126_stage6_enterprise_admin_control_centre.sql) (`nyeuhreixmpajemmhhwb` — DO NOT RUN).
- **Staging-Ready Candidate:** [`STAGE6_ADMIN_MIGRATION_STAGING.sql`](./STAGE6_ADMIN_MIGRATION_STAGING.sql) (`MIGRATION` — wrapped in `BEGIN..COMMIT` + strict 36-table Stage 1–5 preflight).
- **Status on Staging (`uygidabjpzbcmmgwnrku`):** `0/13` tables, `0/9` functions (**NOT YET APPLIED**).
- **Hard Dependency:** Stage 6 drops and splits policies across **Stage 4 and Stage 5 tables**. Both Stage 4 and Stage 5 **MUST** pass verification before Stage 6 can run, and `05_SECURITY_AUDIT/LEAST_PRIVILEGE_REMEDIATION.sql` must follow after capturing `05_SECURITY_AUDIT/RLS_SECURITY_AUDIT.sql`.
