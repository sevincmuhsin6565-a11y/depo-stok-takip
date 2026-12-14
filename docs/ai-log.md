# AI Development Log

Her önemli yapay zekâ etkileşimi beş alanla kaydedilir: araç ve amaç, prompt (özet), AI çıktısı, ekibin kararı (kabul / değişiklik / ret), doğrulama yöntemi. "Öğrenci notu" satırları öğrenci tarafından doldurulur.

---

## 1. Proje belgelerinin incelenmesi (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Dönem projesi şartnamesi ile rapor taslağını karşılaştırıp eksik ve çelişkili noktaları bulmak.
- **Prompt (özet):** "İki dosyayı detaylı incele, gerekli bilgiler için bana soru sor, sonra bir yol haritası çıkaralım."
- **AI çıktısı:** İki belge arasında sayı farkları tespit edildi: kötü senaryo 10'a karşı 6, test 8'e karşı 5, AI log 5'e karşı 3. Ayrıca şartnamede zorunlu olup taslakta yeri olmayan izlenebilirlik zinciri ve ihtiyaç belirleme soruları.
- **Ekibin kararı:** Kabul. Her konuda yüksek sayı hedeflendi; rapor şablonun sade yapısında tutulup fazlası eklere konacak.
- **Doğrulama:** Şartnamenin 4., 9. ve 10. bölümleri ile taslağın 2.3, 6. ve 7. bölümleri yan yana okunarak.
- **Öğrenci notu:** _(kendi kontrolünü yazınca doldur)_

## 2. Geliştirme yolunun seçimi (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5). Şartnamedeki üç geliştirme yolundan birini değerlendirme ölçütlerine göre seçmek.
- **Prompt (özet):** Kodlama deneyimi az olan tek kişilik ekip için en güvenli ve savunulabilir yol hangisi?
- **AI çıktısı:** Yol A (Supabase + GitHub + Vercel) önerildi. Gerekçe: RLS ile yetki, gerçek veritabanında eşzamanlılık ve çift kayıt kontrolü; Streamlit uygulamalarının trafik yokken uykuya geçmesi demo riski.
- **Ekibin kararı:** Kabul, bir düzeltmeyle. AI ilk cevabında eski Supabase anahtarlarının 2026 sonunda kalkacağını yazdı. Supabase'in güncel dokümanı okununca tarihin 2027 başı olduğu görüldü ve bilgi düzeltildi. Karar değişmedi: baştan yeni publishable key kullanılacak.
- **Doğrulama:** Supabase resmî dokümanları (proje duraklatma, API anahtarları) ve Streamlit topluluk açıklamaları okunarak.
- **Öğrenci notu:** _(doldur)_

## 3. Supabase proje ayarları (14 Aralık 2026)

- **Araç ve amaç:** Claude (Opus 5.5), tarayıcı üzerinden. Supabase projesini güvenli varsayılanlarla kurmak.
- **AI çıktısı:** "Yeni tablolarda RLS'yi otomatik etkinleştir" açıldı; "yeni tablolara API erişimini otomatik ver" kapalı bırakıldı.
- **Ekibin kararı:** _(öğrenci onaylayacak)_ Gerekçe: en az yetki ilkesi. Her tablonun API erişimi SQL dosyasında tek tek ve bilerek verilecek.
- **Doğrulama:** Tablolar kurulduktan sonra yetkisiz bir hesapla erişim testi (T- numarası test tablosunda verilecek).
- **Öğrenci notu:** _(doldur)_
