-- =============================================================================
-- REMEDIATION 08R — ROLLBACK FOR 08_TREK_IMAGE_BACKFILL_FIX.sql (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET  : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- SAFETY  : Restores prior image values strictly when current row still matches
--           snapshot after_row (preserving any newer admin image edits).
-- =============================================================================

begin;

do $$
declare
  r_snap record;
  v_restored integer := 0;
begin
  if to_regclass('public.catalogue_change_snapshots') is null then
    raise notice 'REMEDIATION 08R: no snapshot table present — nothing to roll back.';
    return;
  end if;

  for r_snap in
    select id, row_id, before_row, after_row
      from public.catalogue_change_snapshots
     where change_set = '08-trek-image-backfill' and table_name = 'treks'
     order by id
  loop
    update public.treks
       set image = r_snap.before_row ->> 'image',
           updated_at = coalesce((r_snap.before_row ->> 'updated_at')::timestamptz, updated_at)
     where id = r_snap.row_id
       and to_jsonb(treks) = r_snap.after_row;
    if found then
      v_restored := v_restored + 1;
    end if;
  end loop;

  raise notice 'REMEDIATION 08R: restored % trek image column(s) from snapshot.', v_restored;
end $$;

commit;
