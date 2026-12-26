create table if not exists public.lap_times (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  username text not null check (char_length(username) <= 60),
  total_ms int not null check (total_ms > 0),
  best_lap_ms int not null check (best_lap_ms > 0),
  created_at timestamptz default now()
);
alter table public.lap_times enable row level security;
create policy "read times" on public.lap_times for select to authenticated using (true);
create policy "add own time" on public.lap_times for insert to authenticated with check (auth.uid() = user_id);