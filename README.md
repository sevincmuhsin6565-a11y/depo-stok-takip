# Mobil Depo ve Stok Takip Sistemi

CENG 409 Sistem Analizi ve Tasarımı · 2026–2027 Güz dönem projesi · Pamukkale Üniversitesi Endüstri Mühendisliği

Örnek vaka: Denizli'de havlu ve bornoz üreten bir tekstil işletmesinin hammadde ve mamul depoları. Depo personeli ürünü kodu veya adıyla bulur; telefondan stok girişi, çıkışı, depolar ve raflar arası transfer, sayım ve stok sorgulama yapar. Depo sorumlusu hareketleri, kritik stokları ve sayım farklarını izler.

> Durum: geliştirme sürüyor. Bu dosya her adımda güncellenir.

## Bağlantılar

| | |
| --- | --- |
| Canlı uygulama | https://depo-stok-takip-vert.vercel.app |
| Kaynak kod | https://github.com/sevincmuhsin6565-a11y/depo-stok-takip |

## Test hesapları

Yalnızca sentetik demo verisiyle çalışan hesaplardır; gerçek kişisel veri içermez.

| Rol | E-posta | Şifre |
| --- | --- | --- |
| Depo personeli | _(eklenecek)_ | _(eklenecek)_ |
| Depo sorumlusu | _(eklenecek)_ | _(eklenecek)_ |

## Kullanılan teknoloji

| Parça | Seçim |
| --- | --- |
| Veritabanı, kullanıcı girişi, yetki | Supabase (PostgreSQL, Auth, Row Level Security) |
| İş kuralları | PostgreSQL fonksiyonları (stok kontrolü, transfer, sayım onayı) |
| Arayüz | Mobil öncelikli web sayfası: HTML, CSS, JavaScript modülleri (çerçeve yok); Supabase istemcisi supabase-js 2.120.0 |
| Yayın | Vercel (GitHub'a her gönderimde otomatik yayın) |
| Geliştirme | Yapay zekâ destekli (Claude); kayıtlar `docs/ai-log.md` dosyasında |

## Klasör yapısı

```
app/              Arayüz: index.html, css/, js/ (ekranlar js/ekranlar/ altında)
scripts/          Yayın sırasında app/config.js dosyasını ortam değişkenlerinden üreten betik
supabase/         Veritabanı kurulum dosyaları (tablolar, kurallar, RLS, örnek veri)
supabase/test/    Yerel veritabanı testleri (68 kural testi, 7 eşzamanlılık kontrolü)
test/arayuz/      Tarayıcıda çalışan arayüz testleri (sahte veri katmanıyla)
docs/             Veri modeli, diyagramlar, test çıktıları ve AI Development Log
vercel.json       Yayın ayarları ve güvenlik başlıkları (CSP)
```

## Kurulum ve çalıştırma

- Veritabanı: [supabase/README.md](supabase/README.md) (Supabase'e kurulum sırası ve yerel test)
- Veri modeli ve veri sözlüğü: [docs/veri-modeli.md](docs/veri-modeli.md)

### Arayüzün yayını (Vercel)

1. Vercel'de bu GitHub deposunu içe aktarın. Ayarlar `vercel.json` dosyasından okunur: derleme komutu `node scripts/config-olustur.mjs`, yayın klasörü `app`.
2. **Settings > Environment Variables** bölümüne iki değişken ekleyin:
   - `SUPABASE_URL` = `https://<proje-kodu>.supabase.co`
   - `SUPABASE_PUBLISHABLE_KEY` = Supabase > Project Settings > API Keys > **Publishable key** (`sb_publishable_...`)
3. Derleme bu değerlerden `app/config.js` dosyasını üretir. Değerler GitHub'a girmez. Secret key (`sb_secret_...`) girilirse derleme bilerek durur.

GitHub'a yapılan her gönderimden sonra Vercel siteyi yeniden derler ve yayınlar.

### Yerelde çalıştırma

`app/config.ornek.js` dosyasını `app/config.js` adıyla kopyalayıp değerleri doldurun. Sonra `app` klasörünü herhangi bir statik sunucuyla açın, örneğin `npx serve app` ya da `python -m http.server -d app 8080`.

### Arayüz testleri

```bash
python3 test/arayuz/arayuz_testi.py --ekran-goruntusu /tmp/ekranlar
```

Testler uygulamayı Chrome'da 360 px genişlikte açar. Supabase'in yerine bellekte çalışan sahte bir veri katmanı (`test/arayuz/sahte-supabase.js`) kullanılır. Yerel sunucu, `vercel.json`'daki güvenlik başlıklarını aynen gönderir. Python Playwright ve Chrome gerekir.

## Güvenlik notu

- Tarayıcıya giden tek anahtar Supabase'in publishable key'idir; GitHub'a konmaz, Vercel ortam değişkeninde tutulur.
- Tam yetkili secret key projede hiç kullanılmaz.
- Her tabloda Row Level Security açıktır; yetkiler veritabanında kontrol edilir.
