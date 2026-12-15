// E-04 Stok girişi ve çıkışı (G-05, G-06).
// Ekran hatalı girişi baştan engeller (Kaydet kapalı, alanın altında neden: S-02,
// İK-14); birim dönüşümü yazarken görünür (S-01). Stok yeterliliği kayıt anında
// veritabanında kontrol edilir (S-03, S-04); ekran yalnız uyarır.

import { vt, oku, yeniIslemKimligi } from '../vt.js';
import { durum } from '../durum.js';
import { h, bosalt, simge, miktarYaz, sayfaBasligi, durumKutusu } from '../ui.js';
import { birimler, miktarDenetle, donusumMetni } from '../birim.js';
import { GIRIS_NEDENLERI, CIKIS_NEDENLERI, NEDEN_ADI } from '../etiketler.js';
import { urunSecici } from '../bilesenler/urun-secici.js';
import { islemPenceresi, digerRaflar } from '../onay.js';
import { yonlendir } from '../uygulama.js';
import { hataBilgisi } from '../mesajlar.js';

export default async function hareketEkrani(alan, { eslesme, sorgu }) {
  const tur = eslesme[1];
  const giris = tur === 'giris';
  const islemKimligi = yeniIslemKimligi(); // bu form için tek kimlik; tekrar gönderimde de aynı kalır (İK-03)
  const nedenler = giris ? GIRIS_NEDENLERI : CIKIS_NEDENLERI;

  let depoId = durum.seciliDepoId || (durum.depolar.length === 1 ? durum.depolar[0].id : '');
  let urun = null;
  let raflar = [];           // [{ id, kod, miktar }]
  let rafSirasi = 0;

  // ---------- Alanlar ----------
  const turSecimi = h('div', { class: 'bolumlu', role: 'group', 'aria-label': 'İşlem türü' },
    [['giris', 'Giriş'], ['cikis', 'Çıkış']].map(([t, ad]) => h('button', {
      type: 'button', 'aria-pressed': String(t === tur),
      onclick: () => { if (t !== tur) location.hash = `#/islem/${t}${urun ? `?urun=${encodeURIComponent(urun.kod)}` : ''}`; },
    }, ad)));

  const depoSec = h('select', { class: 'secim', id: 'depo' },
    h('option', { value: '' }, 'Depo seçin'),
    durum.depolar.map((d) => h('option', { value: d.id, selected: d.id === depoId }, `${d.kod} · ${d.ad}`)));
  const depoAlani = h('div', { class: 'alan', hidden: durum.depolar.length <= 1 }, h('label', { for: 'depo' }, 'Depo'), depoSec);

  const secici = urunSecici({ id: 'urun', baslangicKod: sorgu.get('urun'), degisince: (u) => { urun = u; birimleriKur(); rafYukle(); } });

  const rafSec = h('select', { class: 'secim', id: 'raf', disabled: true }, h('option', { value: '' }, 'Önce ürün ve depo seçin'));
  const rafBilgi = h('p', { class: 'yardim' });
  const rafAlani = h('div', { class: 'alan' }, h('label', { for: 'raf' }, giris ? 'Hangi rafa?' : 'Hangi raftan?'), rafSec, rafBilgi);

  const miktarGirdi = h('input', { class: 'girdi sayi', id: 'miktar', inputmode: 'decimal', autocomplete: 'off', placeholder: '0' });
  const birimSec = h('select', { class: 'secim', id: 'birim', 'aria-label': 'Birim', disabled: true });
  const miktarHatasi = h('p', { class: 'alan-hatasi', hidden: true, role: 'alert' });
  const donusum = h('p', { class: 'donusum', hidden: true });
  const fazlaUyarisi = h('p', { class: 'uyari-satiri', hidden: true });
  const miktarAlani = h('div', { class: 'alan' }, h('label', { for: 'miktar' }, 'Miktar'), h('div', { class: 'miktar-satiri' }, miktarGirdi, birimSec), miktarHatasi, donusum, fazlaUyarisi);

  const nedenSec = h('select', { class: 'secim', id: 'neden' }, h('option', { value: '' }, giris ? 'Kaynağı seçin' : 'Nedeni seçin'), nedenler.map(([v, ad]) => h('option', { value: v }, ad)));
  const nedenAlani = h('div', { class: 'alan' }, h('label', { for: 'neden' }, giris ? 'Giriş kaynağı' : 'Çıkış nedeni'), nedenSec);

  const belgeGirdi = h('input', { class: 'girdi', id: 'belge', autocomplete: 'off', maxlength: '40', placeholder: giris ? 'İrsaliye no (ör. IRS-1024)' : 'İş emri veya sevk irsaliyesi no' });
  const belgeEtiketi = h('label', { for: 'belge' });
  const belgeAlani = h('div', { class: 'alan' }, belgeEtiketi, belgeGirdi);

  const aciklamaGirdi = h('textarea', { class: 'metin-alani', id: 'aciklama', maxlength: '300', rows: '2' });
  const aciklamaEtiketi = h('label', { for: 'aciklama' });
  const aciklamaAlani = h('div', { class: 'alan' }, aciklamaEtiketi, aciklamaGirdi);

  const eksikler = h('p', { class: 'kucuk soluk', id: 'eksikler', 'aria-live': 'polite' });
  const kaydetDugme = h('button', { class: 'dugme tam buyuk', type: 'button', id: 'kaydet', disabled: true }, simge(giris ? 'giris' : 'cikis', 22), giris ? 'Girişi kaydet' : 'Çıkışı kaydet');

  // ---------- Kurallar ----------
  const belgeZorunlu = () => (giris ? nedenSec.value === 'tedarik' : ['uretime', 'sevkiyat', 'iade'].includes(nedenSec.value));
  const aciklamaZorunlu = () => !giris && ['fire', 'kayip'].includes(nedenSec.value);
  const zorunluEtiket = (metin, zorunlu) => [metin, ' ', zorunlu ? h('span', { class: 'zorunlu-isareti' }, '(zorunlu)') : h('span', { class: 'soluk kucuk' }, '(isteğe bağlı)')];
  const seciliRaf = () => raflar.find((r) => r.id === rafSec.value) || null;

  function birimleriKur() {
    bosalt(birimSec);
    if (!urun) { birimSec.disabled = true; return; }
    for (const b of birimler(urun)) birimSec.append(h('option', { value: b.deger }, b.etiket));
    birimSec.disabled = false;
    denetle();
  }

  async function rafYukle() {
    const benim = ++rafSirasi;
    const oncekiSecim = rafSec.value; // liste yenilense de kullanıcının seçtiği raf korunur
    raflar = [];
    bosalt(rafSec).append(h('option', { value: '' }, urun && depoId ? 'Yükleniyor…' : 'Önce ürün ve depo seçin'));
    rafSec.disabled = true;
    rafBilgi.textContent = '';
    denetle();
    if (!urun || !depoId) return;
    let liste;
    try {
      const stoklar = await oku(vt.from('v_stok').select('raf_id, raf_kod, miktar').eq('urun_id', urun.id).eq('depo_id', depoId).gt('miktar', 0).order('raf_kod'));
      if (giris) {
        // Pasif raflar listede yer almaz (İK-12, S-13)
        const tumu = await oku(vt.from('raf').select('id, kod').eq('depo_id', depoId).eq('aktif', true).order('kod'));
        liste = tumu.map((r) => ({ id: r.id, kod: r.kod, miktar: Number(stoklar.find((s) => s.raf_id === r.id)?.miktar || 0) }));
      } else {
        liste = stoklar.map((s) => ({ id: s.raf_id, kod: s.raf_kod, miktar: Number(s.miktar) }));
      }
    } catch (e) {
      if (benim !== rafSirasi) return;
      bosalt(rafSec).append(h('option', { value: '' }, 'Raflar yüklenemedi'));
      rafBilgi.textContent = `${hataBilgisi(e).metin} Ürünü değiştirip yeniden seçerek tekrar deneyin.`;
      return;
    }
    if (benim !== rafSirasi) return;
    raflar = liste;
    bosalt(rafSec).append(h('option', { value: '' }, raflar.length ? 'Raf seçin' : 'Uygun raf yok'),
      ...raflar.map((r) => h('option', { value: r.id }, `${r.kod} · ${r.miktar ? miktarYaz(r.miktar, urun.temel_birim) : 'boş'}`)));
    rafSec.disabled = !raflar.length;
    if (raflar.some((r) => r.id === oncekiSecim)) rafSec.value = oncekiSecim;
    else if (raflar.length === 1) rafSec.value = raflar[0].id;
    if (!giris && !raflar.length) rafBilgi.textContent = 'Bu depoda bu üründen stok yok. Başka depo seçin ya da ürün kartından stoğa bakın.';
    denetle();
  }

  function denetle() {
    // Zorunlu alan etiketleri nedene göre değişir (İK-14)
    bosalt(belgeEtiketi).append(...zorunluEtiket('Belge numarası', belgeZorunlu()));
    bosalt(aciklamaEtiketi).append(...zorunluEtiket('Açıklama', aciklamaZorunlu()));

    const eksik = [];
    if (!depoId) eksik.push('depo seçin');
    if (!urun) eksik.push('ürün seçin');
    if (!seciliRaf()) eksik.push('raf seçin');

    let m = { durum: 'bos' };
    if (urun) m = miktarDenetle(urun, miktarGirdi.value, birimSec.value);
    miktarHatasi.hidden = m.durum !== 'gecersiz';
    if (m.hata) bosalt(miktarHatasi).append(simge('hata', 18), h('span', null, m.hata));
    miktarGirdi.setAttribute('aria-invalid', String(m.durum === 'gecersiz'));
    if (m.durum !== 'gecerli') eksik.push('geçerli bir miktar yazın');

    donusum.hidden = !(m.durum === 'gecerli' && birimSec.value !== urun.temel_birim);
    if (!donusum.hidden) donusum.textContent = `${donusumMetni(urun, m, birimSec.value)} olarak kaydedilecek`;

    const raf = seciliRaf();
    const fazla = !giris && raf && m.durum === 'gecerli' && m.temel > raf.miktar;
    fazlaUyarisi.hidden = !fazla;
    if (fazla) bosalt(fazlaUyarisi).append(simge('uyari', 18), h('span', null, `${raf.kod} rafında ${miktarYaz(raf.miktar, urun.temel_birim)} var. Kayıt anında stok kontrol edilir; fazlası reddedilir.`));

    if (!nedenSec.value) eksik.push(giris ? 'giriş kaynağını seçin' : 'çıkış nedenini seçin');
    if (belgeZorunlu() && !belgeGirdi.value.trim()) eksik.push('belge numarası yazın');
    if (aciklamaZorunlu() && aciklamaGirdi.value.trim().length < 3) eksik.push('açıklama yazın (fire ve kayıpta zorunlu)');

    kaydetDugme.disabled = eksik.length > 0;
    eksikler.textContent = eksik.length ? `Kaydetmek için: ${eksik.join(', ')}.` : '';
    return { m, raf };
  }

  // ---------- Kaydet → onay penceresi (E-11) ----------
  kaydetDugme.addEventListener('click', () => {
    const { m, raf } = denetle();
    if (kaydetDugme.disabled) return;
    const depo = durum.depolar.find((d) => d.id === depoId);
    const belge = belgeGirdi.value.trim();
    const aciklama = aciklamaGirdi.value.trim();
    const birim = birimSec.value;
    const istenen = m.temel;
    const gorulenRafMiktari = raf.miktar;

    islemPenceresi({
      baslik: giris ? 'Stok girişi' : 'Stok çıkışı',
      ozet: [
        ['Ürün', `${urun.kod} · ${urun.ad}`],
        [giris ? 'Hedef' : 'Kaynak', `${depo.kod} / ${raf.kod}`],
        ['Miktar', donusumMetni(urun, m, birim)],
        [giris ? 'Kaynak' : 'Neden', NEDEN_ADI[nedenSec.value]],
        ...(belge ? [['Belge no', belge]] : []),
        ...(aciklama ? [['Açıklama', aciklama]] : []),
      ],
      uyarilar: !giris && istenen > gorulenRafMiktari ? [durumKutusu('uyari', 'Raftaki miktardan fazla', `${raf.kod} rafında ${miktarYaz(gorulenRafMiktari, urun.temel_birim)} görünüyor. Kayıt anında kontrol edilecek.`)] : [],
      rpc: giris ? 'stok_giris' : 'stok_cikis',
      parametreler: () => ({
        p_islem_kimligi: islemKimligi, p_urun_id: urun.id, p_raf_id: raf.id, p_miktar: m.girilen, p_birim: birim,
        p_neden: nedenSec.value, p_belge_no: belge || null, p_aciklama: aciklama || null,
      }),
      basari: (s) => ({
        baslik: `Kaydedildi · Hareket No ${s.hareket_no}`,
        metin: `${s.raf} rafında şimdi ${miktarYaz(s.raf_miktari, s.birim)} var.`,
        ek: s.kritik ? [durumKutusu('uyari', 'Kritik seviyenin altında', `${depo.kod} deposunda ${s.urun} stoğu ${miktarYaz(s.depo_toplam, s.birim)}; eşik ${miktarYaz(s.esik, s.birim)}. Uyarı ana ekranda ve sorumlu panelinde de görünür.`)] : [],
      }),
      hataEki: (hata) => {
        if (hata.kod !== 'S-03') return [];
        // Ekranda yeterli görünüyordu ama kayıt anında yetmedi: arada başka biri işlem yaptı (S-04)
        const ek = [];
        if (istenen <= gorulenRafMiktari) ek.push(durumKutusu('bilgi', 'Bu arada başka bir kullanıcı aynı raftan işlem yaptı', 'Formu açtığınızda yeterli görünen stok, kayıt anında yetmedi. Güncel miktarlar aşağıda.'));
        const kutu = h('div');
        oku(vt.from('v_stok').select('raf_kod, miktar').eq('urun_id', urun.id).eq('depo_id', depoId).gt('miktar', 0).order('raf_kod'))
          .then((satirlar) => kutu.append(...digerRaflar(satirlar, urun.temel_birim)))
          .catch(() => {});
        ek.push(kutu);
        rafYukle();
        return ek;
      },
      bitti: () => yonlendir(),
    });
  });

  // ---------- Olaylar ----------
  depoSec.addEventListener('change', () => { depoId = depoSec.value; rafYukle(); });
  for (const el of [rafSec, birimSec, nedenSec]) el.addEventListener('change', denetle);
  for (const el of [miktarGirdi, belgeGirdi, aciklamaGirdi]) el.addEventListener('input', denetle);

  alan.append(h('div', { class: 'yigin-genis' },
    sayfaBasligi(giris ? 'Stok girişi' : 'Stok çıkışı', '#/'),
    turSecimi,
    h('div', { class: 'yigin' }, depoAlani, secici.kok, rafAlani, miktarAlani, nedenAlani, belgeAlani, aciklamaAlani),
    h('div', { class: 'form-altligi' }, eksikler, kaydetDugme)));
  denetle();
  await secici.baslat();
}
