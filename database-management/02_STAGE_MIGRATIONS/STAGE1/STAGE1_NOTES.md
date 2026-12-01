# Stage 1 Reference Notes

- **Original Source Copy:** [`ORIGINAL_SOURCE__SETUP_ALL.sql`](./ORIGINAL_SOURCE__SETUP_ALL.sql) (exact verbatim copy of `supabase/SETUP_ALL.sql`).
- **Status on Staging (`uygidabjpzbcmmgwnrku`):** **ALREADY APPLIED** (`16/16` tables, `2/2` functions, `28` treks).
- **Missing Migration File Note:** Stage 1 does not have a timestamped `supabase/migrations/YYYYMMDD_*.sql` file; it was consolidated from `11` historical patches (`supabase/schema.sql` through `supabase/schema_v11_trek_guidelines.sql`) into `supabase/SETUP_ALL.sql`.
- **Action:** **Do NOT re-run** `ORIGINAL_SOURCE__SETUP_ALL.sql`. Only run `03_STAGE_VERIFICATION/01_STAGE1_VERIFICATION.sql` (`READ_ONLY`) if individual Stage 1 verification is needed.
