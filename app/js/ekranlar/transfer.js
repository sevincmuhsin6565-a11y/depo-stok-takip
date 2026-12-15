// E-05 Transfer (G-07, G-08).
// "Aynı depoda raf": mal hemen hedef rafa geçer. "Başka depoya": mal yola çıkar,
// hedef depodaki başka bir kullanıcı teslim alana kadar "yolda" görünür (İK-07, İK-08).
// Kaynak ile hedef aynı olamaz; ekran bunu baştan önler (S-08), veritabanı ayrıca reddeder.

import { vt, oku, yeniIslemKimligi } from '../vt.js';
import { durum } from '../durum.js';
import { h, bosalt, simge, miktarYaz, sayfaBasligi, durumKutusu } from '../ui.js';
import { birimler, miktarDenetle, donusumMetni } from '../birim.js';
import { urunSecici } from '../bilesenler/urun-secici.js';
import { islemPenceresi, digerRaflar } from '../onay.js';
import { yonlendir } from '../uygulama.js';
import { hataBilgisi } from '../mesajlar.js';

export default async function transferEkrani(alan, { sorgu }) {
  const tip = sorgu.get('tip') === 'depo' ? 'depo' : 'raf';
  const depoArasi = tip === 'depo';
  const islemKimligi = yeniIslemKimligi();

  let depoId = durum.seciliDepoId || (durum.depolar.length === 1 ? durum.depolar[0].id : '');
  let urun = null;
  let kaynaklar = [];   // stoklu raflar [{ id, kod, miktar }]
  let hedefRaflar = []; // aynı depodaki aktif raflar
  let hedefDepolar = [];
  let sira = 0;

  const tipSecimi = h('div', { class: 'bolumlu', role: 'group', 'aria-label': 'Transfer türü' },
    [['raf', 'Aynı depoda raf'], ['depo', 'Başka depoya']].map(([t, ad]) => h('button', {
      type: 'button', 'aria-pressed': String(t === tip),
      onclick: () => { if (t !== tip) location.hash = `#/transfer?tip=${t}${urun ? `&urun=${encodeURIComponent(urun.kod)}` : ''}`; },
    }, ad)));
  const aciklamaMetni = depoArasi
    ? 'Mal yola çıkar; hedef depodaki başka bir kullanıcı ya da depo sorumlusu teslim alınca hedef rafa girer.'
    : 'Mal aynı depo içinde bir raftan diğerine hemen geçer.';

  const depoSec = h('select', { class: 'secim', id: 'depo' },
    h('option', { value: '' }, 'Depo seçin'),
    durum.depolar.map((d) => h('option', { value: d.id, selected: d.id === depoId }, `${d.kod} · ${d.ad}`)));
  const depoAlani = h('div', { class: 'alan', hidden: durum.depolar.length <= 1 }, h('label', { for: 'depo' }, depoArasi ? 'Gönderen depo' : 'Depo'), depoSec);

  const secici = urunSecici({ id: 'urun', baslangicKod: sorgu.get('urun'), degisince: (u) => { urun = u; birimleriKur(); yukle(); } });

  const kaynakSec = h('select', { class: 'secim', id: 'kaynak', disabled: true }, h('option', { value: '' }, 'Önce ürün ve depo seçin'));
  const kaynakBilgi = h('p', { class: 'yardim' });
  const hedefSec = h('select', { class: 'secim', id: 'hedef', disabled: true }, h('option', { value: '' }, depoArasi ? 'Önce gönderen depoyu seçin' : 'Önce kaynak rafı seçin'));
  const hedefBilgi = h('p', { class: 'yardim' }, depoArasi ? 'Hedef rafı teslim alan kişi seçer.' : 'Kaynak raf bu listede yer almaz.');

  const miktarGirdi = h('input', { class: 'girdi sayi', id: 'miktar', inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const birimSec = h('select', { class: 'secim', id: 'birim', 'aria-label': 'Birim', disabled: true });
  const miktarHatasi = h('p', { class: 'alan-hatasi', hidden: true, role: 'alert' });
  const donusum = h('p', { class: 'donusum', hidden: true });
  const fazlaUyarisi = h('p', { class: 'uyari-satiri', hidden: true });
  const aciklamaGirdi = h('textarea', { class: 'metin-alani', id: 'aciklama', maxlength: '300', rows: '2' });

  const eksikler = h('p', { class: 'kucuk soluk', id: 'eksikler', 'aria-live': 'polite' });
  const kaydetDugme = h('button', { class: 'dugme tam buyuk', type: 'button', id: 'kaydet', disabled: true }, simge('transfer', 22), depoArasi ? 'Gönder' : 'Taşı');

  const seciliKaynak = () => kaynaklar.find((r) => r.id === kaynakSec.value) || null;

  function birimleriKur() {
    bosalt(birimSec);
    if (!urun) { birimSec.disabled = true; return; }
    for (const b of birimler(urun)) birimSec.append(h('option', { value: b.deger }, b.etiket));
    birimSec.disabled = false;
    denetle();
  }

  async function yukle() {
    const benim = ++sira;
    const oncekiKaynak = kaynakSec.value;
    kaynaklar = [];
    bosalt(kaynakSec).append(h('option', { value: '' }, urun && depoId ? 'Yükleniyor…' : 'Önce ürün ve depo seçin'));
    kaynakSec.disabled = true;
    kaynakBilgi.textContent = '';
    denetle();
    if (!urun || !depoId) { hedefleriKur(); return; }
    try {
      const [stoklar, raflar, depolar] = await Promise.all([
        oku(vt.from('v_stok').select('raf_id, raf_kod, miktar').eq('urun_id', urun.id).eq('depo_id', depoId).gt('miktar', 0).order('raf_kod')),
        depoArasi ? Promise.resolve([]) : oku(vt.from('raf').select('id, kod').eq('depo_id', depoId).eq('aktif', true).order('kod')),
        depoArasi ? oku(vt.from('depo').select('id, kod, ad').eq('aktif', true).neq('id', depoId).order('kod')) : Promise.resolve([]),
      ]);
      if (benim !== sira) return;
      kaynaklar = stoklar.map((s) => ({ id: s.raf_id, kod: s.raf_kod, miktar: Number(s.miktar) }));
      hedefRaflar = raflar.map((r) => ({ id: r.id, kod: r.kod, miktar: Number(stoklar.find((s) => s.raf_id === r.id)?.miktar || 0) }));
      hedefDepolar = depolar;
    } catch (e) {
      if (benim !== sira) return;
      bosalt(kaynakSec).append(h('option', { value: '' }, 'Raflar yüklenemedi'));
      kaynakBilgi.textContent = hataBilgisi(e).metin;
      return;
    }
    bosalt(kaynakSec).append(h('option', { value: '' }, kaynaklar.length ? 'Kaynak raf seçin' : 'Uygun raf yok'),
      ...kaynaklar.map((r) => h('option', { value: r.id }, `${r.kod} · ${miktarYaz(r.miktar, urun.temel_birim)}`)));
    kaynakSec.disabled = !kaynaklar.length;
    if (kaynaklar.some((r) => r.id === oncekiKaynak)) kaynakSec.value = oncekiKaynak;
    else if (kaynaklar.length === 1) kaynakSec.value = kaynaklar[0].id;
    if (!kaynaklar.length) kaynakBilgi.textContent = 'Bu depoda bu üründen stok yok.';
    hedefleriKur();
  }

  // Hedef listesi kaynağı içermez (S-08)
  function hedefleriKur() {
    const onceki = hedefSec.value;
    bosalt(hedefSec);
    if (depoArasi) {
      const liste = depoId ? hedefDepolar : [];
      hedefSec.append(h('option', { value: '' }, liste.length ? 'Hedef depoyu seçin' : 'Önce gönderen depoyu seçin'),
        ...liste.map((d) => h('option', { value: d.id }, `${d.kod} · ${d.ad}`)));
      hedefSec.disabled = !liste.length;
    } else {
      const kaynak = seciliKaynak();
      const liste = kaynak ? hedefRaflar.filter((r) => r.id !== kaynak.id) : [];
      hedefSec.append(h('option', { value: '' }, kaynak ? 'Hedef raf seçin' : 'Önce kaynak rafı seçin'),
        ...liste.map((r) => h('option', { value: r.id }, `${r.kod} · ${r.miktar ? miktarYaz(r.miktar, urun.temel_birim) : 'boş'}`)));
      hedefSec.disabled = !liste.length;
    }
    if ([...hedefSec.options].some((o) => o.value && o.value === onceki)) hedefSec.value = onceki;
    denetle();
  }

  function denetle() {
    const eksik = [];
    if (!depoId) eksik.push('depo seçin');
    if (!urun) eksik.push('ürün seçin');
    const kaynak = seciliKaynak();
    if (!kaynak) eksik.push('kaynak raf seçin');
    if (!hedefSec.value) eksik.push(depoArasi ? 'hedef depo seçin' : 'hedef raf seçin');

    let m = { durum: 'bos' };
    if (urun) m = miktarDenetle(urun, miktarGirdi.value, birimSec.value);
    miktarHatasi.hidden = m.durum !== 'gecersiz';
    if (m.hata) bosalt(miktarHatasi).append(simge('hata', 18), h('span', null, m.hata));
    miktarGirdi.setAttribute('aria-invalid', String(m.durum === 'gecersiz'));
    if (m.durum !== 'gecerli') eksik.push('geçerli bir miktar yazın');

    donusum.hidden = !(m.durum === 'gecerli' && birimSec.value !== urun.temel_birim);
    if (!donusum.hidden) donusum.textContent = `${donusumMetni(urun, m, birimSec.value)} olarak taşınacak`;
    const fazla = kaynak && m.durum === 'gecerli' && m.temel > kaynak.miktar;
    fazlaUyarisi.hidden = !fazla;
    if (fazla) bosalt(fazlaUyarisi).append(simge('uyari', 18), h('span', null, `${kaynak.kod} rafında ${miktarYaz(kaynak.miktar, urun.temel_birim)} var. Kayıt anında stok kontrol edilir; fazlası reddedilir.`));

    kaydetDugme.disabled = eksik.length > 0;
    eksikler.textContent = eksik.length ? `Kaydetmek için: ${eksik.join(', ')}.` : '';
    return { m, kaynak };
  }

  kaydetDugme.addEventListener('click', () => {
    const { m, kaynak } = denetle();
    if (kaydetDugme.disabled) return;
    const depo = durum.depolar.find((d) => d.id === depoId);
    const birim = birimSec.value;
    const aciklama = aciklamaGirdi.value.trim();
    const hedefRaf = hedefRaflar.find((r) => r.id === hedefSec.value);
    const hedefDepo = hedefDepolar.find((d) => d.id === hedefSec.value);
    const gorulen = kaynak.miktar;

    islemPenceresi({
      baslik: depoArasi ? 'Depolar arası transfer' : 'Raf transferi',
      ozet: [
        ['Ürün', `${urun.kod} · ${urun.ad}`],
        ['Nereden', `${depo.kod} / ${kaynak.kod}`],
        ['Nereye', depoArasi ? `${hedefDepo.kod} · ${hedefDepo.ad}` : `${depo.kod} / ${hedefRaf.kod}`],
        ['Miktar', donusumMetni(urun, m, birim)],
        ...(depoArasi ? [['Durum', 'Teslim alınana kadar yolda']] : []),
        ...(aciklama ? [['Açıklama', aciklama]] : []),
      ],
      uyarilar: m.temel > gorulen ? [durumKutusu('uyari', 'Raftaki miktardan fazla', `${kaynak.kod} rafında ${miktarYaz(gorulen, urun.temel_birim)} görünüyor. Kayıt anında kontrol edilecek.`)] : [],
      rpc: depoArasi ? 'transfer_gonder' : 'raf_transfer',
      parametreler: () => (depoArasi
        ? { p_islem_kimligi: islemKimligi, p_urun_id: urun.id, p_kaynak_raf_id: kaynak.id, p_hedef_depo_id: hedefDepo.id, p_miktar: m.girilen, p_birim: birim, p_aciklama: aciklama || null }
        : { p_islem_kimligi: islemKimligi, p_urun_id: urun.id, p_kaynak_raf_id: kaynak.id, p_hedef_raf_id: hedefRaf.id, p_miktar: m.girilen, p_birim: birim, p_aciklama: aciklama || null }),
      basari: (s) => (depoArasi
        ? {
          baslik: `Gönderildi · Transfer No ${s.transfer_no}`,
          metin: `${miktarYaz(s.miktar, s.birim)} yolda (${s.hedef_depo}). ${s.kaynak_raf} rafında ${miktarYaz(s.kaynak_kalan, s.birim)} kaldı.`,
          ek: [durumKutusu('bilgi', 'Teslim alınmayı bekliyor', `Hedef depodaki başka bir kullanıcı ya da depo sorumlusu "Gelen transferler" ekranından teslim alacak. Siz teslim alamazsınız (görevler ayrılığı).`)],
        }
        : {
          baslik: `Taşındı · Hareket No ${s.hareket_no}`,
          metin: `${s.kaynak_raf}: ${miktarYaz(s.kaynak_kalan, s.birim)} kaldı · ${s.hedef_raf}: ${miktarYaz(s.hedef_yeni, s.birim)} oldu.`,
        }),
      hataEki: (hata) => {
        if (hata.kod !== 'S-03') return [];
        const ek = [];
        if (m.temel <= gorulen) ek.push(durumKutusu('bilgi', 'Bu arada başka bir kullanıcı aynı raftan işlem yaptı', 'Güncel miktarlar aşağıda.'));
        const kutu = h('div');
        oku(vt.from('v_stok').select('raf_kod, miktar').eq('urun_id', urun.id).eq('depo_id', depoId).gt('miktar', 0).order('raf_kod'))
          .then((satirlar) => kutu.append(...digerRaflar(satirlar, urun.temel_birim))).catch(() => {});
        ek.push(kutu);
        yukle();
        return ek;
      },
      yeniMetni: 'Yeni transfer',
      bitti: () => yonlendir(),
    });
  });

  depoSec.addEventListener('change', () => { depoId = depoSec.value; yukle(); });
  kaynakSec.addEventListener('change', () => { if (depoArasi) denetle(); else hedefleriKur(); });
  for (const el of [hedefSec, birimSec]) el.addEventListener('change', denetle);
  miktarGirdi.addEventListener('input', denetle);

  alan.append(h('div', { class: 'yigin-genis' },
    sayfaBasligi('Transfer', '#/'),
    tipSecimi,
    h('p', { class: 'kucuk soluk' }, aciklamaMetni),
    h('div', { class: 'yigin' },
      depoAlani,
      secici.kok,
      h('div', { class: 'alan' }, h('label', { for: 'kaynak' }, 'Kaynak raf'), kaynakSec, kaynakBilgi),
      h('div', { class: 'alan' }, h('label', { for: 'hedef' }, depoArasi ? 'Hedef depo' : 'Hedef raf'), hedefSec, hedefBilgi),
      h('div', { class: 'alan' }, h('label', { for: 'miktar' }, 'Miktar'), h('div', { class: 'miktar-satiri' }, miktarGirdi, birimSec), miktarHatasi, donusum, fazlaUyarisi),
      h('div', { class: 'alan' }, h('label', { for: 'aciklama' }, 'Açıklama ', h('span', { class: 'soluk kucuk' }, '(isteğe bağlı)')), aciklamaGirdi)),
    h('div', { class: 'form-altligi' }, eksikler, kaydetDugme)));
  denetle();
  await secici.baslat();
}
