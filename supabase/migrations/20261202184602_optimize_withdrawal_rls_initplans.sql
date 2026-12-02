-- Avoid per-row auth.uid() evaluation in the withdrawal access policies.
alter policy seller_withdrawal_request_read
on public.seller_withdrawal_requests
using ((profile_id = (select auth.uid())) or (select private.is_admin()));

alter policy delivery_agent_payout_account_owner_admin
on public.delivery_agent_payout_accounts
using ((user_id = (select auth.uid())) or (select private.is_admin()))
with check ((user_id = (select auth.uid())) or (select private.is_admin()));

alter policy delivery_agent_withdrawal_owner_admin_read
on public.delivery_agent_withdrawal_requests
using ((profile_id = (select auth.uid())) or (select private.is_admin()));
