-- Automatically queue a first-contact introduction when a shop adds/changes
-- its WhatsApp number and when an order records the buyer's WhatsApp number.
create or replace function public.trg_enqueue_order_buyer_whatsapp_intro()
returns trigger language plpgsql security definer set search_path=public,extensions
as $$
begin
  perform public.enqueue_whatsapp_intro(new.buyer_contact_snapshot->>'phone',new.buyer_id,'buyer',new.id::text);
  return new;
end;
$$;
revoke all on function public.trg_enqueue_order_buyer_whatsapp_intro() from public,anon,authenticated;
drop trigger if exists orders_enqueue_whatsapp_intro on public.orders;
create trigger orders_enqueue_whatsapp_intro
after insert or update of buyer_contact_snapshot on public.orders
for each row execute function public.trg_enqueue_order_buyer_whatsapp_intro();

create or replace function public.trg_enqueue_vendor_whatsapp_intro()
returns trigger language plpgsql security definer set search_path=public,extensions
as $$
begin
  perform public.enqueue_whatsapp_intro(new.whatsapp_number,new.profile_id,'seller',new.id::text);
  return new;
end;
$$;
revoke all on function public.trg_enqueue_vendor_whatsapp_intro() from public,anon,authenticated;
drop trigger if exists vendors_enqueue_whatsapp_intro on public.vendors;
create trigger vendors_enqueue_whatsapp_intro
after insert or update of whatsapp_number on public.vendors
for each row execute function public.trg_enqueue_vendor_whatsapp_intro();
