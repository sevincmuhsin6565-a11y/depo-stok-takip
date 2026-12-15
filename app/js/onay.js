// E-11 Onay ve sonuç penceresi. Stoğu değiştiren her işlem buradan geçer:
//   1. Özet gösterilir; kullanıcı "Onayla ve kaydet" der (yanlış seçim burada yakalanır).
//   2. Düğme hemen kapanır; ikinci dokunuş yeni istek göndermez (S-05).
//   3. Sonuç: ✓ kaydedildi, ✕ reddedildi (mesaj kataloğu) ya da ? belirsiz.
//   4. Belirsizse (bağlantı koptu, yanıt gelmedi) işlem yeniden gönderilmez; aynı
//      işlem kimliğiyle "kaydedildi mi?" diye sorulur (S-06, İK-03).

import { vt, oku, islemCagir } from './vt.js';
import { h, bosalt, cocukEkle, durumKutusu, miktarYaz } from './ui.js';
import { hataBilgisi } from './mesajlar.js';
import { oturumuKapat } from './uygulama.js';

const SORGU_ARALIGI = 5000;

/**
 * @param {object} p
 * @param {string} p.baslik          Pencere başlığı ("Stok çıkışı")
 * @param {Array}  p.ozet            [[etiket, değer], ...] onay özeti
 * @param {Node[]} [p.uyarilar]      Özetin altında gösterilecek uyarılar
 * @param {Node[]} [p.ekAlanlar]     Onaydan önce doldurulacak alanlar (gerekçe gibi)
 * @param {Function} [p.hazirMi]     Ek alanlar doluysa true döner; değilse onay düğmesi kapalıdır
 * @param {string} p.rpc             Çağrılacak iş kuralı fonksiyonu
 * @param {Function} p.parametreler  () => parametre nesnesi (p_islem_kimligi dahil)
 * @param {Function} p.basari        (sonuc) => { baslik, metin, ek: Node[] }
 * @param {Function} [p.hataEki]     (hata) => Node[]  reddedilince eklenecek açıklama
 * @param {string} [p.onayMetni]     Onay düğmesinin metni
 * @param {boolean} [p.tehlikeli]    Onay düğmesi kırmızı olsun mu
 * @param {Function} [p.bitti]       (sonuc) => başarıdan sonra; "Yeni işlem" düğmesine basılınca
 * @param {string} [p.yeniMetni]     Başarıdan sonraki düğmenin metni (varsayılan "Yeni işlem")
 * @returns {Promise<object|null>}   başarılıysa işlemin sonucu, reddedildiyse { reddedildi: true }, vazgeçilirse null
 */
