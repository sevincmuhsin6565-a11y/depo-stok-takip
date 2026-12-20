# AI Development Log

Her önemli yapay zekâ etkileşimi beş alanla kaydedilir: araç ve amaç, prompt (özet), AI çıktısı, ekibin kararı (kabul / değişiklik / ret), doğrulama yöntemi.

---

## 1. Proje belgelerinin incelenmesi (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Dönem projesi şartnamesi ile rapor taslağını karşılaştırıp eksik ve çelişkili noktaları bulmak.
- **Prompt (özet):** "İki dosyayı detaylı incele, gerekli bilgiler için bana soru sor, sonra bir yol haritası çıkaralım."
- **AI çıktısı:** İki belge arasında sayı farkları tespit edildi: kötü senaryo 10'a karşı 6, test 8'e karşı 5, AI log 5'e karşı 3. Ayrıca şartnamede zorunlu olup taslakta yeri olmayan izlenebilirlik zinciri ve ihtiyaç belirleme soruları.
- **Ekibin kararı:** Kabul. Her konuda yüksek sayı hedeflendi; rapor şablonun sade yapısında tutulup fazlası eklere konacak.
- **Doğrulama:** Şartnamenin 4., 9. ve 10. bölümleri ile taslağın 2.3, 6. ve 7. bölümleri yan yana okunarak.

## 2. Geliştirme yolunun seçimi (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Şartnamedeki üç geliştirme yolundan birini değerlendirme ölçütlerine göre seçmek.
- **Prompt (özet):** Kodlama deneyimi az olan tek kişilik ekip için en güvenli ve savunulabilir yol hangisi?
- **AI çıktısı:** Yol A (Supabase + GitHub + Vercel) önerildi. Gerekçe: RLS ile yetki, gerçek veritabanında eşzamanlılık ve çift kayıt kontrolü; Streamlit uygulamalarının trafik yokken uykuya geçmesi demo riski.
- **Ekibin kararı:** Kabul, bir düzeltmeyle. AI ilk cevabında eski Supabase anahtarlarının 2026 sonunda kalkacağını yazdı. Supabase'in güncel dokümanı okununca tarihin 2027 başı olduğu görüldü ve bilgi düzeltildi. Karar değişmedi: baştan yeni publishable key kullanılacak.
- **Doğrulama:** Supabase resmî dokümanları (proje duraklatma, API anahtarları) ve Streamlit topluluk açıklamaları okunarak.

