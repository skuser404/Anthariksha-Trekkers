# Pending Staging SQL Execution Folder

Contains **only** genuinely pending Staging SQL migrations, read-only status preflights (`S00`, `S01`, `S02`), and unexecuted verification scripts for **Anthariksha Trekkers Staging ONLY**.

- **Forward Scripts (31 files):** Read-only checks (`S00`–`S02`), security/data fixes (`65`, `54`, `64`), pending verifications (`53`, `63`, `69`, `71`, `73`, `75`, `77`), remediation (`78`–`83`), NY27 & Certificates (`90`–`95`), Enterprise Reviews (`96`–`97`), and deferred Payments (`60`–`61`).
- **`ROLLBACKS/` (12 files):** Rollback scripts (`*R_*.sql`) kept strictly separate from forward execution.
- **Excluded (left in parent `ANTHARIKSHA_STAGING_SQL/`):** Already-executed steps (`01`–`21`, `23`–`31`, `33`–`52`, `55`–`56`, `62`, `66`–`68`, `70`, `72`, `74`, `76`), unknown/unprobed steps (`22`, `32`), superseded Gemini SQL (`84`, `84R`, `85`), and held `p2_research_seed/`.

See [`docs/implementation/FINAL_PENDING_WORK/04_SQL_EXECUTION_ORDER.md`](../../docs/implementation/FINAL_PENDING_WORK/04_SQL_EXECUTION_ORDER.md) for the exact step-by-step execution sequence.
