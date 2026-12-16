# K-02 · Ürün arama hızı

**Tarih:** 16.12.2026 · **Ortam:** canlı uygulama (depo-stok-takip-vert.vercel.app, sürüm eb1681e), Windows dizüstü + Chrome, Selin Aydın hesabı, gerçek Supabase veritabanı (eu-west-1).

**Kabul ölçütü (analiz, K-02):** 10 aramanın ortalaması 2 saniyenin altında.

**Sonuç: Geçti.** Ortalama **0,57 sn**, en uzun 0,68 sn, en kısa 0,51 sn.

Süre, arama kutusuna metnin yazıldığı andan sonuç listesinin ekranda göründüğü ana kadar ölçüldü. Bu süreye, her harfte istek atmamak için bilerek konan 0,3 saniyelik bekleme de dahil; sunucu tarafı yaklaşık 0,2–0,4 saniye sürdü.

| # | Aranan | Sonuç | Süre (ms) |
| --- | --- | --- | --- |
| 1 | havlu | 2 sonuç | 582 |
| 2 | HV-002 | 1 sonuç | 589 |
| 3 | iplik | 1 sonuç | 548 |
| 4 | bornoz | 2 sonuç (biri pasif BR-002) | 571 |
| 5 | koli | 1 sonuç | 678 |
| 6 | boya | 1 sonuç | 586 |
| 7 | AM-001 | 1 sonuç | 509 |
| 8 | İPLİK (Türkçe büyük harf) | 1 sonuç | 508 |
| 9 | lacivert | 2 sonuç | 527 |
| 10 | zzz | bulunamadı | 559 |

Ölçüm yöntemi: tarayıcı konsolunda çalışan kısa bir betik kutuya metni yazıp `input` olayını tetikledi, ardından ekranda "N sonuç" ya da "bulunamadı" yazısı çıkana kadar 10 ms aralıkla bekledi (`performance.now()`). Her aramadan önce kutu boşaltılıp liste ilk hâline döndürüldü.
