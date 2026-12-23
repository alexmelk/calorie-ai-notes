-- ============================================================
--  Калории ИИ — облачная синхронизация (Supabase)
--  Выполнить ОДИН раз:
--  Supabase Dashboard → SQL Editor → New query → вставить → Run
-- ============================================================
--
-- Хранилище: одна строка, содержащая всё состояние
-- (все заметки + метки удалений). Слияние выполняется на устройстве,
-- поэтому данные с разных устройств не теряются.
-- Лимита в 100 КБ здесь нет — можно хранить фото и много лет записей.

create table if not exists public.sync_state (
  id         text primary key default 'default',   -- всегда 'default' (одна строка)
  entries    jsonb not null default '[]'::jsonb,   -- все заметки (массив объектов)
  deleted    jsonb not null default '[]'::jsonb,   -- id удалённых заметок (тумбейлы)
  updated_at timestamptz not null default now()
);

-- Права для публичного anon-ключа (именовано «publishable» в новом дашборде)
grant select, insert, update, delete on public.sync_state to anon;

-- Включаем построчную безопасность
alter table public.sync_state enable row level security;

-- Разрешаем приложению (anon-ключ) читать и писать.
-- ВНИМАНИЕ: открытый доступ — по сути как старый ключ JSON-bin.
-- Приватный доступ по аккаунту требует Supabase Auth (можно добавить позже).
drop policy if exists "sync anon all" on public.sync_state;
create policy "sync anon all" on public.sync_state
  for all to anon using (true) with check (true);