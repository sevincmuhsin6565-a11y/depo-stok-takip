// E-02 Ana ekran (G-02, G-10): depo seçimi, kritik stok uyarısı, gelen transferler, işlem seçimi.

import { vt, oku, say } from '../vt.js';
import { durum, sorumluMu, ilkAd, rolAdi } from '../durum.js';
import { h, simge, miktarYaz } from '../ui.js';
import { depoDegistir } from '../uygulama.js';

function depoSecici() {
  // Personelin tek deposu varsa seçici gösterilmez, depo adı yazılır (G-02)
  if (!sorumluMu() && durum.depolar.length <= 1) {
    const d = durum.depolar[0];
    return h('div', { class: 'depo-secimi' }, h('p', { class: 'cok-kucuk soluk' }, 'Depo'), h('p', { class: 'kalin' }, d ? `${d.kod} · ${d.ad}` : 'Tanımlı depo yok'));
  }
  const secim = h('select', { class: 'secim', id: 'depo-secimi', 'aria-label': 'Çalışılan depo' },
    sorumluMu() && h('option', { value: '' }, 'Tüm depolar'),
    durum.depolar.map((d) => h('option', { value: d.id, selected: d.id === durum.seciliDepoId }, `${d.kod} · ${d.ad}`)));
  if (!durum.seciliDepoId) secim.value = '';
  secim.addEventListener('change', () => depoDegistir(secim.value || null));
  return h('div', { class: 'depo-secimi' }, h('label', { class: 'cok-kucuk soluk', for: 'depo-secimi' }, 'Depo'), secim);
}

export default async function anaEkran(alan) {
  const depoId = durum.seciliDepoId;
  const benim = durum.kullanici.id;

  let kritikSorgu = vt.from('v_depo_stok').select('urun_id, urun_kod, urun_ad, temel_birim, depo_kod, toplam, esik').eq('kritik', true).order('urun_kod');
  if (depoId) kritikSorgu = kritikSorgu.eq('depo_id', depoId);

  // Gönderen kişi kendi transferini teslim alamaz (İK-07); sayıya yalnız teslim alabileceği transferler girer.
  // Seçili depodan bağımsız: kullanıcının yetkili olduğu tüm depolara gelenler sayılır (E-06 listesiyle aynı).
  let gelenSorgu = vt.from('v_transfer').select('transfer_no', { count: 'exact', head: true }).eq('durum', 'yolda').neq('gonderen_id', benim);
  if (!sorumluMu()) gelenSorgu = gelenSorgu.in('hedef_depo_id', durum.depolar.map((d) => d.id));

  const [kritikler, gelenSayisi] = await Promise.all([oku(kritikSorgu), say(gelenSorgu)]);

  const uyarilar = [];
  if (kritikler.length) {
    uyarilar.push(h('div', { class: 'durum uyari', role: 'status' }, simge('uyari'),
      h('div', { class: 'yigin' },
        h('p', { class: 'baslik' }, `Kritik seviyenin altında ${kritikler.length} ürün`),
        h('ul', { class: 'liste' }, kritikler.slice(0, 5).map((k) => h('li', null,
          h('a', { class: 'liste-baglanti', href: `#/urun/${encodeURIComponent(k.urun_kod)}` },
            h('div', { class: 'govde' },
              h('p', { class: 'ad' }, `${k.urun_kod} · ${k.urun_ad}`),
              h('p', { class: 'kucuk sayi' }, `${k.depo_kod}: ${miktarYaz(k.toplam, k.temel_birim)} / eşik ${miktarYaz(k.esik, k.temel_birim)}`)),
            h('span', { class: 'ok' }, simge('ileri', 20)))))),
        kritikler.length > 5 && h('p', { class: 'kucuk' }, `ve ${kritikler.length - 5} ürün daha`))));
  }
  if (gelenSayisi > 0) {
    uyarilar.push(h('a', { class: 'durum bilgi', href: '#/gelen' }, simge('transfer'),
      h('div', { class: 'govde' }, h('p', { class: 'baslik' }, `Teslim bekleyen ${gelenSayisi} transfer`), h('p', { class: 'kucuk' }, 'Teslim almak için dokunun'))));
  }

  const islem = (adres, simgeAdi, baslik, alt) => h('a', { class: 'islem-dugmesi', href: adres }, simge(simgeAdi, 28), h('span', null, h('span', { class: 'ust' }, baslik), h('span', { class: 'alt' }, alt)));

  alan.append(h('div', { class: 'yigin-genis' },
    h('section', { class: 'karsilama' },
      h('div', null, h('h1', null, `Merhaba, ${ilkAd()}`), h('p', { class: 'rol' }, h('span', { class: 'rozet' }, rolAdi()))),
      depoSecici()),
    !sorumluMu() && durum.depolar.length === 0 && h('div', { class: 'durum bilgi' }, simge('bilgi'), h('p', null, 'Size tanımlı bir depo yok. Depo sorumlusuyla görüşün.')),
    ...uyarilar,
    h('a', { class: 'arama-kutusu', href: '#/ara' }, simge('ara'), h('span', { class: 'sahte' }, 'Ürün kodu veya adıyla ara')),
    h('section', { 'aria-label': 'İşlemler' },
      h('div', { class: 'islem-izgarasi' },
        islem('#/islem/giris', 'giris', 'Giriş', 'Depoya mal al'),
        islem('#/islem/cikis', 'cikis', 'Çıkış', 'Üretime, sevkiyata'),
        islem('#/transfer', 'transfer', 'Transfer', 'Raf veya depo'),
        islem('#/sayim', 'sayim', 'Sayım', 'Raftaki miktarı say'))),
    !kritikler.length && !gelenSayisi && h('p', { class: 'kucuk soluk satir orta' }, simge('basari', 18), 'Kritik stok uyarısı ve bekleyen transfer yok.')));
}
