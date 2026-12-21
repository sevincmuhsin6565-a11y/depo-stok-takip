-- =====================================================================
-- YALNIZ YEREL TEST İÇİN. Veritabanı kurallarını üç demo kullanıcısıyla
-- dener; her test bir senaryoya (S) veya kurala (İK) bağlıdır.
-- Çalıştırma: supabase/test/calistir.sh
-- =====================================================================
\set ON_ERROR_STOP on
\pset pager off

-- ---------- Test yardımcıları ----------
create schema if not exists test;
create table if not exists test.sonuc (no serial primary key, kod text, aciklama text, gecti boolean, ayrinti text);
create table if not exists test.durum (anahtar text primary key, deger text);
grant usage on schema test to anon, authenticated;
grant select, insert, update on test.sonuc, test.durum to anon, authenticated;
grant usage on sequence test.sonuc_no_seq to anon, authenticated;

create or replace function test.kimlik(p_email text) returns void
language plpgsql security definer as $$
begin
  perform set_config('request.jwt.claim.sub',
                     coalesce((select id::text from auth.users where email = p_email), ''), false);
end $$;

create or replace function test.urun(p_kod text) returns uuid
language sql stable security definer as $$ select id from public.urun where kod = p_kod $$;

create or replace function test.depo(p_kod text) returns uuid
language sql stable security definer as $$ select id from public.depo where kod = p_kod $$;

create or replace function test.raf(p_depo text, p_raf text) returns uuid
language sql stable security definer as $$
  select r.id from public.raf r join public.depo d on d.id = r.depo_id where d.kod = p_depo and r.kod = p_raf $$;

create or replace function test.stok(p_urun text, p_depo text, p_raf text) returns numeric
language sql stable security definer as $$
  select coalesce((select s.miktar from public.stok s
                   where s.urun_id = test.urun(p_urun) and s.raf_id = test.raf(p_depo, p_raf)), 0) $$;

create or replace function test.kullanici(p_email text) returns uuid
language sql stable security definer as $$ select id from auth.users where email = p_email $$;

create or replace function test.kaydet(p_kod text, p_aciklama text, p_gecti boolean, p_ayrinti text default null)
returns void language sql as $$
  insert into test.sonuc (kod, aciklama, gecti, ayrinti) values (p_kod, p_aciklama, coalesce(p_gecti, false), p_ayrinti)
$$;

create or replace function test.sakla(p_anahtar text, p_deger text) returns void language sql as $$
  insert into test.durum values (p_anahtar, p_deger) on conflict (anahtar) do update set deger = excluded.deger
$$;
create or replace function test.al(p_anahtar text) returns text language sql stable as $$
  select deger from test.durum where anahtar = p_anahtar
$$;

-- Hata beklenen işlem: verilen SQL hata vermeli ve hata "hint"i beklenen olmalı
create or replace function test.hata_bekle(p_kod text, p_aciklama text, p_sql text, p_beklenen text)
returns void language plpgsql as $$
declare
  v_hint text; v_msg text; v_state text;
begin
  execute p_sql;
  perform test.kaydet(p_kod, p_aciklama, false, 'Hata bekleniyordu ama işlem başarılı oldu');
exception when others then
  get stacked diagnostics v_hint = pg_exception_hint, v_msg = message_text, v_state = returned_sqlstate;
  perform test.kaydet(p_kod, p_aciklama,
                      coalesce(v_hint, '') = p_beklenen or v_state = p_beklenen,
                      format('[%s] %s (hint: %s)', v_state, v_msg, coalesce(v_hint, '-')));
end $$;


-- =====================================================================
-- A. Ayşe Kaya · personel · MRK ve URT
-- =====================================================================
set role authenticated;
select test.kimlik('hammadde@example.com');

do $$
declare r jsonb; v_kimlik uuid := gen_random_uuid(); h record;
begin
  r := public.stok_giris(v_kimlik, test.urun('IP-001'), test.raf('MRK', 'A-04'), 2, 'çuval', 'tedarik', 'IRS-1001');
  select girilen_miktar, girilen_birim, carpan, miktar into h from public.v_hareket where hareket_no = (r ->> 'hareket_no')::bigint;
  perform test.kaydet('T01', 'Giriş: 2 çuval iplik 50 kg olarak kaydedilir (G-05, İK-05, S-01)',
    (r ->> 'miktar')::numeric = 50 and (r ->> 'raf_miktari')::numeric = 50
    and h.girilen_miktar = 2 and h.girilen_birim = 'çuval' and h.carpan = 25 and h.miktar = 50, r::text);
