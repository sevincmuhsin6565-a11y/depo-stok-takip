// E-03 Ürün kartı (G-04): raf bazında stok, depo toplamı, yolda gelen miktar,
// kritik seviye ve son hareketler. Pasif üründe işlem düğmeleri kapalıdır (S-13).

import { vt, oku } from '../vt.js';
import { h, simge, miktarYaz, sayiYaz, tarihSaatYaz, sayfaBasligi, durumKutusu } from '../ui.js';
import { TUR_ADI, hareketYonu, hareketMiktari } from '../etiketler.js';

export default async function urunKarti(alan, { eslesme }) {
  const kod = decodeURIComponent(eslesme[1]).toUpperCase();
  const urun = await oku(vt.from('urun').select('id, kod, ad, temel_birim, paket_birimi, paket_carpani, aktif').eq('kod', kod).maybeSingle());
  if (!urun) {
    alan.append(sayfaBasligi('Ürün', '#/ara'), durumKutusu('bilgi', 'Ürün bulunamadı', `"${kod}" kodlu bir ürün yok.`));
    return;
  }

  const [depolar, raflar, hareketler] = await Promise.all([
    oku(vt.from('v_depo_stok').select('depo_id, depo_kod, depo_ad, toplam, yolda_gelen, esik, kritik').eq('urun_id', urun.id).order('depo_kod')),
    oku(vt.from('v_stok').select('depo_id, raf_kod, miktar').eq('urun_id', urun.id).gt('miktar', 0).order('raf_kod')),
    oku(vt.from('v_hareket').select('hareket_no, zaman, tur, miktar, girilen_miktar, girilen_birim, temel_birim, kaynak_depo_kod, kaynak_raf_kod, hedef_depo_kod, hedef_raf_kod, transfer_hedef_depo_kod, kullanici, ters_kaydi_var')
      .eq('urun_id', urun.id).order('zaman', { ascending: false }).order('hareket_no', { ascending: false }).limit(5)),
  ]);

  const b = urun.temel_birim;
  const paketBilgisi = urun.paket_birimi ? `1 ${urun.paket_birimi} = ${sayiYaz(urun.paket_carpani)} ${b}` : 'Paket birimi yok';
  const toplam = depolar.reduce((t, d) => t + Number(d.toplam), 0);

  const depoKartlari = depolar.map((d) => {
    const dRaflari = raflar.filter((r) => r.depo_id === d.depo_id);
    return h('section', { class: 'kart' },
      h('div', { class: 'kart-baslik' },
        h('h2', null, `${d.depo_kod} · ${d.depo_ad}`),
        d.kritik && h('span', { class: 'rozet kritik' }, simge('uyari', 14), 'Kritik')),
      h('dl', { class: 'anahtar-deger sayi' },
        h('dt', null, 'Depodaki toplam'), h('dd', null, miktarYaz(d.toplam, b)),
        Number(d.yolda_gelen) > 0 && [h('dt', null, 'Yolda gelen'), h('dd', null, h('span', { class: 'rozet yolda' }, miktarYaz(d.yolda_gelen, b)))],
        h('dt', null, 'Kritik seviye'), h('dd', null, d.esik != null ? miktarYaz(d.esik, b) : 'Tanımlı değil')),
      h('div', { class: 'raf-listesi' },
        h('p', { class: 'etiket' }, 'RAF BAZINDA'),
        dRaflari.length
          ? h('ul', { class: 'liste' }, dRaflari.map((r) => h('li', { class: 'satir-ayrik' }, h('span', null, `Raf ${r.raf_kod}`), h('span', { class: 'kalin sayi' }, miktarYaz(r.miktar, b)))))
          : h('p', { class: 'kucuk soluk' }, 'Bu depoda rafta stok yok.')));
  });

  const islemler = urun.aktif
    ? h('div', { class: 'islem-izgarasi' },
      [['#/islem/giris', 'giris', 'Giriş'], ['#/islem/cikis', 'cikis', 'Çıkış'], ['#/transfer', 'transfer', 'Transfer'], ['#/sayim', 'sayim', 'Sayım']]
        .map(([adres, s, ad]) => h('a', { class: 'dugme ikincil buyuk', href: `${adres}?urun=${encodeURIComponent(urun.kod)}` }, simge(s, 22), ad)))
    : durumKutusu('bilgi', 'Bu ürün kullanım dışı (pasif)', 'Yeni giriş, çıkış, transfer ve sayım yapılamaz; geçmiş hareketleri görünür. Depo sorumlusuna danışın.');

  alan.append(h('div', { class: 'yigin-genis' },
    h('div', null,
      sayfaBasligi(urun.kod, '#/ara'),
      h('p', { class: 'kalin' }, urun.ad, ' ', !urun.aktif && h('span', { class: 'rozet pasif' }, 'Pasif')),
      h('p', { class: 'kucuk soluk' }, `Temel birim: ${b} · ${paketBilgisi}`),
      h('p', { class: 'kucuk soluk sayi' }, `Görebildiğiniz depolarda toplam: ${miktarYaz(toplam, b)}`)),
    islemler,
    depoKartlari.length ? depoKartlari : h('p', { class: 'soluk' }, 'Yetkili olduğunuz depolarda bu ürüne ait kayıt yok.'),
    h('section', { class: 'kart' },
      h('div', { class: 'kart-baslik' }, h('h2', null, 'Son hareketler'), h('a', { class: 'dugme metin', href: `#/gecmis?urun=${encodeURIComponent(urun.kod)}` }, 'Tümü')),
      hareketler.length
        ? h('ul', { class: 'liste' }, hareketler.map((x) => h('li', null,
          h('div', { class: 'satir-ayrik' }, h('span', { class: 'kalin' }, `${TUR_ADI[x.tur]} · #${x.hareket_no}`), h('span', { class: 'kucuk soluk' }, tarihSaatYaz(x.zaman))),
          h('p', { class: 'kucuk sayi' }, `${hareketMiktari(x)} · ${hareketYonu(x)}`),
          h('p', { class: 'cok-kucuk soluk' }, x.kullanici, x.ters_kaydi_var && ' · ', x.ters_kaydi_var && h('span', { class: 'rozet hata' }, 'Düzeltildi')))))
        : h('p', { class: 'kucuk soluk' }, 'Henüz hareket yok.'))));
}
