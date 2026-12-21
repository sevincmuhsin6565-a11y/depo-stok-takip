// E-10 Yönetim (G-15, G-17, G-18): ürün kartları, raf durumu, kritik seviyeler,
// kullanıcı yetkileri ve demo verisi. Yalnız depo sorumlusu girer (S-11).
// Ekran hatalı girişi baştan engeller; aynı kurallar veritabanında da vardır
// (urun_kaydet, urun_durum_degistir, raf_durum_degistir, kritik_seviye_ayarla,
// kullanici_guncelle, demo_verisi_yukle).

import { vt, oku } from '../vt.js';
import { durum } from '../durum.js';
import { h, bosalt, cocukEkle, simge, miktarYaz, sayiYaz, yukleniyor, bosDurum, durumKutusu, sayfaBasligi } from '../ui.js';
import { islemPenceresi } from '../onay.js';
import { hataBilgisi } from '../mesajlar.js';
import { oturumuKapat } from '../uygulama.js';

const KOD_BICIMI = /^[A-Z]{2}-\d{3}$/;
const ROL_ADI = { sorumlu: 'Depo sorumlusu', personel: 'Depo personeli' };
const buyukHarf = (s) => s.trim().toLocaleUpperCase('tr').replace(/İ/g, 'I');
const sayiOku = (s) => {
  const t = String(s).trim().replace(',', '.');
  return t === '' || !/^\d+(\.\d+)?$/.test(t) ? null : Number(t);
};
const birimMetni = (u) => `Temel birim: ${u.temel_birim}${u.paket_birimi ? ` · 1 ${u.paket_birimi} = ${sayiYaz(u.paket_carpani)} ${u.temel_birim}` : ''}`;
const basarili = (sonuc) => sonuc && !sonuc.reddedildi;

export default async function yonetimEkrani(alan) {
  const depolar = await oku(vt.from('depo').select('id, kod, ad').order('kod'));
  const bolumler = [
    ['urunler', 'Ürünler', 'Ekle, düzenle, pasife al', urunlerBolumu],
    ['raflar', 'Raflar', 'Boş rafı kullanım dışı bırak', raflarBolumu],
    ['kritik', 'Kritik seviyeler', 'Ürün ve depo için uyarı eşiği', kritikBolumu],
    ['kullanicilar', 'Kullanıcılar', 'Rol, hesap durumu, depo yetkileri', kullanicilarBolumu],
    ['demo', 'Demo verisi', 'Açılış stoğuna dön', demoBolumu],
  ];

  alan.append(h('div', { class: 'yigin' },
    sayfaBasligi('Yönetim', '#/panel'),
    ...bolumler.map(([id, baslik, alt, ciz]) => {
      const govde = h('div', { class: 'yigin bolum-govdesi' });
      const baglam = { depolar, yenile: () => yukleVeCiz(govde, ciz, baglam) };
      const kutu = h('details', { class: 'kart yonetim-bolumu', id: `yonetim-${id}` },
        h('summary', null, h('span', null, h('span', { class: 'kalin' }, baslik), h('span', { class: 'kucuk soluk ayri-satir' }, alt))),
        govde);
      kutu.addEventListener('toggle', () => { if (kutu.open && !govde.childElementCount) baglam.yenile(); });
      return kutu;
    })));
}

async function yukleVeCiz(govde, ciz, baglam) {
  bosalt(govde).append(yukleniyor());
  try {
    await ciz(govde, baglam);
  } catch (e) {
    const bilgi = hataBilgisi(e);
    if (bilgi.kod === 'OTURUM') return oturumuKapat('Oturumunuz sona erdi. Lütfen yeniden giriş yapın.');
    if (bilgi.kod === 'S-14') return oturumuKapat('Hesabınız devre dışı. Depo sorumlusuyla görüşün.');
    bosalt(govde).append(durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin),
      h('button', { class: 'dugme ikincil tam', type: 'button', onclick: baglam.yenile }, simge('yenile', 20), 'Tekrar dene'));
  }
}

