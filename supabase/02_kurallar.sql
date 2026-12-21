-- =====================================================================
-- 02_kurallar.sql · İş kuralı fonksiyonları
--
-- Uygulama tablolara doğrudan yazamaz (03_guvenlik.sql). Stoğu değiştiren
-- her işlem buradaki fonksiyonlardan geçer ve her fonksiyon tek bir
-- veritabanı işlemi (transaction) olarak çalışır: ya hepsi kaydedilir
-- ya hiçbiri (K-03).
--
-- Hata mesajlarının "hint" alanı senaryo veya kural numarasını taşır
-- (ör. S-03, IK-14); arayüz bu numaraya göre davranır.
-- Supabase > SQL Editor'da 2. sırada çalıştırılır. Tekrar çalıştırılabilir.
-- =====================================================================


-- =====================================================================
-- A. İç yardımcılar (şema ic, tarayıcıdan çağrılamaz)
-- =====================================================================

-- Sayıyı mesajlarda okunur yazar: 40.00 → 40, 12.50 → 12,5
create or replace function ic.sayi(p numeric) returns text
language sql immutable set search_path = '' as $$
  select case when p = trunc(p) then trunc(p)::bigint::text
              else replace(rtrim(p::text, '0'), '.', ',') end
$$;

-- Türkçe harfleri ve büyük-küçük farkını aramada yok sayar (G-03)
create or replace function ic.ara_normalize(p text) returns text
language sql immutable set search_path = '' as $$
  select lower(translate(coalesce(p, ''), 'İIıĞğÜüŞşÖöÇç', 'iiigguussoocc'))
$$;

