"""Arayüz testleri (yerel). Uygulamayı gerçek bir tarayıcıda, telefon genişliğinde açar.

Supabase yerine test/arayuz/sahte-supabase.js kullanılır (bellekte, demo verisiyle).
Yerel sunucu, vercel.json'daki güvenlik başlıklarını (CSP dahil) aynen gönderir;
böylece yayında engellenecek bir kod burada da hata verir.

Çalıştırma:  python3 test/arayuz/arayuz_testi.py [--ekran-goruntusu KLASOR]
"""
import json
import sys
import threading
import functools
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path

from playwright.sync_api import sync_playwright

KOK = Path(__file__).resolve().parents[2]
APP = KOK / 'app'
SAHTE = (KOK / 'test' / 'arayuz' / 'sahte-supabase.js').read_text(encoding='utf-8')
VERCEL = json.loads((KOK / 'vercel.json').read_text(encoding='utf-8'))
BASLIKLAR = {b['key']: b['value'] for kural in VERCEL['headers'] if kural['source'] == '/(.*)' for b in kural['headers']}
CDN = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.0/dist/umd/supabase.js'
PORT = 8765
SIFRE = 'yerel-test'  # sahte-supabase.js içindeki test şifresi; gerçek hesaplarla ilgisi yok

GORUNTU = None
if '--ekran-goruntusu' in sys.argv:
    GORUNTU = Path(sys.argv[sys.argv.index('--ekran-goruntusu') + 1])
    GORUNTU.mkdir(parents=True, exist_ok=True)


class Isleyici(SimpleHTTPRequestHandler):
    def end_headers(self):
        for k, v in BASLIKLAR.items():
            self.send_header(k, v)
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *args):
        pass


def sunucu():
    s = ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Isleyici, directory=str(APP)))
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


SONUCLAR = []


def kontrol(kod, aciklama, kosul, ayrinti=''):
    SONUCLAR.append((kod, aciklama, bool(kosul), ayrinti))
    print(f"  {'GEÇTİ' if kosul else 'KALDI'}  {kod}  {aciklama}" + ('' if kosul else f'  [{ayrinti}]'))


def goruntu(sayfa, ad, tam=True):
    if GORUNTU:
        # Pencere açıkken yalnız görünen alan alınır (tam sayfa görüntüsü sabit öğeleri yanlış yere koyar)
        tam = tam and not sayfa.locator('[role=dialog]').count()
        sayfa.screenshot(path=str(GORUNTU / f'{ad}.png'), full_page=tam)


def yeni_sayfa(tarayici, hatalar):
    baglam = tarayici.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=2, locale='tr-TR', is_mobile=True, has_touch=True)
    sayfa = baglam.new_page()
    sayfa.route(CDN, lambda r: r.fulfill(status=200, content_type='application/javascript', body=SAHTE))
    sayfa.route('**/config.js', lambda r: r.fulfill(status=200, content_type='application/javascript',
                                                     body="window.UYGULAMA_AYAR={supabaseUrl:'https://ornek.supabase.co',supabaseAnahtar:'sb_publishable_test',surum:'test'};"))
    sayfa.on('console', lambda m: m.type == 'error' and hatalar.append(m.text))
    sayfa.on('pageerror', lambda e: hatalar.append(str(e)))
    return sayfa


def giris(sayfa, eposta, sifre=SIFRE):
    sayfa.goto(f'http://127.0.0.1:{PORT}/#/')
    sayfa.fill('#eposta', eposta)
    sayfa.fill('#sifre', sifre)
    sayfa.click('button[type=submit]')


def yatay_kaydirma_yok(sayfa):
    return sayfa.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1')


