-- =============================================================================
-- REMEDIATION 08 — BACKFILL MISSING TREK IMAGES (STAGING ONLY)
-- =============================================================================
-- PREPARED FOR MANUAL REVIEW — NOT EXECUTED.
-- TARGET       : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- CAUSE        : Stage-1 DB seed populated 28 published `public.treks` rows
--                with `image IS NULL` (including `gokarna`, `kyatanamakki`,
--                `kudremukh`, `netravati`, `bandaje`, `kurinjal`, `dudhsagar`,
--                `meghalaya`, `himalayan-basecamp`, `manali`). When combined
--                with the old fallback `row.image || '/images/web/ridge-peak-1600.webp'`,
--                every destination reused the Kudremukh ridge image.
-- SAFETY       :
--   * Backfills ONLY where `image IS NULL OR btrim(image) = ''`.
--   * Existing non-null DB images (e.g. admin-set Drive URL on `tadiandamol`,
--     `gokarna-beachside-new-year-2027`, `gadaikallu`, `bandaje-ballalarayana-durga`)
--     are preserved completely untouched.
--   * Zero changes to price, availability, itinerary, coupons, or publication_status.
--   * Single atomic DO $$ block, zero temp tables, snapshot recorded before update.
-- ROLLBACK     : ANTHARIKSHA_STAGING_SQL/REMEDIATION/ROLLBACKS/08R_TREK_IMAGE_BACKFILL_ROLLBACK.sql
-- =============================================================================

begin;

create table if not exists public.catalogue_change_snapshots (
  id bigint generated always as identity primary key,
  change_set text not null,
  table_name text not null,
  row_id text not null,
  before_row jsonb,
  after_row jsonb,
  created_at timestamptz not null default now()
);
alter table public.catalogue_change_snapshots add column if not exists after_row jsonb;
alter table public.catalogue_change_snapshots enable row level security;
revoke all on table public.catalogue_change_snapshots from public, anon, authenticated;

do $$
declare
  r record;
  v_before jsonb;
  v_after jsonb;
  v_updated integer := 0;
begin
  if to_regclass('public.treks') is null then
    raise exception 'ABORTED (remediation 08): public.treks table is missing.';
  end if;

  for r in
    select * from (values
      ('kudremukh', '/images/web/ridge-peak-1600.webp'),
      ('kodachadri', '/images/web/hero-sunrise-1600.webp'),
      ('tadiandamol', '/images/web/green-ridge-1600.webp'),
      ('kumara-parvatha', '/images/web/kumara-valley-1600.webp'),
      ('netravati', '/images/web/cliff-mist-1600.webp'),
      ('skandagiri', '/images/web/sunset-trekker-1600.webp'),
      ('kunti-betta', '/images/web/activity-night-stars-1600.webp'),
      ('ettina-bhuja', '/images/web/cliff-summit-1600.webp'),
      ('mullayanagiri', '/images/web/blue-sky-ridge-1600.webp'),
      ('narasimha-parvatha', '/images/web/forest-stream-1600.webp'),
      ('gokarna', '/images/treks/gokarna.jpg'),
      ('bandaje', '/images/web/twin-falls-1600.webp'),
      ('kurinjal', '/images/web/mist-ridge-1600.webp'),
      ('ballalarayana-durga', '/images/web/mist-peak-1600.webp'),
      ('gangadikal', '/images/web/shola-creek-1600.webp'),
      ('valikunja', '/images/web/misty-trees-1600.webp'),
      ('seethabumi', '/images/web/trail-climb-1600.webp'),
      ('baba-budangiri', '/images/web/cta-mist-1600.webp'),
      ('kemmangundi-z-point', '/images/web/kalasa-front-view-1600.webp'),
      ('deviramma-betta', '/images/web/horanadu-temple-view-1600.webp'),
      ('kyatanamakki', '/images/web/activity-group-trek-1600.webp'),
      ('chikmagalur-backpacking', '/images/web/activity-camping-1600.webp'),
      ('coorg', '/images/web/river-crossing-1600.webp'),
      ('wayanad', '/images/destinations/kerala.jpg'),
      ('manali', '/images/treks/manali.jpg'),
      ('dudhsagar', '/images/treks/dudhsagar.jpg'),
      ('meghalaya', '/images/destinations/meghalaya.jpg'),
      ('himalayan-basecamp', '/images/treks/har-ki-dun.jpg'),
      ('merthi-gudda', '/images/web/green-ridge-1600.webp')
    ) as t(trek_id, img_path)
  loop
    select to_jsonb(tr) into v_before
      from public.treks tr
     where tr.id = r.trek_id
       and (tr.image is null or btrim(tr.image) = '');

    if v_before is not null then
      update public.treks
         set image = r.img_path,
             updated_at = now()
       where id = r.trek_id
         and (image is null or btrim(image) = '')
      returning to_jsonb(treks) into v_after;

      if v_after is not null then
        insert into public.catalogue_change_snapshots (change_set, table_name, row_id, before_row, after_row)
        select '08-trek-image-backfill', 'treks', r.trek_id, v_before, v_after
         where not exists (
           select 1 from public.catalogue_change_snapshots s
            where s.change_set = '08-trek-image-backfill' and s.table_name = 'treks' and s.row_id = r.trek_id
         );
        v_updated := v_updated + 1;
      end if;
    end if;
  end loop;

  raise notice 'REMEDIATION 08: backfilled % blank trek image column(s) cleanly.', v_updated;
end $$;

commit;