// ---------------------------------------------------------------------
// Ürünler (G-15; İK-05, İK-12; S-13)
// ---------------------------------------------------------------------
async function urunlerBolumu(govde, { yenile }) {
  const [urunler, stoklar, yoldakiler] = await Promise.all([
    oku(vt.from('urun').select('id, kod, ad, temel_birim, paket_birimi, paket_carpani, aktif').order('kod')),
    oku(vt.from('v_stok').select('urun_id, miktar').gt('miktar', 0)),
    oku(vt.from('v_transfer').select('urun_id').eq('durum', 'yolda')),
  ]);
  const toplam = (id) => stoklar.filter((s) => s.urun_id === id).reduce((a, s) => a + Number(s.miktar), 0);
  const formYeri = h('div');

  function formAc(u) {
    bosalt(formYeri).append(urunFormu(u, () => bosalt(formYeri), yenile));
    formYeri.querySelector('input:not([disabled])')?.focus();
  }

  bosalt(govde).append(
    h('button', { class: 'dugme tam', type: 'button', id: 'yeni-urun', onclick: () => formAc(null) }, simge('arti', 20), 'Yeni ürün'),
    formYeri,
    h('ul', { class: 'liste' }, urunler.map((u) => {
      const stok = toplam(u.id);
      const yolda = yoldakiler.some((t) => t.urun_id === u.id);
      const engel = u.aktif && (stok > 0 || yolda) ? (stok > 0 ? 'Stoğu var; pasife almak için önce stok sıfırlanmalı.' : 'Yolda transferi var.') : null;
      return h('li', { dataset: { urun: u.kod } },
        h('div', { class: 'satir-ayrik' }, h('span', { class: 'kalin' }, `${u.kod} · ${u.ad}`), !u.aktif && h('span', { class: 'rozet pasif' }, 'Pasif')),
        h('p', { class: 'kucuk soluk' }, birimMetni(u)),
        h('p', { class: 'kucuk soluk sayi' }, `Toplam stok: ${miktarYaz(stok, u.temel_birim)}`),
        engel && h('p', { class: 'cok-kucuk soluk' }, engel),
        h('div', { class: 'dugme-grubu' },
          h('button', { class: 'dugme ikincil kucuk', type: 'button', dataset: { duzenle: u.kod }, onclick: () => formAc(u) }, 'Düzenle'),
          h('button', {
            class: `dugme ikincil kucuk${u.aktif ? ' tehlike-metin' : ''}`, type: 'button', dataset: { urunDurum: u.kod }, disabled: !!engel,
            onclick: () => urunDurumu(u, yenile),
          }, u.aktif ? 'Pasife al' : 'Etkinleştir')));
    })));
}

