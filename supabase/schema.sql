-- Anchorline pilot schema. Run once in the Supabase SQL editor.

create table if not exists sources (
  name text primary key,
  trust numeric not null default 0.5,
  wins int not null default 0,
  losses int not null default 0
);

create table if not exists news_items (
  id bigserial primary key,
  source text not null,
  headline text not null,
  summary text,
  url text not null,
  url_hash text not null unique,
  published_at timestamptz not null default now(),
  symbols text[] not null default '{}',
  seen boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists news_seen_idx on news_items (seen, published_at desc);

create table if not exists trades (
  id bigserial primary key,
  symbol text not null,
  side text not null default 'long',
  qty int not null,
  entry_price numeric,
  exit_price numeric,
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  exit_by date not null,
  status text not null default 'pending',   -- pending | open | closing | closed | cancelled
  news_id bigint not null references news_items(id),
  source text not null,
  reason text not null,
  exit_reason text,
  pnl numeric,
  alpaca_order_id text,
  exit_order_id text
);
create index if not exists trades_status_idx on trades (status);

create table if not exists decisions (
  id bigserial primary key,
  run_at timestamptz not null default now(),
  action text not null,                     -- buy | sell | none
  symbol text,
  reason text not null,
  accepted boolean not null default false,
  risk_note text
);

create table if not exists conditions (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  key text not null,
  value jsonb not null,
  source_email_id bigint,
  active boolean not null default true
);

create table if not exists emails (
  id bigserial primary key,
  message_id text unique,
  direction text not null default 'in',     -- in | out
  from_addr text,
  subject text,
  body text,
  kind text,                                -- condition_change | other | report
  result text,
  created_at timestamptz not null default now()
);

create table if not exists snapshots (
  id bigserial primary key,
  ts timestamptz not null default now(),
  equity numeric not null,
  cash numeric not null,
  positions jsonb not null default '[]'
);

create table if not exists costs (
  day date primary key,
  llm_usd numeric not null default 0,
  llm_calls int not null default 0
);

create table if not exists runs (
  id bigserial primary key,
  started_at timestamptz not null default now(),
  kind text not null,
  ok boolean not null default true,
  note text
);

create table if not exists families (
  id int primary key,
  name text not null,
  contact text not null,
  weight numeric not null
);

insert into families (id, name, contact, weight) values
  (1,'Family 01','Contact 01',0.12),(2,'Family 02','Contact 02',0.10),
  (3,'Family 03','Contact 03',0.09),(4,'Family 04','Contact 04',0.09),
  (5,'Family 05','Contact 05',0.08),(6,'Family 06','Contact 06',0.08),
  (7,'Family 07','Contact 07',0.07),(8,'Family 08','Contact 08',0.07),
  (9,'Family 09','Contact 09',0.06),(10,'Family 10','Contact 10',0.06),
  (11,'Family 11','Contact 11',0.05),(12,'Family 12','Contact 12',0.05),
  (13,'Family 13','Contact 13',0.04),(14,'Family 14','Contact 14',0.04)
on conflict (id) do nothing;

-- Dashboards read through the server with the service key; lock the tables from anon access.
alter table sources enable row level security;
alter table news_items enable row level security;
alter table trades enable row level security;
alter table decisions enable row level security;
alter table conditions enable row level security;
alter table emails enable row level security;
alter table snapshots enable row level security;
alter table costs enable row level security;
alter table runs enable row level security;
alter table families enable row level security;
