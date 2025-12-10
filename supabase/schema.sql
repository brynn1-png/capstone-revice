-- RFID Attendance System - Supabase schema
-- Run in Supabase SQL editor to provision a fresh database for this app.
-- This script is idempotent and safe to re-run.

--
-- Schema setup
--
set search_path = public;

-- ==========================
-- Tables
-- ==========================
create table if not exists public.students (
  id bigint generated always as identity primary key,
  rfid text not null unique,
  name text not null,
  email text,
  parent_name text,
  parent_phone text,
  grade varchar(255),
  student_number text,
  avatars text,
  archived boolean not null default false,
  archived_at timestamp without time zone,
  created_at timestamp without time zone not null default now()
);

create index if not exists idx_students_rfid on public.students(rfid);
create index if not exists idx_students_grade on public.students(grade);

create table if not exists public.rfid_scans_history (
  id bigint generated always as identity primary key,
  student_id bigint not null references public.students(id) on delete cascade,
  rfid_tag text,
  date date not null,
  status text not null check (status in ('present', 'absent', 'late', 'excused')),
  student_name text,
  grade varchar(255),
  time time without time zone not null default (now()::time),
  timestamp timestamp without time zone not null default now(),
  scan_type text default 'time-in' check (scan_type in ('time-in', 'time-out')),
  scan_window text default 'standard' check (scan_window in ('first', 'second', 'standard')),
  constraint rfid_scans_history_unique_per_day unique (student_id, date)
);

create index if not exists idx_rfid_scans_history_date on public.rfid_scans_history(date);
create index if not exists idx_rfid_scans_history_grade on public.rfid_scans_history(grade);
create index if not exists idx_rfid_scans_history_student on public.rfid_scans_history(student_id);

create table if not exists public.rfid_scans (
  rfid_tag text not null,
  scanned_at timestamp without time zone not null default now(),
  student_id bigint null,
  student_name text,
  student_number text,
  grade varchar(255),
  processed boolean not null default false,
  created_at timestamp without time zone not null default now(),
  constraint rfid_scans_student_id_fkey foreign key (student_id) references students (id) on delete set null
) TABLESPACE pg_default;

create index if not exists idx_rfid_scans_rfid_tag on public.rfid_scans using btree (rfid_tag) TABLESPACE pg_default;

create index if not exists idx_rfid_scans_scanned_at on public.rfid_scans using btree (scanned_at) TABLESPACE pg_default;

create index if not exists idx_rfid_scans_processed on public.rfid_scans using btree (processed) TABLESPACE pg_default;

ALTER TABLE public.rfid_scans ADD COLUMN IF NOT EXISTS id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY;

-- Add generated column for scan_date to enable unique constraint per day
ALTER TABLE public.rfid_scans ADD COLUMN IF NOT EXISTS scan_date date GENERATED ALWAYS AS (scanned_at::date) STORED;

-- Add unique constraint to prevent multiple scans per RFID tag per day
ALTER TABLE public.rfid_scans ADD CONSTRAINT IF NOT EXISTS rfid_scans_unique_per_day UNIQUE (rfid_tag, scan_date);



create table if not exists public.student_sms (
  id bigint generated always as identity primary key,
  student_rfid text,
  student_name text,
  parent_phone text,
  message text,
  timestamp timestamp without time zone not null default now(),
  status text default 'sent',
  created_at timestamp without time zone not null default now()
);

create index if not exists idx_student_sms_created_at on public.student_sms(created_at);

create table if not exists public.sms_history (
  id bigint generated always as identity primary key,
  student_id bigint,
  student_name text,
  grade varchar(255),
  parent_phone text,
  message text,
  date date not null,
  status text default 'pending',
  notification_type text default 'time_in',
  sent_at timestamp without time zone not null default now(),
  created_at timestamp without time zone not null default now()
);

create index if not exists idx_sms_history_date on public.sms_history(date);
create index if not exists idx_sms_history_student on public.sms_history(student_id);
create index if not exists idx_sms_history_status on public.sms_history(status);

create table if not exists public.users (
  id bigint generated always as identity primary key,
  username text not null unique,
  password_hash text not null,
  role text not null check (role in ('admin', 'teacher')),
  created_at timestamp without time zone not null default now(),
  updated_at timestamp without time zone not null default now()
);

-- ==========================
-- Triggers / functions
-- ==========================
create or replace function public.populate_rfid_scans_history_fields()
returns trigger as $$
begin
  if new.student_name is null then
    select s.name into new.student_name from public.students s where s.id = new.student_id;
  end if;
  if new.grade is null then
    select s.grade into new.grade from public.students s where s.id = new.student_id;
  end if;
  if new.timestamp is null then
    new.timestamp := now();
  end if;
  if new.time is null then
    new.time := now()::time;
  end if;
  return new;
end;
$$ language plpgsql security definer;

drop trigger if exists trg_populate_rfid_scans_history on public.rfid_scans_history;
create trigger trg_populate_rfid_scans_history
before insert on public.rfid_scans_history
for each row execute function public.populate_rfid_scans_history_fields();

