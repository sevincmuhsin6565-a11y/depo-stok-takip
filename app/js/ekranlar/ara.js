// E-03 Ürün arama (G-03): kodun veya adın bir kısmıyla arar. Türkçe harf ve
// büyük-küçük harf farkı sonucu değiştirmez (arama veritabanında yapılır).

import { vt, oku } from '../vt.js';
import { h, bosalt, simge, yukleniyor, bosDurum, miktarYaz, durumKutusu } from '../ui.js';
import { hataBilgisi } from '../mesajlar.js';

export default async function araEkrani(alan, { sorgu }) {
  const ilkMetin = sorgu.get('q') || '';
  const kutu = h('input', { class: 'girdi', type: 'search', id: 'arama', value: ilkMetin, placeholder: 'Ör. havlu, HV-002, iplik', autocomplete: 'off', enterkeyhint: 'search', 'aria-label': 'Ürün kodu veya adı' });
  const sonuclar = h('div', { 'aria-live': 'polite' });

  let bekleyen = null;
  let sira = 0;

  async function ara(metin) {
    const benim = ++sira;
    bosalt(sonuclar).append(yukleniyor('Aranıyor…'));
    try {
      const urunler = await oku(vt.rpc('urun_ara', { p_metin: metin }));
      if (benim !== sira) return;
      bosalt(sonuclar);
      if (!urunler.length) {
        sonuclar.append(bosDurum('ara', `"${metin}" için ürün bulunamadı. Kodu veya adın bir kısmını deneyin.`));
        return;
      }
      sonuclar.append(
        h('p', { class: 'kucuk soluk' }, metin ? `${urunler.length} sonuç` : 'Tüm ürünler'),
        h('ul', { class: 'liste kart' }, urunler.map((u) => h('li', null,
          h('a', { class: 'liste-baglanti', href: `#/urun/${encodeURIComponent(u.kod)}` },
            h('div', { class: 'govde' },
              h('p', { class: 'ad' }, `${u.kod} · ${u.ad}`),
              h('p', { class: 'kucuk soluk sayi' }, u.aktif
                ? `Stok: ${miktarYaz(u.toplam_stok, u.temel_birim)}${u.paket_birimi ? ` · 1 ${u.paket_birimi} = ${u.paket_carpani} ${u.temel_birim}` : ''}`
                : 'Kullanım dışı')),
            !u.aktif && h('span', { class: 'rozet pasif' }, 'Pasif'),
            h('span', { class: 'ok' }, simge('ileri', 20)))))));
    } catch (e) {
      if (benim !== sira) return;
      const bilgi = hataBilgisi(e);
      bosalt(sonuclar).append(durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin));
    }
  }

  kutu.addEventListener('input', () => {
    clearTimeout(bekleyen);
    // Yazarken her harfte değil, 300 ms durunca ara; adres çubuğu da güncellenir (geri gelince arama korunur)
    bekleyen = setTimeout(() => {
      const metin = kutu.value.trim();
      history.replaceState(null, '', metin ? `#/ara?q=${encodeURIComponent(metin)}` : '#/ara');
      ara(metin);
    }, 300);
  });

  alan.append(h('div', { class: 'yigin' },
    h('h1', null, 'Ürün ara'),
    h('div', { class: 'arama-kutusu' }, simge('ara'), kutu),
    sonuclar));
  kutu.focus();
  await ara(ilkMetin.trim());
}
