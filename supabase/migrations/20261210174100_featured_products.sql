-- Featured Products selection for the merchant portal.
-- Single-tenant: no merchant_id column. Each product can be featured at most once,
-- with a display_order from 1 to 5. Positions must be consecutive starting at 1.

create table public.featured_products (
  product_sku text primary key
    references public.products(sku)
    on delete cascade,
  display_order integer not null
    check (display_order >= 1 and display_order <= 5),
  created_at timestamptz not null default now()
);

create unique index featured_products_display_order_idx
  on public.featured_products (display_order);

alter table public.featured_products enable row level security;

revoke all on table public.featured_products from anon, authenticated;
grant select, insert, update, delete on table public.featured_products to service_role;

-- Atomically replace the entire featured selection.
-- Validates: 3-5 items, consecutive display_order from 1, no duplicate SKUs,
-- every SKU exists, is published, and is not archived.
create or replace function public.save_featured_products(selection jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_count integer;
  v_item record;
  v_sku text;
  v_order integer;
begin
  select jsonb_array_length(selection) into v_count;
  if v_count < 3 or v_count > 5 then
    raise exception 'Featured selection must contain between 3 and 5 products.'
      using errcode = '22023';
  end if;

  for v_item in
    select item, idx
    from jsonb_array_elements(selection) with ordinality as t(item, idx)
  loop
    v_sku := v_item.item->>'product_sku';
    v_order := (v_item.item->>'display_order')::int;

    if v_order is null then
      raise exception 'Each featured product must have a display_order.'
        using errcode = '22023';
    end if;

    if v_order <> v_item.idx then
      raise exception 'Display orders must be consecutive starting at 1.'
        using errcode = '22023';
    end if;

    if not exists (
      select 1
        from public.products
       where sku = v_sku
         and publication_status = 'published'
         and archived_at is null
    ) then
      raise exception 'Product with SKU % does not exist, is not published, or is archived.', v_sku
        using errcode = '22023';
    end if;
  end loop;

  if exists (
    select 1
      from jsonb_array_elements(selection) as t(item)
     group by (item->>'product_sku')
     having count(*) > 1
  ) then
    raise exception 'Duplicate product SKUs are not allowed.'
      using errcode = '22023';
  end if;

  delete from public.featured_products;

  for v_item in
    select item
    from jsonb_array_elements(selection) as t(item)
  loop
    insert into public.featured_products (product_sku, display_order)
    values ((v_item.item->>'product_sku'), (v_item.item->>'display_order')::int);
  end loop;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.save_featured_products(jsonb) from public, anon, authenticated;
grant execute on function public.save_featured_products(jsonb) to service_role;
