-- =====================================================================
-- 03_guvenlik.sql · Satır düzeyinde güvenlik (RLS), görünümler ve yetkiler
--
-- İlke (K-04, KS-03): Tarayıcıdaki kullanıcı tablolara DOĞRUDAN YAZAMAZ.
-- Yalnız okuyabilir ve okuyabildiği satırları RLS belirler. Stoğu değiştiren
-- tek yol 02_kurallar.sql'deki fonksiyonlardır.
-- Supabase > SQL Editor'da 3. sırada çalıştırılır. Tekrar çalıştırılabilir.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Her tabloda RLS açık: politika yoksa hiçbir satır görünmez
-- ---------------------------------------------------------------------
alter table public.depo          enable row level security;
alter table public.raf           enable row level security;
alter table public.urun          enable row level security;
alter table public.kullanici     enable row level security;
alter table public.depo_yetki    enable row level security;
alter table public.kritik_seviye enable row level security;
alter table public.stok          enable row level security;
alter table public.islem_kaydi   enable row level security;
alter table public.transfer      enable row level security;
alter table public.sayim         enable row level security;
alter table public.hareket       enable row level security;

-- ---------------------------------------------------------------------
-- 2. Okuma politikaları. Yazma politikası bilerek YOK.
-- ---------------------------------------------------------------------

-- Ana veri (depo, raf, ürün, kritik seviye): aktif her kullanıcı okur
drop policy if exists depo_okuma on public.depo;
create policy depo_okuma on public.depo for select to authenticated
  using (ic.aktif_kullanici_mi());

drop policy if exists raf_okuma on public.raf;
create policy raf_okuma on public.raf for select to authenticated
  using (ic.aktif_kullanici_mi());

drop policy if exists urun_okuma on public.urun;
create policy urun_okuma on public.urun for select to authenticated
  using (ic.aktif_kullanici_mi());

drop policy if exists kritik_okuma on public.kritik_seviye;
create policy kritik_okuma on public.kritik_seviye for select to authenticated
  using (ic.aktif_kullanici_mi());

-- Kullanıcı adları hareket geçmişinde görünür; pasif kullanıcı yalnız kendini görür (S-14)
drop policy if exists kullanici_okuma on public.kullanici;
create policy kullanici_okuma on public.kullanici for select to authenticated
  using (id = (select auth.uid()) or ic.aktif_kullanici_mi());

drop policy if exists yetki_okuma on public.depo_yetki;
create policy yetki_okuma on public.depo_yetki for select to authenticated
  using (kullanici_id = (select auth.uid()) or ic.sorumlu_mu());

-- Depo kayıtları: personel yalnız yetkili depolarını, sorumlu hepsini görür (İK-06)
drop policy if exists stok_okuma on public.stok;
create policy stok_okuma on public.stok for select to authenticated
  using (ic.depo_gorebilir(ic.raf_deposu(raf_id)));

drop policy if exists transfer_okuma on public.transfer;
create policy transfer_okuma on public.transfer for select to authenticated
  using (ic.depo_gorebilir(ic.raf_deposu(kaynak_raf_id)) or ic.depo_gorebilir(hedef_depo_id));

drop policy if exists sayim_okuma on public.sayim;
create policy sayim_okuma on public.sayim for select to authenticated
  using (ic.depo_gorebilir(ic.raf_deposu(raf_id)));

drop policy if exists hareket_okuma on public.hareket;
create policy hareket_okuma on public.hareket for select to authenticated
  using (ic.sorumlu_mu()
         or (kaynak_raf_id is not null and ic.depo_gorebilir(ic.raf_deposu(kaynak_raf_id)))
         or (hedef_raf_id is not null and ic.depo_gorebilir(ic.raf_deposu(hedef_raf_id)))
         or (transfer_id is not null and ic.transfer_gorebilir(transfer_id)));

-- Kullanıcı yalnız kendi işlem kayıtlarını görür (S-06)
drop policy if exists islem_okuma on public.islem_kaydi;
create policy islem_okuma on public.islem_kaydi for select to authenticated
  using (kullanici_id = (select auth.uid()));

-- ---------------------------------------------------------------------
-- 3. Ekranların okuduğu görünümler. security_invoker = true: görünüm,
--    soran kullanıcının yetkileriyle çalışır; RLS'yi atlayamaz.
-- ---------------------------------------------------------------------

-- Kullanıcının işlem yapabildiği depolar (G-02)
create or replace view public.v_depolarim with (security_invoker = true) as
select d.id, d.kod, d.ad
from public.depo d
where d.aktif and ic.depo_gorebilir(d.id);