export function islemPenceresi(p) {
  return new Promise((coz) => {
    const ortu = h('div', { class: 'ortu' });
    const pencere = h('div', { class: 'alt-pencere', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pencere-basligi' });
    ortu.append(pencere);
    let durum = 'onay';
    let sonucDegeri = null;   // başarıda işlemin sonucu; retten sonra { reddedildi: true }; vazgeçilirse null
    let sorguZamani = null;
    const onceOdak = document.activeElement;

    function kapat() {
      clearTimeout(sorguZamani);
      window.removeEventListener('online', simdiSor);
      window.removeEventListener('hashchange', kapat);
      document.removeEventListener('keydown', tus);
      ortu.remove();
      document.body.classList.remove('pencere-acik');
      onceOdak?.focus?.();
      coz(sonucDegeri);
    }
    function tus(olay) {
      if (olay.key === 'Escape' && ['onay', 'hata', 'basari'].includes(durum)) kapat();
    }
    ortu.addEventListener('click', (olay) => { if (olay.target === ortu && durum === 'onay') kapat(); });

    function cerceve(...icerik) {
      // cocukEkle: false/null öğeler (koşullu uyarılar) metin olarak yazılmaz
      cocukEkle(bosalt(pencere), [h('div', { class: 'tutamak', 'aria-hidden': 'true' }), h('h2', { id: 'pencere-basligi' }, p.baslik), icerik]);
      pencere.querySelector('button')?.focus();
    }

    function ozetTablosu() {
      return h('dl', { class: 'ozet-tablosu anahtar-deger' }, p.ozet.flatMap(([k, v]) => [h('dt', null, k), h('dd', null, v)]));
    }

    // 1. Onay
    function onayCiz() {
      durum = 'onay';
      const onayla = h('button', { class: `dugme tam buyuk${p.tehlikeli ? ' tehlike' : ''}`, type: 'button', id: 'onayla' }, p.onayMetni || 'Onayla ve kaydet');
      const guncelle = () => { onayla.disabled = p.hazirMi ? !p.hazirMi() : false; };
      for (const alan of p.ekAlanlar || []) alan.addEventListener('input', guncelle);
      guncelle();
      onayla.addEventListener('click', kaydet);
      cerceve(
        h('p', { class: 'kucuk soluk' }, 'Kaydetmeden önce kontrol edin.'),
        ozetTablosu(),
        ...(p.uyarilar || []),
        ...(p.ekAlanlar || []),
        h('div', { class: 'yigin' }, onayla, h('button', { class: 'dugme ikincil tam', type: 'button', onclick: kapat }, 'Düzelt')));
      (p.ekAlanlar?.[0]?.querySelector?.('textarea, input') || onayla).focus();
    }

    // 2. Kayıt
    async function kaydet() {
      if (durum === 'kaydediliyor') return;
      durum = 'kaydediliyor';
      const parametreler = p.parametreler();
      cerceve(ozetTablosu(), h('button', { class: 'dugme tam buyuk', type: 'button', disabled: true }, h('span', { class: 'donme kucuk-donme', 'aria-hidden': 'true' }), 'Kaydediliyor…'));
      try {
        const sonuc = await islemCagir(p.rpc, parametreler);
        basariCiz(sonuc);
      } catch (hata) {
        if (hata.baglanti && parametreler.p_islem_kimligi) belirsizCiz(parametreler);
        else if (hata.baglanti) tekrarGuvenliCiz();
        else hataCiz(hata);
      }
    }

    // 3a. Başarı
    function basariCiz(sonuc) {
      durum = 'basari';
      sonucDegeri = sonuc;
      const b = p.basari(sonuc);
      cerceve(
        sonuc.tekrar
          ? durumKutusu('bilgi', 'Bu işlem zaten kaydedilmişti', 'Aynı işlem ikinci kez gönderildi; yeni kayıt oluşmadı. İlk kaydın sonucu aşağıda.')
          : durumKutusu('basari', b.baslik, b.metin),
        ...(b.ek || []),
        h('div', { class: 'dugme-grubu' },
          h('button', { class: 'dugme buyuk', type: 'button', id: 'yeni-islem', onclick: () => { kapat(); p.bitti?.(sonuc); } }, p.yeniMetni || 'Yeni işlem'),
          h('a', { class: 'dugme ikincil buyuk', href: '#/', onclick: () => kapat() }, 'Ana ekran')));
    }

    // 3b. Ret
    function hataCiz(hata) {
      durum = 'hata';
      sonucDegeri = { reddedildi: true, kod: hata.kod };
      const bilgi = hataBilgisi(hata);
      if (bilgi.kod === 'OTURUM' || bilgi.kod === 'S-14') {
        kapat();
        oturumuKapat(bilgi.kod === 'S-14' ? 'Hesabınız devre dışı. Depo sorumlusuyla görüşün.' : 'Oturumunuz sona erdi. Lütfen yeniden giriş yapın.');
        return;
      }
      cerceve(
        durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin),
        ...(p.hataEki?.(hata) || []),
        h('p', { class: 'kucuk soluk' }, 'İşlem kaydedilmedi; stok değişmedi.'),
        h('button', { class: 'dugme tam buyuk', type: 'button', id: 'duzelt', onclick: kapat }, 'Düzelt'));
    }

    // 3c. Belirsiz: işlem kimliğiyle sor (S-06)
    async function simdiSor() {
      clearTimeout(sorguZamani);
      if (durum !== 'belirsiz') return;
      try {
        const cevap = await oku(vt.rpc('islem_sorgula', { p_islem_kimligi: belirsizParametreler.p_islem_kimligi }));
        if (durum !== 'belirsiz') return;
        if (cevap.bulundu) basariCiz({ ...cevap.sonuc, tekrar: false });
        else kaydedilmediCiz();
      } catch {
        if (durum !== 'belirsiz') return;
        sorguZamani = setTimeout(simdiSor, SORGU_ARALIGI);
      }
    }
    let belirsizParametreler = null;
    function belirsizCiz(parametreler) {
      durum = 'belirsiz';
      belirsizParametreler = parametreler;
      cerceve(
        durumKutusu('belirsiz', 'Bağlantı kesildi', 'İşleminiz kaydedilmiş olabilir; kontrol ediliyor. İşlem yeniden gönderilmeyecek.'),
        h('div', { class: 'satir orta kucuk soluk' }, h('div', { class: 'donme kucuk-donme', 'aria-hidden': 'true' }), 'Bağlantı bekleniyor…'),
        h('button', { class: 'dugme ikincil tam', type: 'button', onclick: kapat }, 'Kapat, sonra kontrol ederim'),
        h('p', { class: 'cok-kucuk soluk' }, 'Kapatırsanız form açık kalır. Aynı formu yeniden gönderirseniz çift kayıt oluşmaz.'));
      window.addEventListener('online', simdiSor);
      sorguZamani = setTimeout(simdiSor, 1500);
    }
    function kaydedilmediCiz() {
      durum = 'hata';
      cerceve(
        durumKutusu('bilgi', 'İşlem kaydedilmedi', 'Bağlantı geri geldi; işlem veritabanına ulaşmamış. Tekrar göndermek güvenli: aynı işlem kimliği kullanıldığı için çift kayıt oluşmaz.'),
        h('div', { class: 'yigin' },
          h('button', { class: 'dugme tam buyuk', type: 'button', id: 'tekrar-gonder', onclick: () => { durum = 'onay'; kaydet(); } }, 'Tekrar gönder'),
          h('button', { class: 'dugme ikincil tam', type: 'button', onclick: kapat }, 'Vazgeç')));
    }

    // Yönetim işlemleri (ürün, raf, kritik seviye, kullanıcı, demo verisi) işlem kimliği
    // taşımaz; aynı istek tekrar gönderilince aynı son durumu üretir. Bağlantı koparsa
    // sorgulamaya gerek yoktur, tekrar göndermek güvenlidir.
    function tekrarGuvenliCiz() {
      durum = 'hata';
      cerceve(
        durumKutusu('belirsiz', 'Bağlantı kesildi', 'İşlem kaydedilmiş olabilir. Bu işlem tekrar gönderildiğinde aynı sonucu verir; bağlantı gelince tekrar gönderin.'),
        h('div', { class: 'yigin' },
          h('button', { class: 'dugme tam buyuk', type: 'button', id: 'tekrar-gonder', onclick: () => { durum = 'onay'; kaydet(); } }, 'Tekrar gönder'),
          h('button', { class: 'dugme ikincil tam', type: 'button', onclick: kapat }, 'Kapat')));
    }

    document.addEventListener('keydown', tus);
    // Pencere açıkken sayfa değişirse (geri tuşu gibi) pencere kapanır; karartı ekranda kalmaz
    window.addEventListener('hashchange', kapat);
    document.body.classList.add('pencere-acik');
    document.body.append(ortu);
    onayCiz();
  });
}

// Reddedilen çıkışta aynı depodaki diğer rafları gösterir (S-03)
export function digerRaflar(satirlar, birim) {
  if (!satirlar.length) return [];
  return [h('div', { class: 'kart' },
    h('p', { class: 'kalin' }, 'Bu depoda ürünün bulunduğu raflar'),
    h('ul', { class: 'liste' }, satirlar.map((r) => h('li', { class: 'satir-ayrik' }, h('span', null, `Raf ${r.raf_kod}`), h('span', { class: 'kalin sayi' }, miktarYaz(r.miktar, birim))))))];
}

// Gerekçe veya açıklama alanı (İK-14): onay penceresinin ekAlanlar'ına konur.
// zorunluysa en az 3 karakter yazılmadan onay düğmesi açılmaz (veritabanı da aynı kuralı uygular).
export function gerekceAlani({ id, etiket, zorunlu = true, ipucu = '' }) {
  const girdi = h('textarea', { class: 'metin-alani', id, rows: '2', maxlength: '300', required: zorunlu, placeholder: ipucu });
  const alan = h('div', { class: 'alan' },
    h('label', { for: id }, etiket, ' ', zorunlu ? h('span', { class: 'zorunlu-isareti', 'aria-hidden': 'true' }, '*') : h('span', { class: 'soluk kucuk' }, '(isteğe bağlı)')),
    girdi,
    zorunlu && h('p', { class: 'yardim' }, 'En az 3 karakter.'));
  return { alan, girdi, deger: () => girdi.value.trim(), dolu: () => girdi.value.trim().length >= 3 };
}