-- Arama metnini LIKE desenine çevirir; % ve _ karakterlerini etkisizleştirir
create or replace function ic.ara_deseni(p text) returns text
language sql immutable set search_path = '' as $$
  select '%' || replace(replace(replace(ic.ara_normalize(trim(coalesce(p, ''))), '\', '\\'), '%', '\%'), '_', '\_') || '%'
$$;

-- Oturumdaki kullanıcıyı doğrular (İK-15, S-14). İstenirse sorumlu rolü arar (İK-16, S-11).
create or replace function ic.kullanici_dogrula(p_sadece_sorumlu boolean default false)
returns public.kullanici
language plpgsql stable security definer set search_path = '' as $$
declare
  k public.kullanici;
begin
  select * into k from public.kullanici where id = auth.uid();
  if not found then
    raise exception 'Oturum bulunamadı. Lütfen yeniden giriş yapın.'
      using hint = 'OTURUM', errcode = '28000';
  end if;
  if not k.aktif then
    raise exception 'Hesabınız devre dışı. Depo sorumlusuyla görüşün.'
      using hint = 'S-14', errcode = '42501';
  end if;
  if p_sadece_sorumlu and k.rol <> 'sorumlu' then
    raise exception 'Bu işlem için yetkiniz yok; yalnız depo sorumlusu yapabilir.'
      using hint = 'S-11', errcode = '42501';
  end if;
  return k;
end $$;

-- Depo yetkisi (İK-06): sorumlu her depoda, personel yalnız tanımlı depolarında
create or replace function ic.depo_yetkili(p_kullanici public.kullanici, p_depo_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_kullanici.rol = 'sorumlu'
      or exists (select 1 from public.depo_yetki y
                 where y.kullanici_id = p_kullanici.id and y.depo_id = p_depo_id)
$$;

create or replace function ic.depo_yetkisi_iste(p_kullanici public.kullanici, p_depo_id uuid) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not ic.depo_yetkili(p_kullanici, p_depo_id) then
    raise exception 'Bu depoda işlem yetkiniz yok.' using hint = 'S-12', errcode = '42501';
  end if;
end $$;

-- Ürünü getirir; pasifse işlemi durdurur (İK-12, S-13)
create or replace function ic.urun_getir(p_urun_id uuid) returns public.urun
language plpgsql stable security definer set search_path = '' as $$
declare
  u public.urun;
begin
  select * into u from public.urun where id = p_urun_id;
  if not found then
    raise exception 'Ürün bulunamadı.' using hint = 'G-03';
  end if;
  if not u.aktif then
    raise exception 'Bu ürün kullanımdan kaldırıldı (pasif). Depo sorumlusuna danışın.' using hint = 'S-13';
  end if;
  return u;
end $$;

-- Rafı getirir; pasifse işlemi durdurur (İK-12, S-13)
create or replace function ic.raf_getir(p_raf_id uuid) returns public.raf
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.raf;
begin
  select * into r from public.raf where id = p_raf_id;
  if not found then
    raise exception 'Raf bulunamadı.' using hint = 'RAF';
  end if;
  if not r.aktif then
    raise exception '% rafı kullanım dışı (pasif). Depo sorumlusuna danışın.', r.kod using hint = 'S-13';
  end if;
  return r;
end $$;

-- Girilen miktarı temel birime çevirir ve miktar kurallarını uygular
-- (İK-04, İK-05; S-01, S-02). Sayımda 0 geçerlidir (rafta hiç yok).
create or replace function ic.miktar_cevir(
  p_urun public.urun, p_miktar numeric, p_birim text, p_sifir_olabilir boolean default false,
  out temel_miktar numeric, out carpan numeric)
language plpgsql immutable set search_path = '' as $$
begin
  if p_miktar is null or p_miktar < 0 or (p_miktar = 0 and not p_sifir_olabilir) then
    raise exception 'Miktar 0''dan büyük olmalı.' using hint = 'S-02';
  end if;
  if p_birim = p_urun.temel_birim then
    carpan := 1;
    if p_urun.temel_birim = 'adet' and p_miktar <> trunc(p_miktar) then
      raise exception 'Bu ürün adetle sayılır; tam sayı girin.' using hint = 'S-02';
    end if;
    if p_miktar <> round(p_miktar, 2) then
      raise exception 'Miktar en fazla iki ondalık basamak içerebilir.' using hint = 'S-02';
    end if;
  elsif p_urun.paket_birimi is not null and p_birim = p_urun.paket_birimi then
    carpan := p_urun.paket_carpani;
    if p_miktar <> trunc(p_miktar) then
      raise exception '% sayısı tam sayı olmalı.', initcap(p_urun.paket_birimi) using hint = 'S-02';
    end if;
  else
    raise exception '"%" bu ürün için tanımlı bir birim değil. Geçerli birimler: %.',
      coalesce(p_birim, '(boş)'), concat_ws(', ', p_urun.temel_birim, p_urun.paket_birimi)
      using hint = 'S-01';
  end if;
  temel_miktar := round(p_miktar * carpan, 2);
end $$;

-- Zorunlu bilgiler (İK-14)
create or replace function ic.zorunlu_bilgi(p_tur text, p_neden text, p_belge_no text, p_aciklama text) returns void
language plpgsql immutable set search_path = '' as $$
declare
  v_belge_var    boolean := length(trim(coalesce(p_belge_no, ''))) > 0;
  v_aciklama_var boolean := length(trim(coalesce(p_aciklama, ''))) >= 3;
begin
  if p_tur = 'giris' then
    if p_neden is null or p_neden not in ('tedarik', 'uretimden', 'iade') then
      raise exception 'Giriş kaynağını seçin: tedarik, üretimden veya iade.' using hint = 'IK-14';
    end if;
    if p_neden = 'tedarik' and not v_belge_var then
      raise exception 'Tedarik girişinde irsaliye numarası zorunlu.' using hint = 'IK-14';
    end if;
  elsif p_tur in ('cikis', 'transfer') then
    if p_tur = 'cikis' and (p_neden is null or p_neden not in ('uretime', 'sevkiyat', 'fire', 'kayip', 'iade')) then
      raise exception 'Çıkış nedenini seçin: üretime, sevkiyat, fire, kayıp veya iade.' using hint = 'IK-14';
    end if;
    if p_neden in ('uretime', 'sevkiyat', 'iade') and not v_belge_var then
      raise exception 'Bu çıkış için belge numarası (iş emri veya sevk irsaliyesi) zorunlu.' using hint = 'IK-14';
    end if;
    if p_neden in ('fire', 'kayip') and not v_aciklama_var then
      raise exception 'Fire ve kayıpta açıklama zorunlu.' using hint = 'IK-14';
    end if;
  end if;
end $$;

-- Aynı işlem kimliğiyle daha önce başarılı bir işlem yapıldıysa sonucunu
-- döndürür (İK-03; S-05, S-06). Aynı kimlikle eşzamanlı gelen istekler
-- burada sıraya girer; ikincisi ilkinin sonucunu bekler ve onu alır.
create or replace function ic.onceki_sonuc(p_islem_kimligi uuid, p_kullanici_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v public.islem_kaydi;
begin
  if p_islem_kimligi is null then
    raise exception 'İşlem kimliği eksik; sayfayı yenileyip tekrar deneyin.' using hint = 'S-05';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_islem_kimligi::text, 0));
  select * into v from public.islem_kaydi where islem_kimligi = p_islem_kimligi;
  if not found then
    return null;
  end if;
  if v.kullanici_id <> p_kullanici_id then
    raise exception 'Geçersiz işlem kimliği.' using hint = 'S-05';
  end if;
  return v.sonuc || jsonb_build_object('tekrar', true);
end $$;

create or replace function ic.islem_baslat(p_islem_kimligi uuid, p_tur text, p_kullanici_id uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.islem_kaydi (islem_kimligi, islem_turu, kullanici_id)
  values (p_islem_kimligi, p_tur, p_kullanici_id)
$$;

create or replace function ic.sonuc_yaz(p_islem_kimligi uuid, p_sonuc jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  update public.islem_kaydi set sonuc = p_sonuc where islem_kimligi = p_islem_kimligi;
  return p_sonuc || jsonb_build_object('tekrar', false);
end $$;

-- Ürünün bir depodaki toplam stoğu ve kritik eşiği (İK-13)
create or replace function ic.depo_durumu(p_urun_id uuid, p_depo_id uuid, out toplam numeric, out esik numeric)
language sql stable security definer set search_path = '' as $$
  select coalesce((select sum(s.miktar) from public.stok s join public.raf r on r.id = s.raf_id
                   where s.urun_id = p_urun_id and r.depo_id = p_depo_id), 0),
         (select ks.esik from public.kritik_seviye ks where ks.urun_id = p_urun_id and ks.depo_id = p_depo_id)
$$;

-- Rafa stok ekler; satır yoksa açar
create or replace function ic.stok_ekle(p_urun_id uuid, p_raf_id uuid, p_miktar numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_yeni numeric;
begin
  insert into public.stok (urun_id, raf_id, miktar)
  values (p_urun_id, p_raf_id, p_miktar)
  on conflict (urun_id, raf_id)
  do update set miktar = public.stok.miktar + excluded.miktar, guncelleme_zamani = now()
  returning miktar into v_yeni;
  return v_yeni;
end $$;

-- Raftan stok düşer. Satırı kilitler ve yeterliliği KAYIT ANINDA kontrol eder
-- (İK-01, İK-02; S-03, S-04). Aynı satıra gelen ikinci işlem, ilki bitene kadar
-- bekler ve güncel miktarı görür.
create or replace function ic.stok_dus(p_urun public.urun, p_raf public.raf, p_miktar numeric) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_mevcut numeric;
  v_kalan  numeric;
begin
  select miktar into v_mevcut from public.stok
   where urun_id = p_urun.id and raf_id = p_raf.id
   for update;
  v_mevcut := coalesce(v_mevcut, 0);
  if v_mevcut < p_miktar then
    raise exception 'Yetersiz stok: % rafında % % var, % % istendi.',
      p_raf.kod, ic.sayi(v_mevcut), p_urun.temel_birim, ic.sayi(p_miktar), p_urun.temel_birim
      using hint = 'S-03', detail = json_build_object('mevcut', v_mevcut, 'istenen', p_miktar)::text;
  end if;
  update public.stok set miktar = miktar - p_miktar, guncelleme_zamani = now()
   where urun_id = p_urun.id and raf_id = p_raf.id
  returning miktar into v_kalan;
  return v_kalan;
end $$;

-- ----- Satır düzeyinde güvenlik (RLS) yardımcıları; 03_guvenlik.sql kullanır -----

create or replace function ic.aktif_kullanici_mi() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kullanici where id = auth.uid() and aktif)
$$;

create or replace function ic.sorumlu_mu() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.kullanici where id = auth.uid() and aktif and rol = 'sorumlu')
$$;

create or replace function ic.depo_gorebilir(p_depo_id uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.kullanici k
    where k.id = auth.uid() and k.aktif
      and (k.rol = 'sorumlu'
           or exists (select 1 from public.depo_yetki y where y.kullanici_id = k.id and y.depo_id = p_depo_id)))
$$;

create or replace function ic.raf_deposu(p_raf_id uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select depo_id from public.raf where id = p_raf_id
$$;

create or replace function ic.transfer_gorebilir(p_transfer_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.transfer t join public.raf r on r.id = t.kaynak_raf_id
    where t.id = p_transfer_id and (ic.depo_gorebilir(r.depo_id) or ic.depo_gorebilir(t.hedef_depo_id)))
$$;


-- =====================================================================
-- B. Stok işlemleri (tarayıcıdan çağrılır; her biri tekil işlem kimliği ister)
-- =====================================================================

-- G-05 · Stok girişi
create or replace function public.stok_giris(
  p_islem_kimligi uuid, p_urun_id uuid, p_raf_id uuid, p_miktar numeric, p_birim text,
  p_neden text, p_belge_no text default null, p_aciklama text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; u public.urun; r public.raf;
  v_onceki jsonb; v_temel numeric; v_carpan numeric; v_yeni numeric; v_hno bigint;
  v_toplam numeric; v_esik numeric;
begin
  k := ic.kullanici_dogrula();
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  u := ic.urun_getir(p_urun_id);
  r := ic.raf_getir(p_raf_id);
  perform ic.depo_yetkisi_iste(k, r.depo_id);
  select m.temel_miktar, m.carpan into v_temel, v_carpan from ic.miktar_cevir(u, p_miktar, p_birim) m;
  perform ic.zorunlu_bilgi('giris', p_neden, p_belge_no, p_aciklama);

  v_yeni := ic.stok_ekle(u.id, r.id, v_temel);

  perform ic.islem_baslat(p_islem_kimligi, 'giris', k.id);
  insert into public.hareket (islem_kimligi, tur, urun_id, hedef_raf_id, miktar, girilen_miktar,
                              girilen_birim, carpan, neden, belge_no, aciklama, kullanici_id)
  values (p_islem_kimligi, 'giris', u.id, r.id, v_temel, p_miktar, p_birim, v_carpan, p_neden,
          nullif(trim(p_belge_no), ''), nullif(trim(p_aciklama), ''), k.id)
  returning id into v_hno;

  select d.toplam, d.esik into v_toplam, v_esik from ic.depo_durumu(u.id, r.depo_id) d;
  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'hareket_no', v_hno, 'urun', u.kod, 'raf', r.kod, 'miktar', v_temel, 'birim', u.temel_birim,
    'raf_miktari', v_yeni, 'depo_toplam', v_toplam, 'esik', v_esik,
    'kritik', coalesce(v_toplam < v_esik, false)));
end $$;

-- G-06 · Stok çıkışı (İK-01, İK-02; S-03, S-04, S-07)
create or replace function public.stok_cikis(
  p_islem_kimligi uuid, p_urun_id uuid, p_raf_id uuid, p_miktar numeric, p_birim text,
  p_neden text, p_belge_no text default null, p_aciklama text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; u public.urun; r public.raf;
  v_onceki jsonb; v_temel numeric; v_carpan numeric; v_kalan numeric; v_hno bigint;
  v_toplam numeric; v_esik numeric;
begin
  k := ic.kullanici_dogrula();
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  u := ic.urun_getir(p_urun_id);
  r := ic.raf_getir(p_raf_id);
  perform ic.depo_yetkisi_iste(k, r.depo_id);
  select m.temel_miktar, m.carpan into v_temel, v_carpan from ic.miktar_cevir(u, p_miktar, p_birim) m;
  perform ic.zorunlu_bilgi('cikis', p_neden, p_belge_no, p_aciklama);

  v_kalan := ic.stok_dus(u, r, v_temel);

  perform ic.islem_baslat(p_islem_kimligi, 'cikis', k.id);
  insert into public.hareket (islem_kimligi, tur, urun_id, kaynak_raf_id, miktar, girilen_miktar,
                              girilen_birim, carpan, neden, belge_no, aciklama, kullanici_id)
  values (p_islem_kimligi, 'cikis', u.id, r.id, v_temel, p_miktar, p_birim, v_carpan, p_neden,
          nullif(trim(p_belge_no), ''), nullif(trim(p_aciklama), ''), k.id)
  returning id into v_hno;

  select d.toplam, d.esik into v_toplam, v_esik from ic.depo_durumu(u.id, r.depo_id) d;
  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'hareket_no', v_hno, 'urun', u.kod, 'raf', r.kod, 'miktar', v_temel, 'birim', u.temel_birim,
    'raf_miktari', v_kalan, 'depo_toplam', v_toplam, 'esik', v_esik,
    'kritik', coalesce(v_toplam < v_esik, false)));
end $$;

-- G-07 · Aynı depoda raflar arası transfer (İK-07; S-08)
create or replace function public.raf_transfer(
  p_islem_kimligi uuid, p_urun_id uuid, p_kaynak_raf_id uuid, p_hedef_raf_id uuid,
  p_miktar numeric, p_birim text, p_aciklama text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; u public.urun; rk public.raf; rh public.raf;
  v_onceki jsonb; v_temel numeric; v_carpan numeric; v_kaynak_kalan numeric; v_hedef_yeni numeric; v_hno bigint;
begin
  k := ic.kullanici_dogrula();
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  u := ic.urun_getir(p_urun_id);
  rk := ic.raf_getir(p_kaynak_raf_id);
  rh := ic.raf_getir(p_hedef_raf_id);
  if rk.id = rh.id then
    raise exception 'Kaynak ve hedef raf aynı olamaz.' using hint = 'S-08';
  end if;
  if rk.depo_id <> rh.depo_id then
    raise exception 'Raf transferi aynı depo içinde yapılır; başka depoya göndermek için Depo transferini kullanın.'
      using hint = 'IK-07';
  end if;
  perform ic.depo_yetkisi_iste(k, rk.depo_id);
  select m.temel_miktar, m.carpan into v_temel, v_carpan from ic.miktar_cevir(u, p_miktar, p_birim) m;

  -- İki satırı hep aynı sırada kilitle; ters yönlü eşzamanlı transferler kilitlenmez
  perform 1 from public.stok
   where urun_id = u.id and raf_id in (rk.id, rh.id)
   order by raf_id
   for update;
  v_kaynak_kalan := ic.stok_dus(u, rk, v_temel);
  v_hedef_yeni := ic.stok_ekle(u.id, rh.id, v_temel);

  perform ic.islem_baslat(p_islem_kimligi, 'raf_transfer', k.id);
  insert into public.hareket (islem_kimligi, tur, urun_id, kaynak_raf_id, hedef_raf_id, miktar,
                              girilen_miktar, girilen_birim, carpan, aciklama, kullanici_id)
  values (p_islem_kimligi, 'raf_transfer', u.id, rk.id, rh.id, v_temel, p_miktar, p_birim, v_carpan,
          nullif(trim(p_aciklama), ''), k.id)
  returning id into v_hno;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'hareket_no', v_hno, 'urun', u.kod, 'miktar', v_temel, 'birim', u.temel_birim,
    'kaynak_raf', rk.kod, 'kaynak_kalan', v_kaynak_kalan, 'hedef_raf', rh.kod, 'hedef_yeni', v_hedef_yeni));
end $$;

-- G-08 · Depolar arası transfer, 1. adım: gönder (stok "yolda") (İK-07, İK-08)
create or replace function public.transfer_gonder(
  p_islem_kimligi uuid, p_urun_id uuid, p_kaynak_raf_id uuid, p_hedef_depo_id uuid,
  p_miktar numeric, p_birim text, p_aciklama text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; u public.urun; rk public.raf; d public.depo;
  v_onceki jsonb; v_temel numeric; v_carpan numeric; v_kalan numeric; v_tno bigint; v_hno bigint;
begin
  k := ic.kullanici_dogrula();
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  u := ic.urun_getir(p_urun_id);
  rk := ic.raf_getir(p_kaynak_raf_id);
  select * into d from public.depo where id = p_hedef_depo_id;
  if not found or not d.aktif then
    raise exception 'Hedef depo bulunamadı veya kullanım dışı.' using hint = 'IK-07';
  end if;
  if d.id = rk.depo_id then
    raise exception 'Kaynak ve hedef depo aynı; aynı depo içindeki taşıma için Raf transferini kullanın.'
      using hint = 'S-08';
  end if;
  perform ic.depo_yetkisi_iste(k, rk.depo_id);
  select m.temel_miktar, m.carpan into v_temel, v_carpan from ic.miktar_cevir(u, p_miktar, p_birim) m;

  v_kalan := ic.stok_dus(u, rk, v_temel);

  perform ic.islem_baslat(p_islem_kimligi, 'transfer_gonder', k.id);
  insert into public.transfer (islem_kimligi, urun_id, kaynak_raf_id, hedef_depo_id, miktar, gonderen_id)
  values (p_islem_kimligi, u.id, rk.id, d.id, v_temel, k.id)
  returning id into v_tno;
  insert into public.hareket (islem_kimligi, tur, urun_id, kaynak_raf_id, miktar, girilen_miktar,
                              girilen_birim, carpan, aciklama, transfer_id, kullanici_id)
  values (p_islem_kimligi, 'transfer_gonder', u.id, rk.id, v_temel, p_miktar, p_birim, v_carpan,
          nullif(trim(p_aciklama), ''), v_tno, k.id)
  returning id into v_hno;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'transfer_no', v_tno, 'hareket_no', v_hno, 'urun', u.kod, 'miktar', v_temel, 'birim', u.temel_birim,
    'kaynak_raf', rk.kod, 'kaynak_kalan', v_kalan, 'hedef_depo', d.kod, 'durum', 'yolda'));
end $$;

-- G-08 · Depolar arası transfer, 2. adım: teslim al (İK-07; S-09)
create or replace function public.transfer_teslim_al(
  p_islem_kimligi uuid, p_transfer_id bigint, p_hedef_raf_id uuid)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; t public.transfer; u public.urun; rh public.raf;
  v_onceki jsonb; v_yeni numeric; v_hno bigint;
begin
  k := ic.kullanici_dogrula();
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  -- Transferi kilitle: aynı anda teslim ve iptal gelirse biri bekler
  select * into t from public.transfer where id = p_transfer_id for update;
  if not found then
    raise exception 'Transfer bulunamadı.' using hint = 'S-09';
  end if;
  if t.durum = 'teslim_edildi' then
    raise exception 'Bu transfer zaten teslim alınmış.' using hint = 'S-09';
  elsif t.durum = 'iptal' then
    raise exception 'Bu transfer iptal edilmiş; teslim alınamaz.' using hint = 'S-09';
  end if;
  perform ic.depo_yetkisi_iste(k, t.hedef_depo_id);
  if t.gonderen_id = k.id then
    raise exception 'Transferi gönderen kişi teslim alamaz; hedef depodaki başka bir kullanıcı veya depo sorumlusu teslim almalı.'
      using hint = 'S-09';
  end if;
  rh := ic.raf_getir(p_hedef_raf_id);
  if rh.depo_id <> t.hedef_depo_id then
    raise exception 'Seçilen raf transferin hedef deposunda değil.' using hint = 'S-09';
  end if;
  select * into u from public.urun where id = t.urun_id;

  v_yeni := ic.stok_ekle(t.urun_id, rh.id, t.miktar);
  update public.transfer
     set durum = 'teslim_edildi', hedef_raf_id = rh.id, teslim_alan_id = k.id, teslim_zamani = now()
   where id = t.id;

  perform ic.islem_baslat(p_islem_kimligi, 'transfer_teslim', k.id);
  insert into public.hareket (islem_kimligi, tur, urun_id, hedef_raf_id, miktar, girilen_miktar,
                              girilen_birim, carpan, transfer_id, kullanici_id)
  values (p_islem_kimligi, 'transfer_teslim', t.urun_id, rh.id, t.miktar, t.miktar, u.temel_birim, 1, t.id, k.id)
  returning id into v_hno;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'transfer_no', t.id, 'hareket_no', v_hno, 'urun', u.kod, 'miktar', t.miktar, 'birim', u.temel_birim,
    'hedef_raf', rh.kod, 'raf_miktari', v_yeni, 'durum', 'teslim_edildi'));
