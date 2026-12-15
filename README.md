# Mobil Depo ve Stok Takip Sistemi

CENG 409 Sistem Analizi ve Tasarımı · 2026–2027 Güz dönem projesi · Pamukkale Üniversitesi Endüstri Mühendisliği

Örnek vaka: Denizli'de havlu ve bornoz üreten bir tekstil işletmesinin hammadde ve mamul depoları. Depo personeli ürünü kodu veya adıyla bulur; telefondan stok girişi, çıkışı, depolar ve raflar arası transfer, sayım ve stok sorgulama yapar. Depo sorumlusu hareketleri, kritik stokları ve sayım farklarını izler.

> Durum: geliştirme sürüyor. Bu dosya her adımda güncellenir.

## Bağlantılar

| | |
| --- | --- |
| Canlı uygulama | _(Vercel yayını sonrası eklenecek)_ |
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
| Arayüz | Mobil öncelikli web sayfası: HTML, CSS, JavaScript (derleme adımı yok) |
| Yayın | Vercel (GitHub'a her gönderimde otomatik yayın) |
| Geliştirme | Yapay zekâ destekli (Claude); kayıtlar `docs/ai-log.md` dosyasında |

## Klasör yapısı

```
app/              Arayüz dosyaları (HTML, CSS, JavaScript)
supabase/         Veritabanı kurulum dosyaları (tablolar, kurallar, RLS, örnek veri)
supabase/test/    Yerel veritabanı testleri (68 kural testi, 7 eşzamanlılık kontrolü)
docs/             Veri modeli, diyagramlar ve AI Development Log
```

## Kurulum ve çalıştırma

- Veritabanı: [supabase/README.md](supabase/README.md) (Supabase'e kurulum sırası ve yerel test)
- Veri modeli ve veri sözlüğü: [docs/veri-modeli.md](docs/veri-modeli.md)
- Arayüz: _(geliştirme adımları tamamlandıkça yazılacak)_

## Güvenlik notu

- Tarayıcıya giden tek anahtar Supabase'in publishable key'idir; GitHub'a konmaz, Vercel ortam değişkeninde tutulur.
- Tam yetkili secret key projede hiç kullanılmaz.
- Her tabloda Row Level Security açıktır; yetkiler veritabanında kontrol edilir.
