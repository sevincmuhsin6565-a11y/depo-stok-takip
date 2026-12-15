-- =====================================================================
-- 01_sema.sql · Mobil Depo ve Stok Takip Sistemi · CENG 409
-- Tablolar, kısıtlar, indeksler ve değiştirilemezlik kuralı.
--
-- Her tablo ve alanın gerekçesi docs/veri-sozlugu.md dosyasında;
-- numaralar (G, İK, VG, S) analiz dokümanındaki numaralardır.
-- Supabase > SQL Editor'da 1. sırada çalıştırılır. Tekrar çalıştırılabilir.
-- =====================================================================

-- İç yardımcı fonksiyonlar için ayrı şema. Supabase Data API bu şemayı
-- dışarı açmaz; bu yüzden buradaki fonksiyonlar tarayıcıdan çağrılamaz.
create schema if not exists ic;

-- ---------------------------------------------------------------------
-- Depo (VG-02): MRK, URT, MAM
-- ---------------------------------------------------------------------
create table if not exists public.depo (
  id     uuid primary key default gen_random_uuid(),
  kod    text not null unique check (kod ~ '^[A-Z]{2,5}$'),
  ad     text not null check (length(trim(ad)) > 0),
  aktif  boolean not null default true
);

-- ---------------------------------------------------------------------
-- Raf / konum (VG-02): stok raf düzeyinde tutulur (VK-07)
-- ---------------------------------------------------------------------
create table if not exists public.raf (
  id       uuid primary key default gen_random_uuid(),
  depo_id  uuid not null references public.depo(id),
  kod      text not null check (kod ~ '^[A-Z]-[0-9]{2}$'),
  aktif    boolean not null default true,          -- İK-12
  unique (depo_id, kod)
);

-- ---------------------------------------------------------------------
-- Ürün kartı (VG-01): temel birim ve paket birimi (VK-08, İK-05)
-- ---------------------------------------------------------------------
create table if not exists public.urun (
  id             uuid primary key default gen_random_uuid(),
  kod            text not null unique check (kod ~ '^[A-Z]{2}-[0-9]{3}$'),
  ad             text not null check (length(trim(ad)) > 0),
  temel_birim    text not null check (temel_birim in ('adet', 'kg')),
  paket_birimi   text check (paket_birimi is null or length(paket_birimi) between 2 and 20),
  paket_carpani  numeric(10,2) check (paket_carpani is null or paket_carpani > 0),
  aktif          boolean not null default true,      -- İK-12
  -- Paket birimi ve çarpanı ya birlikte vardır ya hiç yoktur
  constraint urun_paket_tutarli check ((paket_birimi is null) = (paket_carpani is null)),
  constraint urun_paket_farkli check (paket_birimi is null or paket_birimi <> temel_birim)
);

-- ---------------------------------------------------------------------
-- Kullanıcı profili (VG-03). Kimlik doğrulama Supabase Auth'ta (auth.users);
-- burada rol ve durum tutulur. Kullanıcı silinmez, pasife alınır (İK-15).
-- ---------------------------------------------------------------------
create table if not exists public.kullanici (
  id        uuid primary key references auth.users(id) on delete restrict,
  ad_soyad  text not null check (length(trim(ad_soyad)) > 0),
  rol       text not null default 'personel' check (rol in ('personel', 'sorumlu')),
  aktif     boolean not null default true
);

-- ---------------------------------------------------------------------
-- Kullanıcı–depo yetkisi (VK-02, İK-06). Sorumlu tüm depolarda yetkilidir.
-- ---------------------------------------------------------------------
create table if not exists public.depo_yetki (
  kullanici_id  uuid not null references public.kullanici(id),
  depo_id       uuid not null references public.depo(id),
  primary key (kullanici_id, depo_id)
);

-- ---------------------------------------------------------------------
-- Kritik seviye (VG-08, İK-13): ürün × depo eşiği
-- ---------------------------------------------------------------------
create table if not exists public.kritik_seviye (
  urun_id  uuid not null references public.urun(id),
  depo_id  uuid not null references public.depo(id),
  esik     numeric(14,2) not null check (esik >= 0),
  primary key (urun_id, depo_id)
);

-- ---------------------------------------------------------------------
-- Stok bakiyesi (VG-04). Miktar temel birimdedir ve asla eksi olamaz (İK-01).
-- Yalnız iş kuralı fonksiyonları değiştirir.
-- ---------------------------------------------------------------------
create table if not exists public.stok (
  urun_id            uuid not null references public.urun(id),
  raf_id             uuid not null references public.raf(id),
  miktar             numeric(14,2) not null default 0 check (miktar >= 0),
  guncelleme_zamani  timestamptz not null default now(),
  primary key (urun_id, raf_id)
);
create index if not exists stok_raf_idx on public.stok (raf_id);