end $$;

-- G-13 · Teslim alınmamış transferin iptali; yalnız sorumlu (İK-09; S-09)
create or replace function public.transfer_iptal(
  p_islem_kimligi uuid, p_transfer_id bigint, p_gerekce text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; t public.transfer; u public.urun; rk public.raf;
  v_onceki jsonb; v_yeni numeric; v_hno bigint;
begin
  k := ic.kullanici_dogrula(true);
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  select * into t from public.transfer where id = p_transfer_id for update;
  if not found then
    raise exception 'Transfer bulunamadı.' using hint = 'S-09';
  end if;
  if t.durum <> 'yolda' then
    raise exception 'Yalnız yoldaki (teslim alınmamış) transfer iptal edilebilir.' using hint = 'IK-09';
  end if;
  if length(trim(coalesce(p_gerekce, ''))) < 3 then
    raise exception 'İptal için gerekçe yazın.' using hint = 'IK-14';
  end if;
  select * into u from public.urun where id = t.urun_id;
  select * into rk from public.raf where id = t.kaynak_raf_id;

  -- Miktar kaynak rafa döner; toplam stok hiç değişmemiş olur (İK-08)
  v_yeni := ic.stok_ekle(t.urun_id, t.kaynak_raf_id, t.miktar);
  update public.transfer
     set durum = 'iptal', iptal_eden_id = k.id, iptal_zamani = now(), iptal_gerekcesi = trim(p_gerekce)
   where id = t.id;

  perform ic.islem_baslat(p_islem_kimligi, 'transfer_iptal', k.id);
  insert into public.hareket (islem_kimligi, tur, urun_id, hedef_raf_id, miktar, girilen_miktar,
                              girilen_birim, carpan, aciklama, transfer_id, kullanici_id)
  values (p_islem_kimligi, 'transfer_iptal', t.urun_id, t.kaynak_raf_id, t.miktar, t.miktar, u.temel_birim, 1,
          trim(p_gerekce), t.id, k.id)
  returning id into v_hno;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'transfer_no', t.id, 'hareket_no', v_hno, 'urun', u.kod, 'miktar', t.miktar, 'birim', u.temel_birim,
    'kaynak_raf', rk.kod, 'raf_miktari', v_yeni, 'durum', 'iptal'));