def adim1(tarayici):
    print('Adım 1 · İskelet, giriş ve ana ekran')
    hatalar = []
    s = yeni_sayfa(tarayici, hatalar)
    s.goto(f'http://127.0.0.1:{PORT}/')
    s.wait_for_selector('#eposta')
    goruntu(s, '01-giris')
    kontrol('A1-01', 'Giriş ekranı açılıyor (E-01)', s.is_visible('text=Örnek Tekstil Depo'))

    giris(s, 'hammadde@example.com', 'yanlis-sifre')
    s.wait_for_selector('.durum.hata')
    kontrol('A1-02', 'Yanlış şifrede hangi alanın yanlış olduğu söylenmez (G-01)', s.is_visible('text=E-posta veya şifre hatalı.'))

    s.fill('#sifre', SIFRE)
    s.click('button[type=submit]')
    s.wait_for_selector('text=Merhaba, Ayşe')
    kontrol('A1-03', 'Personel girişi ana ekranı açar, rolü gösterir', s.is_visible('text=Depo personeli'))
    secenekler = s.eval_on_selector_all('#depo-secimi option', 'els => els.map(e => e.textContent)')
    kontrol('A1-04', 'Ayşe yalnız yetkili depolarını görür: MRK, URT (G-02, S-12)', secenekler == ['MRK · Merkez Hammadde Deposu', 'URT · Üretim Ara Deposu'], secenekler)
    kontrol('A1-05', 'MRK seçiliyken kritik stok uyarısı yok', not s.is_visible('text=Kritik seviyenin altında'))
    kontrol('A1-06', 'Alt menüde personel için Panel yok (S-11)', s.locator('.alt-menu a').count() == 3)
    kontrol('A1-07', '360 px genişlikte yatay kaydırma yok (K-01)', yatay_kaydirma_yok(s))
    goruntu(s, '02-ana-ayse-mrk')

    s.select_option('#depo-secimi', label='URT · Üretim Ara Deposu')
    s.wait_for_selector('text=Kritik seviyenin altında 1 ürün')
    kontrol('A1-08', 'URT seçilince BY-001 kritik uyarısı çıkar: 60 / 80 kg (G-10)', s.is_visible('text=URT: 60 kg / eşik 80 kg'))
    goruntu(s, '03-ana-ayse-urt')

    s.reload()
    s.wait_for_selector('text=Merhaba, Ayşe')
    kontrol('A1-09', 'Sayfa yenilenince oturum ve depo seçimi korunur', s.input_value('#depo-secimi') == 'd-URT')

    s.click('[aria-label="Oturumu kapat"]')
    s.wait_for_selector('#eposta')
    kontrol('A1-10', 'Oturum kapatılınca giriş ekranına dönülür', s.is_visible('text=Giriş yap'))

    giris(s, 'sorumlu@example.com')
    s.wait_for_selector('text=Merhaba, Selin')
    kontrol('A1-11', 'Sorumlu için Panel menüde ve "Tüm depolar" seçeneği var', s.locator('.alt-menu a').count() == 4 and s.input_value('#depo-secimi') == '')
    kontrol('A1-12', 'Tüm depolarda kritik uyarısı görünür', s.is_visible('text=Kritik seviyenin altında 1 ürün'))
    goruntu(s, '04-ana-selin')

    s.goto(f'http://127.0.0.1:{PORT}/#/yok-boyle-bir-sayfa')
    s.wait_for_selector('text=Sayfa bulunamadı')
    kontrol('A1-13', 'Bilinmeyen adreste "Sayfa bulunamadı" gösterilir', True)

    kontrol('A1-14', 'Tarayıcı konsolunda hata yok (CSP dahil)', not hatalar, hatalar[:3])
    s.context.close()


