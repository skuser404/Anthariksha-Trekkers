-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION FOR STEP 84 (STAGING ONLY)
-- SCRIPT         : 85_NY27_VARIANTS_CERTIFICATES_BATCHES_VERIFICATION.sql
-- TARGET         : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- ============================================================================

select
  (select count(*) >= 28 from public.treks) as core_treks_preserved,
  exists (select 1 from public.treks where id = 'kudremukh-new-year-2027' and price = 6499 and offer_price = 3549) as kudremukh_ny27_ok,
  exists (select 1 from public.treks where id = 'kyatanamakki-new-year-2027' and price = 5999 and offer_price = 3499) as kyatanamakki_ny27_ok,
  exists (select 1 from public.coupons where code = 'ATNEWYEAR2027' and 'kudremukh-new-year-2027' = any(eligible_destinations) and 'kyatanamakki-new-year-2027' = any(eligible_destinations) and not ('tadiandamol' = any(eligible_destinations))) as atnewyear2027_scoped_ok,
  to_regclass('public.trek_certificates') is not null as certificates_table_present,
  to_regprocedure('public.preview_booking_pricing_variant(text,integer,text,text,text,date)') is not null as variant_quote_rpc_present,
  to_regprocedure('public.admin_issue_trek_certificate(uuid,text,text)') is not null as issue_cert_rpc_present,
  to_regprocedure('public.verify_trek_certificate(text)') is not null as verify_cert_rpc_present,
  to_regprocedure('public.admin_create_trek_batch(text,text,date,date)') is not null as create_batch_rpc_present;
