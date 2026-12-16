# K-05 · Anahtar ve şifre taraması

**Tarih:** 15.12.2026 · **Kapsam:** GitHub'daki deponun bütün geçmişi (11 commit, `eb1681e` dahil), her commit'teki her dosya sürümü.

**Sonuç: Geçti.** Depoda hiçbir anahtar, şifre ya da bağlantı dizesi yok.

| Aranan | Kalıp | Bulunan |
| --- | --- | --- |
| Supabase secret key | `sb_secret_…` | 0 |
| Supabase publishable key | `sb_publishable_…` | 0 (yalnız derlemede, Vercel ortam değişkeninden üretilir) |
| Eski tip JWT anahtarı (anon / service_role) | `eyJ….…` | 0 |
| service_role adı | `service_role`, `SUPABASE_SERVICE` | 0 |
| Proje adresi | `<20 harf>.supabase.co` | 0 |
| Veritabanı bağlantı dizesi | `postgres://kullanıcı:şifre@…` | 0 |
| Şifre ataması | `password = "…"`, `sifre = "…"` | 3: hepsi sahte test katmanının `yerel-test` değeri (`test/arayuz/`); gerçek hesaplarla ilgisi yok |
| Hassas dosya adı | `.env`, `config.js`, `*.pem`, `*.key`, `secret`, `credential` | 0 (`app/config.js` `.gitignore`'da) |

Komut: `git log -p --all | grep -cE '<kalıp>'` ve `git log --all --name-only`.

Tarayıcıya giden kod: yayındaki `config.js` yalnız publishable key içerir (canlı kontrol, sürüm c629975). Derleme betiği (`scripts/config-olustur.mjs`) secret key girilirse derlemeyi durdurur. Günlük kontrol işi (`.github/workflows/gunluk-kontrol.yml`) anahtarı depodan değil yayındaki `config.js`'ten okur.
