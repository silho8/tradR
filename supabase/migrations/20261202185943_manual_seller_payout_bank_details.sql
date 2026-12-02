-- Support manual seller payouts without requiring Paystack Transfers.
-- Preserve legacy recipient codes and existing seller/shop records. New bank details
-- are verified through Paystack Bank Resolve and stored securely for manual transfers.

alter table public.vendor_payout_accounts
  add column account_number text,
  alter column recipient_code drop not null;

alter table public.seller_withdrawal_requests
  add column account_number text,
  alter column payout_recipient_code drop not null;

alter table public.vendor_payout_accounts
  add constraint vendor_payout_accounts_account_number_check
  check (account_number is null or account_number ~ '^[0-9]{10}$');

alter table public.seller_withdrawal_requests
  add constraint seller_withdrawal_requests_account_number_check
  check (account_number is null or account_number ~ '^[0-9]{10}$');

comment on column public.vendor_payout_accounts.account_number is
  'Full verified seller bank account number. Service-role only; used for manual bank payouts.';
comment on column public.seller_withdrawal_requests.account_number is
  'Snapshot of the seller bank account number at withdrawal request time. Visible only to the seller and authorized admins.';

create or replace function private.require_verified_seller_payout_account()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if not exists (
    select 1
    from public.vendor_payout_accounts a
    where a.profile_id = new.profile_id
      and a.status = 'verified'
      and a.provider = 'paystack'
      and (
        a.account_number ~ '^[0-9]{10}$'
        or a.recipient_code like 'RCP_%'
      )
  ) then
    raise exception 'Add and verify your bank account before completing seller onboarding'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;

create or replace function private.require_vendor_payout_account_for_order()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public, private
as $function$
begin
  if not exists (
    select 1
    from public.vendor_payout_accounts a
    where a.vendor_id = new.vendor_id
      and a.status = 'verified'
      and a.provider = 'paystack'
      and (
        a.account_number ~ '^[0-9]{10}$'
        or a.recipient_code like 'RCP_%'
      )
  ) then
    raise exception 'This seller has not completed payout setup yet'
      using errcode = '23514';
  end if;
  return new;
end;
$function$;

create or replace function public.seller_request_withdrawal()
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog, public, private, auth
as $function$
declare
  v_user uuid := auth.uid();
  v_vendor public.vendors%rowtype;
  v_account public.vendor_payout_accounts%rowtype;
  v_amount bigint;
  v_ledger_balance bigint;
  v_request public.seller_withdrawal_requests%rowtype;
  v_count integer;
begin
  if v_user is null then
    raise exception 'Sign in to request a withdrawal';
  end if;

  select * into v_vendor
  from public.vendors
  where profile_id = v_user
  for update;

  if not found then
    raise exception 'Create your seller shop before requesting a withdrawal';
  end if;

  select * into v_account
  from public.vendor_payout_accounts
  where profile_id = v_user
    and vendor_id = v_vendor.id
    and status = 'verified'
    and provider = 'paystack';

  if not found then
    raise exception 'Add and verify your bank details before requesting a withdrawal';
  end if;

  if coalesce(v_account.account_number, '') !~ '^[0-9]{10}$' then
    raise exception 'Please re-enter and verify your bank account number to enable manual seller payouts';
  end if;

  if exists (
    select 1 from public.seller_withdrawal_requests
    where vendor_id = v_vendor.id and status in ('requested', 'approved')
  ) then
    raise exception 'You already have a withdrawal request awaiting payment';
  end if;

  perform p.id
  from public.seller_payouts p
  left join public.orders o on o.id = p.order_id
  where p.vendor_id = v_vendor.id
    and p.status = 'requested'
    and p.withdrawal_request_id is null
    and (p.eligible_at is null or p.eligible_at <= now())
    and (
      p.order_id is null
      or (
        o.payment_status = 'succeeded'
        and not exists (
          select 1 from public.seller_reports r
          where r.order_id = o.id
            and r.reason = 'order_support'
            and r.status in ('pending', 'reviewing')
        )
      )
    )
  for update of p;

  select coalesce(sum(p.amount_kobo), 0), count(*)
  into v_amount, v_count
  from public.seller_payouts p
  left join public.orders o on o.id = p.order_id
  where p.vendor_id = v_vendor.id
    and p.status = 'requested'
    and p.withdrawal_request_id is null
    and (p.eligible_at is null or p.eligible_at <= now())
    and (
      p.order_id is null
      or (
        o.payment_status = 'succeeded'
        and not exists (
          select 1 from public.seller_reports r
          where r.order_id = o.id
            and r.reason = 'order_support'
            and r.status in ('pending', 'reviewing')
        )
      )
    );

  if v_amount <= 0 or v_count = 0 then
    raise exception 'There are no eligible seller earnings available to withdraw yet';
  end if;

  select coalesce(sum(amount_kobo), 0)
  into v_ledger_balance
  from public.seller_ledger_entries
  where vendor_id = v_vendor.id;

  if v_ledger_balance < v_amount then
    raise exception 'Eligible payouts exceed the available seller ledger balance. Contact tradR support.';
  end if;

  insert into public.seller_withdrawal_requests (
    vendor_id, profile_id, amount_kobo, payout_recipient_code,
    account_number, bank_code, bank_name, account_name, account_last4
  )
  values (
    v_vendor.id, v_user, v_amount, v_account.recipient_code,
    v_account.account_number, v_account.bank_code, v_account.bank_name,
    v_account.account_name, v_account.account_last4
  )
  returning * into v_request;

  update public.seller_payouts p
  set status = 'processing', withdrawal_request_id = v_request.id
  where p.vendor_id = v_vendor.id
    and p.status = 'requested'
    and p.withdrawal_request_id is null
    and (p.eligible_at is null or p.eligible_at <= now())
    and (
      p.order_id is null
      or exists (
        select 1 from public.orders o
        where o.id = p.order_id
          and o.payment_status = 'succeeded'
          and not exists (
            select 1 from public.seller_reports r
            where r.order_id = o.id
              and r.reason = 'order_support'
              and r.status in ('pending', 'reviewing')
          )
      )
    );

  insert into public.notifications (user_id, kind, title, message, entity_type, entity_id)
  select a.user_id, 'transaction_status', 'Seller withdrawal requested',
    v_vendor.shop_name || ' requested ₦' || to_char(v_amount / 100.0, 'FM999,999,990.00') || '. Review the request and arrange the bank transfer.',
    'transaction', v_request.id
  from public.admin_users a;

  return jsonb_build_object('id', v_request.id, 'amount_kobo', v_amount, 'status', v_request.status);
end;
$function$;

-- Individual payout rows must not bypass the seller/agent withdrawal-request workflow.
revoke execute on function public.admin_record_seller_payout(uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.admin_record_agent_payout(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.admin_record_seller_payout(uuid, text, text, text) to service_role;
grant execute on function public.admin_record_agent_payout(uuid, text, text, text) to service_role;
