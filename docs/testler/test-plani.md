# Test planı ve sonuçları

**Durum (16.12.2026): 20 testin 20'si geçti.** Her test bir senaryoya (S) ya da kalite gereksinimine (K) bağlıdır. Her birinin arkasında otomatik test kodları ve canlı uygulamada yapılan bir kontrol vardır.

Kanıt kaynakları:

| Kaynak | Ne | Sayı | Dosya |
| --- | --- | --- | --- |
| Veritabanı testleri (T) | İş kuralları, yetkiler, Supabase ortam kuralı | 72 / 72 geçti | `supabase/test/testler.sql`, sonuç: `veritabani-test-sonucu.txt` |
| Eşzamanlılık kontrolleri (E) | Aynı anda işlem, aynı işlemin iki kez gelmesi, 8 oturumda 200 işlem | 7 / 7 geçti | `supabase/test/eszamanlilik.sh` |
| Arayüz testleri (A) | Chrome'da 360 px, sahte veri katmanıyla bütün ekranlar | 112 / 112 geçti | `test/arayuz/arayuz_testi.py` |
| Canlı kontroller | Gerçek Supabase ve Vercel üzerinde elle yapılan denemeler | 33 kayıt | `canli-kontroller.md` |
| Ölçüm ve tarama | Arama hızı, anahtar taraması | 2 rapor | `k02-arama-hizi.md`, `k05-anahtar-taramasi.md` |

Test türleri: **F** fonksiyonel · **İ** istisna (kötü durum) · **E** eşzamanlılık · **G** güvenlik · **AI** yapay zekâ kodunun testi · **C** farklı cihaz · **P** performans · **Ç** çalışırlık.

## Test tablosu