end $$;

select test.hata_bekle('T02a', 'Adet birimli üründe 2,5 adet reddedilir (S-02, İK-04)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 2.5, 'adet', 'uretime', 'IE-1')$q$,
         test.urun('AM-001'), test.raf('MRK', 'A-03')), 'S-02');
select test.hata_bekle('T02b', 'Sıfır miktar reddedilir (S-02)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 0, 'adet', 'uretime', 'IE-1')$q$,
         test.urun('AM-001'), test.raf('MRK', 'A-03')), 'S-02');
select test.hata_bekle('T02c', 'Eksi miktar reddedilir (S-02)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, -3, 'adet', 'uretime', 'IE-1')$q$,
         test.urun('AM-001'), test.raf('MRK', 'A-03')), 'S-02');
select test.hata_bekle('T03', 'Ürüne tanımlı olmayan birim reddedilir: iplikte koli (S-01)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 1, 'koli', 'uretime', 'IE-1')$q$,
         test.urun('IP-001'), test.raf('MRK', 'A-01')), 'S-01');
select test.hata_bekle('T04', 'Raftaki 40 adetten 60 adet çıkış reddedilir (S-03, İK-01)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 60, 'adet', 'uretime', 'IE-1')$q$,
         test.urun('AM-001'), test.raf('MRK', 'A-03')), 'S-03');
select test.kaydet('T04b', 'Reddedilen çıkıştan sonra stok değişmedi (40 adet)', test.stok('AM-001', 'MRK', 'A-03') = 40,
                   test.stok('AM-001', 'MRK', 'A-03')::text);

do $$
declare r jsonb; v_kimlik uuid := gen_random_uuid();
begin
  r := public.stok_cikis(v_kimlik, test.urun('AM-001'), test.raf('MRK', 'A-03'), 10, 'adet', 'uretime', 'IE-77');
  perform test.sakla('T05_kimlik', v_kimlik::text);
  perform test.sakla('T05_hno', r ->> 'hareket_no');
  perform test.kaydet('T05', 'Çıkış: 40 adetten 10 adet; kalan 30 (G-06)', (r ->> 'raf_miktari')::numeric = 30, r::text);
end $$;

select test.hata_bekle('T06a', 'Sevkiyat çıkışında belge numarası zorunlu (İK-14)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 1, 'adet', 'sevkiyat', null)$q$,
         test.urun('AM-001'), test.raf('MRK', 'A-03')), 'IK-14');
select test.hata_bekle('T06b', 'Fire çıkışında açıklama zorunlu (İK-14)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 1, 'adet', 'fire', null, null)$q$,
         test.urun('AM-001'), test.raf('MRK', 'A-03')), 'IK-14');
select test.hata_bekle('T06c', 'Tedarik girişinde irsaliye numarası zorunlu (İK-14)',
  format($q$select public.stok_giris(gen_random_uuid(), %L, %L, 1, 'kg', 'tedarik', '')$q$,
         test.urun('IP-001'), test.raf('MRK', 'A-04')), 'IK-14');

do $$
declare r jsonb; n int;
begin
  -- Aynı işlem kimliğiyle ikinci istek (çift tıklama / yeniden gönderme)
  r := public.stok_cikis(test.al('T05_kimlik')::uuid, test.urun('AM-001'), test.raf('MRK', 'A-03'),
                         10, 'adet', 'uretime', 'IE-77');
  select count(*) into n from public.v_hareket where urun_kod = 'AM-001' and kaynak_raf_kod = 'A-03' and tur = 'cikis';
  perform test.kaydet('T07', 'Aynı işlem kimliğiyle ikinci istek yeni hareket oluşturmaz; stok bir kez düşer (S-05, İK-03)',
    (r ->> 'tekrar')::boolean and n = 1 and test.stok('AM-001', 'MRK', 'A-03') = 30,
    format('tekrar=%s, cikis_hareketi=%s, stok=%s', r ->> 'tekrar', n, test.stok('AM-001', 'MRK', 'A-03')));
end $$;

select test.hata_bekle('T08', 'Yetkisiz depoda (MAM) çıkış reddedilir (S-12, İK-06)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 1, 'adet', 'sevkiyat', 'SVK-9')$q$,
         test.urun('HV-001'), test.raf('MAM', 'M-01')), 'S-12');

