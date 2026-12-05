begin;

create table if not exists public.portfolio_content (
  key text primary key check (key in ('profile', 'skills', 'education', 'projects', 'experience', 'contact', 'settings')),
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
  id text primary key,
  name text not null,
  email text not null,
  phone text not null default '',
  message text not null,
  created_at timestamptz not null default now()
);

create index if not exists contact_messages_created_at_idx
  on public.contact_messages (created_at desc);

alter table public.portfolio_content enable row level security;
alter table public.contact_messages enable row level security;

revoke all on public.portfolio_content from anon, authenticated;
revoke all on public.contact_messages from anon, authenticated;
grant all on public.portfolio_content to service_role;
grant all on public.contact_messages to service_role;

insert into storage.buckets (id, name, public)
values ('portfolio-uploads', 'portfolio-uploads', true)
on conflict (id) do update set public = excluded.public;

commit;
