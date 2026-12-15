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


def goruntu(sayfa, ad):
    if GORUNTU:
        sayfa.screenshot(path=str(GORUNTU / f'{ad}.png'), full_page=True)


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


def main():
    srv = sunucu()
    with sync_playwright() as p:
        tarayici = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        try:
            adim1(tarayici)
            adim2(tarayici)
        finally:
            tarayici.close()
            srv.shutdown()
    gecen = sum(1 for s in SONUCLAR if s[2])
    print(f'\nSonuç: {gecen}/{len(SONUCLAR)} geçti')
    sys.exit(0 if gecen == len(SONUCLAR) else 1)


if __name__ == '__main__':
    main()