select test.hata_bekle('T09a', 'Personel sayım farkını onaylayamaz (S-11)',
  $q$select public.sayim_karar(gen_random_uuid(), 1, true, null)$q$, 'S-11');
select test.hata_bekle('T09b', 'Personel transfer iptal edemez (S-11, İK-09)',
  $q$select public.transfer_iptal(gen_random_uuid(), 1, 'deneme')$q$, 'S-11');
select test.hata_bekle('T09c', 'Personel ters kayıt yapamaz (S-11, İK-11)',
  $q$select public.ters_kayit(gen_random_uuid(), 1, 'deneme')$q$, 'S-11');
select test.hata_bekle('T09d', 'Personel demo verisini sıfırlayamaz (S-11)',
  $q$select public.demo_verisi_yukle()$q$, 'S-11');
select test.hata_bekle('T09e', 'Personel kullanıcı yetkisi değiştiremez (S-11, İK-16)',
  format($q$select public.kullanici_guncelle(%L, 'sorumlu', true, '{MAM}')$q$, test.kullanici('hammadde@example.com')), 'S-11');

select test.hata_bekle('T10a', 'Tabloya doğrudan stok eklenemez (K-04)',
  format($q$insert into public.stok (urun_id, raf_id, miktar) values (%L, %L, 999)$q$,
         test.urun('HV-001'), test.raf('MRK', 'A-06')), '42501');
select test.hata_bekle('T10b', 'Stok tablosu doğrudan güncellenemez (K-04)',
  $q$update public.stok set miktar = 999999$q$, '42501');
select test.hata_bekle('T10c', 'Hareket kaydı doğrudan silinemez (K-04, İK-11)',
  $q$delete from public.hareket$q$, '42501');
select test.hata_bekle('T10d', 'Doğrudan hareket kaydı eklenemez (K-04)',
  $q$insert into public.hareket (islem_kimligi, tur, urun_id, hedef_raf_id, miktar, girilen_miktar, girilen_birim, kullanici_id)
     values (gen_random_uuid(), 'giris', gen_random_uuid(), gen_random_uuid(), 1, 1, 'adet', gen_random_uuid())$q$, '42501');

select test.hata_bekle('T12a', 'Kaynak ve hedef raf aynı olamaz (S-08, İK-07)',
  format($q$select public.raf_transfer(gen_random_uuid(), %L, %L, %L, 1, 'kg')$q$,
         test.urun('IP-001'), test.raf('MRK', 'A-01'), test.raf('MRK', 'A-01')), 'S-08');
select test.hata_bekle('T12b', 'Depo transferinde kaynak ve hedef depo aynı olamaz (S-08)',
  format($q$select public.transfer_gonder(gen_random_uuid(), %L, %L, %L, 1, 'kg')$q$,
         test.urun('IP-001'), test.raf('MRK', 'A-01'), test.depo('MRK')), 'S-08');

do $$
declare r jsonb;
begin
  r := public.raf_transfer(gen_random_uuid(), test.urun('IP-001'), test.raf('MRK', 'A-01'), test.raf('MRK', 'A-05'), 100, 'kg');
  perform test.kaydet('T13', 'Raf transferi: A-01 1500→1400, A-05 0→100 (G-07)',
    (r ->> 'kaynak_kalan')::numeric = 1400 and (r ->> 'hedef_yeni')::numeric = 100, r::text);
end $$;

do $$
declare r jsonb; v_once numeric; v_sonra numeric; v_yolda numeric;
begin
  select sum(miktar) into v_once from public.v_stok where urun_kod = 'IP-001';
  r := public.transfer_gonder(gen_random_uuid(), test.urun('IP-001'), test.raf('MRK', 'A-02'), test.depo('URT'), 12, 'çuval');
  perform test.sakla('T14_tno', r ->> 'transfer_no');
  perform test.sakla('T14_hno', r ->> 'hareket_no');
  select sum(miktar) into v_sonra from public.v_stok where urun_kod = 'IP-001';
  select sum(miktar) into v_yolda from public.v_transfer where urun_kod = 'IP-001' and durum = 'yolda';
  perform test.kaydet('T14a', 'Depo transferi: 12 çuval (300 kg) yola çıkar; raflar + yolda toplamı korunur (G-08, İK-08)',
    (r ->> 'kaynak_kalan')::numeric = 450 and r ->> 'durum' = 'yolda' and v_sonra + v_yolda = v_once,
    format('%s · önce=%s sonra=%s yolda=%s', r::text, v_once, v_sonra, v_yolda));
