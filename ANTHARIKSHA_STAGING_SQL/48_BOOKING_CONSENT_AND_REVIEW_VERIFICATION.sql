-- ============================================================================
-- CLASSIFICATION : READ-ONLY VERIFICATION (no BEGIN/COMMIT, no DDL, no DML)
-- SCRIPT         : 48_BOOKING_CONSENT_AND_REVIEW_VERIFICATION.sql
-- TARGET         : Staging after step 47. Safe to run read-only on PRODUCTION
--                  too (before any production change) to see whether the
--                  problems step 47 fixes are present there.
-- OUTPUT         : three result sets. They contain object names and counts only
--                  — no customer names, e-mails, phone numbers or account ids.
--   Query 1 — PASS/FAIL checks for step 47 (all PASS expected after step 47;
--             before step 47 the FAIL rows show which defects are live).
--   Query 2 — live policies and table grants on the affected tables.
--   Query 3 — data checks (counts only) the owner should review.
-- REQUIRES       : step 33 tables (booking_enquiries, booking_payments, ...).
-- ============================================================================

-- ── Query 1: step 47 checks ─────────────────────────────────────────────────
with
t11 as (
  select unnest(array['booking_enquiries','booking_travellers','booking_payments','invoices','booking_documents',
                      'cancellations','refunds','booking_status_history','email_events','spreadsheet_sync_jobs',
                      'business_invoice_settings']) as t
),
checks as (
  select '01' id, 'Booking/payment PII needs bookings.view (CMS analytics.view no longer enough)' chk,
         coalesce((select position('analytics' in p.prosrc) = 0 from pg_proc p
                   where p.oid = to_regprocedure('public.fn_can_view_ticketing()')), false) ok,
         'fn_can_view_ticketing body' detail
  union all
  select '02', 'bookings_admin_select limited to ticketing viewers',
         exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'bookings'
                 and policyname = 'bookings_admin_select' and qual like '%fn_can_view_ticketing%'),
         coalesce((select qual from pg_policies where schemaname = 'public' and tablename = 'bookings' and policyname = 'bookings_admin_select'), 'policy missing')
  union all
  select '03', 'No FOR ALL admin policy on booking_travellers / booking_documents (view-only staff cannot write)',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename in ('booking_travellers', 'booking_documents') and cmd = 'ALL'),
         (select count(*)::text || ' FOR ALL policies' from pg_policies where schemaname = 'public' and tablename in ('booking_travellers', 'booking_documents') and cmd = 'ALL')
  union all
  select '04', 'Customers cannot UPDATE their enquiry rows directly',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'booking_enquiries' and policyname = 'booking_enquiries_self_wa_update')
         and not has_table_privilege('authenticated', 'public.booking_enquiries', 'UPDATE'),
         'policy booking_enquiries_self_wa_update / UPDATE grant'
  union all
  select '05', 'Signed-in users have no INSERT/UPDATE/DELETE on booking tables (documents: INSERT only)',
         not exists (select 1 from t11 where to_regclass('public.' || t) is not null and (
                       (t <> 'booking_documents' and has_table_privilege('authenticated', 'public.' || t, 'INSERT'))
                       or has_table_privilege('authenticated', 'public.' || t, 'UPDATE')
                       or has_table_privilege('authenticated', 'public.' || t, 'DELETE'))),
         coalesce((select string_agg(t, ', ') from t11 where to_regclass('public.' || t) is not null and (
                       (t <> 'booking_documents' and has_table_privilege('authenticated', 'public.' || t, 'INSERT'))
                       or has_table_privilege('authenticated', 'public.' || t, 'UPDATE')
                       or has_table_privilege('authenticated', 'public.' || t, 'DELETE'))), 'none writable')
  union all
  select '06', 'Anonymous visitors have no access to booking tables',
         not exists (select 1 from t11 where to_regclass('public.' || t) is not null and (
                       has_table_privilege('anon', 'public.' || t, 'SELECT') or has_table_privilege('anon', 'public.' || t, 'INSERT')
                       or has_table_privilege('anon', 'public.' || t, 'UPDATE') or has_table_privilege('anon', 'public.' || t, 'DELETE'))),
         coalesce((select string_agg(t, ', ') from t11 where to_regclass('public.' || t) is not null and has_table_privilege('anon', 'public.' || t, 'SELECT')), 'no anon access')
  union all
  select '07', 'Signed-in users can still READ booking tables (My Bookings, admin views; RLS filters rows)',
         not exists (select 1 from t11 where to_regclass('public.' || t) is null or not has_table_privilege('authenticated', 'public.' || t, 'SELECT')),
         coalesce((select string_agg(t, ', ') from t11 where to_regclass('public.' || t) is null or not has_table_privilege('authenticated', 'public.' || t, 'SELECT')), 'all readable')
  union all
  select '08', 'Text length limits on enquiries and travellers',
         (select count(*) from pg_constraint where conname in ('booking_enquiries_text_limits_chk', 'booking_travellers_text_limits_chk')) = 2,
         (select count(*)::text || '/2 constraints' from pg_constraint where conname in ('booking_enquiries_text_limits_chk', 'booking_travellers_text_limits_chk'))
  union all
  select '09', 'Integrity triggers present and enabled (6)',
         (select count(*) from pg_trigger where not tgisinternal and tgenabled = 'O' and tgname in
            ('trg_booking_travellers_cap', 'trg_bookings_owner_consistency', 'trg_bookings_zz_credit_due',
             'trg_booking_payments_integrity', 'trg_cancellations_state_guard', 'trg_refunds_cumulative_cap')) = 6,
         (select count(*)::text || '/6 enabled' from pg_trigger where not tgisinternal and tgenabled = 'O' and tgname in
            ('trg_booking_travellers_cap', 'trg_bookings_owner_consistency', 'trg_bookings_zz_credit_due',
             'trg_booking_payments_integrity', 'trg_cancellations_state_guard', 'trg_refunds_cumulative_cap'))
  union all
  select '10', 'One live booking per enquiry; one reference per booking; one open cancellation per booking',
         (select count(*) from pg_indexes where schemaname = 'public' and indexname in
            ('bookings_source_enquiry_live_uidx', 'booking_payments_booking_reference_uidx', 'cancellations_one_open_per_booking_uidx')) = 3,
         (select count(*)::text || '/3 unique indexes' from pg_indexes where schemaname = 'public' and indexname in
            ('bookings_source_enquiry_live_uidx', 'booking_payments_booking_reference_uidx', 'cancellations_one_open_per_booking_uidx'))
  union all
  select '11', 'Enquiry guard keeps the RPC reference, forces the account e-mail and rate-limits',
         coalesce((select p.prosrc like '%AUDIT FIX BK-03%' and p.prosrc like '%AUDIT FIX BK-04%' and p.prosrc like '%AUDIT FIX BK-17: per-account rate limit%'
                   from pg_proc p where p.oid = to_regprocedure('public.fn_booking_enquiries_guard()')), false),
         'fn_booking_enquiries_guard markers'
  union all
  select '12', 'Account deletion not blocked by booking guards; staff cannot edit payment fields directly',
         coalesce((select p.prosrc like '%AUDIT FIX BK-07%' and p.prosrc like '%AUDIT FIX BK-09%'
                   from pg_proc p where p.oid = to_regprocedure('public.fn_bookings_guard()')), false),
         'fn_bookings_guard markers'
  union all
  select '13', 'Legacy submit_booking_with_coupon not callable from the browser',
         coalesce((select not has_function_privilege('anon', p, 'EXECUTE') and not has_function_privilege('authenticated', p, 'EXECUTE')
                   from to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') p
                   where p is not null), true),
         case when to_regprocedure('public.submit_booking_with_coupon(text,text,text,date,integer,text,text,text,text,uuid)') is null
              then 'function not present' else 'EXECUTE for anon/authenticated' end
  union all
  select '14', 'Returning customers can re-accept terms (consent upsert succeeds as a no-op)',
         exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'user_legal_acceptances' and cmd in ('UPDATE', 'ALL'))
         and has_table_privilege('authenticated', 'public.user_legal_acceptances', 'UPDATE'),
         coalesce((select string_agg(policyname || ':' || cmd, ', ') from pg_policies where schemaname = 'public' and tablename = 'user_legal_acceptances'), 'no policies')
  union all
  select '15', 'Consent records are write-once (trigger enabled)',
         exists (select 1 from pg_trigger where tgrelid = to_regclass('public.user_legal_acceptances')
                 and tgname = 'trg_legal_acceptances_write_once' and tgenabled = 'O'),
         'trg_legal_acceptances_write_once'
  union all
  select '16', 'Reviews: no direct admin UPDATE/DELETE (moderation goes through audited RPCs)',
         not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and cmd in ('UPDATE', 'DELETE', 'ALL')),
         coalesce((select string_agg(policyname || ':' || cmd, ', ') from pg_policies where schemaname = 'public' and tablename = 'testimonials' and cmd in ('UPDATE', 'DELETE', 'ALL')), 'none')
  union all
  select '17', 'Reviews: editorial INSERT policy present; public read policy present',
         exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_editorial_insert' and cmd = 'INSERT')
         and exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'testimonials' and policyname = 'testimonials_public_read'),
         'testimonials_editorial_insert / testimonials_public_read'
  union all
  select '18', 'Payment-reference review view runs with the caller''s rights and is hidden from anon',
         coalesce((select coalesce('security_invoker=true' = any(c.reloptions), false) and not has_table_privilege('anon', c.oid, 'SELECT')
                   from pg_class c where c.oid = to_regclass('public.booking_payment_reference_review')), false),
         'booking_payment_reference_review'
  union all
  select '19', 'At least 28 treks present',
         (select count(*) from public.treks) >= 28,
         (select count(*)::text || ' treks' from public.treks)
)
select id as check_id, chk as "check", case when ok then 'PASS' else 'FAIL' end as result, detail
from checks
order by id;

