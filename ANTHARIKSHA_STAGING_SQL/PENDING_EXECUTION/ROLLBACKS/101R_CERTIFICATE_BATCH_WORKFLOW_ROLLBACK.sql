-- Rollback for Staging Step 101
begin;

drop function if exists public.admin_approve_certificate_batch(uuid, text);
drop table if exists public.certificate_batch_items;
drop table if exists public.certificate_batches;

commit;
