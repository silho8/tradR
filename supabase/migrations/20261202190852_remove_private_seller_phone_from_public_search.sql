-- Public marketplace search must not return private seller WhatsApp numbers.
-- The RPC remains SECURITY INVOKER; its vendor JSON contains only public shop fields.
create or replace function public.search_marketplace_listings(
  p_search text default null,
  p_category text default null,
  p_min_price bigint default null,
  p_max_price bigint default null,
  p_sort text default 'latest',
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  description text,
  category text,
  price_ngn bigint,
  stock_quantity integer,
  image_urls text[],
  created_at timestamptz,
  vendor jsonb,
  total_count bigint,
  relevance real
)
language sql
stable
set search_path to ''
as $function$
  with params as (
    select
      nullif(left(btrim(coalesce(p_search, '')), 120), '') as search_text,
      case
        when nullif(left(btrim(coalesce(p_search, '')), 120), '') is null then null
        else websearch_to_tsquery('simple'::regconfig, left(btrim(coalesce(p_search, '')), 120))
      end as search_query
  ),
  matched as (
    select
      l.id,
      l.title,
      l.description,
      l.category,
      l.price_ngn,
      l.stock_quantity,
      l.image_urls,
      l.created_at,
      jsonb_build_object(
        'id', v.id,
        'profile_id', v.profile_id,
        'shop_name', v.shop_name,
        'bio', v.bio,
        'logo_url', v.logo_url
      ) as vendor,
      case
        when p.search_text is null then 0::real
        else
          (case when lower(l.title) = lower(p.search_text) then 10 else 0 end) +
          (case when position(lower(p.search_text) in lower(l.title)) = 1 then 5 else 0 end) +
          (case when position(lower(p.search_text) in lower(l.title)) > 0 then 3 else 0 end) +
          (case when l.search_document @@ p.search_query then ts_rank_cd(l.search_document, p.search_query) * 2 else 0 end) +
          (case
            when lower(v.shop_name) = lower(p.search_text) then 4
            when position(lower(p.search_text) in lower(v.shop_name)) > 0 then 2
            when position(lower(p.search_text) in lower(coalesce(v.bio, ''))) > 0 then 1
            else 0
          end)
      end::real as relevance
    from public.listings as l
    join public.vendors as v on v.id = l.vendor_id
    cross join params as p
    where l.status = 'published'
      and l.moderation_status = 'approved'
      and l.visible_until > now()
      and v.verification_status = 'approved'
      and (p_category is null or p_category = '' or p_category = 'All finds' or l.category = p_category)
      and (p_min_price is null or l.price_ngn >= p_min_price)
      and (p_max_price is null or l.price_ngn <= p_max_price)
      and (
        p.search_text is null
        or l.search_document @@ p.search_query
        or strpos(lower(coalesce(v.shop_name, '')), lower(p.search_text)) > 0
        or strpos(lower(coalesce(v.bio, '')), lower(p.search_text)) > 0
      )
  ),
  counted as (
    select matched.*, count(*) over () as total_count
    from matched
  )
  select
    counted.id,
    counted.title,
    counted.description,
    counted.category,
    counted.price_ngn,
    counted.stock_quantity,
    counted.image_urls,
    counted.created_at,
    counted.vendor,
    counted.total_count,
    counted.relevance
  from counted
  order by
    case when p_sort = 'price-low' then counted.price_ngn end asc nulls last,
    case when p_sort = 'price-high' then counted.price_ngn end desc nulls last,
    case
      when p_sort not in ('price-low', 'price-high')
        and nullif(btrim(coalesce(p_search, '')), '') is not null
      then counted.relevance
    end desc nulls last,
    counted.created_at desc
  limit greatest(1, least(coalesce(p_limit, 20), 40))
  offset greatest(coalesce(p_offset, 0), 0);
$function$;

revoke all on function public.search_marketplace_listings(text,text,bigint,bigint,text,integer,integer) from public;
grant execute on function public.search_marketplace_listings(text,text,bigint,bigint,text,integer,integer) to anon, authenticated;