def adim2(tarayici):
    print('Adım 2 · Arama, ürün kartı, hareket geçmişi')
    hatalar = []
    s = yeni_sayfa(tarayici, hatalar)
    giris(s, 'mamul@example.com')
    s.wait_for_selector('text=Merhaba, Mehmet')

    s.goto(f'http://127.0.0.1:{PORT}/#/ara')
    s.wait_for_selector('text=Tüm ürünler')
    kontrol('A2-01', 'Arama ekranı boşken tüm ürünleri listeler (E-03)', s.locator('.liste-baglanti').count() == 7)
    s.fill('#arama', 'havlu')
    s.wait_for_selector('text=2 sonuç')
    adlar = s.eval_on_selector_all('.liste-baglanti .ad', 'els => els.map(e => e.textContent)')
    kontrol('A2-02', '"havlu" yazınca HV-001 ve HV-002 listelenir (G-03)', adlar == ['HV-001 · Havlu 50×90, beyaz', 'HV-002 · Havlu 70×140, lacivert'], adlar)
    s.fill('#arama', 'IPLIK')
    s.wait_for_selector('text=1 sonuç')
    kontrol('A2-03', 'Büyük harf ve Türkçe karakter sonucu değiştirmez: "IPLIK" → IP-001 (G-03)', s.is_visible('text=IP-001 · Pamuk iplik Ne 20/1'))
    s.fill('#arama', 'xyz')
    s.wait_for_selector('text=için ürün bulunamadı')
    kontrol('A2-04', 'Sonuç yoksa "bulunamadı" mesajı çıkar (G-03)', True)
    s.fill('#arama', 'bornoz')
    s.wait_for_selector('text=2 sonuç')
    kontrol('A2-05', 'Pasif ürün "Pasif" etiketiyle listelenir (S-13)', s.locator('.rozet.pasif').count() == 1)
    goruntu(s, '05-arama')

    s.goto(f'http://127.0.0.1:{PORT}/#/urun/HV-002')
    s.wait_for_selector('text=MAM · Mamul ve Sevkiyat Deposu')
    metin = s.inner_text('.ekran')
    kontrol('A2-06', 'Ürün kartı: depo toplamı, kritik seviye ve raf miktarı görünür (G-04)', '230 adet' in metin and '200 adet' in metin and 'Raf M-03' in metin, metin[:200])
    kontrol('A2-07', 'Ürün kartında paket bilgisi: 1 koli = 12 adet', '1 koli = 12 adet' in metin)
    kontrol('A2-08', 'Aktif üründe işlem düğmeleri ürünü seçili açar', s.get_attribute('a[href^="#/islem/cikis"]', 'href') == '#/islem/cikis?urun=HV-002')
    kontrol('A2-09', 'Son hareketlerde açılış girişi görünür', 'Giriş · #' in metin)
    goruntu(s, '06-urun-karti')

    s.goto(f'http://127.0.0.1:{PORT}/#/urun/BR-002')
    s.wait_for_selector('text=Bu ürün kullanım dışı (pasif)')
    kontrol('A2-10', 'Pasif üründe işlem düğmeleri yok, nedeni yazılı (S-13)', s.locator('a[href^="#/islem/"]').count() == 0)

    s.goto(f'http://127.0.0.1:{PORT}/#/gecmis')
    s.wait_for_selector('text=Hareket geçmişi')
    s.wait_for_selector('.liste li')
    kontrol('A2-11', 'Mehmet yalnız URT ve MAM hareketlerini görür (İK-06)', 'MRK' not in s.inner_text('.liste'))
    s.click('summary')
    s.select_option('#f-urun', label='HV-001 · Havlu 50×90, beyaz')
    s.wait_for_selector('text=2 hareket')
    kontrol('A2-12', 'Ürün filtresi çalışır: HV-001 için 2 açılış hareketi (G-09)', True)
    s.select_option('#f-tur', label='Çıkış')
    s.wait_for_selector('text=Bu filtrelere uyan hareket yok.')
    kontrol('A2-13', 'Tür filtresi çalışır; sonuç yoksa bilgi verilir', True)
    kontrol('A2-14', 'Personelde "Ters kayıt" düğmesi yok (S-11)', s.locator('button:has-text("Ters kayıt")').count() == 0)
    kontrol('A2-15', 'Geçmiş ekranında yatay kaydırma yok (K-01)', yatay_kaydirma_yok(s))
    goruntu(s, '07-gecmis')

    s.click('[aria-label="Oturumu kapat"]')
    giris(s, 'hammadde@example.com')
    s.wait_for_selector('text=Merhaba, Ayşe')
    s.goto(f'http://127.0.0.1:{PORT}/#/urun/HV-001')
    s.wait_for_selector('text=Yetkili olduğunuz depolarda bu ürüne ait kayıt yok.')
    kontrol('A2-16', 'Ayşe, yetkisi olmayan MAM deposundaki HV-001 stoğunu görmez (İK-06)', True)

    kontrol('A2-17', 'Tarayıcı konsolunda hata yok', not hatalar, hatalar[:3])
    s.context.close()


def bekle_kosul(s, ifade, sure=8.0):
    """CSP sayfada kod değerlendirmeyi yasakladığı için wait_for_function yerine Python tarafında yoklama"""
    import time
    bitis = time.time() + sure
    while time.time() < bitis:
        if s.evaluate(ifade):
            return True
        time.sleep(0.1)
    raise TimeoutError(f'Koşul gerçekleşmedi: {ifade}')


def form_doldur(s, miktar=None, birim=None, neden=None, belge=None, raf=None):
    if raf is not None:
        bekle_kosul(s, f"[...document.querySelectorAll('#raf option')].some(o => o.textContent.startsWith('{raf}'))")
        deger = s.eval_on_selector('#raf', f"el => [...el.options].find(o => o.textContent.startsWith('{raf}')).value")
        s.select_option('#raf', deger)
    if birim is not None:
        s.select_option('#birim', birim)
    if miktar is not None:
        s.fill('#miktar', miktar)
    if neden is not None:
        s.select_option('#neden', neden)
    if belge is not None:
        s.fill('#belge', belge)


def rpc_sayisi(s, ad):
    return s.evaluate(f"SAHTE.cagrilar.filter(c => c.tur === 'rpc' && c.ad === '{ad}').length")