function urunFormu(u, kapat, yenile) {
  const yeni = !u;
  const kod = h('input', { class: 'girdi', id: 'u-kod', value: u?.kod || '', disabled: !yeni, autocomplete: 'off', placeholder: 'Ör. HV-003', maxlength: '6', autocapitalize: 'characters', spellcheck: 'false' });
  const ad = h('input', { class: 'girdi', id: 'u-ad', value: u?.ad || '', maxlength: '120', autocomplete: 'off', placeholder: 'Ör. Havlu 30×50, gri' });
  const temel = h('select', { class: 'secim', id: 'u-temel' }, ['adet', 'kg'].map((b) => h('option', { value: b, selected: (u?.temel_birim || 'adet') === b }, b)));
  const paket = h('input', { class: 'girdi', id: 'u-paket', value: u?.paket_birimi || '', maxlength: '20', autocomplete: 'off', placeholder: 'Ör. koli' });
  const carpan = h('input', { class: 'girdi sayi', id: 'u-carpan', value: u?.paket_carpani != null ? sayiYaz(u.paket_carpani) : '', inputmode: 'decimal', autocomplete: 'off', placeholder: 'Ör. 12' });
  const eksikler = h('p', { class: 'kucuk soluk', 'aria-live': 'polite' });
  const kaydet = h('button', { class: 'dugme', type: 'button', id: 'urun-kaydet' }, 'Kaydet');

  function denetle() {
    const hatalar = [];
    const k = buyukHarf(kod.value);
    if (!KOD_BICIMI.test(k)) hatalar.push('kodu AA-000 biçiminde yazın (ör. HV-003)');
    if (!ad.value.trim()) hatalar.push('ürün adını yazın');
    const p = paket.value.trim();
    const c = carpan.value.trim();
    const cSayi = sayiOku(c);
    if (!!p !== !!c) hatalar.push('paket birimini ve çarpanını birlikte yazın (ya da ikisini de boş bırakın)');
    else if (c && !(cSayi > 0)) hatalar.push("çarpanı 0'dan büyük bir sayı olarak yazın");
    kaydet.disabled = hatalar.length > 0;
    eksikler.textContent = hatalar.length ? `Kaydetmek için: ${hatalar.join('; ')}.` : '';
    return { k, p, cSayi };
  }
  for (const el of [kod, ad, paket, carpan]) el.addEventListener('input', denetle);
  kod.addEventListener('change', () => { kod.value = buyukHarf(kod.value); denetle(); });
  temel.addEventListener('change', denetle);

  kaydet.addEventListener('click', async () => {
    const { k, p, cSayi } = denetle();
    if (kaydet.disabled) return;
    const sonuc = await islemPenceresi({
      baslik: yeni ? 'Yeni ürün' : 'Ürünü güncelle',
      ozet: [
        ['Kod', k],
        ['Ad', ad.value.trim()],
        ['Temel birim', temel.value],
        ['Paket', p ? `1 ${p} = ${sayiYaz(cSayi)} ${temel.value}` : 'Yok'],
      ],
      uyarilar: !yeni && temel.value !== u.temel_birim ? [durumKutusu('uyari', 'Temel birim değişiyor', 'Hareketi olan ürünün temel birimi değiştirilemez; veritabanı bu durumda kaydı reddeder.')] : [],
      rpc: 'urun_kaydet',
      parametreler: () => ({ p_kod: k, p_ad: ad.value.trim(), p_temel_birim: temel.value, p_paket_birimi: p || null, p_paket_carpani: p ? cSayi : null }),
      basari: (s) => ({
        baslik: s.yeni ? `Ürün eklendi · ${s.kod}` : `Ürün güncellendi · ${s.kod}`,
        metin: s.yeni ? 'Ürün aramada ve işlem formlarında görünür. Kritik seviyesini "Kritik seviyeler" bölümünden belirleyebilirsiniz.' : 'Değişiklik kaydedildi.',
      }),
      yeniMetni: 'Tamam',
    });
    if (basarili(sonuc)) { kapat(); yenile(); }
  });

  const form = h('div', { class: 'kart ic-form yigin', id: 'urun-formu' },
    h('p', { class: 'kalin' }, yeni ? 'Yeni ürün' : `${u.kod} düzenleniyor`),
    h('div', { class: 'alan' }, h('label', { for: 'u-kod' }, 'Ürün kodu'), kod, !yeni && h('p', { class: 'yardim' }, 'Kod değiştirilemez.')),
    h('div', { class: 'alan' }, h('label', { for: 'u-ad' }, 'Ürün adı'), ad),
    h('div', { class: 'alan' }, h('label', { for: 'u-temel' }, 'Temel birim'), temel, h('p', { class: 'yardim' }, 'Stok her zaman temel birimle tutulur.')),
    h('div', { class: 'iki-sutun' },
      h('div', { class: 'alan' }, h('label', { for: 'u-paket' }, 'Paket birimi'), paket),
      h('div', { class: 'alan' }, h('label', { for: 'u-carpan' }, 'Paketteki miktar'), carpan)),
    h('p', { class: 'yardim' }, 'Paket isteğe bağlıdır. Ör. koli ve 12: 1 koli = 12 adet.'),
    eksikler,
    h('div', { class: 'dugme-grubu' }, kaydet, h('button', { class: 'dugme ikincil', type: 'button', onclick: kapat }, 'Vazgeç')));
  denetle();
  return form;
}

