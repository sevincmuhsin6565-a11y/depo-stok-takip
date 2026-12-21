-- =====================================================================
-- 04_ana_veri.sql · Örnek Tekstil (kurgusal) ana verisi
-- Depolar, raflar ve ürün kartları. Veriler sentetiktir (KS-04).
-- Supabase > SQL Editor'da 4. sırada çalıştırılır. Tekrar çalıştırılabilir.
-- =====================================================================

-- Depolar (VS-02)
insert into public.depo (kod, ad) values
  ('MRK', 'Merkez Hammadde Deposu'),
  ('URT', 'Üretim Ara Deposu'),
  ('MAM', 'Mamul ve Sevkiyat Deposu')
on conflict (kod) do update set ad = excluded.ad;

-- Raflar: MRK A-01…A-06 ve B-01…B-04, URT H-01…H-04, MAM M-01…M-08
insert into public.raf (depo_id, kod)
select d.id, r.harf || '-' || lpad(n::text, 2, '0')
from (values ('MRK', 'A', 6), ('MRK', 'B', 4), ('URT', 'H', 4), ('MAM', 'M', 8)) as r(depo_kod, harf, adet)
join public.depo d on d.kod = r.depo_kod
cross join lateral generate_series(1, r.adet) as n
on conflict (depo_id, kod) do nothing;

-- Ürün kartları (VS-08). BR-002 üretimden kalktığı için pasif (S-13 örneği).
-- Son beş ürün 22.12.2026'da demo verisini zenginleştirmek için eklendi.
insert into public.urun (kod, ad, temel_birim, paket_birimi, paket_carpani, aktif) values
  ('IP-001', 'Pamuk iplik Ne 20/1',                          'kg',   'çuval', 25, true),
  ('BY-001', 'Reaktif boya, lacivert',                       'kg',   'bidon', 20, true),
  ('AM-001', 'Karton koli 60×40×40',                         'adet', 'paket', 50, true),
  ('HV-001', 'Havlu 50×90, beyaz',                           'adet', 'koli',  24, true),
  ('HV-002', 'Havlu 70×140, lacivert',                       'adet', 'koli',  12, true),
  ('BR-001', 'Bornoz, L beden, beyaz',                       'adet', 'koli',  12, true),
  ('BR-002', 'Bornoz, M beden, kırmızı (üretimden kalktı)',  'adet', 'koli',  12, false),
  ('IP-002', 'Polyester iplik 150 denye',                    'kg',   'çuval', 25, true),
  ('ET-001', 'Dokuma etiket, logolu',                        'adet', 'paket', 500, true),
  ('HM-001', 'Ham havlu kumaşı, boyasız',                    'kg',   'top',   30, true),
  ('HV-003', 'Plaj havlusu 90×170, çizgili',                 'adet', 'koli',  8, true),
  ('BR-003', 'Kapüşonlu bornoz, M beden, gri',               'adet', 'koli',  6, true)
on conflict (kod) do update
  set ad = excluded.ad, paket_birimi = excluded.paket_birimi, paket_carpani = excluded.paket_carpani;