end $$;

select test.hata_bekle('T14b', 'Transferi gönderen kişi teslim alamaz (S-09, İK-07)',
  format($q$select public.transfer_teslim_al(gen_random_uuid(), %s, %L)$q$,
         test.al('T14_tno'), test.raf('URT', 'H-01')), 'S-09');

do $$
declare r jsonb;
begin
  r := public.transfer_gonder(gen_random_uuid(), test.urun('BY-001'), test.raf('MRK', 'B-01'), test.depo('URT'), 1, 'bidon');
  perform test.sakla('T15_tno', r ->> 'transfer_no');
  perform test.kaydet('T15a', 'Depo transferi: 1 bidon boya (20 kg) yola çıkar; B-01 400→380',
    (r ->> 'kaynak_kalan')::numeric = 380, r::text);
end $$;

do $$
declare n_mam int; v_depolar text;
begin
  select count(*) into n_mam from public.v_stok where depo_kod = 'MAM';
  select string_agg(kod, ',' order by kod) into v_depolar from public.v_depolarim;
  perform test.kaydet('T21a', 'Ayşe MAM stoklarını göremez; depo listesi yalnız MRK, URT (İK-06, G-02)',
    n_mam = 0 and v_depolar = 'MRK,URT', format('MAM satırı=%s, depolar=%s', n_mam, v_depolar));
end $$;

do $$
declare n_havlu int; v_iplik boolean; n_yuzde int;
begin
  select count(*) into n_havlu from public.urun_ara('havlu');
  select exists (select 1 from public.urun_ara('IPLIK') where kod = 'IP-001') into v_iplik;
  select count(*) into n_yuzde from public.urun_ara('%');
  perform test.kaydet('T25', 'Arama: "havlu" 4 ürün, "IPLIK" ipliği bulur (Türkçe harf ve büyük-küçük farkı yok), "%" hiçbir şey bulmaz (G-03)',
    n_havlu = 4 and v_iplik and n_yuzde = 0, format('havlu=%s, IPLIK=%s, yuzde=%s', n_havlu, v_iplik, n_yuzde));
end $$;

do $$
declare r jsonb;
begin
  r := public.islem_sorgula(test.al('T05_kimlik')::uuid);
  perform test.kaydet('T23a', 'Bağlantı koptuktan sonra işlem kimliğiyle sorgu: kayıt bulunur (S-06)',
    (r ->> 'bulundu')::boolean and (r -> 'sonuc' ->> 'hareket_no') = test.al('T05_hno'), r::text);
end $$;

reset role;


-- =====================================================================
-- B. Mehmet Yıldız · personel · URT ve MAM
-- =====================================================================
set role authenticated;
select test.kimlik('mamul@example.com');

do $$
declare r jsonb;
begin
  r := public.transfer_teslim_al(gen_random_uuid(), test.al('T14_tno')::bigint, test.raf('URT', 'H-01'));
  perform test.sakla('T14_teslim_hno', r ->> 'hareket_no');
  perform test.kaydet('T14c', 'Hedef depodaki başka kullanıcı teslim alır: H-01 200→500 (G-08)',
    (r ->> 'raf_miktari')::numeric = 500 and r ->> 'durum' = 'teslim_edildi', r::text);
end $$;

select test.hata_bekle('T14d', 'Teslim alınmış transfer yeniden teslim alınamaz (S-09)',
  format($q$select public.transfer_teslim_al(gen_random_uuid(), %s, %L)$q$,
         test.al('T14_tno'), test.raf('URT', 'H-01')), 'S-09');

do $$
declare n int;
begin
  select count(*) into n from public.v_transfer where transfer_no = test.al('T15_tno')::bigint and durum = 'yolda';
  perform test.kaydet('T15b', 'Hedef depo personeli kendisine gelen transferi görür (S-09, İK-06)', n = 1, n::text);
end $$;