-- ── Query 2: live policies and grants on the affected tables ────────────────
select 'policy' as kind, tablename as table_name, policyname as name, cmd as command,
       array_to_string(roles, ',') as roles,
       left(regexp_replace(coalesce(qual, ''), '\s+', ' ', 'g'), 160) as using_expr,
       left(regexp_replace(coalesce(with_check, ''), '\s+', ' ', 'g'), 160) as check_expr
from pg_policies
where schemaname = 'public'
  and tablename in ('user_legal_acceptances', 'testimonials', 'bookings', 'booking_enquiries', 'booking_travellers', 'booking_documents')
union all
select 'grant', c.relname, r.rolname, null,
       array_to_string(array(select p from unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE']) p
                             where has_table_privilege(r.rolname, c.oid, p)), ','),
       null, null
from pg_class c
cross join (select rolname from pg_roles where rolname in ('anon', 'authenticated')) r
where c.relnamespace = 'public'::regnamespace
  and c.relname in ('user_legal_acceptances', 'testimonials', 'bookings', 'booking_enquiries', 'booking_travellers',
                    'booking_documents', 'booking_payments', 'invoices', 'cancellations', 'refunds')
order by 1, 2, 3;

-- ── Query 3: data checks (counts only) ──────────────────────────────────────
select 'bookings paid more than the amount due' as item,
       (select count(*) from public.bookings b
        where coalesce(b.total_paid_paise, 0) > coalesce(b.total_amount_paise, b.final_amount_paise, 0) + coalesce(b.tax_amount_paise, 0)
          and coalesce(b.total_amount_paise, b.final_amount_paise, 0) > 0)::integer as count,
       'Review each in the admin screen; record a refund or credit.' as action