-- Raf bazında stok (G-04)
create or replace view public.v_stok with (security_invoker = true) as
select s.urun_id, u.kod as urun_kod, u.ad as urun_ad, u.temel_birim, u.paket_birimi, u.paket_carpani,
       s.raf_id, r.kod as raf_kod, r.depo_id, d.kod as depo_kod, d.ad as depo_ad,
       s.miktar, s.guncelleme_zamani
from public.stok s
join public.urun u on u.id = s.urun_id
join public.raf  r on r.id = s.raf_id
join public.depo d on d.id = r.depo_id;

-- Ürün × depo toplamı ve kritik durum (G-10, G-16; İK-13)
create or replace view public.v_depo_stok with (security_invoker = true) as
with ciftler as (
  select s.urun_id, r.depo_id from public.stok s join public.raf r on r.id = s.raf_id
  union
  select ks.urun_id, ks.depo_id from public.kritik_seviye ks
  union  -- hedef depoda henüz stoğu olmayan ama yolda gelen ürün de listelensin
  select tr.urun_id, tr.hedef_depo_id from public.transfer tr where tr.durum = 'yolda'
)
select c.urun_id, u.kod as urun_kod, u.ad as urun_ad, u.temel_birim,
       c.depo_id, d.kod as depo_kod, d.ad as depo_ad,
       coalesce(t.toplam, 0) as toplam,
       coalesce(y.yolda_gelen, 0) as yolda_gelen,
       ks.esik,
       (ks.esik is not null and coalesce(t.toplam, 0) < ks.esik) as kritik
from ciftler c
join public.urun u on u.id = c.urun_id
join public.depo d on d.id = c.depo_id
left join public.kritik_seviye ks on ks.urun_id = c.urun_id and ks.depo_id = c.depo_id
left join lateral (
  select sum(s.miktar) as toplam from public.stok s join public.raf r on r.id = s.raf_id
  where s.urun_id = c.urun_id and r.depo_id = c.depo_id) t on true
left join lateral (
  select sum(tr.miktar) as yolda_gelen from public.transfer tr
  where tr.urun_id = c.urun_id and tr.hedef_depo_id = c.depo_id and tr.durum = 'yolda') y on true
where ic.depo_gorebilir(c.depo_id);

-- Transferler; yoldakiler süreleriyle (G-08, G-13; S-09)
create or replace view public.v_transfer with (security_invoker = true) as
select t.id as transfer_no, t.durum, t.urun_id, u.kod as urun_kod, u.ad as urun_ad, u.temel_birim, t.miktar,
       t.kaynak_raf_id, rk.kod as kaynak_raf_kod, rk.depo_id as kaynak_depo_id, dk.kod as kaynak_depo_kod,
       t.hedef_depo_id, dh.kod as hedef_depo_kod, t.hedef_raf_id, rh.kod as hedef_raf_kod,
       t.gonderen_id, g.ad_soyad as gonderen, t.gonderim_zamani,
       t.teslim_alan_id, ta.ad_soyad as teslim_alan, t.teslim_zamani,
       t.iptal_eden_id, ie.ad_soyad as iptal_eden, t.iptal_zamani, t.iptal_gerekcesi,
       round(extract(epoch from (coalesce(t.teslim_zamani, t.iptal_zamani, now()) - t.gonderim_zamani)) / 3600.0, 1)
         as gecen_saat
from public.transfer t
join public.urun u on u.id = t.urun_id
join public.raf rk on rk.id = t.kaynak_raf_id
join public.depo dk on dk.id = rk.depo_id
join public.depo dh on dh.id = t.hedef_depo_id
left join public.raf rh on rh.id = t.hedef_raf_id
join public.kullanici g on g.id = t.gonderen_id
left join public.kullanici ta on ta.id = t.teslim_alan_id
left join public.kullanici ie on ie.id = t.iptal_eden_id;

-- Sayımlar (G-11, G-12; S-10)
create or replace view public.v_sayim with (security_invoker = true) as
select s.id as sayim_no, s.durum, s.urun_id, u.kod as urun_kod, u.ad as urun_ad, u.temel_birim,
       s.raf_id, r.kod as raf_kod, r.depo_id, d.kod as depo_kod,
       s.sistem_miktari, s.sayilan_miktar, s.fark,
       s.sayan_id, ks.ad_soyad as sayan, s.sayim_zamani,
       s.karar_veren_id, kv.ad_soyad as karar_veren, s.karar_zamani, s.gerekce
from public.sayim s
join public.urun u on u.id = s.urun_id
join public.raf r on r.id = s.raf_id
join public.depo d on d.id = r.depo_id
join public.kullanici ks on ks.id = s.sayan_id
left join public.kullanici kv on kv.id = s.karar_veren_id;

