create table if not exists staff_password (
  id integer primary key,
  salt text not null,
  hash text not null,
  updated_at timestamptz not null default now()
);

create table if not exists staff_sessions (
  token_hash text primary key,
  expires_at timestamptz not null
);