do $$
declare r jsonb;
begin
  r := public.sayim_gir(gen_random_uuid(), test.urun('HV-001'), test.raf('MAM', 'M-02'), 95, 'adet');
  perform test.sakla('T16_sno', r ->> 'sayim_no');
  perform test.kaydet('T16a', 'Sayım: sistem 100, sayılan 95; fark −5 onay bekler, stok değişmez (G-11, İK-10)',
    (r ->> 'fark')::numeric = -5 and r ->> 'durum' = 'bekliyor' and test.stok('HV-001', 'MAM', 'M-02') = 100, r::text);
end $$;

select test.hata_bekle('T16b', 'Aynı raf ve ürün için ikinci bekleyen sayım açılamaz (S-10, İK-10)',
  format($q$select public.sayim_gir(gen_random_uuid(), %L, %L, 90, 'adet')$q$,
         test.urun('HV-001'), test.raf('MAM', 'M-02')), 'S-10');

do $$
declare r jsonb;
begin
  r := public.stok_cikis(gen_random_uuid(), test.urun('HV-001'), test.raf('MAM', 'M-02'), 20, 'adet', 'sevkiyat', 'SVK-1');
  perform test.kaydet('T16c', 'Sayım onay beklerken aynı raftan 20 adet çıkış: 100→80', (r ->> 'raf_miktari')::numeric = 80, r::text);
end $$;

do $$
declare r jsonb;
begin
  r := public.sayim_gir(gen_random_uuid(), test.urun('BR-001'), test.raf('MAM', 'M-04'), 100, 'adet');
  perform test.sakla('T17_sno', r ->> 'sayim_no');
  perform test.kaydet('T17a', 'Sayım: sistem 144, sayılan 100; fark −44 onay bekler', (r ->> 'fark')::numeric = -44, r::text);
  r := public.stok_cikis(gen_random_uuid(), test.urun('BR-001'), test.raf('MAM', 'M-04'), 10, 'koli', 'sevkiyat', 'SVK-2');
  perform test.kaydet('T17b', 'Ardından 10 koli (120 adet) sevkiyat: 144→24 (İK-05)', (r ->> 'raf_miktari')::numeric = 24, r::text);
end $$;

do $$
declare r jsonb;
begin
  r := public.stok_cikis(gen_random_uuid(), test.urun('HV-002'), test.raf('MAM', 'M-03'), 50, 'adet', 'sevkiyat', 'SVK-3');
  perform test.kaydet('T18', 'Kritik seviyenin altına düşen çıkış yapılır ve uyarı döner: 180 / 200 (S-07, İK-13)',
    (r ->> 'kritik')::boolean and (r ->> 'depo_toplam')::numeric = 180 and (r ->> 'esik')::numeric = 200, r::text);
end $$;

do $$
declare n int; r jsonb;
begin
  select count(*) into n from public.v_stok where depo_kod = 'MRK';
  r := public.islem_sorgula(test.al('T05_kimlik')::uuid);
  perform test.kaydet('T21b', 'Mehmet MRK stoklarını göremez (İK-06)', n = 0, n::text);
  perform test.kaydet('T23b', 'Başkasının işlem kimliği sorgulanamaz (S-06)', not (r ->> 'bulundu')::boolean, r::text);
end $$;

select test.hata_bekle('T19a', 'Pasif ürünle işlem yapılamaz: BR-002 (S-13, İK-12)',
  format($q$select public.stok_giris(gen_random_uuid(), %L, %L, 1, 'adet', 'uretimden')$q$,
         test.urun('BR-002'), test.raf('MAM', 'M-05')), 'S-13');

reset role;


-- =====================================================================
-- C. Selin Aydın · depo sorumlusu · tüm depolar
-- =====================================================================
set role authenticated;
select test.kimlik('sorumlu@example.com');

select test.hata_bekle('T14e', 'Teslim alınmış transfer iptal edilemez (İK-09)',
  format($q$select public.transfer_iptal(gen_random_uuid(), %s, 'deneme gerekçe')$q$, test.al('T14_tno')), 'IK-09');

do $$
declare r jsonb;
begin
  r := public.transfer_iptal(gen_random_uuid(), test.al('T15_tno')::bigint, 'Malzeme hedefte bulunamadı, araştırılıyor');
  perform test.kaydet('T15c', 'Sorumlu yoldaki transferi iptal eder; miktar kaynağa döner: B-01 380→400 (G-13, İK-09)',
    r ->> 'durum' = 'iptal' and (r ->> 'raf_miktari')::numeric = 400, r::text);
end $$;

