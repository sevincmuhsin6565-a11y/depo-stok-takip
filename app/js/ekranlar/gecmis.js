// E-08 Hareket geçmişi (G-09): ürün, depo, işlem türü, kullanıcı ve tarihe göre
// filtrelenir. Hareketler silinmez; düzeltilen hareket "Düzeltildi" etiketi taşır (İK-11).
// Ters kayıt düğmesi yalnız depo sorumlusunda görünür (G-14, S-11).

import { vt, oku } from '../vt.js';
import { durum, sorumluMu } from '../durum.js';
import { h, bosalt, yukleniyor, bosDurum, tarihSaatYaz, durumKutusu } from '../ui.js';
import { TUR_ADI, NEDEN_ADI, hareketYonu, hareketMiktari } from '../etiketler.js';
import { hataBilgisi } from '../mesajlar.js';

const SINIR = 100;
const ARALIKLAR = [['1', 'Bugün'], ['7', 'Son 7 gün'], ['30', 'Son 30 gün'], ['', 'Tümü']];
const DUZELTILEBILIR = new Set(['giris', 'cikis', 'raf_transfer', 'transfer_teslim']);

// Ters kayıt ekranı adım 5'te eklenir; o zamana kadar düğme gösterilmez
let tersKayitAc = null;
export function tersKayitBagla(fonksiyon) { tersKayitAc = fonksiyon; }

function secim(id, etiket, secenekler, deger) {
  const s = h('select', { class: 'secim', id },
    secenekler.map(([v, ad]) => h('option', { value: v, selected: v === deger }, ad)));
  return [s, h('div', { class: 'alan' }, h('label', { for: id }, etiket), s)];
}

export default async function gecmisEkrani(alan, { sorgu }) {
  const [urunler, depolar, kisiler] = await Promise.all([
    oku(vt.from('urun').select('id, kod, ad').order('kod')),
    oku(vt.from('v_depolarim').select('id, kod, ad').order('kod')),
    oku(vt.from('kullanici').select('id, ad_soyad').order('ad_soyad')),
  ]);

  const baslangicUrun = urunler.find((u) => u.kod === (sorgu.get('urun') || '').toUpperCase())?.id || '';
  const [urunSec, urunAlani] = secim('f-urun', 'Ürün', [['', 'Tüm ürünler'], ...urunler.map((u) => [u.id, `${u.kod} · ${u.ad}`])], baslangicUrun);
  const [depoSec, depoAlani] = secim('f-depo', 'Depo', [['', 'Tüm depolarım'], ...depolar.map((d) => [d.id, `${d.kod} · ${d.ad}`])], baslangicUrun ? '' : (durum.seciliDepoId || ''));
  const [turSec, turAlani] = secim('f-tur', 'İşlem türü', [['', 'Tüm işlemler'], ...Object.entries(TUR_ADI)], '');
  const [kisiSec, kisiAlani] = secim('f-kisi', 'Kullanıcı', [['', 'Herkes'], ...kisiler.map((k) => [k.id, k.ad_soyad])], '');
  const [aralikSec, aralikAlani] = secim('f-aralik', 'Tarih', ARALIKLAR, baslangicUrun ? '' : '7');

  const liste = h('div', { 'aria-live': 'polite' });
  const filtreSayisi = h('span', { class: 'rozet' });

  async function yukle() {
    bosalt(liste).append(yukleniyor());
    let q = vt.from('v_hareket').select('*').order('zaman', { ascending: false }).order('hareket_no', { ascending: false }).limit(SINIR);
    if (urunSec.value) q = q.eq('urun_id', urunSec.value);
    if (depoSec.value) q = q.or(`kaynak_depo_id.eq.${depoSec.value},hedef_depo_id.eq.${depoSec.value},transfer_hedef_depo_id.eq.${depoSec.value}`);
    if (turSec.value) q = q.eq('tur', turSec.value);
    if (kisiSec.value) q = q.eq('kullanici_id', kisiSec.value);
    if (aralikSec.value) {
      const bas = new Date();
      bas.setHours(0, 0, 0, 0);
      bas.setDate(bas.getDate() - (Number(aralikSec.value) - 1));
      q = q.gte('zaman', bas.toISOString());
    }
    const etkin = [urunSec, depoSec, turSec, kisiSec].filter((s) => s.value).length + (aralikSec.value ? 1 : 0);
    filtreSayisi.textContent = etkin ? `${etkin} filtre` : 'Filtre yok';
    try {
      const satirlar = await oku(q);
      bosalt(liste);
      if (!satirlar.length) { liste.append(bosDurum('gecmis', 'Bu filtrelere uyan hareket yok.')); return; }
      liste.append(
        h('p', { class: 'kucuk soluk' }, satirlar.length === SINIR ? `Son ${SINIR} hareket gösteriliyor; daraltmak için filtre kullanın.` : `${satirlar.length} hareket`),
        h('ul', { class: 'liste kart' }, satirlar.map(satirCiz)));
    } catch (e) {
      const bilgi = hataBilgisi(e);
      bosalt(liste).append(durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin));
    }
  }

  function satirCiz(x) {
    const duzeltilebilir = sorumluMu() && tersKayitAc && DUZELTILEBILIR.has(x.tur) && !x.ters_kaydi_var && x.neden !== 'acilis';
    const ek = [NEDEN_ADI[x.neden], x.belge_no && `Belge ${x.belge_no}`, x.aciklama].filter(Boolean).join(' · ');
    return h('li', { dataset: { hareket: x.hareket_no } },
      h('div', { class: 'satir-ayrik' },
        h('span', { class: 'kalin' }, `${TUR_ADI[x.tur]} · #${x.hareket_no}`),
        h('span', { class: 'kucuk soluk' }, tarihSaatYaz(x.zaman))),
      h('p', null, `${x.urun_kod} · ${x.urun_ad}`),
      h('p', { class: 'kucuk sayi' }, `${hareketMiktari(x)} · ${hareketYonu(x)}`),
      ek && h('p', { class: 'kucuk soluk' }, ek),
      h('div', { class: 'satir-ayrik' },
        h('p', { class: 'cok-kucuk soluk' }, x.kullanici,
          x.ters_kaydi_var && ' · ', x.ters_kaydi_var && h('span', { class: 'rozet hata' }, 'Düzeltildi'),
          x.ters_kayit_hareket_id && ' · ', x.ters_kayit_hareket_id && h('span', { class: 'rozet' }, `#${x.ters_kayit_hareket_id} için`)),
        duzeltilebilir && h('button', { class: 'dugme metin', type: 'button', onclick: () => tersKayitAc(x, yukle) }, 'Ters kayıt')));
  }

  for (const s of [urunSec, depoSec, turSec, kisiSec, aralikSec]) s.addEventListener('change', yukle);

  alan.append(h('div', { class: 'yigin' },
    h('h1', null, 'Hareket geçmişi'),
    h('details', { class: 'kart filtreler', open: !!baslangicUrun },
      h('summary', { class: 'satir-ayrik' }, h('span', { class: 'kalin' }, 'Filtreler'), filtreSayisi),
      h('div', { class: 'yigin' }, urunAlani, depoAlani, turAlani, kisiAlani, aralikAlani)),
    liste));
  await yukle();
}
