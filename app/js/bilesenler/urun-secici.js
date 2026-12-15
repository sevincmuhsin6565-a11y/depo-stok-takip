// Ürün seçici: kodun veya adın bir kısmıyla arar (G-03), seçilen ürünü kart
// olarak gösterir. Pasif ürün listede görünür ama seçilemez (S-13).

import { vt, oku } from '../vt.js';
import { h, bosalt, simge, sayiYaz, durumKutusu } from '../ui.js';
import { hataBilgisi } from '../mesajlar.js';

const ALANLAR = 'id, kod, ad, temel_birim, paket_birimi, paket_carpani, aktif';

export function urunSecici({ id = 'urun', baslangicKod = null, degisince = () => {} } = {}) {
  let secili = null;
  const kok = h('div', { class: 'alan urun-secici' });
  const etiket = h('label', { for: `${id}-ara` }, 'Ürün');

  function seciliCiz() {
    bosalt(kok).append(h('span', { class: 'etiket' }, 'Ürün'),
      h('div', { class: 'secili-urun' },
        h('div', { class: 'govde' },
          h('p', { class: 'kalin' }, `${secili.kod} · ${secili.ad}`),
          h('p', { class: 'kucuk soluk' }, `Temel birim: ${secili.temel_birim}${secili.paket_birimi ? ` · 1 ${secili.paket_birimi} = ${sayiYaz(secili.paket_carpani)} ${secili.temel_birim}` : ''}`)),
        h('button', { class: 'dugme metin', type: 'button', id: `${id}-degistir`, onclick: () => { secili = null; aramaCiz(); degisince(null); } }, 'Değiştir')));
  }

  function aramaCiz(ilkMesaj) {
    const kutu = h('input', { class: 'girdi', id: `${id}-ara`, type: 'search', placeholder: 'Kod veya ad yazın (ör. HV-002, havlu)', autocomplete: 'off' });
    const oneriler = h('ul', { class: 'oneri-listesi', role: 'listbox', 'aria-label': 'Ürün önerileri' });
    let zaman = null;
    let sira = 0;
    kutu.addEventListener('input', () => {
      clearTimeout(zaman);
      zaman = setTimeout(async () => {
        const metin = kutu.value.trim();
        const benim = ++sira;
        if (!metin) { bosalt(oneriler); return; }
        try {
          const sonuc = await oku(vt.rpc('urun_ara', { p_metin: metin }));
          if (benim !== sira) return;
          bosalt(oneriler);
          if (!sonuc.length) { oneriler.append(h('li', { class: 'kucuk soluk oneri-bos' }, 'Ürün bulunamadı.')); return; }
          for (const u of sonuc.slice(0, 6)) {
            oneriler.append(h('li', null, h('button', {
              type: 'button', class: 'oneri', role: 'option', disabled: !u.aktif,
              onclick: () => { secili = u; seciliCiz(); degisince(u); },
            }, h('span', { class: 'kalin' }, `${u.kod} · ${u.ad}`), !u.aktif && h('span', { class: 'rozet pasif' }, 'Pasif · seçilemez'))));
          }
        } catch (e) {
          const bilgi = hataBilgisi(e);
          bosalt(oneriler).append(h('li', null, durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin)));
        }
      }, 300);
    });
    bosalt(kok).append(etiket, ilkMesaj || '', h('div', { class: 'arama-kutusu' }, simge('ara'), kutu), oneriler);
  }

  async function baslat() {
    if (!baslangicKod) { aramaCiz(); return; }
    const u = await oku(vt.from('urun').select(ALANLAR).eq('kod', baslangicKod.toUpperCase()).maybeSingle());
    if (u && u.aktif) { secili = u; seciliCiz(); degisince(u); return; }
    aramaCiz(durumKutusu(u ? 'hata' : 'bilgi',
      u ? 'Bu ürün kullanım dışı (pasif)' : 'Ürün bulunamadı',
      u ? `${u.kod} ile işlem yapılamaz. Depo sorumlusuna danışın.` : `"${baslangicKod}" kodlu ürün yok. Aşağıdan arayın.`));
  }

  return { kok, baslat, secili: () => secili };
}