do $$
declare r jsonb;
begin
  r := public.sayim_karar(gen_random_uuid(), test.al('T16_sno')::bigint, true, null);
  perform test.kaydet('T16d', 'Onayda sayım anındaki fark uygulanır: 80−5 = 75, 95''e eşitlenmez (İK-10)',
    (r ->> 'raf_miktari')::numeric = 75 and r ->> 'durum' = 'onaylandi', r::text);
end $$;

select test.hata_bekle('T17c', 'Farkı uygulamak stoğu eksiye düşürecekse onay reddedilir (S-10)',
  format($q$select public.sayim_karar(gen_random_uuid(), %s, true, null)$q$, test.al('T17_sno')), 'S-10');
select test.hata_bekle('T17d', 'Sayımı reddetmek için gerekçe zorunlu (İK-14)',
  format($q$select public.sayim_karar(gen_random_uuid(), %s, false, null)$q$, test.al('T17_sno')), 'IK-14');

do $$
declare r jsonb;
begin
  r := public.sayim_karar(gen_random_uuid(), test.al('T17_sno')::bigint, false, 'Yeniden sayılacak');
  perform test.kaydet('T17e', 'Sorumlu sayımı gerekçeyle reddeder; stok değişmez (G-12)',
    r ->> 'durum' = 'reddedildi' and test.stok('BR-001', 'MAM', 'M-04') = 24, r::text);
end $$;

select test.hata_bekle('T19b', 'Stoğu olan ürün pasife alınamaz (S-13, İK-12)',
  format($q$select public.urun_durum_degistir(%L, false)$q$, test.urun('HV-001')), 'S-13');

do $$
declare r jsonb;
begin
  r := public.ters_kayit(gen_random_uuid(), test.al('T05_hno')::bigint, 'Yanlış ürün seçildi');
  perform test.kaydet('T22a', 'Ters kayıt: hatalı çıkış silinmeden geri alınır; A-03 30→40 (G-14, İK-11)',
    test.stok('AM-001', 'MRK', 'A-03') = 40 and (r ->> 'duzeltilen_hareket_no') = test.al('T05_hno'), r::text);
end $$;

select test.hata_bekle('T22b', 'Bir hareket ikinci kez ters kayıtla düzeltilemez (İK-11)',
  format($q$select public.ters_kayit(gen_random_uuid(), %s, 'ikinci deneme')$q$, test.al('T05_hno')), 'IK-11');
select test.hata_bekle('T22c', 'Gönderim kaydına ters kayıt yapılamaz; yoldaki transfer iptal edilir (İK-09, İK-11)',
  format($q$select public.ters_kayit(gen_random_uuid(), %s, 'deneme')$q$, test.al('T14_hno')), 'IK-11');

do $$
declare r jsonb; v_toplam_once numeric; v_toplam_sonra numeric;
begin
  select sum(miktar) into v_toplam_once from public.stok where urun_id = test.urun('IP-001');
  r := public.ters_kayit(gen_random_uuid(), test.al('T14_teslim_hno')::bigint, 'Yanlış depoya gönderilmiş');
  select sum(miktar) into v_toplam_sonra from public.stok where urun_id = test.urun('IP-001');
  perform test.kaydet('T22d', 'Teslim alınmış transfer ters kayıtla geri alınır: URT H-01 500→200, MRK A-02 450→750; toplam değişmez (İK-09)',
    test.stok('IP-001', 'URT', 'H-01') = 200 and test.stok('IP-001', 'MRK', 'A-02') = 750
    and v_toplam_once = v_toplam_sonra and r ->> 'cikan_raf' = 'H-01' and r ->> 'giren_raf' = 'A-02',
    format('%s · toplam %s → %s', r::text, v_toplam_once, v_toplam_sonra));
end $$;

select test.hata_bekle('T19c', 'Stoğu olan raf pasife alınamaz (S-13, İK-12)',
  format($q$select public.raf_durum_degistir(%L, false)$q$, test.raf('MAM', 'M-01')), 'S-13');

do $$
declare r jsonb;
begin
  r := public.raf_durum_degistir(test.raf('MAM', 'M-08'), false);
  perform test.kaydet('T19d', 'Boş raf pasife alınır (G-15, İK-16)', not (r ->> 'aktif')::boolean, r::text);
end $$;