| No | Tür | Senaryo / gereksinim | Adımlar (özet) | Beklenen | Gerçekleşen | Sonuç | Kanıt |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TP-01 | F | S-01 Yanlış ölçü birimi (İK-05) | IP-001'i "çuval" birimiyle 4 olarak gir | Kaydetmeden önce "4 çuval = 100 kg" gösterilir; stok kg ile tutulur | Canlıda raf transferinde "4 çuval = 100 kg" gösterildi, A-01'den 100 kg düştü | Geçti | A3-04, T01, T03; canlı df28c3e |
| TP-02 | İ | S-02 Geçersiz miktar (İK-04) | Miktara 0, −5 ve adetli üründe 2,5 yaz | Kaydet kapalı, alan altında açıklama; doğrudan istekte veritabanı reddeder | Ekranda 2,5 adet ve 0 için düğme kapalı kaldı, açıklama göründü; veritabanı 2,5, 0 ve −5'i reddetti (yerel) | Geçti | A3-02, A3-03, T02a–c |
| TP-03 | İ | S-03 Stoktan fazla çıkış (İK-01) | A-03'te 40 adet varken 60 adet çıkış | Reddedilir; mevcut miktar ve diğer raflar gösterilir; stok değişmez | "Yetersiz stok: A-03 rafında 40 adet var, 60 adet istendi"; B-02 1.000 adet listelendi | Geçti | A3-08, A3-09, T04; canlı ec3b228 |
| TP-04 | E, C | S-04 İki kullanıcı aynı anda son stoğu çıkarıyor (İK-02) | Telefonda Ayşe, tablette Selin; ikisi de A-03'ten (40) 30 adet; onaya aynı anda bas | Biri kaydedilir, diğeri reddedilir; stok eksiye düşmez | Telefon kazandı (A-03'te 10 kaldı); tablet "Yetersiz stok … 10 adet var, 30 adet istendi" | Geçti | E1, E1a–c; canlı 7e75008; `ekranlar/s04-*.jpg` |
| TP-05 | E | S-05 Aynı işlemin iki kez gönderilmesi (İK-03) | Onay düğmesine çift tıkla | Tek hareket oluşur | Canlıda yalnız Hareket No 13 oluştu; eşzamanlı ikinci gönderim ilk sonucu döndürdü | Geçti | A3-11, T07, E2, E2a–b; canlı ec3b228 |
| TP-06 | İ | S-06 Kayıt sırasında bağlantı kesilmesi (İK-03) | Kayıt gönderilirken yanıtı kaybet, bağlantı gelince sorgula | "Belirsiz" durumu; işlem kimliğiyle kaydedilip kaydedilmediği öğrenilir; tekrar gönderim çift kayıt açmaz | Ekran "sonuç belirsiz" dedi, bağlantı gelince "kaydedildi" gösterdi; aynı kimlikle tekrar gönderim yeni hareket açmadı | Geçti | A3-12, A3-13, A3-14, T23a–b |
| TP-07 | F | S-07 Kritik seviyenin altına düşüren çıkış (İK-13) | Kritik eşiğin altına düşüren çıkış yap | İşlem tamamlanır; sarı uyarı çıkar; sorumlu panelinde görünür | Uyarı çıktı, işlem engellenmedi; panelde "Kritik stok: 1 · BY-001 URT 60 / 80 kg" | Geçti | A3-20, A5-03, T18; canlı 4451ee2 |
| TP-08 | İ | S-08 Kaynak ve hedef rafı aynı transfer (İK-07) | Raf transferinde kaynak A-01 seç | A-01 hedef listesinde çıkmaz; doğrudan istek reddedilir | Canlıda hedef listesinde A-01 yoktu; veritabanı aynı raf isteğini reddetti | Geçti | A4-02, T12a–b; canlı df28c3e |
| TP-09 | İ | S-09 Transfer teslim alınmıyor (İK-07, İK-08, İK-09) | Ayşe MRK'den URT'ye 100 kg gönderir; teslim almayı dener; Selin iptal eder | Gönderen teslim alamaz; miktar "yolda" görünür; iptalde kaynak rafa döner | Ayşe'de teslim düğmesi hiç çıkmadı; iptalde 100 kg A-01'e döndü (1.400 kg); iki kişi aynı anda teslim almaya çalışınca ikincisi reddedildi | Geçti | A4-11, A4-18, A5-10, T14b, T14d, T15b, T26; canlı df28c3e, 4451ee2 |
| TP-10 | F | S-10 Fiziksel stok ile sistem uyuşmuyor (İK-10) | Ayşe A-04'ü 95 kg sayar (sistem 100); Selin onaylar | Sayım stoğu değiştirmez; fark onaya düşer; onayda −5 kg uygulanır | Kör sayımda sistem miktarı gösterilmedi; onaydan sonra A-04 95 kg; eksiye düşürecek fark reddedildi | Geçti | A4-20–25, A5-04–09, T16b, T17c; canlı df28c3e, 4451ee2 |
| TP-11 | G | S-11 Yetkisiz kullanıcının stok düzeltmesi (İK-10, İK-16) | Personel hesabıyla panel ve yönetim adresini yaz; düzeltme isteğini doğrudan gönder | Arayüzde yol yok; doğrudan istek veritabanında reddedilir | "Sayfa bulunamadı"; personelin sayım onayı, transfer iptali, ters kayıt, demo sıfırlama ve yetki değiştirme istekleri veritabanında reddedildi (yerel) | Geçti | A1-06, A2-14, A5-01, T09a–e |
| TP-12 | G | S-12 Yetkisi olmayan depoda işlem (İK-06) | Ayşe (MRK, URT) MAM'da işlem dener | MAM listede görünmez; doğrudan istek reddedilir | Canlıda Ayşe'nin depo listesi yalnız MRK ve URT; MAM'a doğrudan çıkış isteği veritabanında reddedildi (yerel) | Geçti | A1-04, T08, T21a–c; canlı c629975 |
| TP-13 | İ | S-13 Pasif ürün veya rafla işlem (İK-12) | BR-002'yi ara ve işlem yapmayı dene; stoklu rafı pasife almayı dene | "Pasif" etiketi, işlem düğmesi yok; stoklu raf ve ürün pasife alınamaz | Canlıda BR-002 "Pasif" etiketiyle göründü; yönetimde stoklu rafların "Pasife al" düğmesi kapalıydı | Geçti | A2-05, A2-10, A3-18, A5-16, A5-22, T19a–e; canlı cd7ea4e, 4451ee2 |
| TP-14 | G | S-14 Hesabı kapatılmış kullanıcı (İK-15) | Selin, Mehmet'i pasife alır; Mehmet giriş yapar ya da işlem gönderir | İstek reddedilir, oturum kapatılır | "Hesabınız devre dışı" mesajıyla giriş ekranına dönüldü; veritabanı pasif hesabın isteğini reddetti; geçmiş kayıtlar silinmedi | Geçti | A5-26, A5-27, A5-31, T20a–b |
| TP-15 | AI | Yapay zekânın yazdığı demo sıfırlama fonksiyonu (G-18) | Canlıda sorumlu hesabıyla demo verisini sıfırla | 12 açılış hareketi yüklenir | **İlk deneme kaldı:** Supabase, WHERE'siz UPDATE/DELETE'i engelledi (pg_safeupdate); işlem tek parça olduğu için veri silinmedi. Düzeltme öğrenci onayıyla uygulandı, ikinci deneme geçti | Geçti (düzeltmeden sonra) | T26a, T26b; canlı 4451ee2; AI log kayıt 8 |
| TP-16 | G | K-04, K-05 Yetki ve anahtar güvenliği | Giriş yapmadan veri ve fonksiyon iste; depo geçmişini anahtar için tara | Ziyaretçi hiçbir tabloyu okuyamaz; tek fonksiyonu `saglik_kontrolu`; depoda anahtar yok | Ziyaretçinin tablo yetkisi 0, diğer fonksiyonlar HTTP 401; 11 commit'te anahtar ya da şifre yok | Geçti | T21d, T21e, T27a–b; canlı b16dc40; `k05-anahtar-taramasi.md` |
| TP-17 | P | K-02 Arama hızı | 10 farklı aramayı canlı uygulamada ölç | Ortalama 2 saniyenin altında | Ortalama 0,57 sn, en uzun 0,68 sn (0,3 sn bilinçli bekleme dahil) | Geçti | `k02-arama-hizi.md` |
| TP-18 | C | K-01 Farklı cihazlar, 360 px | Bütün ekranları 360 px'te aç; telefon, tablet ve dizüstünde kullan | Yatay kaydırma yok; dokunma hedefleri yeterli | Otomatik testlerde 5 ekran grubunda yatay kaydırma yok (A1-07, A2-15, A3-19, A4-27, A5-30); Mi 14T Pro, Tab S9 Ultra ve Windows dizüstünde sorunsuz | Geçti | A1–A5 "yatay kaydırma" testleri; canlı 7e75008; `ekranlar/s04-*.jpg` |
| TP-19 | Ç | K-07 Çalışırlık | GitHub Actions işini elle çalıştır | Site başka bir ağdan açılır; veritabanı "calisiyor" döner | İlk çalıştırma 28 sn'de başarılı; iş günde iki kez çalışıyor | Geçti | canlı 7e75008; `.github/workflows/gunluk-kontrol.yml` |
| TP-20 | F | İK-11 Hatalı hareketin ters kayıtla düzeltilmesi | Selin, Ayşe'nin #13 çıkışına açıklamalı ters kayıt yapar | Hareket silinmez; ters hareket yazılır; stok geri gelir; ikinci kez düzeltilemez | Hareket No 18 yazıldı, A-03'e 10 adet eklendi; #13 "Düzeltildi" etiketi aldı, düğmesi kalktı | Geçti | A5-12–15, T11a–b, T22a–b; canlı 4451ee2 |

## Kalan sınırlamalar

- TP-02, TP-06, TP-11 ve TP-14 canlıda değil, yerel veritabanı ve sahte veri katmanıyla denendi. Canlı demoda bunlardan S-11 ve S-14 gösterilebilir.
- TP-06'daki bağlantı kesintisi, sahte katmanın yanıtı bilerek kaybetmesiyle taklit edildi; gerçek ağ kesintisinde tarayıcının davranışı aynı kod yolundan geçer.
- Sahte veri katmanı, Supabase'in pg_safeupdate kuralını taklit etmiyordu; TP-15 bu yüzden ancak canlıda yakalandı. Bu boşluk T26a testiyle kapatıldı.
