# Veritabanı kurulumu (Supabase)

Veri modeli ve kuralların açıklaması: [docs/veri-modeli.md](../docs/veri-modeli.md)

## Supabase'e kurulum

Dosyalar Supabase panelinde **SQL Editor**'da aşağıdaki sırayla çalıştırılır. Hepsi tekrar çalıştırılabilir; ikinci çalıştırma veriyi bozmaz.

| Sıra | Dosya | Ne yapar |
|---|---|---|
| 1 | `01_sema.sql` | 11 tablo, kısıtlar, silinemez hareket defteri, yeni kullanıcı profili tetikleyicisi |
| 2 | `02_kurallar.sql` | İş kuralı fonksiyonları: giriş, çıkış, transfer, sayım, ters kayıt, yönetim |
| 3 | `03_guvenlik.sql` | Satır düzeyinde güvenlik (RLS), ekranların okuduğu görünümler, yetkiler |
| 4 | `04_ana_veri.sql` | Depolar, raflar, ürün kartları (sentetik veri) |
| 5 | Panel: **Authentication > Users > Add user** | Üç demo kullanıcısı: `sorumlu@example.com`, `hammadde@example.com`, `mamul@example.com` ("Auto Confirm User" işaretli). Şifreleri kurulumu yapan kişi belirler; şifreler GitHub'a yazılmaz. |
| 6 | `05_demo_kullanicilar.sql` | Rolleri, depo yetkilerini ve açılış stoğunu yükler. Tekrar çalıştırmak demo verisini başlangıç durumuna döndürür. |

`test/` klasöründeki dosyalar Supabase'de **çalıştırılmaz**; yalnız yerel test içindir.

## Yerel test

PostgreSQL 16 kurulu bir bilgisayarda:

```bash
bash supabase/test/calistir.sh
```

Betik boş bir test veritabanı açar, Supabase'in rollerini taklit eder (`anon`, `authenticated`, süper kullanıcı olmayan proje sahibi) ve dosyaları Supabase'deki sırayla iki kez çalıştırır. Ardından 70 kural testini ve 7 eşzamanlılık kontrolünü koşar. Supabase, API isteklerinde WHERE koşulu olmayan UPDATE ve DELETE komutlarını engeller (pg_safeupdate); yerelde bu eklenti olmadığı için T26a testi fonksiyon gövdelerini bu kurala göre tarar. Bağlantı ayarları `PGHOST`, `PGPORT` ve `PGUSER` ortam değişkenleriyle değiştirilebilir.