-- ---------------------------------------------------------------------
-- İşlem kaydı (İK-03; S-05, S-06): her başarılı işlemin tekil kimliği ve
-- sonucu. Aynı kimlikle gelen ikinci istek yeni işlem yapmaz, bu sonucu alır.
-- ---------------------------------------------------------------------
create table if not exists public.islem_kaydi (
  islem_kimligi  uuid primary key,
  islem_turu     text not null,
  kullanici_id   uuid not null references public.kullanici(id),
  zaman          timestamptz not null default now(),
  sonuc          jsonb not null default '{}'::jsonb
);

-- ---------------------------------------------------------------------
-- Depolar arası transfer (VG-06; İK-07, İK-08, İK-09; S-09)
-- Gönderimde "yolda", teslimde "teslim_edildi", iptalde "iptal".
-- ---------------------------------------------------------------------
create table if not exists public.transfer (
  id               bigint generated always as identity primary key,
  islem_kimligi    uuid not null unique references public.islem_kaydi(islem_kimligi),
  urun_id          uuid not null references public.urun(id),
  kaynak_raf_id    uuid not null references public.raf(id),
  hedef_depo_id    uuid not null references public.depo(id),
  hedef_raf_id     uuid references public.raf(id),
  miktar           numeric(14,2) not null check (miktar > 0),
  durum            text not null default 'yolda' check (durum in ('yolda', 'teslim_edildi', 'iptal')),
  gonderen_id      uuid not null references public.kullanici(id),
  gonderim_zamani  timestamptz not null default now(),
  teslim_alan_id   uuid references public.kullanici(id),
  teslim_zamani    timestamptz,
  iptal_eden_id    uuid references public.kullanici(id),
  iptal_zamani     timestamptz,
  iptal_gerekcesi  text,
  constraint transfer_teslim_bilgisi check (durum <> 'teslim_edildi'
    or (hedef_raf_id is not null and teslim_alan_id is not null and teslim_zamani is not null)),
  constraint transfer_iptal_bilgisi check (durum <> 'iptal'
    or (iptal_eden_id is not null and iptal_zamani is not null and length(trim(coalesce(iptal_gerekcesi, ''))) >= 3)),
  -- İK-07: gönderen kişi aynı transferi teslim alamaz (görevler ayrılığı, Karar 5)
  constraint transfer_gorev_ayriligi check (teslim_alan_id is null or teslim_alan_id <> gonderen_id)
);
create index if not exists transfer_yolda_idx on public.transfer (hedef_depo_id) where durum = 'yolda';

-- ---------------------------------------------------------------------
-- Sayım (VG-07; İK-10; S-10). Sayım stoğu değiştirmez; fark onaya düşer.
-- ---------------------------------------------------------------------
create table if not exists public.sayim (
  id              bigint generated always as identity primary key,
  islem_kimligi   uuid not null unique references public.islem_kaydi(islem_kimligi),
  urun_id         uuid not null references public.urun(id),
  raf_id          uuid not null references public.raf(id),
  sistem_miktari  numeric(14,2) not null check (sistem_miktari >= 0),
  sayilan_miktar  numeric(14,2) not null check (sayilan_miktar >= 0),
  fark            numeric(14,2) generated always as (sayilan_miktar - sistem_miktari) stored,
  durum           text not null default 'bekliyor' check (durum in ('bekliyor', 'onaylandi', 'reddedildi')),
  sayan_id        uuid not null references public.kullanici(id),
  sayim_zamani    timestamptz not null default now(),
  karar_veren_id  uuid references public.kullanici(id),
  karar_zamani    timestamptz,
  gerekce         text,
  constraint sayim_karar_bilgisi check (durum = 'bekliyor' or (karar_veren_id is not null and karar_zamani is not null)),
  constraint sayim_ret_gerekcesi check (durum <> 'reddedildi' or length(trim(coalesce(gerekce, ''))) >= 3)
);
-- İK-10: aynı raf ve ürün için aynı anda tek bekleyen sayım
create unique index if not exists sayim_tek_bekleyen on public.sayim (urun_id, raf_id) where durum = 'bekliyor';

