-- Grade-specific RFID scan time configurations
-- Run in Supabase SQL editor to add grade scan configuration support

create table if not exists public.grade_scan_config (
  id bigint generated always as identity primary key,
  grade varchar(255) not null unique,
  first_scan_start time not null,
  first_scan_end time not null,
  second_scan_start time not null,
  second_scan_end time not null,
  created_at timestamp without time zone not null default now(),
  updated_at timestamp without time zone not null default now()
);

-- Add some default configurations
insert into public.grade_scan_config (grade, first_scan_start, first_scan_end, second_scan_start, second_scan_end)
values
  ('Junior Kinder', '07:30:00', '09:30:00', '09:30:00', '17:00:00'),
  ('Kinder', '07:30:00', '08:30:00', '08:30:00', '17:00:00'),
  ('Grade 1', '07:30:00', '08:30:00', '08:30:00', '17:00:00'),
  ('Grade 2', '07:30:00', '08:30:00', '08:30:00', '17:00:00'),
  ('Grade 3', '07:30:00', '08:30:00', '08:30:00', '17:00:00'),
  ('Grade 4', '07:30:00', '08:30:00', '08:30:00', '17:00:00'),
  ('Grade 5', '07:30:00', '08:30:00', '08:30:00', '17:00:00'),
  ('Grade 6', '07:30:00', '08:30:00', '08:30:00', '17:00:00')
on conflict (grade) do nothing;

-- Add RLS policies
alter table public.grade_scan_config enable row level security;

create policy "grade_scan_config_select" on public.grade_scan_config for select using (true);
create policy "grade_scan_config_insert" on public.grade_scan_config for insert with check (true);
create policy "grade_scan_config_update" on public.grade_scan_config for update using (true);
create policy "grade_scan_config_delete" on public.grade_scan_config for delete using (true);

-- Function to update updated_at timestamp
create or replace function public.update_grade_scan_config_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- Trigger to automatically update updated_at
drop trigger if exists trg_update_grade_scan_config_updated_at on public.grade_scan_config;
create trigger trg_update_grade_scan_config_updated_at
before update on public.grade_scan_config
for each row execute function public.update_grade_scan_config_updated_at();
