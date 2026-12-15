// E-06 Gelen transferler (G-08, S-09): yetkili depolara yolda gelen mal hedef rafa
// teslim alınır. Transferi gönderen kişi teslim alamaz (İK-07); 24 saati geçen
// transfer vurgulanır (VS-07). Gönderdiği ve henüz teslim alınmamış transferleri
// de kullanıcı aynı ekranda izler.

import { vt, oku, yeniIslemKimligi } from '../vt.js';
import { durum, sorumluMu } from '../durum.js';
import { h, bosalt, simge, miktarYaz, gecenSureYaz, tarihSaatYaz, sayfaBasligi, bosDurum } from '../ui.js';
import { islemPenceresi } from '../onay.js';
import { yonlendir } from '../uygulama.js';

const GEC_SAAT = 24;

export default async function gelenEkrani(alan) {
  const benim = durum.kullanici.id;
  const depoIdleri = durum.depolar.map((d) => d.id);

  let gelenSorgu = vt.from('v_transfer').select('*').eq('durum', 'yolda').order('gonderim_zamani');
  if (!sorumluMu()) gelenSorgu = gelenSorgu.in('hedef_depo_id', depoIdleri);
  const [gelenler, gonderdiklerim] = await Promise.all([
    oku(gelenSorgu),
    oku(vt.from('v_transfer').select('*').eq('durum', 'yolda').eq('gonderen_id', benim).order('gonderim_zamani')),
  ]);
  const teslimAlinabilir = gelenler.filter((t) => t.gonderen_id !== benim);

  function transferKarti(t, teslimAlabilir) {
    const gec = Number(t.gecen_saat) >= GEC_SAAT;
    const govde = h('div', { class: 'yigin' });
    const kart = h('li', { class: 'kart', dataset: { transfer: t.transfer_no } },
      h('div', { class: 'satir-ayrik' },
        h('span', { class: 'kalin' }, `Transfer No ${t.transfer_no}`),
        h('span', { class: `rozet ${gec ? 'kritik' : 'yolda'}` }, `${gecenSureYaz(t.gecen_saat)} yolda`)),
      h('p', { class: 'kalin' }, `${t.urun_kod} · ${t.urun_ad}`),
      h('p', { class: 'sayi' }, `${miktarYaz(t.miktar, t.temel_birim)} · ${t.kaynak_depo_kod} / ${t.kaynak_raf_kod} → ${t.hedef_depo_kod}`),
      h('p', { class: 'kucuk soluk' }, `Gönderen: ${t.gonderen} · ${tarihSaatYaz(t.gonderim_zamani)}`),
      gec && h('p', { class: 'uyari-satiri' }, simge('uyari', 18), h('span', null, `${GEC_SAAT} saatten uzun süredir yolda. Gönderenle görüşün; mal bulunamıyorsa depo sorumlusu transferi iptal edebilir.`)),
      govde);
    if (!teslimAlabilir) {
      govde.append(h('p', { class: 'kucuk soluk satir' }, simge('bilgi', 18), 'Transferi gönderen kişi teslim alamaz; hedef depodaki başka bir kullanıcı teslim alacak.'));
      return kart;
    }
    const ac = h('button', { class: 'dugme tam', type: 'button', dataset: { teslim: t.transfer_no } }, simge('giris', 20), 'Teslim al');
    ac.addEventListener('click', () => teslimFormu(t, govde, ac));
    govde.append(ac);
    return kart;
  }

  async function teslimFormu(t, govde, dugme) {
    dugme.disabled = true;
    const raflar = await oku(vt.from('raf').select('id, kod').eq('depo_id', t.hedef_depo_id).eq('aktif', true).order('kod'));
    const stoklar = await oku(vt.from('v_stok').select('raf_id, miktar').eq('urun_id', t.urun_id).eq('depo_id', t.hedef_depo_id));
    const id = `hedef-raf-${t.transfer_no}`;
    const rafSec = h('select', { class: 'secim', id },
      h('option', { value: '' }, 'Hedef raf seçin'),
      raflar.map((r) => {
        const m = stoklar.find((s) => s.raf_id === r.id)?.miktar;
        // Raftaki miktar yalnız bu ürünün miktarıdır; rafta başka ürün olabilir
        return h('option', { value: r.id }, `${r.kod} · ${miktarYaz(m || 0, t.temel_birim)}`);
      }));
    const onayla = h('button', { class: 'dugme tam buyuk', type: 'button', disabled: true }, 'Teslim almayı onayla');
    rafSec.addEventListener('change', () => { onayla.disabled = !rafSec.value; });
    const islemKimligi = yeniIslemKimligi();
    onayla.addEventListener('click', () => {
      const raf = raflar.find((r) => r.id === rafSec.value);
      islemPenceresi({
        baslik: 'Transferi teslim al',
        ozet: [
          ['Transfer No', String(t.transfer_no)],
          ['Ürün', `${t.urun_kod} · ${t.urun_ad}`],
          ['Miktar', miktarYaz(t.miktar, t.temel_birim)],
          ['Nereden', `${t.kaynak_depo_kod} / ${t.kaynak_raf_kod} (gönderen: ${t.gonderen})`],
          ['Hedef raf', `${t.hedef_depo_kod} / ${raf.kod}`],
        ],
        rpc: 'transfer_teslim_al',
        parametreler: () => ({ p_islem_kimligi: islemKimligi, p_transfer_id: t.transfer_no, p_hedef_raf_id: raf.id }),
        basari: (s) => ({ baslik: `Teslim alındı · Hareket No ${s.hareket_no}`, metin: `${s.hedef_raf} rafında şimdi ${miktarYaz(s.raf_miktari, s.birim)} var. Transfer tamamlandı.` }),
        yeniMetni: 'Listeye dön',
        hataEki: (hata) => (hata.kod === 'S-09' ? [h('p', { class: 'kucuk soluk' }, 'Pencere kapanınca liste güncellenir; transferin son durumu orada görünür.')] : []),
      }).then((sonuc) => {
        // Başarıda da retta da liste yenilenir (transfer bu arada başkası tarafından alınmış olabilir);
        // "Düzelt" ile vazgeçilirse form olduğu gibi kalır
        if (sonuc) yonlendir();
      });
    });
    bosalt(govde).append(h('div', { class: 'alan' }, h('label', { for: id }, `${t.hedef_depo_kod} deposunda hangi rafa?`), rafSec), onayla,
      h('button', { class: 'dugme ikincil tam', type: 'button', onclick: () => { bosalt(govde).append(dugme); dugme.disabled = false; } }, 'Vazgeç'));
    rafSec.focus();
  }

  alan.append(h('div', { class: 'yigin-genis' },
    sayfaBasligi('Gelen transferler', '#/'),
    h('section', { class: 'yigin', 'aria-labelledby': 'teslim-bekleyen' },
      h('h2', { id: 'teslim-bekleyen' }, `Teslim alabileceğiniz (${teslimAlinabilir.length})`),
      teslimAlinabilir.length
        ? h('ul', { class: 'liste-kartlar' }, teslimAlinabilir.map((t) => transferKarti(t, true)))
        : bosDurum('transfer', 'Teslim bekleyen transfer yok.')),
    gonderdiklerim.length > 0 && h('section', { class: 'yigin', 'aria-labelledby': 'gonderdiklerim' },
      h('h2', { id: 'gonderdiklerim' }, `Gönderdiğim, teslim bekleyen (${gonderdiklerim.length})`),
      h('ul', { class: 'liste-kartlar' }, gonderdiklerim.map((t) => transferKarti(t, false))))));
}