async function urunDurumu(u, yenile) {
  const pasifeAl = u.aktif;
  const sonuc = await islemPenceresi({
    baslik: pasifeAl ? 'Ürünü pasife al' : 'Ürünü etkinleştir',
    ozet: [
      ['Ürün', `${u.kod} · ${u.ad}`],
      ['Sonuç', pasifeAl ? 'Yeni giriş, çıkış, transfer ve sayım yapılamaz; geçmiş hareketleri görünür kalır.' : 'Ürünle yeniden işlem yapılabilir.'],
    ],
    onayMetni: pasifeAl ? 'Pasife al' : 'Etkinleştir',
    tehlikeli: pasifeAl,
    rpc: 'urun_durum_degistir',
    parametreler: () => ({ p_urun_id: u.id, p_aktif: !pasifeAl }),
    basari: (s) => (s.aktif
      ? { baslik: `${u.kod} etkinleştirildi`, metin: 'Ürünle yeniden işlem yapılabilir.' }
      : { baslik: `${u.kod} pasife alındı`, metin: 'Aramada "Pasif" etiketiyle görünür; işlem formlarında seçilemez.' }),
    yeniMetni: 'Tamam',
  });
  if (basarili(sonuc)) yenile();
}

// ---------------------------------------------------------------------
// Raflar (İK-12; S-13)
// ---------------------------------------------------------------------
async function raflarBolumu(govde, { depolar }) {
  const depoSec = h('select', { class: 'secim', id: 'raf-depo' }, depolar.map((d) => h('option', { value: d.id, selected: d.id === durum.seciliDepoId }, `${d.kod} · ${d.ad}`)));
  const liste = h('div', { 'aria-live': 'polite' });

  async function listele() {
    const depo = depolar.find((d) => d.id === depoSec.value);
    bosalt(liste).append(yukleniyor());
    const [raflar, stoklar, yoldakiler] = await Promise.all([
      oku(vt.from('raf').select('id, kod, aktif').eq('depo_id', depo.id).order('kod')),
      oku(vt.from('v_stok').select('raf_id, urun_kod, temel_birim, miktar').eq('depo_id', depo.id).gt('miktar', 0).order('urun_kod')),
      oku(vt.from('v_transfer').select('kaynak_raf_id').eq('durum', 'yolda').eq('kaynak_depo_id', depo.id)),
    ]);
    bosalt(liste).append(h('ul', { class: 'liste' }, raflar.map((r) => {
      const icerik = stoklar.filter((s) => s.raf_id === r.id);
      const yolda = yoldakiler.some((t) => t.kaynak_raf_id === r.id);
      const engel = r.aktif && (icerik.length ? 'Rafta stok var; boşaltılmadan pasife alınamaz.' : yolda ? 'Bu raftan yola çıkmış transfer var.' : null);
      return h('li', { dataset: { raf: r.kod } },
        h('div', { class: 'satir-ayrik' },
          h('span', { class: 'kalin' }, `${depo.kod} / ${r.kod}`),
          r.aktif ? h('span', { class: 'kucuk soluk' }, icerik.length ? `${icerik.length} ürün` : 'Boş') : h('span', { class: 'rozet pasif' }, 'Pasif')),
        icerik.length > 0 && h('p', { class: 'kucuk sayi' }, icerik.map((s) => `${s.urun_kod} ${miktarYaz(s.miktar, s.temel_birim)}`).join(' · ')),
        engel && h('p', { class: 'cok-kucuk soluk' }, engel),
        h('button', {
          class: `dugme ikincil kucuk${r.aktif ? ' tehlike-metin' : ''}`, type: 'button', dataset: { rafDurum: r.kod }, disabled: !!engel,
          onclick: () => rafDurumu(depo, r, listele),
        }, r.aktif ? 'Pasife al' : 'Etkinleştir'));
    })));
  }

  depoSec.addEventListener('change', () => listele().catch((e) => bosalt(liste).append(durumKutusu('hata', hataBilgisi(e).baslik, hataBilgisi(e).metin))));
  bosalt(govde).append(h('div', { class: 'alan' }, h('label', { for: 'raf-depo' }, 'Depo'), depoSec), liste);
  await listele();
}

