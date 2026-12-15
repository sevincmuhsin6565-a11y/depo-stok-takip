# Veri modeli ve veri sözlüğü

Bu belge, `supabase/01_sema.sql` ile oluşturulan veritabanını anlatır. Tablo ve alan adları SQL'dekiyle birebir aynıdır. Parantez içindeki numaralar analiz dokümanındaki numaralardır: G (işlevsel gereksinim), K (kalite gereksinimi), VG (veri gereksinimi), İK (iş kuralı), VK (vaka kanıtı), VS (varsayım), S (senaryo), B (başarı ölçütü).

## ER diyagramı

![Veri modeli (özet)](diyagramlar/er-ozet.svg)

Tüm alanları ve her yabancı anahtarı gösteren tam sürüm: [er-tam.svg](diyagramlar/er-tam.svg). Diyagramlar `docs/diyagramlar/er_ciz.py` ile çizilir.

Gösterim: kaz ayağı (crow's foot). İki çizgi "tam bir", çizgi ve daire "sıfır ya da bir", kaz ayağı ve daire "sıfır ya da çok", kaz ayağı ve çizgi "bir ya da çok" demektir.

## Tablolar bir bakışta

| Tablo | Ne tutar | Analizdeki karşılığı | Kim yazar |
|---|---|---|---|
| `depo` | Üç depo: MRK, URT, MAM | VG-02, VS-02 | Kurulum dosyası |
| `raf` | Depolardaki raflar (A-01 gibi) | VG-02, VK-07 | Kurulum; durumunu sorumlu değiştirir |
| `urun` | Ürün kartı, temel birim ve paket çarpanı | VG-01, VK-08 | Depo sorumlusu |
| `kullanici` | Kullanıcı profili: ad, rol, durum | VG-03, VK-06 | Kayıtta otomatik; rol ve durumu sorumlu değiştirir |
| `depo_yetki` | Personelin hangi depolarda işlem yapabileceği | VK-02, İK-06 | Depo sorumlusu |
| `kritik_seviye` | Ürün × depo uyarı eşiği | VG-08, İK-13 | Depo sorumlusu |
| `stok` | Ürün × raf güncel miktarı | VG-04 | Yalnız iş kuralı fonksiyonları |
| `islem_kaydi` | Her başarılı işlemin tekil kimliği ve sonucu | İK-03 | Yalnız iş kuralı fonksiyonları |
| `transfer` | Depolar arası transfer ve durumu | VG-06 | Yalnız iş kuralı fonksiyonları |
| `sayim` | Sayım sonucu, fark ve onay durumu | VG-07 | Yalnız iş kuralı fonksiyonları |
| `hareket` | Stok hareket defteri; silinemez, değiştirilemez | VG-05, K-08 | Yalnız iş kuralı fonksiyonları |

Kullanıcıların e-posta ve şifreleri bu tablolarda değil, Supabase Auth'un `auth.users` tablosunda tutulur. `kullanici` tablosu yalnızca profil bilgisini tutar (K-05).

## Veri sözlüğü

Tüm miktarlar ürünün temel biriminde (adet veya kg) ve en fazla iki ondalıkla tutulur.

### depo (VG-02)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | uuid | Birincil anahtar, otomatik | Değişmeyen kimlik |
| `kod` | text | Tekil; 2–5 büyük harf | Ekranlarda kısa ad: MRK, URT, MAM (VS-02) |
| `ad` | text | Boş olamaz | Tam ad |
| `aktif` | boolean | Varsayılan `true` | Kullanımdan kalkan depo silinmez; geçmişi korunur |

### raf (VG-02)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | uuid | Birincil anahtar | |
| `depo_id` | uuid | → `depo` | Her raf bir depoya aittir |
| `kod` | text | `A-01` biçimi; aynı depoda tekil | Raf etiketi (VS-02) |
| `aktif` | boolean | Varsayılan `true` | Pasif rafa hareket yapılmaz (İK-12, S-13) |

### urun (VG-01)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | uuid | Birincil anahtar | |
| `kod` | text | Tekil; `AA-000` biçimi | Kodla arama (G-03, VK-03) |
| `ad` | text | Boş olamaz | Adla arama (G-03) |
| `temel_birim` | text | `adet` veya `kg` | Stok bu birimde tutulur (İK-05) |
| `paket_birimi` | text | Boş olabilir; temel birimden farklı | Koli, çuval, bidon, paket (VK-08) |
| `paket_carpani` | numeric(10,2) | 0'dan büyük; paket birimiyle birlikte dolu ya da boş | 1 koli = 24 adet dönüşümü (İK-05, S-01) |
| `aktif` | boolean | Varsayılan `true` | Pasif ürünle hareket yapılmaz; stoğu varsa pasife alınamaz (İK-12, S-13) |

### kullanici (VG-03)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | uuid | Birincil anahtar; → `auth.users`; silinmesi engelli | Giriş Supabase Auth ile yapılır (G-01) |
| `ad_soyad` | text | Boş olamaz | Her hareketin kim tarafından yapıldığı görünür (B-05, K-08) |
| `rol` | text | `personel` veya `sorumlu`; varsayılan `personel` | İki rol (VK-06); yetkili işlemler (İK-16) |
| `aktif` | boolean | Varsayılan `true` | Pasif hesap oturumu açık olsa da işlem yapamaz (İK-15, S-14) |

Yeni bir Supabase kullanıcısı oluşturulunca profili, `personel` rolüyle ve depo yetkisi olmadan kendiliğinden açılır. Rolü ve depoları sorumlu belirler.

### depo_yetki (VK-02, İK-06)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `kullanici_id` | uuid | Birleşik birincil anahtar; → `kullanici` | |
| `depo_id` | uuid | Birleşik birincil anahtar; → `depo` | Personel yalnız bu depolarda işlem yapar ve bu depoların kayıtlarını görür. Sorumlu tüm depolarda yetkilidir; onun için satır gerekmez. |

### kritik_seviye (VG-08, İK-13)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `urun_id` | uuid | Birleşik birincil anahtar; → `urun` | |
| `depo_id` | uuid | Birleşik birincil anahtar; → `depo` | Eşik depo bazındadır |
| `esik` | numeric(14,2) | 0 veya büyük | Depo toplamı bunun altına düşünce uyarı çıkar (G-10, S-07) |

### stok (VG-04)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `urun_id` | uuid | Birleşik birincil anahtar; → `urun` | |
| `raf_id` | uuid | Birleşik birincil anahtar; → `raf` | Stok raf bazında tutulur (VK-07, G-04) |
| `miktar` | numeric(14,2) | 0 veya büyük (veritabanı kısıtı) | Stok hiçbir koşulda eksiye düşmez (İK-01, B-03) |
| `guncelleme_zamani` | timestamptz | Her değişimde yenilenir | Ekranda "son güncelleme" |

### islem_kaydi (İK-03)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `islem_kimligi` | uuid | Birincil anahtar; uygulama her formu açarken üretir | Aynı işlem iki kez gönderilse de tek kayıt oluşur (S-05, B-04) |
| `islem_turu` | text | | Bağlantı koptuğunda ne yapıldığı sorgulanabilir (S-06) |
| `kullanici_id` | uuid | → `kullanici` | Bir kimliği başka kullanıcı kullanamaz |
| `zaman` | timestamptz | | |
| `sonuc` | jsonb | | Aynı kimlikle gelen ikinci isteğe ilk sonuç aynen döner |

### transfer (VG-06; İK-07, İK-08, İK-09)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | bigint | Birincil anahtar, artan sayı | Ekranda "Transfer No" |
| `islem_kimligi` | uuid | Tekil; → `islem_kaydi` | İK-03 |
| `urun_id` | uuid | → `urun` | |
| `kaynak_raf_id` | uuid | → `raf` | Malın çıktığı raf |
| `hedef_depo_id` | uuid | → `depo`; kaynakla aynı depo olamaz | S-08 |
| `hedef_raf_id` | uuid | → `raf`; teslimde dolar, hedef depoda olmalı | Teslim alan kişi rafı seçer |
| `miktar` | numeric(14,2) | 0'dan büyük | |
| `durum` | text | `yolda`, `teslim_edildi` veya `iptal` | Yoldaki miktar toplam stokta korunur (İK-08, S-09) |
| `gonderen_id` | uuid | → `kullanici` | |
| `gonderim_zamani` | timestamptz | | 24 saati aşan transfer vurgulanır (VS-07, G-13) |
| `teslim_alan_id` | uuid | → `kullanici`; gönderenden farklı olmalı (kısıt) | Görevler ayrılığı (İK-07, Karar 5) |
| `teslim_zamani` | timestamptz | Teslimde dolu olmalı (kısıt) | |
| `iptal_eden_id` | uuid | → `kullanici` | Yalnız sorumlu iptal eder (İK-09) |
| `iptal_zamani` | timestamptz | İptalde dolu olmalı (kısıt) | |
| `iptal_gerekcesi` | text | İptalde en az 3 karakter (kısıt) | İK-14 |

### sayim (VG-07; İK-10)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | bigint | Birincil anahtar, artan sayı | Ekranda "Sayım No" |
| `islem_kimligi` | uuid | Tekil; → `islem_kaydi` | İK-03 |
| `urun_id` | uuid | → `urun` | |
| `raf_id` | uuid | → `raf` | Sayım raf bazındadır |
| `sistem_miktari` | numeric(14,2) | 0 veya büyük | Sayım anında kayıtlı miktar |
| `sayilan_miktar` | numeric(14,2) | 0 veya büyük | Fiziksel sayım sonucu |
| `fark` | numeric(14,2) | Veritabanı hesaplar: sayılan − sistem | Onayda stok sayılana eşitlenmez, bu fark uygulanır. Böylece sayım ile onay arasındaki hareketler bozulmaz (İK-10). |
| `durum` | text | `bekliyor`, `onaylandi` veya `reddedildi`; aynı raf ve ürün için tek `bekliyor` (tekil indeks) | S-10 |
| `sayan_id` | uuid | → `kullanici` | |
| `sayim_zamani` | timestamptz | | |
| `karar_veren_id` | uuid | → `kullanici`; karar verilince dolu olmalı | Yalnız sorumlu karar verir (İK-10, S-11) |
| `karar_zamani` | timestamptz | Karar verilince dolu olmalı | |
| `gerekce` | text | Retde en az 3 karakter (kısıt) | İK-14 |

Fark sıfırsa sayım onaya düşmez, kendiliğinden kapanır.

### hareket (VG-05; İK-11; K-08)

| Alan | Tür | Kural | Neden |
|---|---|---|---|
| `id` | bigint | Birincil anahtar, artan sayı | Ekranda "Hareket No"; ters kayıt bu numarayı anar |
| `islem_kimligi` | uuid | Tekil; → `islem_kaydi` | Bir işlem tek hareket üretir (İK-03) |
| `tur` | text | `giris`, `cikis`, `raf_transfer`, `transfer_gonder`, `transfer_teslim`, `transfer_iptal`, `sayim_duzeltme`, `ters_kayit` | Hareket geçmişinde filtre (G-09) |
| `urun_id` | uuid | → `urun` | |
| `kaynak_raf_id` | uuid | → `raf`; doluysa mal bu raftan çıkmıştır | Hareketin yönü |
| `hedef_raf_id` | uuid | → `raf`; doluysa mal bu rafa girmiştir; kaynakla aynı olamaz | S-08 |
| `miktar` | numeric(14,2) | 0'dan büyük, temel birimde | |
| `girilen_miktar` | numeric(14,2) | Kullanıcının yazdığı sayı | "2 çuval" bilgisi kaybolmaz (S-01) |
| `girilen_birim` | text | Kullanıcının seçtiği birim | |
| `carpan` | numeric(10,2) | `miktar = girilen_miktar × carpan` (kısıt) | Dönüşüm sonradan denetlenebilir (İK-05) |
| `neden` | text | Girişte `tedarik`, `uretimden`, `iade`; çıkışta `uretime`, `sevkiyat`, `fire`, `kayip`, `iade`. `acilis` yalnız demo açılış stoğu için. | İK-14 |
| `belge_no` | text | Tedarik girişinde ve üretime, sevkiyat, iade çıkışında zorunlu | İrsaliye veya iş emri (İK-14) |
| `aciklama` | text | Fire, kayıp ve ters kayıtta zorunlu | İK-14 |
| `transfer_id` | bigint | → `transfer`; transfer hareketlerinde zorunlu | |
| `sayim_id` | bigint | → `sayim`; sayım düzeltmesinde zorunlu | |
| `ters_kayit_hareket_id` | bigint | → `hareket`; tekil | Bir hareket yalnız bir kez düzeltilir (İK-11) |
| `kullanici_id` | uuid | → `kullanici` | Kim yaptı (B-05) |
| `zaman` | timestamptz | | Ne zaman yaptı (B-05) |

Bu tablodaki bir kayıt hiçbir yolla değiştirilemez veya silinemez. Bir tetikleyici bunu veritabanı sahibi için bile engeller. Hatalı hareket, ters kayıtla düzeltilir (İK-11).

## İş kuralları nerede uygulanıyor?

Tüm kurallar veritabanında uygulanır. Arayüz atlanıp doğrudan istek gönderilse bile kurallar geçerlidir (K-04). Test numaraları `supabase/test/testler.sql` ve `supabase/test/eszamanlilik.sh` dosyalarındadır.

| Kural | Uygulandığı yer | Testler |
|---|---|---|
| İK-01 Stok eksiye düşmez | `stok.miktar >= 0` kısıtı; `ic.stok_dus` açık mesajla reddeder | T04, T04b, T24c, E1 |
| İK-02 Stok kayıt anında kontrol edilir, eşzamanlı işlemler sırayla | `ic.stok_dus` satırı kilitler (`FOR UPDATE`); raf transferinde iki satır hep aynı sırayla kilitlenir | E1, E3 |
| İK-03 Tekil işlem kimliği | `islem_kaydi` + `ic.onceki_sonuc` (aynı kimliği sıraya sokan kilit); `hareket.islem_kimligi` tekil | T07, T23a, T23b, E2 |
| İK-04 Miktar kuralları | `ic.miktar_cevir`; `hareket.miktar > 0` | T02a–c |
| İK-05 Birim dönüşümü | `ic.miktar_cevir`; `hareket` tablosunda dönüşüm kısıtı | T01, T03, T17b |
| İK-06 Depo yetkisi | `ic.depo_yetkisi_iste`; `stok`, `hareket`, `transfer`, `sayim` okuma politikaları (RLS) | T08, T21a–c |
| İK-07 Transfer kuralları | `raf_transfer`, `transfer_gonder`, `transfer_teslim_al`; aynı raf kısıtı; görevler ayrılığı kısıtı | T12a–b, T13, T14a–d |
| İK-08 Yoldaki miktar korunur | `transfer.durum = 'yolda'`; `v_depo_stok.yolda_gelen` | T14a, T24b, T26 |
| İK-09 Transfer iptali | `transfer_iptal` (yalnız sorumlu, gerekçeli); teslim alınmış transfer `ters_kayit` ile geri alınır | T09b, T14e, T15c, T22c, T22d |
| İK-10 Sayım onayı | `sayim_gir`, `sayim_karar`; tek bekleyen sayım indeksi | T09a, T16a–d, T17a–e |
| İK-11 Hareketler silinemez | `hareket_degistirilemez` tetikleyicisi; yazma yetkisi yok; `ters_kayit` | T09c, T10c–d, T11a–b, T22a–b |
| İK-12 Pasif ürün ve raf | `ic.urun_getir`, `ic.raf_getir`; `urun_durum_degistir`, `raf_durum_degistir` | T19a–e |
| İK-13 Kritik seviye uyarısı | İşlem sonucu `kritik` alanı; `v_depo_stok.kritik` | T18 |
| İK-14 Zorunlu bilgiler | `ic.zorunlu_bilgi`; iptal ve ret gerekçesi kısıtları | T06a–c, T17d |
| İK-15 Yalnız aktif kullanıcı | `ic.kullanici_dogrula`; okuma politikaları pasif kullanıcıya hiçbir satır göstermez | T20a–b |
| İK-16 Ana veriyi yalnız sorumlu değiştirir | `ic.kullanici_dogrula(true)`; tablolara yazma yetkisi yok | T09d–e, T10a–b |
| K-07 Çalışırlık | `saglik_kontrolu`; `.github/workflows/gunluk-kontrol.yml` her gün canlı siteyi açar ve bu fonksiyonu çağırır | T27a–b |

## Uygulamanın çağırdığı fonksiyonlar

Tarayıcı tablolara yazamaz; stoğu değiştiren her işlem aşağıdaki fonksiyonlardan geçer. Her fonksiyon tek bir veritabanı işlemidir: ya tamamı kaydedilir ya hiçbiri (K-03). Hata mesajları Türkçedir; mesajın `hint` alanı senaryo veya kural numarasını taşır (ör. `S-03`).

| Fonksiyon | Ne yapar | Kim çağırabilir | Gereksinim |
|---|---|---|---|
| `stok_giris` | Stok girişi | Yetkili personel, sorumlu | G-05 |
| `stok_cikis` | Stok çıkışı; kritik seviye uyarısı döner | Yetkili personel, sorumlu | G-06, G-10 |
| `raf_transfer` | Aynı depoda raflar arası taşıma | Yetkili personel, sorumlu | G-07 |
| `transfer_gonder` | Depo transferini başlatır, mal "yolda" | Kaynak depo personeli, sorumlu | G-08 |
| `transfer_teslim_al` | Yoldaki transferi hedef rafa alır | Hedef depo personeli (gönderen hariç), sorumlu | G-08 |
| `transfer_iptal` | Yoldaki transferi iptal eder, mal kaynağa döner | Yalnız sorumlu | G-13 |
| `sayim_gir` | Sayım sonucunu kaydeder, farkı onaya sunar | Yetkili personel, sorumlu | G-11 |
| `sayim_karar` | Sayım farkını onaylar veya gerekçeyle reddeder | Yalnız sorumlu | G-12 |
| `ters_kayit` | Hatalı hareketi silmeden ters kayıtla düzeltir | Yalnız sorumlu | G-14 |
| `islem_sorgula` | Bağlantı koptuğunda işlemin kaydedilip kaydedilmediğini söyler | Kendi işlemleri için herkes | S-06 |
| `urun_ara` | Kod veya adın bir kısmıyla arar; Türkçe harf ve büyük-küçük harf farkı gözetmez | Herkes | G-03 |
| `urun_kaydet` | Ürün kartı ekler veya günceller | Yalnız sorumlu | G-15 |
| `urun_durum_degistir` | Ürünü pasife alır veya etkinleştirir | Yalnız sorumlu | G-15 |
| `raf_durum_degistir` | Rafı pasife alır veya etkinleştirir | Yalnız sorumlu | İK-12, İK-16 |
| `kritik_seviye_ayarla` | Kritik seviyeyi belirler | Yalnız sorumlu | G-15 |
| `kullanici_listesi` | Kullanıcıları, rollerini ve depolarını listeler | Yalnız sorumlu | G-17 |
| `kullanici_guncelle` | Rolü, durumu ve depo yetkilerini değiştirir | Yalnız sorumlu | G-17 |
| `demo_verisi_yukle` | İşlem verilerini siler, açılış stoğunu yeniden yükler | Yalnız sorumlu | G-18 |
| `saglik_kontrolu` | Günlük çalışırlık kontrolü: gerçek bir sorgu çalıştırır, yalnız durum ve zaman döndürür | Herkes, giriş yapmamış ziyaretçi dahil (GitHub Actions her gün çağırır) | K-07 |

## Ekranların okuduğu görünümler

Görünümler okuyan kullanıcının yetkileriyle çalışır (`security_invoker`). Bu yüzden satır düzeyindeki güvenlik kurallarını atlayamazlar.

| Görünüm | Ne gösterir | Gereksinim |
|---|---|---|
| `v_depolarim` | Kullanıcının işlem yapabildiği depolar | G-02 |
| `v_stok` | Raf bazında stok | G-04 |
| `v_depo_stok` | Ürün × depo toplamı, yolda gelen miktar, kritik durum | G-04, G-10, G-16 |
| `v_transfer` | Transferler, durumları ve geçen süre (saat) | G-08, G-13, G-16 |
| `v_sayim` | Sayımlar ve onay durumları | G-11, G-12, G-16 |
| `v_hareket` | Hareket geçmişi: kim, ne zaman, nereden, nereye, hangi birimle | G-09, G-16 |

## Güvenlik özeti

- Her tabloda satır düzeyinde güvenlik (RLS) açıktır. Tablolarda yalnız okuma politikası vardır, yazma politikası yoktur.
- Giriş yapmamış ziyaretçi (`anon`) hiçbir tabloyu okuyamaz. Çağırabildiği tek fonksiyon `saglik_kontrolu`'dur; o da iş verisi değil, yalnız durum ve zaman döndürür (K-07).
- İç yardımcı fonksiyonlar `ic` şemasındadır. Supabase'in dışa açık API'si bu şemayı göstermez.
- Tarayıcıda yalnız publishable key kullanılır. Secret key hiçbir yerde kullanılmaz (K-05, KS-03).

## Testler

Veritabanı, Supabase'e yüklenmeden önce yerel bir PostgreSQL 16'da test edildi. Test ortamı Supabase'in rollerini taklit eder. Proje dosyaları süper kullanıcıyla değil, Supabase'deki gibi yetkisi sınırlı bir rolle çalıştırılır. Çalıştırma: `bash supabase/test/calistir.sh`

- 72 kural testi: miktar ve birim, stok yeterliliği, yetkiler, transfer, sayım, ters kayıt, pasif ürün, raf ve kullanıcı, doğrudan tablo yazma, defter tutarlılığı, demo verisini sıfırlama, Supabase ortam kuralı (WHERE koşulsuz UPDATE/DELETE yok) ve ziyaretçinin yalnız çalışırlık kontrolünü çağırabilmesi.
- 7 eşzamanlılık kontrolü: iki kullanıcının aynı anda son stoğu çıkarması (S-04), aynı işlemin eşzamanlı ikinci gönderimi (S-05), 8 oturumda aynı anda 200 işlem.
