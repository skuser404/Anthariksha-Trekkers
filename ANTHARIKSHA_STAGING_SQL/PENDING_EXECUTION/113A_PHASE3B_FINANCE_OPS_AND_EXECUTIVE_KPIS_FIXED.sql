-- =============================================================================
-- STEP 113A — Phase 3B / Phase 4 Business Operations, Financial Management (Corrected Column Fix),
--            Departure Profitability, Executive KPIs, Permits & Notifications
-- =============================================================================
-- TARGET        : Anthariksha Trekkers STAGING ONLY (uygidabjpzbcmmgwnrku)
-- PREPARED FOR OWNER REVIEW — DO NOT AUTO-EXECUTE ON ANY HOSTED DATABASE.
-- DEPENDS ON    : Steps 15, 33, 35, 55, 60, 68, 72, 74, 99, 112 committed.
-- VERIFY        : 113AV_PHASE3B_FINANCE_OPS_VERIFICATION.sql
-- ROLLBACK      : ROLLBACKS/113AR_PHASE3B_FINANCE_OPS_ROLLBACK.sql
-- SUPERSEDES    : 113_PHASE3B_FINANCE_OPS_AND_EXECUTIVE_KPIS.sql (preserved untouched)
-- ROOT CAUSE FIX: public.admin_permissions uses super_admin_grant_only (NOT is_sensitive).
--
-- DESIGN NOTES:
--   * Reuses existing public.treks, trek_departures, bookings, booking_enquiries,
--     booking_payments, payment_gateway_orders, cancellations, refunds,
--     trek_permits, customer_grievances, customer_support_notes,
--     customer_notifications, staff_notifications, and audit_log.
--   * Does NOT invent tax rates, accounting treatments, or employee identities.
--   * Enforces separation of duties: expense creator cannot approve own expense
--     (except audited super_admin override when explicitly needed).
-- =============================================================================

begin;

-- ── 0. STAGING IDENTITY & PREREQUISITE GATE (7-marker Production abort) ──────
do $$
declare
  v_prod_cnt integer;
begin
  select count(*) into v_prod_cnt
  from pg_catalog.unnest(array[
    'attendance_audit', 'attendance_logs', 'extension_completion_logs', 'institution_holidays',
    'rotation_extensions', 'rotation_schedule_import_rows', 'rotation_schedule_imports'
  ]) t
  where pg_catalog.to_regclass('public.' || t) is not null;
  if v_prod_cnt > 0 then
    raise exception 'ABORTED (step 113, zero changes): detected % Production-only marker table(s). Run on Staging only.', v_prod_cnt;
  end if;

  if pg_catalog.to_regclass('public.admin_permissions') is null
     or pg_catalog.to_regclass('public.admin_role_permissions') is null
     or pg_catalog.to_regclass('public.treks') is null
     or pg_catalog.to_regclass('public.trek_departures') is null
     or pg_catalog.to_regclass('public.bookings') is null
     or pg_catalog.to_regclass('public.booking_payments') is null
     or pg_catalog.to_regclass('public.refunds') is null
     or pg_catalog.to_regclass('public.trek_permits') is null
     or pg_catalog.to_regclass('public.audit_log') is null then
    raise exception 'ABORTED (step 113, zero changes): required prerequisite tables are missing.';
  end if;

  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'admin_permissions' and column_name = 'super_admin_grant_only'
  ) then
    raise exception 'ABORTED (step 113A, zero changes): public.admin_permissions.super_admin_grant_only column missing.';
  end if;

  if pg_catalog.to_regprocedure('public.admin_session_valid()') is null
     or pg_catalog.to_regprocedure('public.admin_mfa_satisfied()') is null
     or pg_catalog.to_regprocedure('public.has_admin_permission(text,text)') is null
     or pg_catalog.to_regprocedure('public.has_admin_role(text[])') is null
     or pg_catalog.to_regprocedure('public.fn_can_manage_trek_operations()') is null then
    raise exception 'ABORTED (step 113, zero changes): required authorization helper functions are missing.';
  end if;
end $$;

-- ── 1. LEAST-PRIVILEGE FINANCIAL PERMISSIONS (Separation of Duties) ──────────
insert into public.admin_permissions (permission_key, module, action, description, super_admin_grant_only)
values
  ('finance.view',      'finance', 'view',      'View revenue snapshots, expenses and departure profitability', false),
  ('finance.create',    'finance', 'create',    'Create draft/submitted expense records', false),
  ('finance.edit',      'finance', 'edit',      'Edit unapproved expense records', false),
  ('finance.approve',   'finance', 'approve',   'Approve or reject submitted expenses (requires MFA)', true),
  ('finance.export',    'finance', 'export',    'Export financial statements and ledgers (requires MFA)', true),
  ('finance.configure', 'finance', 'configure', 'Manage configurable expense categories (requires MFA)', true)
on conflict (permission_key) do nothing;

