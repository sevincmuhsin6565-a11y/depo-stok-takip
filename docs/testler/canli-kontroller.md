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
| 15.12.2026 | 4451ee2 | Selin (sorumlu) paneli (E-09) | Kritik stok 1, bekleyen sayım 1, yoldaki transfer 1, bugünkü hareket 15; hepsi veritabanıyla tutarlı |
| 15.12.2026 | 4451ee2 | Selin: Ayşe'nin sayımını onaylama, A-04 fark −5 kg (G-12, İK-10) | Onay penceresinde "100 kg → 95 kg". "Onaylandı · Hareket No 16 · A-04 rafında şimdi 95 kg var." |
| 15.12.2026 | 4451ee2 | Selin: Transfer No 1'i iptal etme (İK-08, İK-09) | Gerekçe yazılmadan düğme kapalı. "İptal edildi · 100 kg A-01 rafına geri döndü; rafta şimdi 1.400 kg var." |
| 15.12.2026 | 4451ee2 | Selin: #13 çıkışına ters kayıt (G-14, İK-11) | "Düzeltildi · Hareket No 18 · A-03 rafına 10 adet eklendi." Geçmişte #13 "Düzeltildi", #18 "#13 için"; ikinci ters kayıt düğmesi yok |
| 15.12.2026 | 4451ee2 | Yönetim: kullanıcı listesi ve raf durumları (G-17, S-13) | Üç kullanıcı, rolleri ve depoları doğru. Stoklu rafların "Pasife al" düğmesi kapalı |
| 15.12.2026 | 4451ee2 | Yönetim: demo verisini sıfırla (G-18) | **Kaldı:** "UPDATE requires a WHERE clause". Supabase, API isteklerinde WHERE koşulsuz UPDATE/DELETE'i engelliyor (pg_safeupdate). İşlem tek parça olduğu için geri alındı; veri değişmedi. Fonksiyon düzeltildi, yerel teste bu kuralı tarayan T26a eklendi |
| 15.12.2026 | 4451ee2 + veritabanı düzeltmesi | Düzeltilmiş `ic.demo_yukle` Supabase SQL Editor'de çalıştırıldı (öğrenci değişikliği okuyup onayladı); yeni tanım `pg_proc` sorgusuyla doğrulandı | Geçti |
| 15.12.2026 | 4451ee2 + veritabanı düzeltmesi | Yönetim: demo verisini sıfırla, ikinci deneme (G-18) | "Demo verisi yüklendi · 12 açılış hareketi". Panel: bekleyen sayım 0, yoldaki transfer 0, bugünkü hareket 12. AM-001: A-03 40, B-02 1.000, H-03 10 adet |
| 15.12.2026 | b16dc40 + veritabanı | `saglik_kontrolu()` Supabase SQL Editor'de eklendi (öğrenci SQL'i okuyup onayladı). Yetki sorgusu: ziyaretçinin (anon) çağırabildiği fonksiyonlar yalnız `saglik_kontrolu`, tablo yetkisi 0; giriş yapmış kullanıcının 19 fonksiyonu var (K-04, K-07) | Geçti |
| 15.12.2026 | b16dc40 + veritabanı | GitHub Actions'ın yapacağı isteğin aynısı (oturum yok, yalnız publishable key) | `saglik_kontrolu` → HTTP 200 `{"durum": "calisiyor"}`; aynı anahtarla `urun_ara` ve `demo_verisi_yukle` → HTTP 401 permission denied |
| 15.12.2026 | 7e75008 | GitHub Actions "Günlük çalışırlık kontrolü", ilk çalıştırma (elle, K-07) | Başarılı, 28 sn. İş; canlı siteyi GitHub'ın sunucusundan açtı, `config.js`'ten adres ve publishable key'i okudu, `saglik_kontrolu()`'nu üç kez çağırdı; herhangi bir adım başarısız olsaydı iş "failure" ile biterdi |
| 15.12.2026 | 7e75008 | **S-04 gerçek cihazlarda:** Mi 14T Pro'da Ayşe, Tab S9 Ultra'da Selin; ikisi de MRK / A-03'ten (40 adet) 30 adet AM-001 çıkışını hazırlayıp onaya aynı anda bastı (İK-01, İK-02, K-01) | Telefon kazandı: "Kaydedildi · Hareket No 13 · A-03 rafında şimdi 10 adet var." Tablet: "Yetersiz stok: A-03 rafında 10 adet var, 30 adet istendi." ve "Bu arada başka bir kullanıcı aynı raftan işlem yaptı". Stok eksiye düşmedi, tek çıkış kaydedildi. İki ekranda da yatay kaydırma yok. Ekran görüntüleri: `docs/testler/ekranlar/s04-*.jpg` |
| 16.12.2026 | 76cfc57 | Selin (sorumlu, dizüstü Chrome): IP-001 için 2 çuval tedarik girişi, irsaliye IRS-2026-101 → MRK / A-04 (G-05, S-01) | "2 çuval = 50 kg" gösterildi; "Kaydedildi · Hareket No 13. A-04 rafında şimdi 50 kg var." |
| 17.12.2026 | 76cfc57 | Ayşe (telefon): depo transferi MRK / A-01 → URT, 100 kg IP-001 (G-08) | A-01 1.500 → 1.400 kg; URT ürün kartında "Yolda gelen 100 kg" (Hareket #14) |
| 17.12.2026 | 76cfc57 | Selin (dizüstü): transferi URT / H-01'de teslim alma (G-08) | "H-01 rafında şimdi 300 kg" (200 → 300 kg, Hareket #15) |
| 17.12.2026 | 76cfc57 | Veri kalıcılığı: telefonda tarayıcı tamamen kapatılıp açıldı; aynı kayıtlara dizüstünden bakıldı (B-02) | #13 ve #14 iki cihazda da aynen duruyor |
| 19.12.2026 | 76cfc57 | Ayşe (telefon, Chrome): sorumlu panelinin adresi (#/panel) doğrudan yazıldı (S-11) | "Sayfa bulunamadı"; menüde Panel yok. İlk denemede site başka uygulamanın içindeki küçük tarayıcıda açıktı ve adres yazılamıyordu; Chrome'da tekrarlandı |
| 19.12.2026 | 76cfc57 | Selin (dizüstü): HV-002 MAM / M-03'ten 4 koli sevkiyat çıkışı, SVK-2026-201 (S-07) | "Kaydedildi · Hareket No 16 · M-03 rafında şimdi 182 adet var." ve sarı kritik stok uyarısı; panelde Kritik stok 2 (HV-002 182 / 200, BY-001 60 / 80) |
| 19.12.2026 | 76cfc57 | Selin: sorumlu paneli, iki gün sonra (B-02) | 16–17 Aralık hareketleri aynen duruyor |
| 22.12.2026 | 562b70d + veritabanı güncellemesi | Demo verisine 5 sentetik ürün eklendi (IP-002, ET-001, HM-001, HV-003, BR-003); SQL öğrenci onayıyla Supabase SQL Editor'de çalıştırıldı, ardından sorumlu hesabıyla demo verisi sıfırlandı (G-18) | Kontrol sorgusu: 12 ürün, 5 yeni ürün kayıtlı, sıfırlama fonksiyonu güncel. Panel: bugünkü hareket 17 (açılış), kritik stok 1 (BY-001, URT 60 / 80 kg), bekleyen sayım 0, yoldaki transfer 0 |