union all
select 'bookings whose recorded refunds exceed the amount paid',
       (select count(*) from public.bookings b
        where (select coalesce(sum(r.refund_amount_paise), 0) from public.refunds r
               where r.booking_id = b.id and r.refund_status in ('approved', 'refund_processing', 'partially_refunded', 'refunded'))
              > coalesce(b.total_paid_paise, 0))::integer,
       'Finance review required (step 47 blocks new cases only).'
union all
select 'payment references used on more than one booking',
       (select count(*) from (select lower(btrim(p.payment_reference)) from public.booking_payments p
                              where p.verification_status not in ('voided', 'rejected') and p.payment_reference is not null
                              group by 1 having count(distinct p.booking_id) > 1) d)::integer,
       'Confirm each is one transfer covering several bookings.'
union all
select 'enquiries whose e-mail differs from the account e-mail',
       (select count(*) from public.booking_enquiries e join auth.users u on u.id = e.user_id
        where lower(btrim(e.customer_email)) <> lower(btrim(u.email)))::integer,
       'Older enquiries only; step 47 prevents new ones.'
union all
select 'enquiries converted into more than one live booking',
       (select count(*) from (select source_enquiry_id from public.bookings
                              where source_enquiry_id is not null and status <> 'cancelled'
                              group by 1 having count(*) > 1) d)::integer,
       'Must be 0 before step 47 can be applied.'
union all
select 'testimonials published without approval or permission',
       (select count(*) from public.testimonials
        where is_published and not (moderation_status = 'approved' and permission_granted))::integer,
       'Must be 0 (public read policy hides them; unpublish via moderation).';
