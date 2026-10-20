-- Coffee is an independent attribute of one wear event. Existing memo, thermal
-- feeling and HVAC fields have different meanings and cannot safely be reused.
-- Reuse the wear-event table with one constrained text column; no new entity,
-- enum, RPC or staging structure is needed. Existing records default to none.
alter table public.closet_wear_logs
  add column coffee text not null default 'none',
  add constraint closet_wear_logs_coffee_check
    check (coffee in ('none', 'iced', 'hot'));

comment on column public.closet_wear_logs.coffee is
  '역할=착용 당일 커피 선택; source_of_truth=수동 기록; lifecycle=LIVE_CORE; none=해당 없음, iced=아아, hot=뜨아; 기존 행 기본값 none';

grant insert (coffee), update (coffee)
  on table public.closet_wear_logs to authenticated;