insert into public.admin_role_permissions (role_key, permission_key)
values
  ('super_admin',       'finance.view'),
  ('super_admin',       'finance.create'),
  ('super_admin',       'finance.edit'),
  ('super_admin',       'finance.approve'),
  ('super_admin',       'finance.export'),
  ('super_admin',       'finance.configure'),
  ('finance_admin',     'finance.view'),
  ('finance_admin',     'finance.create'),
  ('finance_admin',     'finance.edit'),
  ('finance_admin',     'finance.export'),
  ('read_only_auditor', 'finance.view')
on conflict do nothing;

create or replace function public.has_finance_permission(p_action text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
  select auth.uid() is not null
     and public.admin_session_valid()
     and (
       case
         when p_action = 'view' then public.has_admin_permission('finance', 'view')
         when p_action in ('create', 'edit', 'approve', 'export', 'configure') then
           public.admin_mfa_satisfied() and public.has_admin_permission('finance', p_action)
         else false
       end
     );
$$;

revoke all on function public.has_finance_permission(text) from public, anon;
grant execute on function public.has_finance_permission(text) to authenticated;

-- ── 2. CONFIGURABLE EXPENSE CATEGORIES & AUDITED EXPENSE REGISTER ────────────
create table if not exists public.expense_categories (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z][a-z0-9_]{2,48}$'),
  label text not null check (char_length(btrim(label)) between 2 and 80),
  description text check (description is null or char_length(description) <= 300),
  requires_receipt boolean not null default false,
  is_active boolean not null default true,
  sort_order integer not null default 50 check (sort_order between 0 and 1000),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

insert into public.expense_categories (code, label, description, requires_receipt, sort_order)
values
  ('transport',          'Transport & Fleet',       'Bus, tempo traveller, fuel, toll and local jeep charges', true, 10),
  ('guide_lead',         'Guides & Trek Leads',     'Trek lead payouts, local trail guides and sweepers', false, 20),
  ('forest_permit',      'Forest & Entry Permits',  'Official entry tickets, forest permits and parking fees', true, 30),
  ('homestay_stay',      'Homestay & Camping',      'Homestay stays, tents, sleeping gear and campsite fees', true, 40),
  ('food_catering',      'Food & Hydration',        'Breakfast, packed trail lunch, dinner and tea', false, 50),
  ('equipment_gear',     'Equipment & Safety Gear', 'First-aid kits, radios, headlamps and headlamps/ropes', true, 60),
  ('gateway_fee',        'Payment Gateway Fees',    'Actual processor fees deducted on verified transactions', true, 70),
  ('marketing_campaign', 'Marketing & Campaigns',   'Approved campaign-specific operational expenses', true, 80),
  ('misc_operations',    'Miscellaneous Ops',       'Other documented departure operating expenses', false, 90)
on conflict (code) do nothing;

create table if not exists public.trek_expenses (
  id uuid primary key default gen_random_uuid(),
  expense_ref text not null unique,
  category_id uuid not null references public.expense_categories(id) on delete restrict,
  description text not null check (char_length(btrim(description)) between 3 and 300),
  amount_paise integer not null check (amount_paise > 0 and amount_paise <= 500000000),
  expense_date date not null default current_date,
  trek_id text references public.treks(id) on delete set null,
  departure_id uuid references public.trek_departures(id) on delete set null,
  vendor_name text check (vendor_name is null or char_length(vendor_name) <= 120),
  payment_status text not null default 'pending' check (payment_status in ('pending', 'paid', 'reimbursed', 'voided')),
  payment_reference text check (payment_reference is null or char_length(payment_reference) <= 120),
  approval_status text not null default 'submitted' check (approval_status in ('draft', 'submitted', 'approved', 'rejected')),
  receipt_document_ref text check (receipt_document_ref is null or char_length(receipt_document_ref) <= 240),
  is_allocated boolean not null default false,
  recorded_by uuid not null references auth.users(id) on delete restrict,
  approved_by uuid references auth.users(id) on delete set null,
  approved_at timestamptz,
  rejection_reason text check (rejection_reason is null or char_length(rejection_reason) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_trek_expenses_date on public.trek_expenses (expense_date desc);
create index if not exists idx_trek_expenses_dep on public.trek_expenses (departure_id, approval_status);
create index if not exists idx_trek_expenses_trek on public.trek_expenses (trek_id, approval_status);

alter table public.expense_categories enable row level security;
alter table public.trek_expenses enable row level security;

revoke all on table public.expense_categories, public.trek_expenses from public, anon, authenticated;
grant select on table public.expense_categories, public.trek_expenses to authenticated;
grant all on table public.expense_categories, public.trek_expenses to service_role;

drop policy if exists expense_categories_read on public.expense_categories;
create policy expense_categories_read on public.expense_categories
  for select to authenticated
  using (public.has_finance_permission('view'));

drop policy if exists trek_expenses_read on public.trek_expenses;
create policy trek_expenses_read on public.trek_expenses
  for select to authenticated
  using (public.has_finance_permission('view'));

create or replace function public.admin_save_expense_category(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_code text := lower(btrim(coalesce(p_payload ->> 'code', '')));
  v_label text := btrim(coalesce(p_payload ->> 'label', ''));
  v_desc text := nullif(btrim(coalesce(p_payload ->> 'description', '')), '');
  v_req boolean := coalesce((p_payload ->> 'requires_receipt')::boolean, false);
  v_active boolean := coalesce((p_payload ->> 'is_active')::boolean, true);
  v_sort_raw text := nullif(btrim(coalesce(p_payload ->> 'sort_order', '')), '');
  v_sort integer := 50;
  v_id uuid;
begin
  if not public.has_finance_permission('configure') then
    raise exception 'Permission denied: MFA-verified finance.configure required.' using errcode = '42501';
  end if;
  if v_code !~ '^[a-z][a-z0-9_]{2,48}$' then
    raise exception 'Invalid category code (lowercase letters, digits, underscores; 3-49 chars).' using errcode = '22023';
  end if;
  if char_length(v_label) < 2 or char_length(v_label) > 80 then
    raise exception 'Category label must be 2 to 80 characters.' using errcode = '22023';
  end if;
  if v_sort_raw is not null then
    if v_sort_raw !~ '^\d{1,4}$' or v_sort_raw::integer > 1000 then
      raise exception 'Sort order must be between 0 and 1000.' using errcode = '22023';
    end if;
    v_sort := v_sort_raw::integer;
  end if;

  insert into public.expense_categories (code, label, description, requires_receipt, is_active, sort_order, created_by, updated_at)
  values (v_code, v_label, v_desc, v_req, v_active, v_sort, auth.uid(), now())
  on conflict (code) do update
    set label = excluded.label,
        description = excluded.description,
        requires_receipt = excluded.requires_receipt,
        is_active = excluded.is_active,
        sort_order = excluded.sort_order,
        updated_at = now()
  returning id into v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (auth.uid(), 'finance.save_expense_category', 'expense_categories', v_id::text,
          jsonb_build_object('code', v_code, 'is_active', v_active, 'requires_receipt', v_req));

  return jsonb_build_object('ok', true, 'id', v_id, 'code', v_code);
end;
$$;

create or replace function public.admin_upsert_expense(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_id_raw text := nullif(btrim(coalesce(p_payload ->> 'id', '')), '');
  v_id uuid;
  v_existing public.trek_expenses%rowtype;
  v_cat_id_raw text := nullif(btrim(coalesce(p_payload ->> 'category_id', '')), '');
  v_cat public.expense_categories%rowtype;
  v_desc text := btrim(coalesce(p_payload ->> 'description', ''));
  v_amt_raw text := btrim(coalesce(p_payload ->> 'amount_paise', ''));
  v_amt integer;
  v_date_raw text := nullif(btrim(coalesce(p_payload ->> 'expense_date', '')), '');
  v_date date := current_date;
  v_dep_raw text := nullif(btrim(coalesce(p_payload ->> 'departure_id', '')), '');
  v_dep_id uuid;
  v_trek_id text := nullif(btrim(coalesce(p_payload ->> 'trek_id', '')), '');
  v_vendor text := nullif(btrim(coalesce(p_payload ->> 'vendor_name', '')), '');
  v_pay_status text := lower(btrim(coalesce(p_payload ->> 'payment_status', 'pending')));
  v_pay_ref text := nullif(btrim(coalesce(p_payload ->> 'payment_reference', '')), '');
  v_app_status text := lower(btrim(coalesce(p_payload ->> 'approval_status', 'submitted')));
  v_receipt text := nullif(btrim(coalesce(p_payload ->> 'receipt_document_ref', '')), '');
  v_allocated boolean := coalesce((p_payload ->> 'is_allocated')::boolean, false);
  v_ref text;
begin
  if v_id_raw is not null then
    if not public.has_finance_permission('edit') then
      raise exception 'Permission denied: MFA-verified finance.edit required.' using errcode = '42501';
    end if;
    if v_id_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid expense id.' using errcode = '22023';
    end if;
    v_id := v_id_raw::uuid;
    select * into v_existing from public.trek_expenses where id = v_id for update;
    if not found then
      raise exception 'Expense record not found.' using errcode = 'P0002';
    end if;
    if v_existing.approval_status = 'approved' then
      raise exception 'Approved expenses are locked and cannot be edited.' using errcode = '22023';
    end if;
  else
    if not public.has_finance_permission('create') then
      raise exception 'Permission denied: MFA-verified finance.create required.' using errcode = '42501';
    end if;
  end if;

  if v_cat_id_raw is null or v_cat_id_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Valid category_id (UUID) is required.' using errcode = '22023';
  end if;
  select * into v_cat from public.expense_categories where id = v_cat_id_raw::uuid and is_active = true;
  if not found then
    raise exception 'Active expense category not found.' using errcode = '22023';
  end if;
  if char_length(v_desc) < 3 or char_length(v_desc) > 300 then
    raise exception 'Description must be 3 to 300 characters.' using errcode = '22023';
  end if;
  if v_amt_raw !~ '^\d{1,9}$' or v_amt_raw::bigint <= 0 or v_amt_raw::bigint > 500000000 then
    raise exception 'Expense amount_paise must be between 1 and 500000000.' using errcode = '22023';
  end if;
  v_amt := v_amt_raw::integer;
  if v_date_raw is not null then
    begin
      v_date := v_date_raw::date;
    exception when others then
      raise exception 'Invalid expense_date.' using errcode = '22023';
    end;
  end if;
  if v_dep_raw is not null then
    if v_dep_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      raise exception 'Invalid departure_id format.' using errcode = '22023';
    end if;
    v_dep_id := v_dep_raw::uuid;
  end if;
  if v_pay_status not in ('pending', 'paid', 'reimbursed', 'voided') then
    raise exception 'Invalid payment_status.' using errcode = '22023';
  end if;
  -- Clients may only save draft or submitted; approval requires admin_decide_expense().
  if v_app_status not in ('draft', 'submitted') then
    raise exception 'Expenses cannot be self-approved; save as draft or submitted.' using errcode = '22023';
  end if;
  if v_cat.requires_receipt and v_app_status = 'submitted' and v_receipt is null then
    raise exception 'Category "%" requires a supporting document reference before submission.', v_cat.label using errcode = '22023';
  end if;
  if v_receipt is not null and v_receipt ~* '^https?://' then
    raise exception 'Use a private storage reference for receipts, not a public URL.' using errcode = '22023';
  end if;

  if v_id is null then
    v_ref := 'AT-EXP-' || to_char(now() at time zone 'UTC', 'YYYYMM') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    insert into public.trek_expenses (
      expense_ref, category_id, description, amount_paise, expense_date, trek_id, departure_id,
      vendor_name, payment_status, payment_reference, approval_status, receipt_document_ref,
      is_allocated, recorded_by
    ) values (
      v_ref, v_cat.id, v_desc, v_amt, v_date, v_trek_id, v_dep_id,
      v_vendor, v_pay_status, v_pay_ref, v_app_status, v_receipt,
      v_allocated, auth.uid()
    )
    returning id into v_id;

    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (auth.uid(), 'finance.create_expense', 'trek_expenses', v_id::text,
            jsonb_build_object('expense_ref', v_ref, 'amount_paise', v_amt, 'category', v_cat.code, 'approval_status', v_app_status));
  else
    update public.trek_expenses
    set category_id = v_cat.id,
        description = v_desc,
        amount_paise = v_amt,
        expense_date = v_date,
        trek_id = v_trek_id,
        departure_id = v_dep_id,
        vendor_name = v_vendor,
        payment_status = v_pay_status,
        payment_reference = v_pay_ref,
        approval_status = v_app_status,
        receipt_document_ref = v_receipt,
        is_allocated = v_allocated,
        rejection_reason = null,
        updated_at = now()
    where id = v_id
    returning expense_ref into v_ref;

    insert into public.audit_log (actor, action, entity, entity_id, meta)
    values (auth.uid(), 'finance.edit_expense', 'trek_expenses', v_id::text,
            jsonb_build_object('expense_ref', v_ref, 'amount_paise', v_amt, 'category', v_cat.code, 'approval_status', v_app_status));
  end if;

  return jsonb_build_object('ok', true, 'id', v_id, 'expense_ref', v_ref, 'approval_status', v_app_status);
end;
$$;

create or replace function public.admin_decide_expense(
  p_expense_id uuid,
  p_decision text,
  p_reason text default null
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_row public.trek_expenses%rowtype;
  v_self_override boolean := false;
begin
  if not public.has_finance_permission('approve') then
    raise exception 'Permission denied: MFA-verified finance.approve required.' using errcode = '42501';
  end if;
  if p_decision not in ('approved', 'rejected') then
    raise exception 'Decision must be approved or rejected.' using errcode = '22023';
  end if;
  if p_decision = 'rejected' and char_length(btrim(coalesce(p_reason, ''))) < 3 then
    raise exception 'A rejection reason (at least 3 characters) is required.' using errcode = '22023';
  end if;

  select * into v_row from public.trek_expenses where id = p_expense_id for update;
  if not found then
    raise exception 'Expense record not found.' using errcode = 'P0002';
  end if;
  if v_row.approval_status not in ('submitted', 'draft') then
    raise exception 'Expense has already been finalized with status %.', v_row.approval_status using errcode = '22023';
  end if;
  if v_row.recorded_by = auth.uid() then
    if not public.has_admin_role(array['super_admin']) then
      raise exception 'Separation of duties: you cannot approve or reject an expense you recorded.' using errcode = '42501';
    end if;
    v_self_override := true;
  end if;

  update public.trek_expenses
  set approval_status = p_decision,
      approved_by = auth.uid(),
      approved_at = now(),
      rejection_reason = case when p_decision = 'rejected' then btrim(p_reason) else null end,
      updated_at = now()
  where id = p_expense_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (auth.uid(), 'finance.decide_expense', 'trek_expenses', p_expense_id::text,
          jsonb_build_object(
            'expense_ref', v_row.expense_ref,
            'decision', p_decision,
            'amount_paise', v_row.amount_paise,
            'self_approval_super_admin', v_self_override
          ));

  return jsonb_build_object('ok', true, 'id', p_expense_id, 'approval_status', p_decision, 'self_approval_super_admin', v_self_override);
end;
$$;

revoke all on function public.admin_save_expense_category(jsonb) from public, anon;
revoke all on function public.admin_upsert_expense(jsonb) from public, anon;
revoke all on function public.admin_decide_expense(uuid, text, text) from public, anon;
grant execute on function public.admin_save_expense_category(jsonb) to authenticated;
grant execute on function public.admin_upsert_expense(jsonb) to authenticated;
grant execute on function public.admin_decide_expense(uuid, text, text) to authenticated;

-- ── 3. DEPARTURE-LEVEL PROFITABILITY RPC (Cash Flow ≠ Profitability) ─────────
create or replace function public.admin_departure_profitability(
  p_from date default null,
  p_to date default null,
  p_trek_id text default null,
  p_departure_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_rows jsonb;
begin
  if not public.has_finance_permission('view') then
    raise exception 'Permission denied: finance.view required.' using errcode = '42501';
  end if;

  with dep_scope as (
    select d.id, d.trek_id, d.departure_date, d.status, t.name as trek_name
    from public.trek_departures d
    left join public.treks t on t.id = d.trek_id
    where (p_from is null or d.departure_date >= p_from)
      and (p_to is null or d.departure_date <= p_to)
      and (p_trek_id is null or d.trek_id = p_trek_id)
      and (p_departure_id is null or d.id = p_departure_id)
  ),
  bk_agg as (
    select
      b.trek_id,
      b.trek_date,
      count(*) filter (where b.status <> 'cancelled')::integer as active_bookings,
      coalesce(sum(coalesce(b.party_size, 1)) filter (where b.status <> 'cancelled'), 0)::integer as participants,
      coalesce(sum(coalesce(b.total_amount_paise, b.final_amount_paise, 0)) filter (where b.status <> 'cancelled'), 0)::bigint as gross_booking_value_paise,
      coalesce(sum(coalesce(b.discount_paise, 0)) filter (where b.status <> 'cancelled'), 0)::bigint as discounts_paise,
      coalesce(sum(coalesce(b.total_paid_paise, 0)) filter (where b.status <> 'cancelled'), 0)::bigint as collected_cash_paise,
      coalesce(sum(coalesce(b.outstanding_paise, 0)) filter (where b.status <> 'cancelled'), 0)::bigint as pending_collections_paise,
      coalesce(sum(coalesce(rf.refund_paise, 0)), 0)::bigint as refunds_paise
    from public.bookings b
    left join (
      select booking_id, sum(refund_amount_paise)::bigint as refund_paise
      from public.refunds
      where refund_status in ('partially_refunded', 'refunded')
      group by booking_id
    ) rf on rf.booking_id = b.id
    group by b.trek_id, b.trek_date
  ),
  exp_agg as (
    select
      e.departure_id,
      coalesce(sum(e.amount_paise) filter (where e.approval_status = 'approved' and not e.is_allocated and ec.code <> 'gateway_fee'), 0)::bigint as direct_expenses_paise,
      coalesce(sum(e.amount_paise) filter (where e.approval_status = 'approved' and ec.code = 'gateway_fee'), 0)::bigint as gateway_fees_paise,
      coalesce(sum(e.amount_paise) filter (where e.approval_status = 'approved' and e.is_allocated and ec.code <> 'gateway_fee'), 0)::bigint as allocated_expenses_paise,
      coalesce(sum(e.amount_paise) filter (where e.approval_status in ('draft', 'submitted')), 0)::bigint as unapproved_expenses_paise
    from public.trek_expenses e
    join public.expense_categories ec on ec.id = e.category_id
    where e.departure_id is not null
    group by e.departure_id
  ),
  calc as (
    select
      ds.id as departure_id,
      ds.trek_id,
      coalesce(ds.trek_name, ds.trek_id) as trek_name,
      ds.departure_date,
      ds.status,
      coalesce(b.active_bookings, 0) as active_bookings,
      coalesce(b.participants, 0) as participants,
      coalesce(b.gross_booking_value_paise, 0) as gross_booking_value_paise,
      coalesce(b.discounts_paise, 0) as discounts_paise,
      coalesce(b.collected_cash_paise, 0) as collected_cash_paise,
      coalesce(b.pending_collections_paise, 0) as pending_collections_paise,
      coalesce(b.refunds_paise, 0) as refunds_paise,
      coalesce(x.direct_expenses_paise, 0) as direct_expenses_paise,
      coalesce(x.gateway_fees_paise, 0) as gateway_fees_paise,
      coalesce(x.allocated_expenses_paise, 0) as allocated_expenses_paise,
      coalesce(x.unapproved_expenses_paise, 0) as unapproved_expenses_paise,
      (coalesce(b.gross_booking_value_paise, 0) - coalesce(b.discounts_paise, 0) - coalesce(b.refunds_paise, 0)) as net_revenue_paise,
      (coalesce(x.direct_expenses_paise, 0) + coalesce(x.gateway_fees_paise, 0) + coalesce(x.allocated_expenses_paise, 0)) as total_approved_expenses_paise
    from dep_scope ds
    left join bk_agg b on b.trek_id = ds.trek_id and b.trek_date = ds.departure_date
    left join exp_agg x on x.departure_id = ds.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'departure_id', departure_id,
    'trek_id', trek_id,
    'trek_name', trek_name,
    'departure_date', departure_date,
    'status', status,
    'active_bookings', active_bookings,
    'participants', participants,
    'gross_booking_value_paise', gross_booking_value_paise,
    'discounts_paise', discounts_paise,
    'collected_cash_paise', collected_cash_paise,
    'pending_collections_paise', pending_collections_paise,
    'refunds_paise', refunds_paise,
    'direct_expenses_paise', direct_expenses_paise,
    'gateway_fees_paise', gateway_fees_paise,
    'allocated_expenses_paise', allocated_expenses_paise,
    'unapproved_expenses_paise', unapproved_expenses_paise,
    'net_revenue_paise', net_revenue_paise,
    'net_operating_contribution_paise', (net_revenue_paise - total_approved_expenses_paise),
    'net_cash_flow_paise', (collected_cash_paise - refunds_paise - total_approved_expenses_paise),
    'profit_margin_pct', case when net_revenue_paise > 0 then round(((net_revenue_paise - total_approved_expenses_paise)::numeric * 100.0) / net_revenue_paise, 2) else null end
  ) order by departure_date desc), '[]'::jsonb)
  into v_rows
  from calc;

  return jsonb_build_object(
    'ok', true,
    'period', jsonb_build_object('from', p_from, 'to', p_to),
    'formula_note', 'net_operating_contribution = (gross_booking_value - discounts - refunds) - approved_expenses; net_cash_flow = collected_cash - refunds - approved_expenses. No tax treatment assumed.',
    'rows', v_rows
  );
end;
$$;

revoke all on function public.admin_departure_profitability(date, date, text, uuid) from public, anon;
grant execute on function public.admin_departure_profitability(date, date, text, uuid) to authenticated;

-- ── 4. PER-DEPARTURE PERMIT READINESS (Reuses public.trek_permits) ───────────
create table if not exists public.departure_permit_checks (
  id uuid primary key default gen_random_uuid(),
  departure_id uuid not null references public.trek_departures(id) on delete cascade,
  permit_id uuid not null references public.trek_permits(id) on delete cascade,
  status text not null default 'not_started' check (status in ('not_started', 'applied', 'verified', 'rejected', 'waived')),
  reference_no text check (reference_no is null or char_length(reference_no) <= 120),
  private_doc_ref text check (private_doc_ref is null or (char_length(private_doc_ref) <= 240 and private_doc_ref !~* '^https?://')),
  valid_until date,
  notes text check (notes is null or char_length(notes) <= 400),
  verified_by uuid references auth.users(id) on delete set null,
  verified_at timestamptz,
  updated_at timestamptz not null default now(),
  unique (departure_id, permit_id)
);

alter table public.departure_permit_checks enable row level security;
revoke all on table public.departure_permit_checks from public, anon, authenticated;
grant select on table public.departure_permit_checks to authenticated;
grant all on table public.departure_permit_checks to service_role;

drop policy if exists departure_permit_checks_read on public.departure_permit_checks;
create policy departure_permit_checks_read on public.departure_permit_checks
  for select to authenticated
  using (public.fn_can_manage_trek_operations());

create or replace function public.admin_update_departure_permit(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_dep_raw text := nullif(btrim(coalesce(p_payload ->> 'departure_id', '')), '');
  v_perm_raw text := nullif(btrim(coalesce(p_payload ->> 'permit_id', '')), '');
  v_status text := lower(btrim(coalesce(p_payload ->> 'status', 'not_started')));
  v_ref text := nullif(btrim(coalesce(p_payload ->> 'reference_no', '')), '');
  v_doc text := nullif(btrim(coalesce(p_payload ->> 'private_doc_ref', '')), '');
  v_notes text := nullif(btrim(coalesce(p_payload ->> 'notes', '')), '');
  v_valid_raw text := nullif(btrim(coalesce(p_payload ->> 'valid_until', '')), '');
  v_valid date;
  v_id uuid;
begin
  if not public.fn_can_manage_trek_operations() then
    raise exception 'Permission denied: MFA-verified trek operations permission required.' using errcode = '42501';
  end if;
  if v_dep_raw is null or v_dep_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
     or v_perm_raw is null or v_perm_raw !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    raise exception 'Valid departure_id and permit_id UUIDs are required.' using errcode = '22023';
  end if;
  if v_status not in ('not_started', 'applied', 'verified', 'rejected', 'waived') then
    raise exception 'Invalid permit status.' using errcode = '22023';
  end if;
  if v_doc is not null and v_doc ~* '^https?://' then
    raise exception 'Permit document reference must be a private storage path, not a public URL.' using errcode = '22023';
  end if;
  if v_valid_raw is not null then
    begin
      v_valid := v_valid_raw::date;
    exception when others then
      raise exception 'Invalid valid_until date.' using errcode = '22023';
    end;
  end if;

  insert into public.departure_permit_checks (
    departure_id, permit_id, status, reference_no, private_doc_ref, valid_until, notes,
    verified_by, verified_at, updated_at
  ) values (
    v_dep_raw::uuid, v_perm_raw::uuid, v_status, v_ref, v_doc, v_valid, v_notes,
    case when v_status = 'verified' then auth.uid() else null end,
    case when v_status = 'verified' then now() else null end,
    now()
  )
  on conflict (departure_id, permit_id) do update
    set status = excluded.status,
        reference_no = excluded.reference_no,
        private_doc_ref = excluded.private_doc_ref,
        valid_until = excluded.valid_until,
        notes = excluded.notes,
        verified_by = excluded.verified_by,
        verified_at = excluded.verified_at,
        updated_at = now()
  returning id into v_id;

  insert into public.audit_log (actor, action, entity, entity_id, meta)
  values (auth.uid(), 'ops.update_departure_permit', 'departure_permit_checks', v_id::text,
          jsonb_build_object('departure_id', v_dep_raw, 'permit_id', v_perm_raw, 'status', v_status));

  return jsonb_build_object('ok', true, 'id', v_id, 'status', v_status);
end;
$$;

revoke all on function public.admin_update_departure_permit(jsonb) from public, anon;
grant execute on function public.admin_update_departure_permit(jsonb) to authenticated;

-- ── 5. EXECUTIVE DASHBOARD LIVE KPIs RPC ─────────────────────────────────────
create or replace function public.admin_executive_dashboard_kpis(
  p_from date default null,
  p_to date default null,
  p_trek_id text default null,
  p_departure_id uuid default null
)
returns jsonb
language plpgsql
stable
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  v_bk jsonb;
  v_fin jsonb;
  v_ops jsonb;
  v_sup jsonb;
  v_enq_total integer := 0;
  v_bk_total integer := 0;
  v_can_fin boolean := public.has_finance_permission('view');
begin
  if auth.uid() is null or not public.admin_session_valid() then
    raise exception 'Permission denied: valid admin session required.' using errcode = '42501';
  end if;
  if not (v_can_fin or public.has_admin_permission('bookings', 'view') or public.has_admin_permission('analytics', 'view')) then
    raise exception 'Permission denied: dashboard read permission required.' using errcode = '42501';
  end if;

  select count(*)::integer into v_enq_total
  from public.booking_enquiries e
  where (p_from is null or e.created_at::date >= p_from)
    and (p_to is null or e.created_at::date <= p_to)
    and (p_trek_id is null or e.trek_id = p_trek_id);

  select
    count(*)::integer,
    jsonb_build_object(
      'total_bookings', count(*)::integer,
      'confirmed_bookings', count(*) filter (where b.status = 'confirmed')::integer,
      'completed_bookings', count(*) filter (where b.status = 'completed')::integer,
      'cancelled_bookings', count(*) filter (where b.status = 'cancelled')::integer,
      'pending_payment_bookings', count(*) filter (where b.status <> 'cancelled' and coalesce(b.outstanding_paise, 0) > 0)::integer,
      'participants', coalesce(sum(coalesce(b.party_size, 1)) filter (where b.status <> 'cancelled'), 0)::integer,
      'enquiries', v_enq_total,
      'enquiry_conversion_pct', case when v_enq_total > 0 then round((count(*) filter (where b.status in ('confirmed', 'completed'))::numeric * 100.0) / v_enq_total, 2) else null end
    )
  into v_bk_total, v_bk
  from public.bookings b
  where (p_from is null or b.trek_date >= p_from)
    and (p_to is null or b.trek_date <= p_to)
    and (p_trek_id is null or b.trek_id = p_trek_id);

  if v_can_fin then
    select jsonb_build_object(
      'collected_cash_paise', coalesce((
        select sum(p.amount_paise)::bigint from public.booking_payments p
        join public.bookings b on b.id = p.booking_id
        where p.verification_status = 'verified'
          and (p_from is null or p.payment_date >= p_from)
          and (p_to is null or p.payment_date <= p_to)
          and (p_trek_id is null or b.trek_id = p_trek_id)
      ), 0),
      'outstanding_paise', coalesce((
        select sum(b.outstanding_paise)::bigint from public.bookings b
        where b.status <> 'cancelled'
          and (p_from is null or b.trek_date >= p_from)
          and (p_to is null or b.trek_date <= p_to)
          and (p_trek_id is null or b.trek_id = p_trek_id)
      ), 0),
      'refund_exposure_paise', coalesce((
        select sum(r.refund_amount_paise)::bigint from public.refunds r
        where r.refund_status in ('requested', 'under_review', 'approved', 'refund_processing')
      ), 0),
      'approved_expenses_paise', coalesce((
        select sum(e.amount_paise)::bigint from public.trek_expenses e
        where e.approval_status = 'approved'
          and (p_from is null or e.expense_date >= p_from)
          and (p_to is null or e.expense_date <= p_to)
          and (p_trek_id is null or e.trek_id = p_trek_id)
          and (p_departure_id is null or e.departure_id = p_departure_id)
      ), 0),
      'payment_failures', coalesce((
        select count(*)::integer from public.payment_gateway_events ev
        where ev.outcome in ('failed_recorded', 'amount_mismatch', 'needs_review', 'rejected_signature')
          and (p_from is null or ev.processed_at::date >= p_from)
          and (p_to is null or ev.processed_at::date <= p_to)
      ), 0)
    ) into v_fin;
  else
    v_fin := jsonb_build_object('authorized', false);
  end if;

  select jsonb_build_object(
    'upcoming_departures', count(*) filter (where d.departure_date >= current_date and d.status in ('scheduled', 'active'))::integer,
    'permits_verified', (select count(*)::integer from public.departure_permit_checks pc where pc.status = 'verified' and (p_departure_id is null or pc.departure_id = p_departure_id)),
    'permits_pending', (select count(*)::integer from public.departure_permit_checks pc where pc.status in ('not_started', 'applied', 'rejected') and (p_departure_id is null or pc.departure_id = p_departure_id)),
    'open_incidents', coalesce((
      select count(*)::integer from public.departure_incidents di where di.status in ('open', 'in_progress')
        and (p_departure_id is null or di.departure_id = p_departure_id)
    ), 0)
  ) into v_ops
  from public.trek_departures d
  where (p_from is null or d.departure_date >= p_from)
    and (p_to is null or d.departure_date <= p_to)
    and (p_trek_id is null or d.trek_id = p_trek_id)
    and (p_departure_id is null or d.id = p_departure_id);

  v_sup := jsonb_build_object(
    'open_grievances', coalesce((select count(*)::integer from public.customer_grievances g where g.status not in ('resolved', 'closed')), 0)
  );

  return jsonb_build_object(
    'ok', true,
    'period', jsonb_build_object('from', p_from, 'to', p_to, 'trek_id', p_trek_id, 'departure_id', p_departure_id),
    'booking_kpis', v_bk,
    'finance_kpis', v_fin,
    'ops_kpis', v_ops,
    'support_kpis', v_sup
  );
end;
$$;

revoke all on function public.admin_executive_dashboard_kpis(date, date, text, uuid) from public, anon;
grant execute on function public.admin_executive_dashboard_kpis(date, date, text, uuid) to authenticated;

-- ── 6. NOTIFICATION AUTOMATION QUEUE METADATA (Zero Outbound Dispatch) ───────
create table if not exists public.notification_jobs (
  id uuid primary key default gen_random_uuid(),
  idempotency_key text not null unique check (char_length(btrim(idempotency_key)) between 8 and 160),
  event_type text not null check (event_type in (
    'booking_confirmation', 'payment_reminder', 'document_reminder', 'departure_reminder',
    'cancellation', 'refund_status', 'internal_ops_alert', 'post_trek_feedback'
  )),
  channel text not null check (channel in ('in_app', 'email', 'whatsapp', 'sms')),
  recipient_role text not null check (recipient_role in ('customer', 'admin', 'finance', 'operations', 'trek_lead')),
  recipient_user_id uuid references auth.users(id) on delete set null,
  template_key text not null check (template_key ~ '^[a-z0-9_]{3,80}$'),
  status text not null default 'queued' check (status in ('queued', 'processing', 'sent', 'failed', 'suppressed', 'cancelled')),
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 10),
  max_attempts integer not null default 3 check (max_attempts between 1 and 10),
  consent_verified boolean not null default false,
  correlation_id text check (correlation_id is null or char_length(correlation_id) <= 80),
  last_error text check (last_error is null or char_length(last_error) <= 300),
  next_retry_at timestamptz,
  processed_at timestamptz,
  created_at timestamptz not null default now()
);

create index if not exists idx_notification_jobs_status on public.notification_jobs (status, next_retry_at);
alter table public.notification_jobs enable row level security;
revoke all on table public.notification_jobs from public, anon, authenticated;
grant select on table public.notification_jobs to authenticated;
grant all on table public.notification_jobs to service_role;

drop policy if exists notification_jobs_admin_read on public.notification_jobs;
create policy notification_jobs_admin_read on public.notification_jobs
  for select to authenticated
  using (public.admin_session_valid() and public.has_admin_permission('bookings', 'view'));

notify pgrst, 'reload schema';

commit;