end $$;

-- G-11 · Sayım girişi: stoğu değiştirmez, fark onaya düşer (İK-10; S-10)
create or replace function public.sayim_gir(
  p_islem_kimligi uuid, p_urun_id uuid, p_raf_id uuid, p_sayilan_miktar numeric, p_birim text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; u public.urun; r public.raf;
  v_onceki jsonb; v_sayilan numeric; v_sistem numeric; v_sno bigint; v_durum text;
begin
  k := ic.kullanici_dogrula();
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  u := ic.urun_getir(p_urun_id);
  r := ic.raf_getir(p_raf_id);
  perform ic.depo_yetkisi_iste(k, r.depo_id);
  select m.temel_miktar into v_sayilan from ic.miktar_cevir(u, p_sayilan_miktar, p_birim, true) m;

  if exists (select 1 from public.sayim
             where urun_id = u.id and raf_id = r.id and durum = 'bekliyor') then
    raise exception 'Bu raf ve ürün için onay bekleyen bir sayım zaten var; önce o sonuçlanmalı.'
      using hint = 'S-10';
  end if;

  -- Sayım anındaki sistem miktarını tutarlı oku
  select miktar into v_sistem from public.stok where urun_id = u.id and raf_id = r.id for update;
  v_sistem := coalesce(v_sistem, 0);

  perform ic.islem_baslat(p_islem_kimligi, 'sayim', k.id);
  if v_sayilan = v_sistem then
    -- Fark yoksa düzeltme gerekmez; sayım kendiliğinden kapanır
    insert into public.sayim (islem_kimligi, urun_id, raf_id, sistem_miktari, sayilan_miktar, sayan_id,
                              durum, karar_veren_id, karar_zamani, gerekce)
    values (p_islem_kimligi, u.id, r.id, v_sistem, v_sayilan, k.id,
            'onaylandi', k.id, now(), 'Fark yok; sayım kendiliğinden kapandı.')
    returning id into v_sno;
    v_durum := 'onaylandi';
  else
    insert into public.sayim (islem_kimligi, urun_id, raf_id, sistem_miktari, sayilan_miktar, sayan_id)
    values (p_islem_kimligi, u.id, r.id, v_sistem, v_sayilan, k.id)
    returning id into v_sno;
    v_durum := 'bekliyor';
  end if;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'sayim_no', v_sno, 'urun', u.kod, 'raf', r.kod, 'birim', u.temel_birim,
    'sistem_miktari', v_sistem, 'sayilan_miktar', v_sayilan, 'fark', v_sayilan - v_sistem, 'durum', v_durum));
