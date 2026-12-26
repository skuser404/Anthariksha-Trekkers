-- ============================================================================
-- 109_PHASE2_BACKEND_SCHEMA_FIXES.sql  (STAGING ONLY — NOT FOR PRODUCTION)
-- Fixes verified Phase 2 schema-vs-Edge-Function mismatches:
--   1. email_campaign_recipients: add 'processing' to delivery_status CHECK,
--      plus claimed_at & updated_at columns required by atomic batch claim.
--   2. group_communication_campaigns: add is_marketing & category columns so
--      marketing suppression/consent checks never silently evaluate false.
--   3. email_events: add payment_id FK (+ partial index) and expand status
--      CHECK to include 'delivered' and 'bounced' for provider webhooks.
--   4. public.refunds: add cumulative over-refund guard trigger (FOR UPDATE
--      booking lock + sum of non-rejected refunds <= total_paid_paise).
-- Strictly idempotent, additive, and Production-refusing (7-marker gate).
-- ============================================================================

begin;

do $$
declare
  v_prod_markers int := 0;
begin
  select count(*) into v_prod_markers
  from pg_catalog.pg_class c
  join pg_catalog.pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public'
    and c.relname in (
      'attendance_audit',
      'attendance_logs',
      'extension_completion_logs',
      'institution_holidays',
      'rotation_extensions',
      'rotation_schedule_import_rows',
      'rotation_schedule_imports'
    );
  if v_prod_markers > 0 then
    raise exception 'ABORTED (step 109, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_markers;
  end if;
end $$;

-- 1. email_campaign_recipients: atomic claim status + timestamp columns
alter table public.email_campaign_recipients
  add column if not exists claimed_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

alter table public.email_campaign_recipients
  drop constraint if exists email_campaign_recipients_delivery_status_check;
alter table public.email_campaign_recipients
  add constraint email_campaign_recipients_delivery_status_check
  check (delivery_status in (
    'queued', 'processing', 'sent', 'delivered', 'bounced',
    'failed', 'pending_provider_config', 'skipped_invalid', 'unsubscribed'
  ));

-- 2. group_communication_campaigns: explicit persisted marketing flag
alter table public.group_communication_campaigns
  add column if not exists is_marketing boolean not null default false,
  add column if not exists category text;

-- 3. email_events: payment_id FK + webhook status values ('delivered', 'bounced')
alter table public.email_events
  add column if not exists payment_id uuid references public.booking_payments(id) on delete set null;

create index if not exists idx_email_events_payment_id_fk
  on public.email_events (payment_id)
  where payment_id is not null;

alter table public.email_events
  drop constraint if exists email_events_status_v2_chk;
alter table public.email_events
  drop constraint if exists email_events_status_check;
alter table public.email_events
  add constraint email_events_status_check
  check (status in (
    'queued', 'sent', 'delivered', 'bounced',
    'pending_provider_config', 'failed', 'skipped_invalid', 'suppressed'
  ));

-- 4. Cumulative refund overpayment guard (serializes per booking row)
create or replace function public.fn_refunds_guard_cumulative_total()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_paid_paise integer := 0;
  v_prior_paise integer := 0;
begin
  if new.refund_status = 'rejected' or coalesce(new.refund_amount_paise, 0) = 0 then
    return new;
  end if;

  select coalesce(total_paid_paise, 0) into v_paid_paise
  from public.bookings
  where id = new.booking_id
  for update;

  if not found then
    raise exception 'Booking not found for refund.' using errcode = 'P0002';
  end if;

  select coalesce(sum(r.refund_amount_paise), 0)::integer into v_prior_paise
  from public.refunds r
  where r.booking_id = new.booking_id
    and r.refund_status <> 'rejected'
    and (tg_op = 'INSERT' or r.id <> new.id);

  if (v_prior_paise + new.refund_amount_paise) > v_paid_paise then
    raise exception 'Cumulative refund (% paise) exceeds total paid (% paise).',
      (v_prior_paise + new.refund_amount_paise), v_paid_paise
      using errcode = '22023';
  end if;

  return new;
end;
$$;

revoke all on function public.fn_refunds_guard_cumulative_total() from public, anon, authenticated;

drop trigger if exists trg_refunds_no_overrefund on public.refunds;
create trigger trg_refunds_no_overrefund
  before insert or update of refund_amount_paise, refund_status, booking_id
  on public.refunds
  for each row
  execute function public.fn_refunds_guard_cumulative_total();

notify pgrst, 'reload schema';

commit;
