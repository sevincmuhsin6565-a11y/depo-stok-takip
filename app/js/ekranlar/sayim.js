// E-07 Sayım (G-11, S-10).
// Kör sayım: sayım girilirken sistemdeki miktar gösterilmez; sayan kişi kayıttaki
// sayıdan etkilenmez. Fark kayıttan sonra görünür. Sayım stoğu değiştirmez; fark
// depo sorumlusunun onayına gider (İK-10). Fark yoksa sayım kendiliğinden kapanır.

import { vt, oku, yeniIslemKimligi } from '../vt.js';
import { durum } from '../durum.js';
import { h, bosalt, simge, miktarYaz, sayiYaz, sayfaBasligi, durumKutusu } from '../ui.js';
import { birimler, miktarDenetle, donusumMetni } from '../birim.js';
import { urunSecici } from '../bilesenler/urun-secici.js';
import { islemPenceresi } from '../onay.js';
import { yonlendir } from '../uygulama.js';
import { hataBilgisi } from '../mesajlar.js';

export default async function sayimEkrani(alan, { sorgu }) {
  const islemKimligi = yeniIslemKimligi();
  let depoId = durum.seciliDepoId || (durum.depolar.length === 1 ? durum.depolar[0].id : '');
  let urun = null;
  let raflar = [];
  let sira = 0;

  const depoSec = h('select', { class: 'secim', id: 'depo' },
    h('option', { value: '' }, 'Depo seçin'),
    durum.depolar.map((d) => h('option', { value: d.id, selected: d.id === depoId }, `${d.kod} · ${d.ad}`)));
  const depoAlani = h('div', { class: 'alan', hidden: durum.depolar.length <= 1 }, h('label', { for: 'depo' }, 'Depo'), depoSec);
  const secici = urunSecici({ id: 'urun', baslangicKod: sorgu.get('urun'), degisince: (u) => { urun = u; birimleriKur(); denetle(); } });
  const rafSec = h('select', { class: 'secim', id: 'raf', disabled: true }, h('option', { value: '' }, 'Önce depo seçin'));
  const rafBilgi = h('p', { class: 'yardim' });
  const miktarGirdi = h('input', { class: 'girdi sayi', id: 'miktar', inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const birimSec = h('select', { class: 'secim', id: 'birim', 'aria-label': 'Birim', disabled: true });
  const miktarHatasi = h('p', { class: 'alan-hatasi', hidden: true, role: 'alert' });
  const donusum = h('p', { class: 'donusum', hidden: true });
  const eksikler = h('p', { class: 'kucuk soluk', id: 'eksikler', 'aria-live': 'polite' });
  const kaydetDugme = h('button', { class: 'dugme tam buyuk', type: 'button', id: 'kaydet', disabled: true }, simge('sayim', 22), 'Sayımı kaydet');

  function birimleriKur() {
    bosalt(birimSec);
    if (!urun) { birimSec.disabled = true; return; }
    for (const b of birimler(urun)) birimSec.append(h('option', { value: b.deger }, b.etiket));
    birimSec.disabled = false;
  }

  // Depodaki aktif raflar; miktar yazılmaz (kör sayım)
  async function raflariYukle() {
    const benim = ++sira;
    const onceki = rafSec.value;
    raflar = [];
    bosalt(rafSec).append(h('option', { value: '' }, depoId ? 'Yükleniyor…' : 'Önce depo seçin'));
    rafSec.disabled = true;
    rafBilgi.textContent = '';
    denetle();
    if (!depoId) return;
    try {
      raflar = await oku(vt.from('raf').select('id, kod').eq('depo_id', depoId).eq('aktif', true).order('kod'));
    } catch (e) {
      if (benim !== sira) return;
      rafBilgi.textContent = hataBilgisi(e).metin;
      return;
    }
    if (benim !== sira) return;
    bosalt(rafSec).append(h('option', { value: '' }, 'Raf seçin'), ...raflar.map((r) => h('option', { value: r.id }, r.kod)));
    rafSec.disabled = false;
    if (raflar.some((r) => r.id === onceki)) rafSec.value = onceki;
    denetle();
  }

  function denetle() {
    const eksik = [];
    if (!depoId) eksik.push('depo seçin');
    if (!urun) eksik.push('ürün seçin');
    if (!rafSec.value) eksik.push('raf seçin');
    let m = { durum: 'bos' };
    if (urun) m = miktarDenetle(urun, miktarGirdi.value, birimSec.value, { sifirOlabilir: true });
    miktarHatasi.hidden = m.durum !== 'gecersiz';
    if (m.hata) bosalt(miktarHatasi).append(simge('hata', 18), h('span', null, m.hata));
    miktarGirdi.setAttribute('aria-invalid', String(m.durum === 'gecersiz'));
    if (m.durum !== 'gecerli') eksik.push('saydığınız miktarı yazın (rafta hiç yoksa 0)');
    donusum.hidden = !(m.durum === 'gecerli' && birimSec.value !== urun.temel_birim);
    if (!donusum.hidden) donusum.textContent = `${donusumMetni(urun, m, birimSec.value)} olarak kaydedilecek`;
    kaydetDugme.disabled = eksik.length > 0;
    eksikler.textContent = eksik.length ? `Kaydetmek için: ${eksik.join(', ')}.` : '';
    return m;
  }

  kaydetDugme.addEventListener('click', () => {
    const m = denetle();
    if (kaydetDugme.disabled) return;
    const depo = durum.depolar.find((d) => d.id === depoId);
    const raf = raflar.find((r) => r.id === rafSec.value);
    const birim = birimSec.value;
    islemPenceresi({
      baslik: 'Sayım',
      ozet: [
        ['Ürün', `${urun.kod} · ${urun.ad}`],
        ['Raf', `${depo.kod} / ${raf.kod}`],
        ['Sayılan', donusumMetni(urun, m, birim)],
      ],
      uyarilar: [h('p', { class: 'kucuk soluk' }, 'Sistemdeki miktar kayıttan sonra gösterilir. Sayım stoğu değiştirmez; fark varsa depo sorumlusunun onayına gider.')],
      rpc: 'sayim_gir',
      parametreler: () => ({ p_islem_kimligi: islemKimligi, p_urun_id: urun.id, p_raf_id: raf.id, p_sayilan_miktar: m.girilen, p_birim: birim }),
      basari: (s) => {
        const fark = Number(s.fark);
        const tablo = h('dl', { class: 'ozet-tablosu anahtar-deger sayi' },
          h('dt', null, 'Sistemdeki'), h('dd', null, miktarYaz(s.sistem_miktari, s.birim)),
          h('dt', null, 'Sayılan'), h('dd', null, miktarYaz(s.sayilan_miktar, s.birim)),
          h('dt', null, 'Fark'), h('dd', null, `${fark > 0 ? '+' : fark < 0 ? '−' : ''}${sayiYaz(Math.abs(fark))} ${s.birim}`));
        if (s.durum === 'onaylandi') {
          return { baslik: `Sayım kayıtla uyumlu · Sayım No ${s.sayim_no}`, metin: 'Fark yok; sayım kendiliğinden kapandı.', ek: [tablo] };
        }
        return {
          baslik: `Sayım kaydedildi · Sayım No ${s.sayim_no}`,
          metin: `${s.raf} rafında fark var. Stok değişmedi.`,
          ek: [tablo, durumKutusu('bilgi', 'Depo sorumlusunun onayını bekliyor', 'Onaylanırsa sayım anındaki fark stoğa uygulanır; reddedilirse yeniden sayım istenir.')],
        };
      },
      yeniMetni: 'Yeni sayım',
      bitti: () => yonlendir(),
    });
  });

  depoSec.addEventListener('change', () => { depoId = depoSec.value; raflariYukle(); });
  for (const el of [rafSec, birimSec]) el.addEventListener('change', denetle);
  miktarGirdi.addEventListener('input', denetle);

  alan.append(h('div', { class: 'yigin-genis' },
    sayfaBasligi('Sayım', '#/'),
    h('p', { class: 'kucuk soluk' }, 'Rafta saydığınız miktarı girin. Sistemdeki miktar, sayımı etkilememesi için kayıttan sonra gösterilir.'),
    h('div', { class: 'yigin' },
      depoAlani,
      secici.kok,
      h('div', { class: 'alan' }, h('label', { for: 'raf' }, 'Raf'), rafSec, rafBilgi),
      h('div', { class: 'alan' }, h('label', { for: 'miktar' }, 'Sayılan miktar'), h('div', { class: 'miktar-satiri' }, miktarGirdi, birimSec), miktarHatasi, donusum)),
    h('div', { class: 'form-altligi' }, eksikler, kaydetDugme)));
  denetle();
  raflariYukle();
  await secici.baslat();
}
