// Mesaj kataloğu (ekran tasarımı dokümanı, "Mesaj kataloğu" bölümü).
// Veritabanı her reddi Türkçe bir mesaj ve bir kodla döndürür; ekran mesajı
// aynen gösterir, koda göre başlığı ve türü seçer. Kataloğa uymayan teknik
// hatalar kullanıcıya gösterilmez, tarayıcı konsoluna yazılır.

export const KATALOG = {
  'S-01': { tur: 'hata', baslik: 'Birim hatalı' },
  'S-02': { tur: 'hata', baslik: 'Miktar geçersiz' },
  'S-03': { tur: 'hata', baslik: 'Yetersiz stok' },
  'S-05': { tur: 'hata', baslik: 'İşlem kimliği geçersiz' },
  'S-08': { tur: 'hata', baslik: 'Kaynak ve hedef aynı' },
  'S-09': { tur: 'hata', baslik: 'Transfer işlemi yapılamadı' },
  'S-10': { tur: 'hata', baslik: 'Sayım işlemi yapılamadı' },
  'S-11': { tur: 'hata', baslik: 'Yetkiniz yok' },
  'S-12': { tur: 'hata', baslik: 'Bu depoda yetkiniz yok' },
  'S-13': { tur: 'hata', baslik: 'Kullanım dışı kayıt' },
  'S-14': { tur: 'hata', baslik: 'Hesabınız devre dışı' },
  'IK-05': { tur: 'hata', baslik: 'Birim tanımı hatalı' },
  'IK-07': { tur: 'hata', baslik: 'Transfer türü hatalı' },
  'IK-09': { tur: 'hata', baslik: 'Transfer iptal edilemez' },
  'IK-11': { tur: 'hata', baslik: 'Hareket düzeltilemez' },
  'IK-12': { tur: 'hata', baslik: 'Kullanım dışı kayıt' },
  'IK-13': { tur: 'hata', baslik: 'Kritik seviye hatalı' },
  'IK-14': { tur: 'hata', baslik: 'Eksik bilgi' },
  'G-03': { tur: 'hata', baslik: 'Ürün bulunamadı' },
  'G-15': { tur: 'hata', baslik: 'Ürün kartı hatalı' },
  'G-17': { tur: 'hata', baslik: 'Kullanıcı güncellenemedi' },
  'RAF': { tur: 'hata', baslik: 'Raf bulunamadı' },
  'OTURUM': { tur: 'hata', baslik: 'Oturumunuz sona erdi', metin: 'Lütfen yeniden giriş yapın.' },
};

// Bir VtHatasi'ni ekranda gösterilecek bilgiye çevirir: { tur, baslik, metin, kod }
export function hataBilgisi(hata) {
  if (hata?.baglanti) {
    return { tur: 'belirsiz', baslik: 'Bağlantı sorunu', metin: 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.', kod: 'BAGLANTI' };
  }
  const tanim = hata?.kod ? KATALOG[hata.kod] : null;
  if (!tanim) {
    console.error('Beklenmeyen hata:', hata);
    return { tur: 'hata', baslik: 'Beklenmeyen bir hata oluştu', metin: 'İşleminiz kaydedilmedi; tekrar deneyin.', kod: null };
  }
  return { tur: tanim.tur, baslik: tanim.baslik, metin: tanim.metin || hata.message, kod: hata.kod };
}