async function rafDurumu(depo, r, yenile) {
  const pasifeAl = r.aktif;
  const sonuc = await islemPenceresi({
    baslik: pasifeAl ? 'Rafı pasife al' : 'Rafı etkinleştir',
    ozet: [
      ['Raf', `${depo.kod} / ${r.kod}`],
      ['Sonuç', pasifeAl ? 'Bu rafa giriş, transfer ve sayım yapılamaz; raf listelerde seçilemez.' : 'Raf yeniden kullanılabilir.'],
    ],
    onayMetni: pasifeAl ? 'Pasife al' : 'Etkinleştir',
    tehlikeli: pasifeAl,
    rpc: 'raf_durum_degistir',
    parametreler: () => ({ p_raf_id: r.id, p_aktif: !pasifeAl }),
    basari: (s) => ({ baslik: s.aktif ? `${s.raf} rafı etkinleştirildi` : `${s.raf} rafı pasife alındı`, metin: s.aktif ? 'Raf yeniden kullanılabilir.' : 'Raf işlem formlarında listelenmez.' }),
    yeniMetni: 'Tamam',
  });
  if (basarili(sonuc)) yenile();
}

// ---------------------------------------------------------------------
// Kritik seviyeler (G-10; İK-13)
// ---------------------------------------------------------------------
async function kritikBolumu(govde, { depolar }) {
  const urunler = await oku(vt.from('urun').select('id, kod, ad, temel_birim').eq('aktif', true).order('kod'));
  const urunSec = h('select', { class: 'secim', id: 'kritik-urun' },
    h('option', { value: '' }, 'Ürün seçin'),
    urunler.map((u) => h('option', { value: u.id }, `${u.kod} · ${u.ad}`)));
  const tablo = h('div', { 'aria-live': 'polite' });

  async function listele() {
    const u = urunler.find((x) => x.id === urunSec.value);
    if (!u) { bosalt(tablo); return; }
    bosalt(tablo).append(yukleniyor());
    const [esikler, durumlar] = await Promise.all([
      oku(vt.from('kritik_seviye').select('depo_id, esik').eq('urun_id', u.id)),
      oku(vt.from('v_depo_stok').select('depo_id, toplam, yolda_gelen').eq('urun_id', u.id)),
    ]);
    bosalt(tablo).append(h('ul', { class: 'liste' }, depolar.map((d) => {
      const eski = esikler.find((e) => e.depo_id === d.id)?.esik ?? null;
      const toplam = Number(durumlar.find((x) => x.depo_id === d.id)?.toplam ?? 0);
      const id = `esik-${d.kod}`;
      const girdi = h('input', { class: 'girdi sayi', id, inputmode: 'decimal', autocomplete: 'off', value: eski != null ? sayiYaz(eski) : '', placeholder: 'Yok' });
      const hata = h('p', { class: 'alan-hatasi', hidden: true, role: 'alert' });
      const kaydet = h('button', { class: 'dugme ikincil', type: 'button', dataset: { esikKaydet: d.kod }, disabled: true }, 'Kaydet');
      const oku_ = () => {
        const metin = girdi.value.trim();
        if (!metin) return { gecerli: true, deger: null };
        const n = sayiOku(metin);
        if (n == null) return { gecerli: false, hata: 'Eşik 0 veya daha büyük bir sayı olmalı.' };
        if (Math.round(n * 100) / 100 !== n) return { gecerli: false, hata: 'En fazla iki ondalık basamak.' };
        return { gecerli: true, deger: n };
      };
      girdi.addEventListener('input', () => {
        const s = oku_();
        hata.hidden = s.gecerli;
        if (!s.gecerli) bosalt(hata).append(simge('hata', 18), h('span', null, s.hata));
        kaydet.disabled = !s.gecerli || s.deger === (eski == null ? null : Number(eski));
      });
      kaydet.addEventListener('click', async () => {
        const { deger } = oku_();
        const sonuc = await islemPenceresi({
          baslik: 'Kritik seviye',
          ozet: [
            ['Ürün', `${u.kod} · ${u.ad}`],
            ['Depo', `${d.kod} · ${d.ad}`],
            ['Eşik', `${eski != null ? miktarYaz(eski, u.temel_birim) : 'yok'} → ${deger != null ? miktarYaz(deger, u.temel_birim) : 'kaldırılacak'}`],
            ['Şu anki stok', miktarYaz(toplam, u.temel_birim)],
          ],
          rpc: 'kritik_seviye_ayarla',
          parametreler: () => ({ p_urun_id: u.id, p_depo_id: d.id, p_esik: deger }),
          basari: (s) => (s.esik == null
            ? { baslik: 'Kritik seviye kaldırıldı', metin: `${d.kod} deposunda ${u.kod} için uyarı verilmeyecek.` }
            : {
              baslik: 'Kritik seviye kaydedildi',
              metin: `${d.kod} deposunda ${u.kod} stoğu ${miktarYaz(s.esik, u.temel_birim)} altına düşünce uyarı verilir. Şu an ${miktarYaz(toplam, u.temel_birim)}${toplam < Number(s.esik) ? '; kritik seviyenin altında' : ''}.`,
            }),
          yeniMetni: 'Tamam',
        });
        if (basarili(sonuc)) listele();
      });
      return h('li', { dataset: { kritikDepo: d.kod } },
        h('div', { class: 'satir-ayrik' },
          h('span', { class: 'kalin' }, `${d.kod} · ${d.ad}`),
          eski != null && toplam < Number(eski) && h('span', { class: 'rozet kritik' }, 'Kritik')),
        h('p', { class: 'kucuk soluk sayi' }, `Şu an ${miktarYaz(toplam, u.temel_birim)}`),
        h('div', { class: 'alan' },
          h('label', { for: id, class: 'kucuk' }, `Eşik (${u.temel_birim}); boş bırakılırsa uyarı verilmez`),
          h('div', { class: 'miktar-satiri' }, girdi, kaydet),
          hata));
    })));
  }

  urunSec.addEventListener('change', () => listele().catch((e) => bosalt(tablo).append(durumKutusu('hata', hataBilgisi(e).baslik, hataBilgisi(e).metin))));
  bosalt(govde).append(h('div', { class: 'alan' }, h('label', { for: 'kritik-urun' }, 'Ürün'), urunSec), tablo);
}