-- ==========================
-- Storage bucket setup (Manual Setup Required)
-- ==========================
-- NOTE: Due to permission restrictions, you need to set up storage manually:
--
-- 1. Go to Supabase Dashboard → Storage
-- 2. Create a new bucket named 'avatars'
-- 3. Make it public
-- 4. Set the following policies in the bucket's Policies tab:
--
-- Policy 1 (Read Access):
--   - Operation: SELECT
--   - Target roles: anon, authenticated
--   - Using expression: bucket_id = 'avatars'
--
-- Policy 2 (Upload Access):
--   - Operation: INSERT
--   - Target roles: anon, authenticated
--   - Using expression: bucket_id = 'avatars'
--
-- Policy 3 (Update Access):
--   - Operation: UPDATE
--   - Target roles: authenticated
--   - Using expression: bucket_id = 'avatars'
--
-- Policy 4 (Delete Access):
--   - Operation: DELETE
--   - Target roles: authenticated
--   - Using expression: bucket_id = 'avatars'
--
-- Alternative: Use the Supabase CLI if you have it installed:
-- supabase storage create avatars --public

-- ==========================
-- Row Level Security (RLS)
-- NOTE: Policies below are permissive for development (anon can read/write).
--       Lock these down for production.
-- ==========================
alter table public.students enable row level security;
alter table public.rfid_scans_history enable row level security;
alter table public.rfid_scans enable row level security;
alter table public.student_sms enable row level security;
alter table public.sms_history enable row level security;
alter table public.users enable row level security;


-- Students policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'students_select_anon'
  ) THEN
    CREATE POLICY students_select_anon ON public.students FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'students_insert_anon'
  ) THEN
    CREATE POLICY students_insert_anon ON public.students FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'students' AND policyname = 'students_update_anon'
  ) THEN
    CREATE POLICY students_update_anon ON public.students FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
END$$;

-- RFID Scans History policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans_history' AND policyname = 'rfid_scans_history_select_anon'
  ) THEN
    CREATE POLICY rfid_scans_history_select_anon ON public.rfid_scans_history FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans_history' AND policyname = 'rfid_scans_history_insert_anon'
  ) THEN
    CREATE POLICY rfid_scans_history_insert_anon ON public.rfid_scans_history FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans_history' AND policyname = 'rfid_scans_history_update_anon'
  ) THEN
    CREATE POLICY rfid_scans_history_update_anon ON public.rfid_scans_history FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
END$$;

-- RFID Scans policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_select_anon'
  ) THEN
    CREATE POLICY rfid_scans_select_anon ON public.rfid_scans FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_insert_anon'
  ) THEN
    CREATE POLICY rfid_scans_insert_anon ON public.rfid_scans FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_update_anon'
  ) THEN
    CREATE POLICY rfid_scans_update_anon ON public.rfid_scans FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'rfid_scans' AND policyname = 'rfid_scans_delete_anon'
  ) THEN
    CREATE POLICY rfid_scans_delete_anon ON public.rfid_scans FOR DELETE USING (true);
  END IF;
END$$;

-- Student SMS policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_sms' AND policyname = 'student_sms_select_anon'
  ) THEN
    CREATE POLICY student_sms_select_anon ON public.student_sms FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_sms' AND policyname = 'student_sms_insert_anon'
  ) THEN
    CREATE POLICY student_sms_insert_anon ON public.student_sms FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_sms' AND policyname = 'student_sms_update_anon'
  ) THEN
    CREATE POLICY student_sms_update_anon ON public.student_sms FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_sms' AND policyname = 'student_sms_delete_anon'
  ) THEN
    CREATE POLICY student_sms_delete_anon ON public.student_sms FOR DELETE USING (true);
  END IF;
END$$;

-- SMS History policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sms_history' AND policyname = 'sms_history_select_anon'
  ) THEN
    CREATE POLICY sms_history_select_anon ON public.sms_history FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sms_history' AND policyname = 'sms_history_insert_anon'
  ) THEN
    CREATE POLICY sms_history_insert_anon ON public.sms_history FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'sms_history' AND policyname = 'sms_history_update_anon'
  ) THEN
    CREATE POLICY sms_history_update_anon ON public.sms_history FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
END$$;

-- Users policies
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_select_anon'
  ) THEN
    CREATE POLICY users_select_anon ON public.users FOR SELECT USING (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_insert_anon'
  ) THEN
    CREATE POLICY users_insert_anon ON public.users FOR INSERT WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_update_anon'
  ) THEN
    CREATE POLICY users_update_anon ON public.users FOR UPDATE USING (true) WITH CHECK (true);
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'users' AND policyname = 'users_delete_anon'
  ) THEN
    CREATE POLICY users_delete_anon ON public.users FOR DELETE USING (true);
  END IF;
END$$;

-- ==========================
-- Realtime publication
-- ==========================
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rfid_scans'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rfid_scans;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'rfid_scans_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.rfid_scans_history;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'student_sms'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.student_sms;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'sms_history'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.sms_history;
  END IF;

END$$;

-- ==========================
-- Optional sample data (comment out in production)
-- ==========================
-- insert into public.students (rfid, name, email, parent_phone, grade, section, avatar)
-- values ('STU001','John Doe','john@example.com','+1 555 111 2222','10','A','JD'),
--        ('STU002','ane Smith','jane@example.com','+1 555 333 4444','11','B','JS');
--
-- insert into public.rfid_scans_history (student_id, date, status)
-- values (1, current_date, 'present'), (2, current_date, 'absent');