exception
  when unique_violation then
    raise exception 'Bu raf ve ürün için onay bekleyen bir sayım zaten var; önce o sonuçlanmalı.'
      using hint = 'S-10';
end $$;

-- G-12 · Sayım farkını onayla veya reddet; yalnız sorumlu (İK-10; S-10, S-11)
-- Onayda stok sayılan miktara EŞİTLENMEZ; sayım anındaki fark uygulanır.
-- Böylece sayım ile onay arasında yapılan hareketler ikinci kez etkilenmez.
create or replace function public.sayim_karar(
  p_islem_kimligi uuid, p_sayim_id bigint, p_onay boolean, p_gerekce text default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; s public.sayim; u public.urun; r public.raf;
  v_onceki jsonb; v_yeni numeric; v_hno bigint;
begin
  k := ic.kullanici_dogrula(true);
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  select * into s from public.sayim where id = p_sayim_id for update;
  if not found then
    raise exception 'Sayım bulunamadı.' using hint = 'S-10';
  end if;
  if s.durum <> 'bekliyor' then
    raise exception 'Bu sayım zaten sonuçlanmış.' using hint = 'S-10';
  end if;
  select * into u from public.urun where id = s.urun_id;
  select * into r from public.raf where id = s.raf_id;

  if not coalesce(p_onay, false) then
    if length(trim(coalesce(p_gerekce, ''))) < 3 then
      raise exception 'Reddetmek için gerekçe yazın.' using hint = 'IK-14';
    end if;
    perform ic.islem_baslat(p_islem_kimligi, 'sayim_ret', k.id);
    update public.sayim
       set durum = 'reddedildi', karar_veren_id = k.id, karar_zamani = now(), gerekce = trim(p_gerekce)
     where id = s.id;
    return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
      'sayim_no', s.id, 'durum', 'reddedildi', 'urun', u.kod, 'raf', r.kod));
  end if;

  perform ic.islem_baslat(p_islem_kimligi, 'sayim_onay', k.id);
  if s.fark < 0 then
    begin
      v_yeni := ic.stok_dus(u, r, -s.fark);
    exception when raise_exception then
      raise exception 'Fark uygulanamıyor: sayımdan sonraki hareketlerle stok eksiye düşer. Sayımı reddedip yeniden saydırın.'
        using hint = 'S-10';
    end;
    insert into public.hareket (islem_kimligi, tur, urun_id, kaynak_raf_id, miktar, girilen_miktar,
                                girilen_birim, carpan, aciklama, sayim_id, kullanici_id)
    values (p_islem_kimligi, 'sayim_duzeltme', u.id, r.id, -s.fark, -s.fark, u.temel_birim, 1,
            coalesce(nullif(trim(p_gerekce), ''), 'Sayım farkı onaylandı'), s.id, k.id)
    returning id into v_hno;
  elsif s.fark > 0 then
    v_yeni := ic.stok_ekle(u.id, r.id, s.fark);
    insert into public.hareket (islem_kimligi, tur, urun_id, hedef_raf_id, miktar, girilen_miktar,
                                girilen_birim, carpan, aciklama, sayim_id, kullanici_id)
    values (p_islem_kimligi, 'sayim_duzeltme', u.id, r.id, s.fark, s.fark, u.temel_birim, 1,
            coalesce(nullif(trim(p_gerekce), ''), 'Sayım farkı onaylandı'), s.id, k.id)
    returning id into v_hno;
  end if;

  update public.sayim
     set durum = 'onaylandi', karar_veren_id = k.id, karar_zamani = now(), gerekce = nullif(trim(p_gerekce), '')
   where id = s.id;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'sayim_no', s.id, 'durum', 'onaylandi', 'urun', u.kod, 'raf', r.kod, 'birim', u.temel_birim,
    'fark', s.fark, 'hareket_no', v_hno, 'raf_miktari', v_yeni));