// ---------------------------------------------------------------------
// Kullanıcılar (G-17; S-12, S-14)
// ---------------------------------------------------------------------
async function kullanicilarBolumu(govde, { depolar, yenile }) {
  const kisiler = await oku(vt.rpc('kullanici_listesi'));
  const ben = durum.kullanici.id;

  function kart(k) {
    const li = h('li', { class: 'kart', dataset: { kullanici: k.e_posta } });
    const bilgi = () => [
      h('div', { class: 'satir-ayrik' },
        h('span', { class: 'kalin' }, k.ad_soyad, k.id === ben ? h('span', { class: 'soluk kucuk' }, ' (siz)') : ''),
        h('span', { class: 'satir' }, h('span', { class: 'rozet' }, ROL_ADI[k.rol] || k.rol), !k.aktif && h('span', { class: 'rozet hata' }, 'Pasif'))),
      h('p', { class: 'kucuk soluk' }, k.e_posta),
      h('p', { class: 'kucuk' }, k.rol === 'sorumlu' ? 'Depolar: tümü (sorumlu)' : `Depolar: ${k.depolar?.length ? k.depolar.join(', ') : 'yok'}`),
      h('button', { class: 'dugme ikincil kucuk', type: 'button', dataset: { kullaniciDuzenle: k.e_posta }, onclick: () => cocukEkle(bosalt(li), form()) }, 'Düzenle'),
    ];

    function form() {
      const kendisi = k.id === ben;
      const ek = String(k.e_posta || k.id).split('@')[0].replace(/[^a-z0-9]/gi, '');
      const rol = h('select', { class: 'secim', id: `k-rol-${ek}`, disabled: kendisi },
        Object.entries(ROL_ADI).map(([v, ad]) => h('option', { value: v, selected: v === k.rol }, ad)));
      const aktif = h('input', { type: 'checkbox', id: `k-aktif-${ek}`, checked: k.aktif, disabled: kendisi });
      const kutular = depolar.map((d) => h('input', { type: 'checkbox', name: `k-depo-${ek}`, value: d.kod, id: `k-depo-${ek}-${d.kod}`, checked: (k.depolar || []).includes(d.kod) }));
      const kaydet = h('button', { class: 'dugme', type: 'button', id: `kullanici-kaydet-${ek}` }, 'Kaydet');
      const depoNotu = h('p', { class: 'yardim' });
      const guncelle = () => {
        depoNotu.textContent = rol.value === 'sorumlu' ? 'Sorumlu tüm depoları görür; seçim yalnız rol personele dönerse kullanılır.'
          : kutular.some((c) => c.checked) ? 'Personel yalnız seçili depoları görür ve yalnız onlarda işlem yapar.' : 'Depo seçilmezse personel hiçbir depoyu göremez.';
      };
      rol.addEventListener('change', guncelle);
      kutular.forEach((c) => c.addEventListener('change', guncelle));
      guncelle();

      kaydet.addEventListener('click', async () => {
        const yeniDepolar = kutular.filter((c) => c.checked).map((c) => c.value);
        const eskiDepolar = k.depolar || [];
        const kaldirilan = eskiDepolar.filter((x) => !yeniDepolar.includes(x));
        const uyarilar = [];
        if (k.aktif && !aktif.checked) uyarilar.push(durumKutusu('uyari', 'Hesap devre dışı kalacak', 'Kullanıcı bir sonraki işleminde ya da uygulamayı yeniden açtığında oturumdan çıkarılır ve giriş yapamaz.'));
        if (rol.value === 'personel' && kaldirilan.length) uyarilar.push(durumKutusu('bilgi', `${kaldirilan.join(', ')} yetkisi kaldırılıyor`, 'Kullanıcı bu depodaki kayıtları göremez ve işlem yapamaz.'));
        const sonuc = await islemPenceresi({
          baslik: 'Kullanıcıyı güncelle',
          ozet: [
            ['Kullanıcı', `${k.ad_soyad} · ${k.e_posta}`],
            ['Rol', rol.value === k.rol ? ROL_ADI[k.rol] : `${ROL_ADI[k.rol]} → ${ROL_ADI[rol.value]}`],
            ['Hesap', aktif.checked === k.aktif ? (k.aktif ? 'Etkin' : 'Pasif') : `${k.aktif ? 'Etkin' : 'Pasif'} → ${aktif.checked ? 'Etkin' : 'Pasif'}`],
            ['Depolar', `${eskiDepolar.join(', ') || 'yok'} → ${yeniDepolar.join(', ') || 'yok'}`],
          ],
          uyarilar,
          rpc: 'kullanici_guncelle',
          parametreler: () => ({ p_kullanici_id: k.id, p_rol: rol.value, p_aktif: aktif.checked, p_depo_kodlari: yeniDepolar }),
          basari: () => ({ baslik: `${k.ad_soyad} güncellendi`, metin: 'Değişiklik kullanıcının bir sonraki işleminde geçerli olur.' }),
          yeniMetni: 'Tamam',
        });
        if (basarili(sonuc)) yenile();
      });

      return [
        h('p', { class: 'kalin' }, `${k.ad_soyad} düzenleniyor`),
        kendisi && h('p', { class: 'kucuk soluk' }, 'Kendi hesabınızı pasife alamaz ve rolünüzü düşüremezsiniz.'),
        h('div', { class: 'alan' }, h('label', { for: rol.id }, 'Rol'), rol),
        h('label', { class: 'secenek', for: aktif.id }, aktif, 'Hesap etkin'),
        h('fieldset', { class: 'alan secenek-grubu' },
          h('legend', null, 'Depo yetkileri'),
          h('div', { class: 'secenekler' }, kutular.map((c, i) => h('label', { class: 'secenek', for: c.id }, c, depolar[i].kod))),
          depoNotu),
        h('div', { class: 'dugme-grubu' }, kaydet, h('button', { class: 'dugme ikincil', type: 'button', onclick: () => cocukEkle(bosalt(li), bilgi()) }, 'Vazgeç')),
      ];
    }

    cocukEkle(li, bilgi());
    return li;
  }

  bosalt(govde).append(
    kisiler.length ? h('ul', { class: 'liste-kartlar' }, kisiler.map(kart)) : bosDurum('kutu', 'Kullanıcı yok.'),
    h('p', { class: 'cok-kucuk soluk' }, 'Yeni kullanıcı Supabase panelinden (Authentication) eklenir; profil kaydı kendiliğinden oluşur ve personel olarak başlar.'));
}

