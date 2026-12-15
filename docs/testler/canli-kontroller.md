# Canlı uygulamada yapılan kontroller

Adres: https://depo-stok-takip-vert.vercel.app · Her kontrol, yayındaki sürüm (commit kodu) ile birlikte kaydedilir.

| Tarih | Sürüm | Kontrol | Sonuç |
|---|---|---|---|
| 15.12.2026 | c629975 | Sayfa açılıyor; CSP ve `X-Content-Type-Options: nosniff` başlıkları geliyor | Geçti |
| 15.12.2026 | c629975 | `config.js`: doğru Supabase adresi; anahtar türü publishable | Geçti |
| 15.12.2026 | c629975 | Giriş yapmadan `depo` tablosunu okuma (K-04) | Reddedildi: 42501 permission denied for table depo |
| 15.12.2026 | c629975 | Giriş yapmadan `stok_cikis` fonksiyonunu çağırma (K-04) | Reddedildi: 42501 permission denied for function stok_cikis |
| 15.12.2026 | c629975 | Ayşe (personel) ile giriş: depo listesi (G-02, S-12) | Yalnız MRK ve URT |
| 15.12.2026 | c629975 | Ayşe: alt menüde Panel yok (S-11) | Geçti |
| 15.12.2026 | c629975 | URT seçilince kritik uyarısı (G-10) | BY-001 · URT: 60 kg / eşik 80 kg |
| 15.12.2026 | c629975 | Yatay kaydırma yok (K-01) | Geçti |
