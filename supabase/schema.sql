create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('police','accident','traffic','hazard','closed')),
  lat double precision not null,
  lng double precision not null,
  device_id text,
  gone int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists reports_created_idx on public.reports (created_at desc);
alter table public.reports enable row level security;
create policy "leer reportes" on public.reports for select using (true);
create policy "crear reportes" on public.reports for insert with check (true);

create or replace function public.report_gone(rid uuid) returns void
language sql security definer set search_path = public as
$$ update public.reports set gone = gone + 1 where id = rid; $$;
grant execute on function public.report_gone(uuid) to anon;

alter publication supabase_realtime add table public.reports;