// ---------------------------------------------------------------------
// Demo verisi (G-18)
// ---------------------------------------------------------------------
function demoBolumu(govde) {
  const onay = h('input', { class: 'girdi', id: 'sifirla-onay', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', placeholder: 'SIFIRLA' });
  const onayAlani = h('div', { class: 'alan' }, h('label', { for: 'sifirla-onay' }, 'Onaylamak için SIFIRLA yazın'), onay);

  async function sifirla() {
    onay.value = '';
    const sonuc = await islemPenceresi({
      baslik: 'Demo verisini sıfırla',
      ozet: [
        ['Silinecek', 'Tüm hareketler, transferler, sayımlar ve stok'],
        ['Yüklenecek', '17 rafta açılış stoğu ve kritik seviyeler'],
        ['Değişmeyecek', 'Ürünler, raflar, kullanıcılar ve depo yetkileri'],
      ],
      uyarilar: [durumKutusu('uyari', 'Bu işlem geri alınamaz', 'Yalnız canlı demodan önce kullanın. Diğer cihazlarda sayfayı yenileyin.')],
      ekAlanlar: [onayAlani],
      hazirMi: () => buyukHarf(onay.value) === 'SIFIRLA',
      onayMetni: 'Sıfırla',
      tehlikeli: true,
      rpc: 'demo_verisi_yukle',
      parametreler: () => ({}),
      basari: (s) => ({ baslik: 'Demo verisi yüklendi', metin: `${s.acilis_hareketi} açılış hareketi yazıldı. Raflar ve BR-002 dışındaki ürünler etkin.` }),
      yeniMetni: 'Panele dön',
      bitti: () => { location.hash = '#/panel'; },
    });
    return sonuc;
  }

  bosalt(govde).append(
    h('p', null, 'Canlı demodan önce verileri başlangıç durumuna döndürür.'),
    h('ul', { class: 'madde-listesi kucuk' },
      h('li', null, 'Silinir: tüm hareketler, transferler, sayımlar ve stok.'),
      h('li', null, 'Yüklenir: 17 rafta açılış stoğu ve kritik seviyeler.'),
      h('li', null, 'Değişmez: ürünler, raflar, kullanıcılar ve depo yetkileri. Raflar ve BR-002 dışındaki ürünler etkinleştirilir.')),
    h('button', { class: 'dugme tehlike tam', type: 'button', id: 'demo-sifirla', onclick: sifirla }, 'Demo verisini sıfırla'));
}
