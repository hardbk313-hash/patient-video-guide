alter table contents add column if not exists view_count integer not null default 0;

create table if not exists content_view_visits (
  item_id text not null,
  visit_id text not null,
  created_at timestamptz not null default now(),
  primary key (item_id, visit_id)
);