-- Hareket geçmişi (G-09; K-08)
create or replace view public.v_hareket with (security_invoker = true) as
select h.id as hareket_no, h.zaman, h.tur, h.urun_id, u.kod as urun_kod, u.ad as urun_ad, u.temel_birim,
       h.miktar, h.girilen_miktar, h.girilen_birim, h.carpan, h.neden, h.belge_no, h.aciklama,
       h.kaynak_raf_id, rk.kod as kaynak_raf_kod, rk.depo_id as kaynak_depo_id, dk.kod as kaynak_depo_kod,
       h.hedef_raf_id, rh.kod as hedef_raf_kod, rh.depo_id as hedef_depo_id, dh.kod as hedef_depo_kod,
       h.transfer_id, t.hedef_depo_id as transfer_hedef_depo_id, dt.kod as transfer_hedef_depo_kod,
       h.sayim_id, h.ters_kayit_hareket_id,
       exists (select 1 from public.hareket x where x.ters_kayit_hareket_id = h.id) as ters_kaydi_var,
       h.kullanici_id, k.ad_soyad as kullanici
from public.hareket h
join public.urun u on u.id = h.urun_id
left join public.raf rk on rk.id = h.kaynak_raf_id
left join public.depo dk on dk.id = rk.depo_id
left join public.raf rh on rh.id = h.hedef_raf_id
left join public.depo dh on dh.id = rh.depo_id
left join public.transfer t on t.id = h.transfer_id
left join public.depo dt on dt.id = t.hedef_depo_id
join public.kullanici k on k.id = h.kullanici_id;

-- ---------------------------------------------------------------------
-- 4. Yetkiler: önce her şeyi kapat (en az yetki ilkesi), sonra gerekeni aç
-- ---------------------------------------------------------------------
revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;
revoke all on all functions in schema ic     from public, anon, authenticated;
revoke all on schema ic from public, anon;

-- Okuma: yalnız giriş yapmış kullanıcı; hangi satırları göreceğini RLS belirler
grant select on public.depo, public.raf, public.urun, public.kritik_seviye, public.kullanici,
                public.depo_yetki, public.stok, public.islem_kaydi, public.transfer, public.sayim,
                public.hareket to authenticated;
grant select on public.v_depolarim, public.v_stok, public.v_depo_stok, public.v_transfer,
                public.v_sayim, public.v_hareket to authenticated;

-- RLS politikalarının ve görünümlerin kullandığı yardımcılar
grant usage on schema ic to authenticated;
grant execute on function ic.aktif_kullanici_mi(), ic.sorumlu_mu(), ic.depo_gorebilir(uuid),
                          ic.raf_deposu(uuid), ic.transfer_gorebilir(bigint),
                          ic.ara_normalize(text), ic.ara_deseni(text) to authenticated;

-- İş kuralı fonksiyonları: yalnız giriş yapmış kullanıcı çağırabilir;
-- rol, depo yetkisi ve hesap durumu fonksiyonun içinde ayrıca kontrol edilir
grant execute on function
  public.stok_giris(uuid, uuid, uuid, numeric, text, text, text, text),
  public.stok_cikis(uuid, uuid, uuid, numeric, text, text, text, text),
  public.raf_transfer(uuid, uuid, uuid, uuid, numeric, text, text),
  public.transfer_gonder(uuid, uuid, uuid, uuid, numeric, text, text),
  public.transfer_teslim_al(uuid, bigint, uuid),
  public.transfer_iptal(uuid, bigint, text),
  public.sayim_gir(uuid, uuid, uuid, numeric, text),
  public.sayim_karar(uuid, bigint, boolean, text),
  public.ters_kayit(uuid, bigint, text),
  public.islem_sorgula(uuid),
  public.urun_ara(text),
  public.urun_kaydet(text, text, text, text, numeric),
  public.urun_durum_degistir(uuid, boolean),
  public.raf_durum_degistir(uuid, boolean),
  public.kritik_seviye_ayarla(uuid, uuid, numeric),
  public.kullanici_listesi(),
  public.kullanici_guncelle(uuid, text, boolean, text[]),
  public.demo_verisi_yukle()
to authenticated;

-- Günlük çalışırlık kontrolü (K-07): giriş yapmamış ziyaretçinin çağırabildiği tek
-- fonksiyon; yalnız durum ve zaman döndürür, hiçbir tabloya erişim vermez
grant execute on function public.saglik_kontrolu() to anon, authenticated;

-- Supabase Auth, yeni kullanıcı oluşturunca profil tetikleyicisini çalıştırır
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'supabase_auth_admin') then
    grant usage on schema ic to supabase_auth_admin;
    grant execute on function ic.yeni_kullanici() to supabase_auth_admin;
  end if;
end $$;