-- ---------------------------------------------------------------------
-- Stok hareketi (VG-05; İK-11; K-08): silinemez ve değiştirilemez defter.
-- Miktar daima pozitiftir; yönü kaynak ve hedef raf belirler:
--   kaynak dolu → raftan çıkan, hedef dolu → rafa giren.
-- ---------------------------------------------------------------------
create table if not exists public.hareket (
  id                     bigint generated always as identity primary key,   -- ekranda "Hareket No"
  islem_kimligi          uuid not null unique references public.islem_kaydi(islem_kimligi),
  tur                    text not null check (tur in ('giris', 'cikis', 'raf_transfer', 'transfer_gonder',
                                                      'transfer_teslim', 'transfer_iptal', 'sayim_duzeltme', 'ters_kayit')),
  urun_id                uuid not null references public.urun(id),
  kaynak_raf_id          uuid references public.raf(id),
  hedef_raf_id           uuid references public.raf(id),
  miktar                 numeric(14,2) not null check (miktar > 0),          -- temel birimde
  girilen_miktar         numeric(14,2) not null check (girilen_miktar > 0),  -- kullanıcının yazdığı
  girilen_birim          text not null,                                      -- adet, kg, koli, çuval…
  carpan                 numeric(10,2) not null default 1 check (carpan > 0),
  neden                  text check (neden in ('tedarik', 'uretimden', 'iade', 'acilis',
                                               'uretime', 'sevkiyat', 'fire', 'kayip')),
  belge_no               text,
  aciklama               text,
  transfer_id            bigint references public.transfer(id),
  sayim_id               bigint references public.sayim(id),
  ters_kayit_hareket_id  bigint unique references public.hareket(id),        -- İK-11: bir hareket bir kez düzeltilir
  kullanici_id           uuid not null references public.kullanici(id),
  zaman                  timestamptz not null default now(),
  constraint hareket_yonu check (kaynak_raf_id is not null or hedef_raf_id is not null),
  constraint hareket_ayni_raf check (kaynak_raf_id is distinct from hedef_raf_id),        -- İK-07, S-08
  constraint hareket_birim_donusumu check (miktar = round(girilen_miktar * carpan, 2)),   -- İK-05
  constraint hareket_giris check (tur <> 'giris'
    or (hedef_raf_id is not null and kaynak_raf_id is null and neden in ('tedarik', 'uretimden', 'iade', 'acilis'))),
  constraint hareket_cikis check (tur <> 'cikis'
    or (kaynak_raf_id is not null and hedef_raf_id is null and neden in ('uretime', 'sevkiyat', 'fire', 'kayip', 'iade'))),
  constraint hareket_raf_transferi check (tur <> 'raf_transfer' or (kaynak_raf_id is not null and hedef_raf_id is not null)),
  constraint hareket_transfer_bagi check (tur not in ('transfer_gonder', 'transfer_teslim', 'transfer_iptal') or transfer_id is not null),
  constraint hareket_sayim_bagi check (tur <> 'sayim_duzeltme' or sayim_id is not null),
  constraint hareket_ters_kayit_bagi check (tur <> 'ters_kayit' or ters_kayit_hareket_id is not null)
);
create index if not exists hareket_urun_idx      on public.hareket (urun_id);
create index if not exists hareket_kullanici_idx on public.hareket (kullanici_id);
create index if not exists hareket_zaman_idx     on public.hareket (zaman desc);
create index if not exists hareket_kaynak_idx    on public.hareket (kaynak_raf_id);
create index if not exists hareket_hedef_idx     on public.hareket (hedef_raf_id);

-- İK-11: hareketler silinemez ve değiştirilemez (veritabanı sahibi için bile)
create or replace function ic.hareket_degistirilemez() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'Stok hareketleri silinemez veya değiştirilemez; hata ters kayıtla düzeltilir.'
    using hint = 'IK-11';
end $$;

drop trigger if exists hareket_degistirilemez on public.hareket;
create trigger hareket_degistirilemez
  before update or delete on public.hareket
  for each row execute function ic.hareket_degistirilemez();

-- Yeni Supabase kullanıcısı oluşunca profilini "personel" olarak aç.
-- Rolü ve depo yetkilerini depo sorumlusu belirler (İK-16).
create or replace function ic.yeni_kullanici() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.kullanici (id, ad_soyad)
  values (new.id, coalesce(nullif(trim(new.raw_user_meta_data ->> 'ad_soyad'), ''), split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;

-- auth.users tablosunun sahibi Supabase'dir; mevcut tetikleyici silinemez.
-- Bu yüzden tetikleyici yalnız yoksa oluşturulur (dosya tekrar çalıştırılabilir).
do $$
begin
  if not exists (select 1 from pg_trigger
                 where tgname = 'auth_yeni_kullanici' and tgrelid = 'auth.users'::regclass) then
    create trigger auth_yeni_kullanici
      after insert on auth.users
      for each row execute function ic.yeni_kullanici();
  end if;
exception when insufficient_privilege then
  raise warning 'auth.users üzerinde tetikleyici oluşturulamadı (%). Yeni kullanıcıların profili 05_demo_kullanicilar.sql ile açılmalı.', sqlerrm;
end $$;
