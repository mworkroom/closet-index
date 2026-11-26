-- Reuse the existing Item status column in place. Item IDs and history stay
-- in their original rows, and no disposal event table is needed.
drop policy closet_items_insert_member on public.closet_items;
drop index public.closet_items_workspace_active_idx;

alter table public.closet_items
  alter column retired drop default,
  alter column retired type text using (
    case when retired then 'indoor' else 'active' end
  ),
  add column discarded_on date;

alter table public.closet_items rename column retired to status;

alter table public.closet_items
  alter column status set default 'active',
  add constraint closet_items_status_values
    check (status in ('active', 'indoor', 'discarded')),
  add constraint closet_items_discarded_on_requires_discarded
    check (discarded_on is null or (status = 'discarded' and isfinite(discarded_on)));

create index closet_items_workspace_active_idx
  on public.closet_items (workspace_id, name)
  where status = 'active';

create policy closet_items_insert_member
on public.closet_items
for insert
to authenticated
with check (
  status = 'active'
  and notion_page_id is null
  and notion_created_at is null
  and (select private.is_workspace_member(workspace_id))
);

grant update (discarded_on) on public.closet_items to authenticated;

comment on column public.closet_items.status is
  '역할=Item 사용 상태(active, indoor, discarded); source_of_truth=closet_items; lifecycle=LIVE_CORE';
comment on column public.closet_items.discarded_on is
  '역할=알려진 실제 폐기일; source_of_truth=closet_items; lifecycle=LIVE_CORE';
