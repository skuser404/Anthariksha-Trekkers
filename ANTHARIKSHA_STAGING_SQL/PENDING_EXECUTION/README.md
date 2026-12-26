# Pending Staging SQL Execution Folder

Contains **only** genuinely pending Staging SQL migrations, read-only status preflights (`S00`, `S01`, `S02`), and unexecuted verification scripts for **Anthariksha Trekkers Staging ONLY**.

- **Note (updated 2026-12-22):** Folder now also holds Steps `98`–`106` (including `102A`, `103` executed on Staging, `104` guard/body parity, `105` certificate batch approval lockdown, and `106` variant enquiry contact-channel consent RPC). Inspect folder listing directly for authoritative file count; always keep `ROLLBACKS/` separate from forward execution.
- **Excluded (left in parent `ANTHARIKSHA_STAGING_SQL/`):** Already-executed steps (`01`–`21`, `23`–`31`, `33`–`52`, `55`–`56`, `62`, `66`–`68`, `70`, `72`, `74`, `76`), unknown/unprobed steps (`22`, `32`), superseded Gemini SQL (`84`, `84R`, `85`), and held `p2_research_seed/`.

See [`docs/implementation/FINAL_PENDING_WORK/04_SQL_EXECUTION_ORDER.md`](../../docs/implementation/FINAL_PENDING_WORK/04_SQL_EXECUTION_ORDER.md) for the exact step-by-step execution sequence.
