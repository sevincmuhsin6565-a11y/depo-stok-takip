// Miktar ve birim denetimi (ekran tarafı). Veritabanındaki ic.miktar_cevir
// fonksiyonuyla aynı kuralları uygular (İK-04, İK-05; S-01, S-02); asıl kontrol
// yine veritabanındadır, buradaki denetim kullanıcıyı kaydetmeden önce uyarır.

import { sayiYaz } from './ui.js';

const ilkHarfBuyuk = (s) => s.charAt(0).toLocaleUpperCase('tr-TR') + s.slice(1);
const yuvarla = (n) => Math.round(n * 100) / 100;

// Ürünün kullanılabilir birimleri: önce temel birim, varsa paket birimi
export function birimler(urun) {
  const liste = [{ deger: urun.temel_birim, etiket: urun.temel_birim, carpan: 1 }];
  if (urun.paket_birimi) liste.push({ deger: urun.paket_birimi, etiket: `${urun.paket_birimi} (${sayiYaz(urun.paket_carpani)} ${urun.temel_birim})`, carpan: Number(urun.paket_carpani) });
  return liste;
}

// "2,5" ve "2.5" ikisi de kabul edilir; binlik ayırıcı kabul edilmez
export function miktarOku(metin) {
  const t = String(metin ?? '').trim().replace(/\s/g, '');
  if (!t) return null;
  if (!/^\d+([.,]\d+)?$/.test(t)) return Number.NaN;
  return Number(t.replace(',', '.'));
}

// Sonuç: { durum: 'bos' | 'gecersiz' | 'gecerli', hata, girilen, temel, carpan }
export function miktarDenetle(urun, metin, birim, { sifirOlabilir = false } = {}) {
  const m = miktarOku(metin);
  if (m === null) return { durum: 'bos', hata: null };
  if (Number.isNaN(m)) return { durum: 'gecersiz', hata: 'Geçerli bir sayı yazın (ör. 12 ya da 2,5).' };
  if (m < 0 || (m === 0 && !sifirOlabilir)) return { durum: 'gecersiz', hata: "Miktar 0'dan büyük olmalı." };
  const b = birimler(urun).find((x) => x.deger === birim);
  if (!b) return { durum: 'gecersiz', hata: `Bu ürün için geçerli birimler: ${birimler(urun).map((x) => x.deger).join(', ')}.` };
  if (b.carpan === 1) {
    if (urun.temel_birim === 'adet' && !Number.isInteger(m)) return { durum: 'gecersiz', hata: 'Bu ürün adetle sayılır; tam sayı girin.' };
    if (yuvarla(m) !== m) return { durum: 'gecersiz', hata: 'Miktar en fazla iki ondalık basamak içerebilir.' };
  } else if (!Number.isInteger(m)) {
    return { durum: 'gecersiz', hata: `${ilkHarfBuyuk(b.deger)} sayısı tam sayı olmalı.` };
  }
  return { durum: 'gecerli', hata: null, girilen: m, temel: yuvarla(m * b.carpan), carpan: b.carpan };
}

// "2 koli = 48 adet"
export function donusumMetni(urun, sonuc, birim) {
  if (sonuc.durum !== 'gecerli') return '';
  if (birim === urun.temel_birim) return `${sayiYaz(sonuc.temel)} ${urun.temel_birim}`;
  return `${sayiYaz(sonuc.girilen)} ${birim} = ${sayiYaz(sonuc.temel)} ${urun.temel_birim}`;
}
