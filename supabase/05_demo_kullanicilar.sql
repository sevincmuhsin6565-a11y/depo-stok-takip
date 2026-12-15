-- =====================================================================
-- 05_demo_kullanicilar.sql · Demo kullanıcılarına rol, depo yetkisi ve
-- açılış stoğu verir.
--
-- ÖNCE: Supabase > Authentication > Users > Add user > Create new user ile
-- şu üç kullanıcıyı oluşturun ("Auto Confirm User" işaretli olsun):
--   sorumlu@example.com   → Selin Aydın, depo sorumlusu, tüm depolar
--   hammadde@example.com  → Ayşe Kaya, personel, MRK ve URT
--   mamul@example.com     → Mehmet Yıldız, personel, URT ve MAM
-- Şifreleri siz belirleyin; bu dosyada ve GitHub'da şifre yoktur.
-- SONRA bu dosyayı SQL Editor'da çalıştırın. Tekrar çalıştırmak demo
-- verisini sıfırlar.
-- =====================================================================

do $$
declare
  v_sorumlu uuid;
  v_ayse    uuid;
  v_mehmet  uuid;
begin
  select id into v_sorumlu from auth.users where email = 'sorumlu@example.com';
  select id into v_ayse    from auth.users where email = 'hammadde@example.com';
  select id into v_mehmet  from auth.users where email = 'mamul@example.com';

  if v_sorumlu is null or v_ayse is null or v_mehmet is null then
    raise exception 'Önce üç demo kullanıcısını Authentication > Users bölümünde oluşturun: sorumlu@example.com, hammadde@example.com, mamul@example.com';
  end if;

  insert into public.kullanici (id, ad_soyad, rol, aktif) values
    (v_sorumlu, 'Selin Aydın',   'sorumlu',  true),
    (v_ayse,    'Ayşe Kaya',     'personel', true),
    (v_mehmet,  'Mehmet Yıldız', 'personel', true)
  on conflict (id) do update set ad_soyad = excluded.ad_soyad, rol = excluded.rol, aktif = true;

  delete from public.depo_yetki where kullanici_id in (v_sorumlu, v_ayse, v_mehmet);
  insert into public.depo_yetki (kullanici_id, depo_id)
  select v_ayse, id from public.depo where kod in ('MRK', 'URT')
  union all
  select v_mehmet, id from public.depo where kod in ('URT', 'MAM');

  perform ic.demo_yukle(v_sorumlu);
end $$;
