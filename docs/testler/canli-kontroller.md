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
| 15.12.2026 | cd7ea4e | Arama: boşken 7 ürün; "havlu" 2 sonuç (G-03) | Geçti |
| 15.12.2026 | cd7ea4e | Arama: "IPLIK" → IP-001 (Türkçe harf ve büyük-küçük harf farkı yok) | Geçti |
| 15.12.2026 | cd7ea4e | Arama: "%" hiçbir şey döndürmez (özel karakter etkisiz) | Geçti |
| 15.12.2026 | cd7ea4e | Arama: "BORNOZ" → BR-001 ve "Pasif" etiketli BR-002 (S-13) | Geçti |
| 15.12.2026 | cd7ea4e | Ürün kartı IP-001 (Ayşe): MRK 2.250 kg (A-01 1.500, A-02 750; eşik 500), URT 200 kg (H-01; eşik 100) (G-04) | Geçti |
| 15.12.2026 | cd7ea4e | Hareket geçmişi (Ayşe, URT): 3 açılış hareketi, yeniden eskiye (G-09) | Geçti |
| 15.12.2026 | ec3b228 | Ayşe: MRK / A-03'ten 60 adet AM-001 çıkışı (rafta 40) (S-03) | Veritabanı reddetti: "Yetersiz stok: A-03 rafında 40 adet var, 60 adet istendi." Diğer raflar listelendi (A-03 40, B-02 1.000); stok değişmedi |
| 15.12.2026 | ec3b228 | Aynı formda 10 adet; onay düğmesine çift tıklama (G-06, S-05) | Tek kayıt: Hareket No 13, "A-03 rafında şimdi 30 adet var." Geçmişte yalnız #13 var |
| 15.12.2026 | ec3b228 | Yayından önce açılmış sekme | Yeni ekranlar yüklendi ama eski CSS bellekte kaldı; sayfa yenilenince düzeldi. 4. adımda modül yüklenemezse sayfanın bir kez kendiliğinden yenilenmesi eklendi |
| 15.12.2026 | df28c3e | Ayşe: IP-001 raf transferi MRK / A-01 → A-04, 4 çuval (G-07) | "Taşındı · Hareket No 14 · A-01: 1.400 kg kaldı · A-04: 100 kg oldu." Hedef listesinde A-01 yoktu (S-08) |
| 15.12.2026 | df28c3e | Ayşe: depo transferi MRK / A-01 → URT, 100 kg (G-08) | "Gönderildi · Transfer No 1 · 100 kg yolda (URT). A-01 rafında 1.300 kg kaldı." Hedef depo listesi: MAM, URT |
| 15.12.2026 | df28c3e | Ayşe'nin URT yetkisi var; kendi gönderdiği transferi teslim alabilir mi? (İK-07, S-09) | Hayır: ana ekranda "teslim bekleyen" kartı yok; Gelen transferler ekranında transfer "Gönderdiğim" bölümünde, Teslim al düğmesi yok |
| 15.12.2026 | df28c3e | Ayşe: kör sayım MRK / A-04, sayılan 95 kg (G-11, S-10) | Raf listesinde ve onayda sistem miktarı görünmedi. Kayıttan sonra: sistem 100, sayılan 95, fark −5 kg; "Depo sorumlusunun onayını bekliyor", stok değişmedi (Sayım No 1) |

