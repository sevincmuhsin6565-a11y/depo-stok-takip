// Veritabanındaki kodların ekrandaki Türkçe karşılıkları ve hareket metinleri.

import { sayiYaz } from './ui.js';

export const TUR_ADI = {
  giris: 'Giriş',
  cikis: 'Çıkış',
  raf_transfer: 'Raf transferi',
  transfer_gonder: 'Transfer gönderimi',
  transfer_teslim: 'Transfer teslimi',
  transfer_iptal: 'Transfer iptali',
  sayim_duzeltme: 'Sayım düzeltmesi',
  ters_kayit: 'Ters kayıt',
};

export const NEDEN_ADI = {
  tedarik: 'Tedarik',
  uretimden: 'Üretimden',
  iade: 'İade',
  acilis: 'Açılış stoğu',
  uretime: 'Üretime',
  sevkiyat: 'Sevkiyat',
  fire: 'Fire',
  kayip: 'Kayıp',
};

export const GIRIS_NEDENLERI = [
  ['tedarik', 'Tedarik (satın alma)'],
  ['uretimden', 'Üretimden gelen'],
  ['iade', 'Müşteri iadesi'],
];

export const CIKIS_NEDENLERI = [
  ['uretime', 'Üretime'],
  ['sevkiyat', 'Sevkiyat'],
  ['fire', 'Fire'],
  ['kayip', 'Kayıp'],
  ['iade', 'Tedarikçiye iade'],
];

export const yerYaz = (depoKod, rafKod) => (rafKod ? `${depoKod} / ${rafKod}` : depoKod || '—');

// Hareketin nereden nereye olduğunu tek satırda yazar
export function hareketYonu(h) {
  const kaynak = h.kaynak_raf_kod ? yerYaz(h.kaynak_depo_kod, h.kaynak_raf_kod) : null;
  const hedef = h.hedef_raf_kod ? yerYaz(h.hedef_depo_kod, h.hedef_raf_kod) : null;
  switch (h.tur) {
    case 'giris': return `→ ${hedef}`;
    case 'cikis': return `${kaynak} →`;
    case 'transfer_gonder': return `${kaynak} → yolda (${h.transfer_hedef_depo_kod})`;
    case 'transfer_teslim': return `yoldan → ${hedef}`;
    case 'transfer_iptal': return `iptal → ${hedef} (kaynağa döndü)`;
    // Ters kayıt ve sayım düzeltmesi tek yönlü olabilir: yalnız düşülen ya da yalnız eklenen raf
    default: return kaynak && hedef ? `${kaynak} → ${hedef}` : kaynak ? `${kaynak} →` : `→ ${hedef || '—'}`;
  }
}

// "2 koli · 48 adet" ya da "40 adet"
export function hareketMiktari(h) {
  const temel = `${sayiYaz(h.miktar)} ${h.temel_birim}`;
  if (h.girilen_birim && h.girilen_birim !== h.temel_birim) return `${sayiYaz(h.girilen_miktar)} ${h.girilen_birim} · ${temel}`;
  return temel;
}