def adim3(tarayici):
    print('Adım 3 · Stok giriş ve çıkışı, onay penceresi')
    hatalar = []
    s = yeni_sayfa(tarayici, hatalar)
    giris(s, 'hammadde@example.com')
    s.wait_for_selector('text=Merhaba, Ayşe')

    s.goto(f'http://127.0.0.1:{PORT}/#/islem/cikis?urun=AM-001')
    s.wait_for_selector('text=AM-001 · Karton koli 60×40×40')
    s.wait_for_selector('#raf:not([disabled])')
    raflar = s.eval_on_selector_all('#raf option', 'els => els.map(e => e.textContent)')
    kontrol('A3-01', 'Çıkışta yalnız ürünün bulunduğu raflar miktarlarıyla listelenir', raflar == ['Raf seçin', 'A-03 · 40 adet', 'B-02 · 1.000 adet'], raflar)

    form_doldur(s, raf='A-03', miktar='2,5')
    kontrol('A3-02', 'Adetli üründe ondalık miktar: hata metni ve Kaydet kapalı (S-02)', s.is_visible('text=Bu ürün adetle sayılır; tam sayı girin.') and s.is_disabled('#kaydet'))
    form_doldur(s, miktar='0')
    kontrol('A3-03', 'Sıfır miktar reddedilir (S-02)', s.is_visible("text=Miktar 0'dan büyük olmalı."))
    form_doldur(s, birim='paket', miktar='2')
    kontrol('A3-04', 'Paket birimi seçilince dönüşüm görünür: "2 paket = 100 adet" (S-01)', s.is_visible('text=2 paket = 100 adet olarak kaydedilecek'))
    form_doldur(s, birim='adet', miktar='60', neden='sevkiyat')
    kontrol('A3-05', 'Sevkiyatta belge numarası zorunlu; yazılmadan Kaydet kapalı (İK-14)', s.is_disabled('#kaydet') and s.is_visible('text=belge numarası yazın'))
    form_doldur(s, neden='uretime', belge='IE-1001')
    kontrol('A3-06', 'Raftaki miktardan fazla çıkışta uyarı görünür, Kaydet açık (asıl kontrol veritabanında)', s.is_visible('text=A-03 rafında 40 adet var') and s.is_enabled('#kaydet'))
    goruntu(s, '08-cikis-formu')

    s.click('#kaydet')
    s.wait_for_selector('[role=dialog] >> text=Kaydetmeden önce kontrol edin.')
    ozet = s.inner_text('[role=dialog]')
    kontrol('A3-07', 'Onay özeti ürün, raf, miktar, neden ve belgeyi gösterir (E-11)', all(x in ozet for x in ['AM-001', 'MRK / A-03', '60 adet', 'Üretime', 'IE-1001']), ozet[:160])
    goruntu(s, '09-onay-ozeti')
    s.click('#onayla')
    s.wait_for_selector('text=Yetersiz stok')
    kontrol('A3-08', 'Stoktan fazla çıkış veritabanında reddedilir, mevcut miktar yazılır (S-03)', s.is_visible('text=Yetersiz stok: A-03 rafında 40 adet var, 60 adet istendi.'))
    s.wait_for_selector('text=Bu depoda ürünün bulunduğu raflar')
    kontrol('A3-09', 'Reddedilen çıkışta diğer raflar listelenir (S-03)', s.is_visible('[role=dialog] >> text=Raf B-02'))
    goruntu(s, '10-yetersiz-stok')

    s.click('#duzelt')
    form_doldur(s, miktar='10')
    s.click('#kaydet')
    s.wait_for_selector('#onayla')
    s.dblclick('#onayla')
    s.wait_for_selector('text=Kaydedildi · Hareket No')
    kontrol('A3-10', 'Başarılı çıkış: hareket numarası ve raftaki yeni miktar (G-06)', s.is_visible('text=A-03 rafında şimdi 30 adet var.'))
    kontrol('A3-11', 'Onaya çift dokunma tek istek gönderir (S-05)', rpc_sayisi(s, 'stok_cikis') == 2, rpc_sayisi(s, 'stok_cikis'))
    goruntu(s, '11-basarili-cikis')

    s.click('#yeni-islem')
    s.wait_for_selector('#kaydet')
    form_doldur(s, raf='A-03', miktar='5', neden='uretime', belge='IE-1002')
    s.evaluate('SAHTE.yanitKaybi = 1')
    s.click('#kaydet')
    s.click('#onayla')
    s.wait_for_selector('text=Bağlantı kesildi')
    goruntu(s, '12-baglanti-kesildi')
    s.wait_for_selector('text=Kaydedildi · Hareket No', timeout=10000)
    kontrol('A3-12', 'Yanıt kaybolunca işlem kimliğiyle sorulur ve "kaydedildi" gösterilir (S-06)', s.is_visible('text=A-03 rafında şimdi 25 adet var.'))
    kontrol('A3-13', 'Yanıt kaybında işlem yeniden gönderilmez: tek kayıt (S-06, İK-03)', rpc_sayisi(s, 'stok_cikis') == 3 and rpc_sayisi(s, 'islem_sorgula') >= 1)

    s.click('#yeni-islem')
    s.wait_for_selector('#kaydet')
    form_doldur(s, raf='A-03', miktar='5', neden='uretime', belge='IE-1003')
    s.evaluate('SAHTE.kopacak = 1')
    s.click('#kaydet')
    s.click('#onayla')
    s.wait_for_selector('text=İşlem kaydedilmedi', timeout=10000)
    kontrol('A3-14', 'İstek sunucuya ulaşmadıysa "kaydedilmedi, tekrar göndermek güvenli" denir (S-06)', s.is_visible('#tekrar-gonder'))
    s.click('#tekrar-gonder')
    s.wait_for_selector('text=Kaydedildi · Hareket No')
    kontrol('A3-15', 'Tekrar gönderilince aynı işlem kimliğiyle kaydedilir: A-03 → 20 adet', s.is_visible('text=A-03 rafında şimdi 20 adet var.'))

    s.goto(f'http://127.0.0.1:{PORT}/#/islem/giris?urun=IP-001')
    s.wait_for_selector('text=IP-001 · Pamuk iplik Ne 20/1')
    form_doldur(s, raf='A-04', birim='çuval', miktar='2', neden='tedarik')
    kontrol('A3-16', 'Tedarik girişinde irsaliye zorunlu (İK-14)', s.is_disabled('#kaydet'))
    form_doldur(s, belge='IRS-2001')
    s.click('#kaydet')
    s.click('#onayla')
    s.wait_for_selector('text=Kaydedildi · Hareket No')
    kontrol('A3-17', 'Giriş: 2 çuval = 50 kg kaydedilir (G-05, İK-05)', s.is_visible('text=A-04 rafında şimdi 50 kg var.'))
    goruntu(s, '13-basarili-giris')

    s.goto(f'http://127.0.0.1:{PORT}/#/islem/cikis?urun=BR-002')
    s.wait_for_selector('text=Bu ürün kullanım dışı (pasif)')
    kontrol('A3-18', 'Pasif ürünle işlem formu açılmaz, nedeni yazılır (S-13)', s.is_disabled('#kaydet'))
    kontrol('A3-19', 'Formda yatay kaydırma yok (K-01)', yatay_kaydirma_yok(s))

    s.click('[aria-label="Oturumu kapat"]')
    giris(s, 'mamul@example.com')
    s.wait_for_selector('text=Merhaba, Mehmet')
    s.goto(f'http://127.0.0.1:{PORT}/#/islem/cikis?urun=HV-002')
    s.wait_for_selector('text=HV-002 · Havlu 70×140, lacivert')
    s.select_option('#depo', label='MAM · Mamul ve Sevkiyat Deposu')
    form_doldur(s, raf='M-03', miktar='50', neden='sevkiyat', belge='SVK-3001')
    s.click('#kaydet')
    s.click('#onayla')
    s.wait_for_selector('text=Kritik seviyenin altında')
    kontrol('A3-20', 'Kritik seviyenin altına düşüren çıkış kaydedilir, uyarı verilir: 180 / 200 (S-07)', s.is_visible('text=Kaydedildi · Hareket No') and s.is_visible('text=MAM deposunda HV-002 stoğu 180 adet; eşik 200 adet.'))
    goruntu(s, '14-kritik-uyari')

    kontrol('A3-21', 'Tarayıcı konsolunda beklenmeyen hata yok', not [x for x in hatalar if 'Beklenmeyen' in x or 'Uncaught' in x or 'TypeError' in x], hatalar[:3])
    s.context.close()


def main():
    srv = sunucu()
    with sync_playwright() as p:
        tarayici = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        try:
            adim1(tarayici)
            adim2(tarayici)
            adim3(tarayici)
        finally:
            tarayici.close()
            srv.shutdown()
    gecen = sum(1 for s in SONUCLAR if s[2])
    print(f'\nSonuç: {gecen}/{len(SONUCLAR)} geçti')
    sys.exit(0 if gecen == len(SONUCLAR) else 1)


if __name__ == '__main__':
    main()