end $$;

-- G-14 · Hatalı hareketi silmeden ters kayıtla düzelt; yalnız sorumlu (İK-11)
-- Teslim alınmış depo transferi de teslim kaydı ters kayıtla düzeltilerek
-- geri alınır; mal, transferin kaynak rafına döner (İK-09).
create or replace function public.ters_kayit(
  p_islem_kimligi uuid, p_hareket_no bigint, p_aciklama text)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; h public.hareket; u public.urun; r_dus public.raf; r_ekle public.raf;
  v_onceki jsonb; v_hno bigint; v_dus_raf uuid; v_ekle_raf uuid;
begin
  k := ic.kullanici_dogrula(true);
  v_onceki := ic.onceki_sonuc(p_islem_kimligi, k.id);
  if v_onceki is not null then return v_onceki; end if;

  -- Aynı hareketi aynı anda iki kez düzeltmeyi önle (iki anahtarlı kilit, işlem kimliği kilitleriyle çakışmaz)
  perform pg_advisory_xact_lock(11, p_hareket_no::int);
  select * into h from public.hareket where id = p_hareket_no;
  if not found then
    raise exception 'Hareket bulunamadı.' using hint = 'IK-11';
  end if;
  if h.tur not in ('giris', 'cikis', 'raf_transfer', 'transfer_teslim') then
    raise exception '%', case h.tur
        when 'transfer_gonder' then 'Gönderim kaydı ters kayıtla düzeltilmez: transfer yoldaysa iptal edin, teslim alındıysa teslim kaydını ters kayıtla düzeltin.'
        when 'transfer_iptal'  then 'Transfer iptal kaydı düzeltilemez.'
        when 'sayim_duzeltme'  then 'Sayım düzeltmesi ters kayıtla değil, yeni bir sayımla düzeltilir.'
        else 'Ters kayıt, yeniden ters kayıtla düzeltilemez.' end
      using hint = 'IK-11';
  end if;
  if exists (select 1 from public.hareket x where x.ters_kayit_hareket_id = h.id) then
    raise exception 'Bu hareket zaten ters kayıtla düzeltilmiş.' using hint = 'IK-11';
  end if;
  if length(trim(coalesce(p_aciklama, ''))) < 3 then
    raise exception 'Ters kayıt için açıklama yazın.' using hint = 'IK-14';
  end if;
  u := ic.urun_getir(h.urun_id);   -- pasif ürüne stok geri eklenmez (İK-12)

  -- Ters yön: hareketin girdiği raftan düş, çıktığı rafa ekle
  v_dus_raf := h.hedef_raf_id;
  v_ekle_raf := h.kaynak_raf_id;
  if h.tur = 'transfer_teslim' then
    select kaynak_raf_id into v_ekle_raf from public.transfer where id = h.transfer_id;
  end if;

  perform 1 from public.stok
   where urun_id = h.urun_id and raf_id in (v_dus_raf, v_ekle_raf)
   order by raf_id
   for update;
  if v_dus_raf is not null then
    select * into r_dus from public.raf where id = v_dus_raf;
    perform ic.stok_dus(u, r_dus, h.miktar);
  end if;
  if v_ekle_raf is not null then
    r_ekle := ic.raf_getir(v_ekle_raf);   -- pasif rafa stok geri eklenmez (İK-12)
    perform ic.stok_ekle(h.urun_id, v_ekle_raf, h.miktar);
  end if;

  perform ic.islem_baslat(p_islem_kimligi, 'ters_kayit', k.id);
  insert into public.hareket (islem_kimligi, tur, urun_id, kaynak_raf_id, hedef_raf_id, miktar, girilen_miktar,
                              girilen_birim, carpan, aciklama, transfer_id, ters_kayit_hareket_id, kullanici_id)
  values (p_islem_kimligi, 'ters_kayit', h.urun_id, v_dus_raf, v_ekle_raf, h.miktar, h.girilen_miktar,
          h.girilen_birim, h.carpan, trim(p_aciklama), h.transfer_id, h.id, k.id)
  returning id into v_hno;

  return ic.sonuc_yaz(p_islem_kimligi, jsonb_build_object(
    'hareket_no', v_hno, 'duzeltilen_hareket_no', h.id, 'urun', u.kod, 'miktar', h.miktar, 'birim', u.temel_birim,
    'cikan_raf', r_dus.kod, 'giren_raf', r_ekle.kod));
end $$;

-- S-06 · Bağlantı kesildiğinde işlemin kaydedilip kaydedilmediğini öğren
create or replace function public.islem_sorgula(p_islem_kimligi uuid)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  k public.kullanici; v public.islem_kaydi;
begin
  k := ic.kullanici_dogrula();
  select * into v from public.islem_kaydi where islem_kimligi = p_islem_kimligi and kullanici_id = k.id;
  if not found then
    return jsonb_build_object('bulundu', false);
  end if;
  return jsonb_build_object('bulundu', true, 'islem_turu', v.islem_turu, 'zaman', v.zaman, 'sonuc', v.sonuc);
end $$;


-- =====================================================================
-- C. Arama (RLS ile çalışır: kullanıcı yalnız yetkili depolarının stoğunu görür)
-- =====================================================================

-- G-03 · Ürünü kodunun veya adının bir kısmıyla ara
create or replace function public.urun_ara(p_metin text default '')
returns table (id uuid, kod text, ad text, temel_birim text, paket_birimi text,
               paket_carpani numeric, aktif boolean, toplam_stok numeric)
