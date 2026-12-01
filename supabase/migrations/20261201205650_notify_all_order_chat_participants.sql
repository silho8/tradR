-- Notify every participant in a shared order conversation, including the
-- assigned Errand agent. Messages remain private to the order participants.
create or replace function private.notify_order_chat_message()
returns trigger
language plpgsql
security definer
set search_path=pg_catalog,public,auth
as $$
declare
  v_order public.orders%rowtype;
  v_seller_user_id uuid;
  v_agent_user_id uuid;
  v_sender_name text;
  v_recipient_id uuid;
begin
  select * into v_order from public.orders where id=new.order_id;
  select profile_id into v_seller_user_id from public.vendors where id=v_order.vendor_id;
  select a.user_id into v_agent_user_id
    from public.deliveries d join public.delivery_agents a on a.id=d.assigned_agent_id
    where d.order_id=v_order.id and a.status='approved'
    limit 1;

  if new.sender_id=v_order.buyer_id then
    v_sender_name:=coalesce(nullif(v_order.buyer_contact_snapshot->>'name',''),'Buyer');
  elsif new.sender_id=v_seller_user_id then
    select shop_name into v_sender_name from public.vendors where id=v_order.vendor_id;
  elsif new.sender_id=v_agent_user_id then
    select display_name into v_sender_name from public.delivery_agents where user_id=v_agent_user_id;
  else
    return new;
  end if;

  for v_recipient_id in
    select distinct recipient_id
    from unnest(array[v_order.buyer_id,v_seller_user_id,v_agent_user_id]) as recipients(recipient_id)
    where recipient_id is not null and recipient_id<>new.sender_id
  loop
    insert into public.notifications(user_id,kind,title,message,entity_type,entity_id)
    values(
      v_recipient_id,
      'chat_message',
      'New message from '||left(coalesce(v_sender_name,'an order participant'),70),
      left(new.body,500),
      'order',
      v_order.id
    );
  end loop;
  return new;
end;
$$;
revoke all on function private.notify_order_chat_message() from public,anon,authenticated;
