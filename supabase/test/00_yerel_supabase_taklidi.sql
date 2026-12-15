-- =====================================================================
-- YALNIZ YEREL TEST İÇİN. Supabase'de ÇALIŞTIRMAYIN.
-- Süper kullanıcıyla çalışır ve Supabase'in yetki düzenini taklit eder:
--   anon, authenticated   : tarayıcıdan gelen istekler (giriş yapmamış / yapmış)
--   supabase_auth_admin   : auth şemasının ve auth.users tablosunun sahibi
--   proje_sahibi          : Supabase'deki "postgres" rolünün karşılığı; SÜPER
--                           KULLANICI DEĞİL. Proje dosyaları (01–05) bu rolle
--                           çalıştırılır; böylece Supabase'de yetki yüzünden
--                           çıkabilecek hatalar burada da çıkar.
-- auth.uid(): Supabase'deki gibi isteğin JWT "sub" alanını döndürür.
-- =====================================================================
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then create role supabase_auth_admin nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'proje_sahibi') then
    create role proje_sahibi login nosuperuser nobypassrls;
  end if;
end $$;

create schema if not exists auth authorization supabase_auth_admin;
create table if not exists auth.users (
  id                  uuid primary key default gen_random_uuid(),
  email               text unique not null,
  raw_user_meta_data  jsonb not null default '{}'::jsonb
);
alter table auth.users owner to supabase_auth_admin;

create or replace function auth.uid() returns uuid
language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
alter function auth.uid() owner to supabase_auth_admin;

-- Supabase'de postgres rolünün auth.users üzerindeki yetkileri: okuma,
-- yabancı anahtar ve tetikleyici. Sahiplik yok (tetikleyici silemez).
grant usage on schema auth to proje_sahibi, anon, authenticated;
grant select, references, trigger on auth.users to proje_sahibi;
grant execute on function auth.uid() to proje_sahibi, anon, authenticated;

-- Veritabanında şema açabilme ve public şemasını kullanma
do $$ begin execute format('grant create on database %I to proje_sahibi', current_database()); end $$;
grant usage, create on schema public to proje_sahibi;
grant usage on schema public to anon, authenticated;