language sql stable security invoker set search_path = '' as $$
  select u.id, u.kod, u.ad, u.temel_birim, u.paket_birimi, u.paket_carpani, u.aktif,
         coalesce((select sum(s.miktar) from public.stok s where s.urun_id = u.id), 0)
  from public.urun u
  where ic.ara_normalize(u.kod || ' ' || u.ad) like ic.ara_deseni(p_metin) escape '\'
  order by u.aktif desc, u.kod
  limit 50
$$;


-- =====================================================================
-- D. Depo sorumlusu işlemleri (İK-16)
-- =====================================================================

-- G-15 · Ürün kartı ekle veya güncelle
create or replace function public.urun_kaydet(
  p_kod text, p_ad text, p_temel_birim text, p_paket_birimi text default null, p_paket_carpani numeric default null)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; u public.urun; v_kod text := upper(trim(coalesce(p_kod, '')));
  v_paket text := nullif(trim(coalesce(p_paket_birimi, '')), '');
begin
  k := ic.kullanici_dogrula(true);
  if v_kod !~ '^[A-Z]{2}-[0-9]{3}$' then
    raise exception 'Ürün kodu AA-000 biçiminde olmalı (ör. HV-003).' using hint = 'G-15';
  end if;
  if length(trim(coalesce(p_ad, ''))) = 0 then
    raise exception 'Ürün adı boş olamaz.' using hint = 'G-15';
  end if;
  if p_temel_birim not in ('adet', 'kg') then
    raise exception 'Temel birim adet veya kg olmalı.' using hint = 'IK-05';
  end if;
  if (v_paket is null) <> (p_paket_carpani is null) or (p_paket_carpani is not null and p_paket_carpani <= 0) then
    raise exception 'Paket birimi ve çarpanı birlikte girilmeli; çarpan 0''dan büyük olmalı.' using hint = 'IK-05';
  end if;

  select * into u from public.urun where kod = v_kod;
  if found then
    if u.temel_birim <> p_temel_birim
       and exists (select 1 from public.hareket where urun_id = u.id) then
      raise exception 'Hareketi olan ürünün temel birimi değiştirilemez.' using hint = 'IK-05';
    end if;
    update public.urun
       set ad = trim(p_ad), temel_birim = p_temel_birim, paket_birimi = v_paket, paket_carpani = p_paket_carpani
     where id = u.id;
    return jsonb_build_object('urun_id', u.id, 'kod', v_kod, 'yeni', false);
  end if;

  insert into public.urun (kod, ad, temel_birim, paket_birimi, paket_carpani)
  values (v_kod, trim(p_ad), p_temel_birim, v_paket, p_paket_carpani)
  returning * into u;
  return jsonb_build_object('urun_id', u.id, 'kod', v_kod, 'yeni', true);
end $$;