## 3. Supabase proje ayarları (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5), tarayıcı üzerinden. Supabase projesini güvenli varsayılanlarla kurmak.
- **AI çıktısı:** "Yeni tablolarda RLS'yi otomatik etkinleştir" açıldı; "yeni tablolara API erişimini otomatik ver" kapalı bırakıldı.
- **Ekibin kararı:** Kabul (öğrenci 20 Aralık 2026'da onayladı). Gerekçe: en az yetki ilkesi. Her tablonun API erişimi SQL dosyasında tek tek ve bilerek verilecek.
- **Doğrulama:** Yetkisiz erişim testleri: giriş yapmamış ziyaretçi tablo okuyamaz ve fonksiyon çağıramaz (T21d, T21e); giriş yapmış kullanıcı tablolara doğrudan yazamaz (T10a–d). Bkz. kayıt 5.

## 4. Analiz ve yedi tasarım kararı (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Şartnamedeki vakayı somut bir işletmeye uyarlamak; gereksinimleri, iş kurallarını ve kötü senaryoları çıkarmak; karar gerektiren noktaları öğrenciye sunmak.
- **Prompt (özet):** "Şartnameye ve Hafta 1–5 ders slaytlarına göre analizi yap. Senin karar veremeyeceğin noktaları önerin ve alternatifiyle bana sor."
- **AI çıktısı:** 19 işlevsel ve 8 kalite gereksinimi, 8 veri gereksinimi, 16 iş kuralı ve 14 senaryo (8'i şartname listesinden, 6'sı özgün). Her senaryo şartnamenin 7 sorusuyla cevaplandı. Ayrıca 7 karar noktası çıkarıldı; her birinde öneri, gerekçe ve alternatif verildi.
- **Ekibin kararı:** 7 kararın tamamında öneri kabul edildi: (1) depo transferi iki adımlı (gönder, teslim al), (2) kritik seviyenin altına düşüren çıkış engellenmez ama uyarı verir, (3) tüm sayım farkları sorumlu onayına gider, (4) hatalı kaydı yalnız sorumlu ters kayıtla düzeltir, (5) transferi gönderen kişi aynı transferi teslim alamaz, (6) kullanıcı yönetimi uygulamada yapılır, (7) 14 senaryo.
- **Doğrulama:** Senaryolar Hafta 5 slayt 19'daki sorularla (son 10 ürünü iki kişi aynı anda çıkarırsa; transfer sırasında bağlantı kesilirse; toplam stok nasıl korunur) karşılaştırıldı. Her kural en az bir senaryoya ve teste bağlandı.

## 5. Veritabanı: şema, iş kuralları ve güvenlik (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Analizdeki veri gereksinimlerini ve iş kurallarını PostgreSQL'e çevirmek. Kuralların arayüzde değil veritabanında uygulanması, böylece arayüz atlansa bile geçerli olması.
- **Prompt (özet):** "Analizdeki VG ve İK'ları SQL'e çevir. Her kural veritabanında uygulansın; Supabase'e yüklemeden önce yerel bir test ortamında dene."
- **AI çıktısı:** 5 SQL dosyası (11 tablo, 18 işlem fonksiyonu, 6 görünüm, satır düzeyinde güvenlik politikaları), 68 kural testi ve 7 eşzamanlılık kontrolü. İlk sürümde 4 sorun vardı; testler ve kaynak kontrolü bunları buldu ve AI düzeltti:
  1. Hedef depoda henüz stoğu olmayan ürünün yoldaki transferi "yolda gelen" listesinde görünmüyordu. T26 testi yakaladı.
  2. Yeni kullanıcı tetikleyicisi, dosya Supabase'de ikinci kez çalıştırılınca hata verecekti. Supabase'de `auth.users` tablosunun sahibi Supabase'in kendi rolüdür; mevcut tetikleyici silinemez. Sorun, Supabase'in belgeleri okunup test ortamı Supabase'in yetki düzenine benzetilince görüldü. Tetikleyici "yoksa oluştur" biçimine çevrildi.
  3. Kod analiz dokümanıyla karşılaştırıldı. İK-09'a göre teslim alınmış transfer ters kayıtla düzeltilebilmeli, ama kod buna izin vermiyordu. İK-12 ve İK-16 rafın pasife alınmasını istiyordu, ama bunun için fonksiyon yoktu. İkisi eklendi ve test edildi (T22d, T19c–e).
  4. Analiz dokümanında dört yer kodla uyumlu hâle getirildi: İK-14 metni (hangi işlemde belge numarası istendiği), VG-02 ve VG-03 erişim satırları (depo ve raf listesi ile kullanıcı adları herkese görünür; gerekçe: transfer hedefi seçimi ve hareket geçmişinde "kim yaptı" bilgisi) ve S-07 örneği (HV-001 yerine demo verisine uyan HV-002).
- **Ekibin kararı:** Kabul. Öğrenci, SQL'in sade dilli özetini okuyup Supabase'e yüklenmesini onayladı (15 Aralık 2026). Supabase'in "yıkıcı işlem" uyarıları tek tek okundu. Uyarılar `drop trigger/policy if exists` satırlarından ve yalnız demo sıfırlama fonksiyonunun gövdesindeki komutlardan geliyordu; çalıştırma onaylandı.
- **Supabase'e uygulama:** Dosyalar GitHub'dan SQL Editor'e bayt bayt aynı biçimde yüklendi ve sırayla çalıştırıldı. Kurulum sonrası kontrol sorgusunun sonuçları: 11 tablo; 3 depo, 22 raf, 7 ürün; 11 RLS politikası; RLS'si kapalı tablo yok; giriş yapmamış kullanıcının tablo ve fonksiyon yetkisi 0; giriş yapmış kullanıcının çağırabildiği fonksiyon 18. Demo kullanıcılarının profili tetikleyiciyle açıldı; 05 dosyasından sonra 12 açılış hareketi yüklendi ve stok defterle tutarlı (tutarsız raf 0). Kurulum sırasında Chrome'un otomatik çevirisi Supabase panelini çökertti. Çeviri bu sitede kapatıldı; dosyalar tekrar çalıştırılabilir olduğu için veri kaybı olmadı.
- **Doğrulama:** Yerel PostgreSQL 16'da Supabase rolleri taklit edildi: giriş yapmamış ziyaretçi, giriş yapmış kullanıcı ve süper kullanıcı olmayan proje sahibi. 68/68 kural testi ve 7/7 eşzamanlılık kontrolü geçti. Eşzamanlılık kontrolleri: iki kullanıcı aynı anda son 10 adedi çıkarınca biri reddedildi ve stok 0'da kaldı; aynı işlem aynı anda iki kez gönderilince tek hareket oluştu; 8 oturumda aynı anda 200 işlemde kilitlenme olmadı ve stok hareket defteriyle birebir tutarlı kaldı. Dosyalar iki kez art arda çalıştırılarak tekrar çalıştırılabilirlik doğrulandı.

## 6. Arayüz iskeleti, veri ekranları ve canlı yayın (15 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Ekran tasarımı dokümanına göre arayüzün ilk iki adımını (şartname 7.4: iskelet ve veri) yazmak ve Vercel'de yayınlamak.
- **Prompt (özet):** "Faz 4'e başla. Önce giriş ve ana ekran gerçek veriyle çalışsın; Supabase anahtarı GitHub'a girmesin; her adımı test et."
- **AI çıktısı:** Mobil öncelikli arayüz: giriş (E-01), ana ekran (E-02), ürün arama ve ürün kartı (E-03), hareket geçmişi (E-08); veritabanı katmanı ve mesaj kataloğu. Yayın ayarları (`vercel.json`): `app/config.js` dosyası derleme sırasında ortam değişkenlerinden üretiliyor; secret key girilirse derleme bilerek duruyor. Güvenlik başlıkları (CSP) eklendi. Test için Supabase'i bellekte taklit eden sahte bir veri katmanı ve 31 tarayıcı testi yazıldı. Dış bilgiler ezberden yazılmadı: supabase-js 2.120.0 sürümünün CDN'de bulunduğu ve publishable key'in istemcide nasıl kullanıldığı Supabase kaynaklarından doğrulandı.
- **Ekibin kararı:** Kabul. Vercel'in GitHub uygulamasına öğrenci yalnız bu depoya erişim verdi (en az yetki). Publishable key'i Vercel'e öğrenci kendisi girdi.
- **Doğrulama ve bulunan sorunlar:**
  - Yerel: 31/31 arayüz testi; 360 px genişlik, CSP açık. Ekran görüntülerinde üç görünüm hatası görüldü ve düzeltildi: arama sonuç kartında iç boşluğun kaybolması (CSS öncelik hatası), ürün kartında raf listesinin özet satırlarına karışması, üst çubukta adın kırpılması. Bir test de yanlıştı (filtre listesindeki "Ters kayıt" seçeneğini düğme sanıyordu); düzeltildi.
  - Oturum kapatma: Supabase'in varsayılan davranışı hesabın bütün cihazlardaki oturumlarını kapatıyordu. Canlı demoda telefon ve tablet aynı anda kullanılacağı için yalnız o cihazı kapatacak biçimde değiştirildi.
  - Canlı (https://depo-stok-takip-vert.vercel.app): güvenlik başlıkları geliyor. Giriş yapmadan tablo okuma ve stok çıkışı denendi; veritabanı ikisini de reddetti (42501, "permission denied"). Ayşe hesabıyla girişte yalnız MRK ve URT depoları göründü, menüde Panel yoktu, URT'de BY-001 kritik uyarısı (60 / 80 kg) çıktı, yatay kaydırma yoktu.

## 7. Stok giriş ve çıkışı, onay penceresi (15 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Şartname 7.4'ün işlem adımı: stok girişi ve çıkışının uçtan uca çalışması (E-04) ve her işlemin geçtiği onay ve sonuç penceresi (E-11).
- **Prompt (özet):** "Stok giriş/çıkış formunu ve onay penceresini yaz. Hatalı girişi ekran baştan engellesin; stok kontrolü veritabanında kalsın. Bağlantı koparsa işlem iki kez kaydedilmesin."
- **AI çıktısı:** Giriş/çıkış formu: birim dönüşümü yazarken görünür; zorunlu alanlar nedene göre değişir; eksik bilgi varken Kaydet kapalıdır. Ortak ürün seçici bileşeni. Onay penceresi: özet → kayıt → başarı, ret ya da belirsiz sonuç. Bağlantı koparsa işlem yeniden gönderilmez; aynı işlem kimliğiyle "kaydedildi mi?" diye sorulur (S-06). Sahte veri katmanına yanıt kaybı ve istek kesintisi taklidi eklendi; 21 yeni test yazıldı.
- **Ekibin kararı:** Kabul. Raftaki miktardan fazla çıkışta ekran yalnız uyarır, Kaydet'i kapatmaz. Böylece stok kontrolünün veritabanında yapıldığı (K-04) canlı demoda görülebilir (S-03).
- **Doğrulama ve bulunan sorunlar:** Yerelde 52/52 arayüz testi. Testler ilk sürümde üç gerçek hata yakaladı, hepsi düzeltildi:
  1. Raf listesinin seçenekleri ekrana eklenmiyordu: tarayıcının `append` metodu diziyi açmıyor.
  2. "Yetersiz stok" uyarısından sonra raf listesi yenilenirken kullanıcının seçtiği raf kayboluyordu.
  3. Sonuç penceresi açıkken geri tuşuyla sayfa değişince pencerenin karartısı ekranda kalıyor ve alttaki her şeyi kapatıyordu.
  Ayrıca güvenlik politikası (CSP), test aracının sayfada kod değerlendirmesini de engelledi; test, beklemeyi sayfa dışından yapacak biçimde değiştirildi. Bu, CSP'nin istenen şekilde çalıştığını gösteriyor.
  Canlı doğrulama (sürüm ec3b228, Ayşe hesabı): A-03'te 40 adet varken 60 adet çıkış denendi; gerçek veritabanı reddetti ve mesaj ekranda aynen göründü (S-03). 10 adetlik çıkışta onay düğmesine çift tıklandı; tek hareket kaydedildi (#13, S-05). Yayından önce açık kalmış sekmede eski CSS'in bellekte kaldığı görüldü; yenileyince düzeldi.

## 8. Transfer, sayım, sorumlu paneli, yönetim ve günlük çalışırlık kontrolü (15 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Şartname 7.4'ün kalan adımları: işlemler (transfer, teslim alma, sayım), rol ekranları (sorumlu paneli, yönetim) ve istisnalar (ters kayıt, transfer iptali, stoğu eksiye düşürecek sayım farkı).
- **Prompt (özet):** "Transfer, teslim alma ve sayım ekranlarını; sorumlu panelini ve yönetim ekranını yaz. Görevler ayrılığı (gönderen teslim alamaz) ve kör sayım ekranda da görünsün. Her ekranı sahte veri katmanıyla test et, ekran görüntülerine bak."
- **AI çıktısı:** Beş yeni ekran (E-05, E-06, E-07, E-09, E-10) ve hareket geçmişinde gerekçeli ters kayıt. Gerekçe isteyen her işlemde (ret, iptal, ters kayıt) gerekçe yazılmadan onay düğmesi kapalı. Yönetim işlemleri işlem kimliği taşımadığı için bağlantı kopunca "tekrar göndermek güvenli" yolu eklendi. 60 yeni arayüz testi; toplam 112.
- **Ekibin kararı:** Kabul. Öğrenci genel onay verdi; şu iki tasarım tercihi öğrencinin son kontrolüne bırakıldı: (1) kör sayım: sayım girilirken sistemdeki miktar gösterilmez; (2) ana ekrandaki "teslim bekleyen transfer" kartı seçili depodan bağımsız olarak kullanıcının bütün depolarını sayar (Mehmet MAM'ı seçmişken URT'ye gelen transferi kaçırmasın).
- **Doğrulama ve bulunan sorunlar:** Yerelde önce 80/80 (4. adım), sonra 112/112 test. Ekran görüntüleri ve kod incelemesi şu hataları yakaladı, hepsi düzeltildi:
  1. Kullanıcı düzenleme formunda ekranda "false" yazısı çıkıyordu: koşullu bir öğe, tarayıcının `append` metoduyla doğrudan eklenince metne dönüşüyor. Aynı risk onay penceresinde de vardı; ikisi de koşullu öğeleri atlayan yardımcıya çevrildi.
  2. Gelen transferler ekranında, hiç gönderim yokken ekrana "0" yazılabiliyordu (sayı döndüren koşul); kod incelemesinde fark edildi.
  3. Uyarı satırındaki simge küçülüyordu; birim seçicide "çuval (25 kg)" kesiliyordu; ters kayıt satırında yön "— → MAM / M-01" diye yazılıyordu.
  4. Sahte veri katmanı, demo sıfırlamada kullanıcı yetkilerini de sıfırlıyordu; gerçek veritabanı kullanıcılara dokunmuyor. Sahte katman gerçeğe uyduruldu, test de bunu denetliyor.
  5. İki test yanlıştı ve uygulama doğruydu: biri 2 koli için 24 adet bekliyordu (doğrusu 48), diğeri raf listesinde ilk deponun MRK olduğunu varsayıyordu (alfabetik ilk depo MAM).
  Canlıda görülen bir sorun da düzeltildi: yayından önce açık kalmış sekmede yeni ekranlar yükleniyor ama eski CSS bellekte kalıyordu. Ekran dosyası yüklenemezse sayfa artık bir kez kendiliğinden yenileniyor.
  Canlı doğrulama, 4. adım (sürüm df28c3e, Ayşe hesabı): raf transferi (4 çuval = 100 kg), MRK'den URT'ye depo transferi ve kör sayım gerçek veritabanında beklenen sonuçları verdi. Ayşe'nin URT yetkisi olduğu hâlde kendi gönderdiği transferi teslim alma yolu ekranda hiç çıkmadı.
  Canlı doğrulama, 5. adım (sürüm 4451ee2, Selin hesabı): panel sayıları, sayım onayı (A-04 100 → 95 kg), transfer iptali (100 kg A-01'e döndü), ters kayıt ve yönetim listeleri beklenen sonucu verdi.
  **Canlıda bulunan hata:** Demo sıfırlama "UPDATE requires a WHERE clause" hatası verdi. Supabase, API'den gelen isteklerde WHERE koşulu olmayan UPDATE ve DELETE komutlarını engelliyor (pg_safeupdate). Hata iki boşluktan kaçmıştı: yerel test veritabanında bu engel yoktu ve sorumlunun sıfırlamayı başarıyla çalıştırdığı bir test yazılmamıştı. İşlem tek parça çalıştığı için hiçbir veri silinmedi. AI üç satıra WHERE koşulu ekledi ve iki test yazdı: T26a bütün fonksiyon gövdelerini bu kurala göre tarıyor (eski fonksiyonda üç satırı da yakaladı), T26b başarılı sıfırlamayı deniyor. Yerelde 70/70 test ve 7/7 eşzamanlılık kontrolü geçti. Öğrenci değişikliği okuyup onayladı (şartname §8). Fonksiyon Supabase SQL Editor'de güncellendi; ikinci denemede sıfırlama canlıda başarılı oldu (12 açılış hareketi, A-03 yeniden 40 adet).
  **Günlük çalışırlık kontrolü (K-07):** Sunum 2–3 hafta sonra olduğu için ücretsiz Supabase projesinin bir haftalık kullanımsızlıkta duraklatılması gerçek bir risk. Supabase'in belgesine göre ölçülen şey veritabanına gelen kullanıcı sorguları; sağlık uç noktası çağrısının sayılıp sayılmadığı yazmıyor. Bu yüzden AI, gerçek bir sorgu çalıştırıp yalnız durum ve zaman döndüren `saglik_kontrolu()` fonksiyonunu ve bunu günde iki kez çağıran bir GitHub Actions işi yazdı. İş, publishable key'i yayındaki `config.js`'ten okuyor; depoya anahtar ya da GitHub'a gizli değer girmek gerekmiyor. Ziyaretçiye ilk kez bir yetki verildiği için öğrenci SQL'i okuyup onayladı. Yerelde T27a–b testleri eklendi (72/72). Canlıda ziyaretçinin tek yetkisinin bu fonksiyon olduğu yetki sorgusuyla, isteğin kendisi de tarayıcıdan doğrulandı (HTTP 200; diğer fonksiyonlar 401). GitHub Actions'ta elle başlatılan ilk çalıştırma başarılı oldu (28 sn). Bağlantı aracı `.github/workflows` klasörüne yazmayı engelledi; iş dosyasını öğrenci kendisi yerine taşıyıp gönderdi.

---

## 9. Rapor, diyagramlar ve canlı temel testler (16–19 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Hocanın rapor şablonunu doldurmak; iş akış, süreç akış, veri akış (bağlam, Seviye 0, Seviye 1) ve veri modeli diyagramlarını çizmek; şablonun 7. bölümündeki beş temel testi canlıda tamamlamak.
- **Prompt (özet):** "Rapor şablonunu doldur; diyagramlar okunabilir olsun ve veritabanıyla birebir uyuşsun. Eksik canlı testleri tamamlayalım."
- **AI çıktısı:** Altı diyagram (çizim kodu Python ile, SVG ve PNG), 16 ekran görüntüsü, raporun gövdesi ve yedi ek. Veri modeli şema dosyasıyla otomatik karşılaştırıldı: 11 tablonun alanları birebir aynı. Canlı test için telefonda yapılacak adımları yazdı; öğrencinin izniyle dizüstündeki Chrome'da sorumlu hesabıyla stok girişi yaptı, telefondan gönderilen transferi teslim aldı ve kritik seviyeyi düşüren çıkışı denedi.
- **Ekibin kararı:** Öğrenci telefonda transferi gönderdi; yetkisiz erişim ve kalıcılık testlerini yaptı. İlk yetkisiz erişim denemesinde adres değişmemişti: site başka bir uygulamanın içindeki küçük tarayıcı penceresinde açıktı ve adres çubuğuna yazılamıyordu. Test Chrome'da tekrarlandı ve "Sayfa bulunamadı" görüldü. Öğrenci 44 sayfalık ilk raporu fazla uzun buldu: rapor, şablonun istediği sadelikte 15 sayfaya indirildi; ayrıntılar bu ek belgeye taşındı.
- **Doğrulama:** Diyagram ile şema dosyasının otomatik karşılaştırması; rapor PDF'e çevrilip sayfa sayfa kontrol edildi; canlı testler telefon ve dizüstünde, ekran görüntüleriyle (Şekil 7.1).
