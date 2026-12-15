// E-09 Sorumlu paneli (G-10, G-12, G-13, G-16): kritik stoklar, onay bekleyen
// sayımlar, yoldaki transferler ve son hareketler tek ekranda. Sayım farkı burada
// onaylanır veya gerekçeyle reddedilir (İK-10); yoldaki transfer gerekçeyle iptal
// edilir, mal kaynak rafa döner (İK-08, İK-09). Ekrana yalnız sorumlu girer (S-11).

import { vt, oku, say, yeniIslemKimligi } from '../vt.js';
import { durum } from '../durum.js';
import { h, simge, miktarYaz, sayiYaz, tarihSaatYaz, gecenSureYaz, bosDurum, durumKutusu } from '../ui.js';
import { TUR_ADI, hareketYonu, hareketMiktari } from '../etiketler.js';
import { islemPenceresi, gerekceAlani } from '../onay.js';
import { yonlendir } from '../uygulama.js';

const GEC_SAAT = 24;
const SON_HAREKET = 8;

const farkYaz = (fark, birim) => `${fark > 0 ? '+' : fark < 0 ? '−' : ''}${sayiYaz(Math.abs(fark))} ${birim}`;

export default async function panelEkrani(alan) {
  const bugun = new Date();
  bugun.setHours(0, 0, 0, 0);
  const [kritikler, sayimlar, transferler, hareketler, bugunku] = await Promise.all([
    oku(vt.from('v_depo_stok').select('urun_kod, urun_ad, temel_birim, depo_kod, toplam, yolda_gelen, esik').eq('kritik', true).order('depo_kod').order('urun_kod')),
    oku(vt.from('v_sayim').select('*').eq('durum', 'bekliyor').order('sayim_zamani')),
    oku(vt.from('v_transfer').select('*').eq('durum', 'yolda').order('gonderim_zamani')),
    oku(vt.from('v_hareket').select('*').order('zaman', { ascending: false }).order('hareket_no', { ascending: false }).limit(SON_HAREKET)),
    say(vt.from('v_hareket').select('hareket_no', { count: 'exact', head: true }).gte('zaman', bugun.toISOString())),
  ]);
  const gecikenler = transferler.filter((t) => Number(t.gecen_saat) >= GEC_SAAT).length;

  // Pencere bir sonuçla kapanınca (başarı ya da ret) panel güncel verilerle yeniden çizilir
  const sonra = (sonuc) => { if (sonuc) yonlendir(); };

  // ---------- 1. Kritik stoklar ----------
  const kritikBolumu = bolum('kritik', 'Kritik stoklar', kritikler.length,
    kritikler.length
      ? h('ul', { class: 'liste kart' }, kritikler.map((k) => h('li', null,
        h('a', { class: 'liste-baglanti', href: `#/urun/${encodeURIComponent(k.urun_kod)}` },
          h('div', { class: 'govde' },
            h('p', { class: 'ad' }, `${k.urun_kod} · ${k.urun_ad}`),
            h('p', { class: 'kucuk sayi' }, `${k.depo_kod}: ${miktarYaz(k.toplam, k.temel_birim)} / eşik ${miktarYaz(k.esik, k.temel_birim)}`),
            Number(k.yolda_gelen) > 0 && h('p', { class: 'kucuk soluk' }, `Yolda gelen ${miktarYaz(k.yolda_gelen, k.temel_birim)}`)),
          h('span', { class: 'ok' }, simge('ileri', 20))))))
      : bosDurum('basari', 'Kritik seviyenin altında ürün yok.'));

  // ---------- 2. Bekleyen sayımlar ----------
  async function sayimOnayla(s) {
    const anlik = await oku(vt.from('v_stok').select('miktar').eq('urun_id', s.urun_id).eq('raf_id', s.raf_id).maybeSingle());
    const simdi = Number(anlik?.miktar ?? 0);
    const sonraki = simdi + Number(s.fark);
    const aciklama = gerekceAlani({ id: 'onay-aciklama', etiket: 'Açıklama', zorunlu: false });
    const kimlik = yeniIslemKimligi();
    const sonuc = await islemPenceresi({
      baslik: 'Sayım farkını onayla',
      ozet: [
        ['Sayım No', String(s.sayim_no)],
        ['Ürün', `${s.urun_kod} · ${s.urun_ad}`],
        ['Raf', `${s.depo_kod} / ${s.raf_kod}`],
        ['Uygulanacak fark', farkYaz(Number(s.fark), s.temel_birim)],
        ['Raftaki miktar', `${miktarYaz(simdi, s.temel_birim)} → ${miktarYaz(sonraki, s.temel_birim)}`],
      ],
      uyarilar: [
        h('p', { class: 'kucuk soluk' }, 'Stok sayılan miktara eşitlenmez; sayım anındaki fark uygulanır. Böylece sayımdan sonra yapılan hareketler ikinci kez etkilenmez.'),
        sonraki < 0 && durumKutusu('uyari', 'Fark uygulanamayabilir', 'Sayımdan sonra raftan çıkış yapılmış; fark uygulanırsa stok eksiye düşer. Reddedip rafı yeniden saydırın.'),
      ].filter(Boolean),
      ekAlanlar: [aciklama.alan],
      onayMetni: 'Onayla ve stoğa uygula',
      rpc: 'sayim_karar',
      parametreler: () => ({ p_islem_kimligi: kimlik, p_sayim_id: s.sayim_no, p_onay: true, p_gerekce: aciklama.deger() || null }),
      basari: (r) => ({
        baslik: r.hareket_no ? `Onaylandı · Hareket No ${r.hareket_no}` : `Onaylandı · Sayım No ${r.sayim_no}`,
        metin: r.raf_miktari != null ? `${r.raf} rafında şimdi ${miktarYaz(r.raf_miktari, r.birim)} var. Fark (${farkYaz(Number(r.fark), r.birim)}) stoğa uygulandı.` : 'Fark yoktu; stok değişmedi.',
      }),
      yeniMetni: 'Panele dön',
    });
    sonra(sonuc);
  }

  async function sayimReddet(s) {
    const gerekce = gerekceAlani({ id: 'ret-gerekce', etiket: 'Ret gerekçesi', ipucu: 'Ör. raf karışık, yeniden sayılsın' });
    const kimlik = yeniIslemKimligi();
    const sonuc = await islemPenceresi({
      baslik: 'Sayımı reddet',
      ozet: [
        ['Sayım No', String(s.sayim_no)],
        ['Ürün', `${s.urun_kod} · ${s.urun_ad}`],
        ['Raf', `${s.depo_kod} / ${s.raf_kod}`],
        ['Fark', farkYaz(Number(s.fark), s.temel_birim)],
      ],
      uyarilar: [h('p', { class: 'kucuk soluk' }, 'Stok değişmez. Rafın yeniden sayılması gerekir.')],
      ekAlanlar: [gerekce.alan],
      hazirMi: gerekce.dolu,
      onayMetni: 'Reddet',
      tehlikeli: true,
      rpc: 'sayim_karar',
      parametreler: () => ({ p_islem_kimligi: kimlik, p_sayim_id: s.sayim_no, p_onay: false, p_gerekce: gerekce.deger() }),
      basari: (r) => ({ baslik: `Reddedildi · Sayım No ${r.sayim_no}`, metin: `${r.raf} rafında stok değişmedi. Rafın yeniden sayılması gerekir.` }),
      yeniMetni: 'Panele dön',
    });
    sonra(sonuc);
  }

  const sayimBolumu = bolum('sayimlar', 'Onay bekleyen sayımlar', sayimlar.length,
    sayimlar.length
      ? h('ul', { class: 'liste-kartlar' }, sayimlar.map((s) => h('li', { class: 'kart', dataset: { sayim: s.sayim_no } },
        h('div', { class: 'satir-ayrik' }, h('span', { class: 'kalin' }, `Sayım No ${s.sayim_no}`), h('span', { class: 'kucuk soluk' }, tarihSaatYaz(s.sayim_zamani))),
        h('p', { class: 'kalin' }, `${s.urun_kod} · ${s.urun_ad}`),
        h('p', { class: 'kucuk' }, `${s.depo_kod} / ${s.raf_kod} · sayan: ${s.sayan}`),
        h('dl', { class: 'anahtar-deger sayi' },
          h('dt', null, 'Sistemdeki'), h('dd', null, miktarYaz(s.sistem_miktari, s.temel_birim)),
          h('dt', null, 'Sayılan'), h('dd', null, miktarYaz(s.sayilan_miktar, s.temel_birim)),
          h('dt', null, 'Fark'), h('dd', null, farkYaz(Number(s.fark), s.temel_birim))),
        h('div', { class: 'dugme-grubu' },
          h('button', { class: 'dugme', type: 'button', dataset: { sayimOnay: s.sayim_no }, onclick: () => sayimOnayla(s) }, 'Onayla'),
          h('button', { class: 'dugme ikincil', type: 'button', dataset: { sayimRet: s.sayim_no }, onclick: () => sayimReddet(s) }, 'Reddet')))))
      : bosDurum('sayim', 'Onay bekleyen sayım yok.'));

  // ---------- 3. Yoldaki transferler ----------
  async function transferIptal(t) {
    const gerekce = gerekceAlani({ id: 'iptal-gerekce', etiket: 'İptal gerekçesi', ipucu: 'Ör. yanlış depoya gönderildi' });
    const kimlik = yeniIslemKimligi();
    const sonuc = await islemPenceresi({
      baslik: 'Transferi iptal et',
      ozet: [
        ['Transfer No', String(t.transfer_no)],
        ['Ürün', `${t.urun_kod} · ${t.urun_ad}`],
        ['Miktar', miktarYaz(t.miktar, t.temel_birim)],
        ['Yol', `${t.kaynak_depo_kod} / ${t.kaynak_raf_kod} → ${t.hedef_depo_kod}`],
        ['Gönderen', `${t.gonderen} · ${gecenSureYaz(t.gecen_saat)} önce`],
      ],
      uyarilar: [h('p', { class: 'kucuk soluk' }, `Mal kaynak rafa (${t.kaynak_depo_kod} / ${t.kaynak_raf_kod}) geri döner; toplam stok değişmez.`)],
      ekAlanlar: [gerekce.alan],
      hazirMi: gerekce.dolu,
      onayMetni: 'Transferi iptal et',
      tehlikeli: true,
      rpc: 'transfer_iptal',
      parametreler: () => ({ p_islem_kimligi: kimlik, p_transfer_id: t.transfer_no, p_gerekce: gerekce.deger() }),
      basari: (r) => ({ baslik: `İptal edildi · Transfer No ${r.transfer_no}`, metin: `${miktarYaz(r.miktar, r.birim)} ${r.kaynak_raf} rafına geri döndü; rafta şimdi ${miktarYaz(r.raf_miktari, r.birim)} var.` }),
      yeniMetni: 'Panele dön',
    });
    sonra(sonuc);
  }

  const transferBolumu = bolum('transferler', 'Yoldaki transferler', transferler.length,
    transferler.length
      ? h('ul', { class: 'liste-kartlar' }, transferler.map((t) => {
        const gec = Number(t.gecen_saat) >= GEC_SAAT;
        return h('li', { class: 'kart', dataset: { transfer: t.transfer_no } },
          h('div', { class: 'satir-ayrik' },
            h('span', { class: 'kalin' }, `Transfer No ${t.transfer_no}`),
            h('span', { class: `rozet ${gec ? 'kritik' : 'yolda'}` }, `${gecenSureYaz(t.gecen_saat)} yolda`)),
          h('p', { class: 'kalin' }, `${t.urun_kod} · ${t.urun_ad}`),
          h('p', { class: 'sayi' }, `${miktarYaz(t.miktar, t.temel_birim)} · ${t.kaynak_depo_kod} / ${t.kaynak_raf_kod} → ${t.hedef_depo_kod}`),
          h('p', { class: 'kucuk soluk' }, `Gönderen: ${t.gonderen} · ${tarihSaatYaz(t.gonderim_zamani)}`),
          gec && h('p', { class: 'uyari-satiri' }, simge('uyari', 18), h('span', null, `${GEC_SAAT} saatten uzun süredir teslim alınmadı.`)),
          h('div', { class: 'dugme-grubu' },
            t.gonderen_id !== durum.kullanici.id && h('a', { class: 'dugme ikincil', href: '#/gelen' }, 'Teslim al'),
            h('button', { class: 'dugme ikincil tehlike-metin', type: 'button', dataset: { iptal: t.transfer_no }, onclick: () => transferIptal(t) }, 'İptal et')));
      }))
      : bosDurum('transfer', 'Yolda transfer yok.'));

  // ---------- 4. Son hareketler ----------
  const hareketBolumu = bolum('hareketler', 'Son hareketler', null,
    hareketler.length
      ? h('ul', { class: 'liste kart' }, hareketler.map((x) => h('li', { dataset: { hareket: x.hareket_no } },
        h('div', { class: 'satir-ayrik' }, h('span', { class: 'kalin' }, `${TUR_ADI[x.tur]} · #${x.hareket_no}`), h('span', { class: 'kucuk soluk' }, tarihSaatYaz(x.zaman))),
        h('p', { class: 'kucuk' }, `${x.urun_kod} · ${hareketMiktari(x)}`),
        h('p', { class: 'kucuk soluk' }, `${hareketYonu(x)} · ${x.kullanici}`))))
      : bosDurum('gecmis', 'Henüz hareket yok.'),
    h('a', { class: 'dugme ikincil tam', href: '#/gecmis' }, simge('gecmis', 20), 'Tüm hareket geçmişi'));

  // ---------- Üstteki özet ----------
  const ozet = (sayi, etiket, hedef, dikkat, alt) => h('button', {
    class: `ozet-kutusu${dikkat ? ' dikkat' : ''}`, type: 'button', 'aria-label': `${etiket}: ${sayi}`,
    onclick: () => hedef.scrollIntoView({ behavior: 'smooth', block: 'start' }),
  }, h('span', { class: 'buyuk-sayi' }, sayiYaz(sayi)), h('span', { class: 'kucuk' }, etiket), alt && h('span', { class: 'cok-kucuk' }, alt));

  alan.append(h('div', { class: 'yigin-genis' },
    h('div', { class: 'satir-ayrik' },
      h('h1', null, 'Sorumlu paneli'),
      h('a', { class: 'dugme ikincil', href: '#/yonetim' }, simge('yonetim', 20), 'Yönetim')),
    h('div', { class: 'panel-ozet' },
      ozet(kritikler.length, 'Kritik stok', kritikBolumu, kritikler.length > 0),
      ozet(sayimlar.length, 'Bekleyen sayım', sayimBolumu, sayimlar.length > 0),
      ozet(transferler.length, 'Yoldaki transfer', transferBolumu, gecikenler > 0, gecikenler ? `${gecikenler} tanesi 24 saati geçti` : null),
      ozet(bugunku, 'Bugünkü hareket', hareketBolumu, false)),
    kritikBolumu, sayimBolumu, transferBolumu, hareketBolumu));
}

function bolum(id, baslik, sayi, ...icerik) {
  return h('section', { class: 'yigin panel-bolumu', id: `bolum-${id}`, 'aria-labelledby': `baslik-${id}` },
    h('h2', { id: `baslik-${id}` }, sayi == null ? baslik : `${baslik} (${sayi})`),
    ...icerik);
}