-- G-15 · Ürünü pasife al veya yeniden etkinleştir (İK-12; S-13)
create or replace function public.urun_durum_degistir(p_urun_id uuid, p_aktif boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici;
begin
  k := ic.kullanici_dogrula(true);
  if not coalesce(p_aktif, true)
     and (exists (select 1 from public.stok where urun_id = p_urun_id and miktar > 0)
          or exists (select 1 from public.transfer where urun_id = p_urun_id and durum = 'yolda')) then
    raise exception 'Stoğu veya yoldaki transferi olan ürün pasife alınamaz.' using hint = 'S-13';
  end if;
  update public.urun set aktif = coalesce(p_aktif, true) where id = p_urun_id;
  if not found then
    raise exception 'Ürün bulunamadı.' using hint = 'G-15';
  end if;
  return jsonb_build_object('urun_id', p_urun_id, 'aktif', coalesce(p_aktif, true));
end $$;

-- İK-12, İK-16 · Rafı pasife al veya yeniden etkinleştir (S-13)
create or replace function public.raf_durum_degistir(p_raf_id uuid, p_aktif boolean)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici; r public.raf;
begin
  k := ic.kullanici_dogrula(true);
  select * into r from public.raf where id = p_raf_id;
  if not found then
    raise exception 'Raf bulunamadı.' using hint = 'RAF';
  end if;
  if not coalesce(p_aktif, true) then
    if exists (select 1 from public.stok where raf_id = r.id and miktar > 0) then
      raise exception '% rafında stok var; boşaltılmadan pasife alınamaz.', r.kod using hint = 'S-13';
    end if;
    -- İptal edilirse mal bu rafa dönecek; yoldaki gönderisi olan raf pasife alınmaz
    if exists (select 1 from public.transfer where kaynak_raf_id = r.id and durum = 'yolda') then
      raise exception '% rafından yola çıkmış bir transfer var; sonuçlanmadan pasife alınamaz.', r.kod using hint = 'S-13';
    end if;
  end if;
  update public.raf set aktif = coalesce(p_aktif, true) where id = r.id;
  return jsonb_build_object('raf_id', r.id, 'raf', r.kod, 'aktif', coalesce(p_aktif, true));
end $$;

-- G-15 · Kritik seviyeyi belirle; boş bırakılırsa kaldırılır (İK-13)
create or replace function public.kritik_seviye_ayarla(p_urun_id uuid, p_depo_id uuid, p_esik numeric)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici;
begin
  k := ic.kullanici_dogrula(true);
  if p_esik is null then
    delete from public.kritik_seviye where urun_id = p_urun_id and depo_id = p_depo_id;
    return jsonb_build_object('esik', null);
  end if;
  if p_esik < 0 then
    raise exception 'Kritik seviye eksi olamaz.' using hint = 'IK-13';
  end if;
  insert into public.kritik_seviye (urun_id, depo_id, esik) values (p_urun_id, p_depo_id, p_esik)
  on conflict (urun_id, depo_id) do update set esik = excluded.esik;
  return jsonb_build_object('esik', p_esik);
end $$;

-- G-17 · Kullanıcıları listele
create or replace function public.kullanici_listesi()
returns table (id uuid, ad_soyad text, e_posta text, rol text, aktif boolean, depolar text[])
language plpgsql stable security definer set search_path = '' as $$
begin
  perform ic.kullanici_dogrula(true);
  return query
    select k.id, k.ad_soyad, au.email::text, k.rol, k.aktif,
           coalesce(array(select d.kod from public.depo_yetki y join public.depo d on d.id = y.depo_id
                          where y.kullanici_id = k.id order by d.kod), '{}'::text[])
    from public.kullanici k
    join auth.users au on au.id = k.id
    order by k.rol desc, k.ad_soyad;
end $$;

-- G-17 · Kullanıcının rolünü, durumunu ve depo yetkilerini güncelle (S-12, S-14)
create or replace function public.kullanici_guncelle(
  p_kullanici_id uuid, p_rol text, p_aktif boolean, p_depo_kodlari text[] default '{}')
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici;
begin
  k := ic.kullanici_dogrula(true);
  if p_rol not in ('personel', 'sorumlu') then
    raise exception 'Rol personel veya sorumlu olmalı.' using hint = 'G-17';
  end if;
  if p_kullanici_id = k.id and (not coalesce(p_aktif, true) or p_rol <> 'sorumlu') then
    raise exception 'Kendi hesabınızı pasife alamaz veya rolünüzü düşüremezsiniz.' using hint = 'G-17';
  end if;
  update public.kullanici set rol = p_rol, aktif = coalesce(p_aktif, true) where id = p_kullanici_id;
  if not found then
    raise exception 'Kullanıcı bulunamadı.' using hint = 'G-17';
  end if;
  delete from public.depo_yetki where kullanici_id = p_kullanici_id;
  insert into public.depo_yetki (kullanici_id, depo_id)
  select p_kullanici_id, d.id from public.depo d where d.kod = any (coalesce(p_depo_kodlari, '{}'));
  return jsonb_build_object('kullanici_id', p_kullanici_id, 'rol', p_rol, 'aktif', coalesce(p_aktif, true),
                            'depolar', coalesce(p_depo_kodlari, '{}'));
end $$;


-- =====================================================================
-- E. Demo verisi (G-18): canlı demodan önce verileri başlangıç durumuna döndürür
-- =====================================================================

create or replace function ic.demo_yukle(p_sorumlu_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v record;
  v_id uuid;
  v_sayac int := 0;
begin
  -- Yalnız işlem verileri silinir; depo, raf, ürün ve kullanıcılar kalır.
  -- TRUNCATE satır silme tetikleyicisini çalıştırmaz; bu yüzden yalnız bu
  -- fonksiyon (veritabanı sahibi yetkisiyle) hareketleri sıfırlayabilir.
  truncate public.hareket, public.transfer, public.sayim, public.stok, public.islem_kaydi restart identity;

  -- Supabase, API'den gelen isteklerde WHERE koşulu olmayan UPDATE ve DELETE
  -- komutlarını engeller (pg_safeupdate). Bu yüzden her komut değişecek
  -- satırları açıkça seçer.
  update public.urun set aktif = (kod <> 'BR-002') where aktif is distinct from (kod <> 'BR-002');
  update public.raf set aktif = true where not aktif;

  delete from public.kritik_seviye where urun_id is not null;   -- birincil anahtar: bütün satırlar
  insert into public.kritik_seviye (urun_id, depo_id, esik)
  select u.id, d.id, x.esik
  from (values ('IP-001', 'MRK', 500), ('IP-001', 'URT', 100), ('BY-001', 'MRK', 100), ('BY-001', 'URT', 80),
               ('AM-001', 'MRK', 200), ('HV-001', 'MAM', 300), ('HV-002', 'MAM', 200), ('BR-001', 'MAM', 60),
               ('IP-002', 'MRK', 200), ('ET-001', 'MRK', 2000), ('HM-001', 'URT', 150), ('HV-003', 'MAM', 80),
               ('BR-003', 'MAM', 36))
       as x(urun_kod, depo_kod, esik)
  join public.urun u on u.kod = x.urun_kod
  join public.depo d on d.kod = x.depo_kod;

  for v in
    select u.id as urun_id, u.temel_birim, r.id as raf_id, x.miktar::numeric as miktar
    from (values ('IP-001', 'MRK', 'A-01', 1500), ('IP-001', 'MRK', 'A-02', 750), ('IP-001', 'URT', 'H-01', 200),
                 ('BY-001', 'MRK', 'B-01', 400),  ('BY-001', 'URT', 'H-02', 60),
                 ('AM-001', 'MRK', 'A-03', 40),   ('AM-001', 'MRK', 'B-02', 1000), ('AM-001', 'URT', 'H-03', 10),
                 ('HV-001', 'MAM', 'M-01', 480),  ('HV-001', 'MAM', 'M-02', 100),
                 ('HV-002', 'MAM', 'M-03', 230),
                 ('BR-001', 'MAM', 'M-04', 144),
                 ('IP-002', 'MRK', 'B-03', 600),  ('ET-001', 'MRK', 'B-04', 8000), ('HM-001', 'URT', 'H-04', 450),
                 ('HV-003', 'MAM', 'M-06', 160),  ('BR-003', 'MAM', 'M-07', 90))
         as x(urun_kod, depo_kod, raf_kod, miktar)
    join public.urun u on u.kod = x.urun_kod
    join public.depo d on d.kod = x.depo_kod
    join public.raf r on r.depo_id = d.id and r.kod = x.raf_kod
  loop
    v_id := gen_random_uuid();
    insert into public.islem_kaydi (islem_kimligi, islem_turu, kullanici_id) values (v_id, 'acilis', p_sorumlu_id);
    insert into public.stok (urun_id, raf_id, miktar) values (v.urun_id, v.raf_id, v.miktar);
    insert into public.hareket (islem_kimligi, tur, urun_id, hedef_raf_id, miktar, girilen_miktar,
                                girilen_birim, carpan, neden, belge_no, aciklama, kullanici_id)
    values (v_id, 'giris', v.urun_id, v.raf_id, v.miktar, v.miktar, v.temel_birim, 1,
            'acilis', 'ACILIS', 'Demo açılış stoğu', p_sorumlu_id);
    v_sayac := v_sayac + 1;
  end loop;

  return jsonb_build_object('acilis_hareketi', v_sayac);
end $$;

create or replace function public.demo_verisi_yukle()
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  k public.kullanici;
begin
  k := ic.kullanici_dogrula(true);
  return ic.demo_yukle(k.id);
end $$;


-- =====================================================================
-- F. Çalışırlık kontrolü (K-07)
-- =====================================================================
-- Ücretsiz Supabase projesi bir hafta yeterli veritabanı kullanımı görmezse
-- duraklatılır. GitHub Actions bu fonksiyonu her gün çağırır
-- (.github/workflows/gunluk-kontrol.yml). Fonksiyon gerçek bir sorgu çalıştırır
-- ama iş verisi döndürmez: yalnız durum ve sunucu zamanı. Giriş yapmamış
-- ziyaretçinin (anon) çağırabildiği tek fonksiyondur.
create or replace function public.saglik_kontrolu()
returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'durum', case when exists (select 1 from public.depo) then 'calisiyor' else 'veri-yok' end,
    'zaman', now())
$$;