select test.hata_bekle('T19e', 'Pasif rafa giriş yapılamaz (S-13, İK-12)',
  format($q$select public.stok_giris(gen_random_uuid(), %L, %L, 1, 'koli', 'uretimden')$q$,
         test.urun('HV-001'), test.raf('MAM', 'M-08')), 'S-13');

do $$
declare r jsonb; v_gelen numeric;
begin
  r := public.transfer_gonder(gen_random_uuid(), test.urun('HV-001'), test.raf('MAM', 'M-01'), test.depo('URT'), 2, 'koli');
  select yolda_gelen into v_gelen from public.v_depo_stok where urun_kod = 'HV-001' and depo_kod = 'URT';
  perform test.kaydet('T26', 'Yoldaki transfer hedef deponun "yolda gelen" bilgisinde görünür: 2 koli = 48 adet (S-09)',
    (r ->> 'miktar')::numeric = 48 and v_gelen = 48, format('%s · yolda_gelen=%s', r::text, v_gelen));
end $$;

do $$
declare n int;
begin
  select count(distinct depo_kod) into n from public.v_stok;
  perform test.kaydet('T21c', 'Sorumlu üç deponun stoğunu da görür (İK-06)', n = 3, n::text);
  perform public.kullanici_guncelle(test.kullanici('mamul@example.com'), 'personel', false, '{URT,MAM}');
end $$;

reset role;


-- =====================================================================
-- D. Hesabı kapatılmış kullanıcı (S-14)
-- =====================================================================
set role authenticated;
select test.kimlik('mamul@example.com');

select test.hata_bekle('T20a', 'Pasife alınmış kullanıcı açık oturumla işlem yapamaz (S-14, İK-15)',
  format($q$select public.stok_cikis(gen_random_uuid(), %L, %L, 1, 'adet', 'sevkiyat', 'SVK-4')$q$,
         test.urun('HV-001'), test.raf('MAM', 'M-01')), 'S-14');

do $$
declare n int;
begin
  select count(*) into n from public.v_stok;
  perform test.kaydet('T20b', 'Pasif kullanıcı hiçbir stoğu göremez (S-14)', n = 0, n::text);
end $$;

reset role;

set role authenticated;
select test.kimlik('sorumlu@example.com');
select public.kullanici_guncelle(test.kullanici('mamul@example.com'), 'personel', true, '{URT,MAM}');
reset role;


-- =====================================================================
-- E. Giriş yapmamış ziyaretçi (anon)
-- =====================================================================
set role anon;
select test.kimlik('yok@example.com');
select test.hata_bekle('T21d', 'Giriş yapmamış ziyaretçi stok okuyamaz (K-04)', $q$select * from public.stok$q$, '42501');
select test.hata_bekle('T21e', 'Giriş yapmamış ziyaretçi işlem fonksiyonu çağıramaz (K-04)',
  $q$select public.stok_cikis(gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), 1, 'adet', 'uretime', 'X')$q$, '42501');
reset role;


-- =====================================================================
-- F. Veritabanı sahibi gözüyle bütünlük kontrolleri
-- =====================================================================
select test.hata_bekle('T11a', 'Veritabanı sahibi bile hareket silemez (İK-11)',
  $q$delete from public.hareket where id = 1$q$, 'IK-11');
select test.hata_bekle('T11b', 'Veritabanı sahibi bile hareketi değiştiremez (İK-11)',
  $q$update public.hareket set miktar = 1 where id = 1$q$, 'IK-11');

-- Defter tutarlılığı: her raf için stok = rafa girenler − raftan çıkanlar
select test.kaydet('T24a', 'Defter tutarlılığı: her raftaki stok, hareketlerin toplamına eşit (K-03, K-08)',
  (select count(*) = 0 from (
     select s.miktar,
            coalesce((select sum(h.miktar) from public.hareket h where h.urun_id = s.urun_id and h.hedef_raf_id = s.raf_id), 0)
          - coalesce((select sum(h.miktar) from public.hareket h where h.urun_id = s.urun_id and h.kaynak_raf_id = s.raf_id), 0)
            as defter
     from public.stok s) x
   where x.miktar <> x.defter));

-- Yolda korunumu: gönderilen − teslim alınan − iptal edilen = yoldaki
select test.kaydet('T24b', 'Yoldaki miktar, transfer hareketleriyle tutarlı (İK-08)',
  (select coalesce(sum(case h.tur when 'transfer_gonder' then h.miktar else -h.miktar end), 0)
     from public.hareket h where h.tur in ('transfer_gonder', 'transfer_teslim', 'transfer_iptal'))
  = (select coalesce(sum(miktar), 0) from public.transfer where durum = 'yolda'));

select test.kaydet('T24c', 'Hiçbir rafta eksi stok yok (İK-01, B-03)', (select coalesce(min(miktar), 0) >= 0 from public.stok));


-- =====================================================================
-- G. Demo verisini sıfırlama (G-18) ve Supabase ortam kuralı
-- =====================================================================
-- Supabase, API'den gelen isteklerde WHERE koşulu olmayan UPDATE ve DELETE
-- komutlarını engeller (pg_safeupdate eklentisi). Yerel PostgreSQL'de bu
-- eklenti yok; bu yüzden proje fonksiyonlarının gövdeleri taranır. Kural,
-- 15.12.2026'da canlı uygulamada demo sıfırlama denenirken ortaya çıktı.
with ifadeler as (
  select p.proname as fonksiyon, m[1] as ifade
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
  cross join lateral regexp_matches(
    regexp_replace(p.prosrc, '--[^\n]*', '', 'g'),
    '(update\s+(?:public|ic)\.\w+(?:\s+(?:as\s+)?\w+)?\s+set\s[^;]*;|delete\s+from\s+(?:public|ic)\.\w+[^;]*;)', 'gi') m
  where n.nspname in ('public', 'ic')
), wheresiz as (
  select * from ifadeler where ifade !~* '\mwhere\M'
)
select test.kaydet('T26a', 'Fonksiyonlarda WHERE koşulu olmayan UPDATE veya DELETE yok (Supabase pg_safeupdate)',
  (select count(*) = 0 from wheresiz) and (select count(*) > 0 from ifadeler),
  (select coalesce(string_agg(fonksiyon || ': ' || left(regexp_replace(ifade, '\s+', ' ', 'g'), 90), ' | '),
                   (select count(*) from ifadeler) || ' ifade tarandı') from wheresiz));

-- Sorumlu, uygulamadaki düğmenin çağırdığı fonksiyonla demo verisini sıfırlar
set role authenticated;
select test.kimlik('sorumlu@example.com');
do $$
declare r jsonb;
begin
  r := public.demo_verisi_yukle();
  perform test.kaydet('T26b', 'Sorumlu demo verisini sıfırlar: 17 açılış hareketi, açık transfer ve sayım yok, raflar ve BR-002 dışındaki ürünler etkin (G-18)',
    (r ->> 'acilis_hareketi')::int = 17
    and (select count(*) from public.v_hareket) = 17
    and (select count(*) from public.v_transfer) = 0
    and (select count(*) from public.v_sayim) = 0
    and test.stok('IP-001', 'MRK', 'A-01') = 1500
    and test.stok('AM-001', 'MRK', 'A-03') = 40
    and not exists (select 1 from public.raf where not aktif)
    and (select array_agg(kod order by kod) from public.urun where not aktif) = array['BR-002']
    and (select count(*) from public.kritik_seviye) = 13,
    r::text);
end $$;
reset role;

-- Günlük çalışırlık kontrolü (K-07): ziyaretçi yalnız durum bilgisi alır
set role anon;
select test.kaydet('T27a', 'Giriş yapmamış ziyaretçi saglik_kontrolu() ile yalnız durum ve zaman alır: "calisiyor" (K-07)',
  (select r ->> 'durum' = 'calisiyor'
          and (select array_agg(k order by k) from jsonb_object_keys(r) k) = array['durum', 'zaman']
   from (select public.saglik_kontrolu() as r) x),
  (select public.saglik_kontrolu()::text));
reset role;

select test.kaydet('T27b', 'Ziyaretçinin tek yetkisi saglik_kontrolu(); tablolar, görünümler ve diğer fonksiyonlar kapalı (K-04, K-07)',
  (select coalesce(array_agg(p.proname::text order by p.proname), '{}')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'ic') and has_function_privilege('anon', p.oid, 'execute')) = array['saglik_kontrolu']
  and not exists (
    select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'public' and c.relkind in ('r', 'v', 'm', 'p')
       and has_table_privilege('anon', c.oid, 'select, insert, update, delete')),
  (select string_agg(p.proname, ', ')
     from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('public', 'ic') and has_function_privilege('anon', p.oid, 'execute')));
