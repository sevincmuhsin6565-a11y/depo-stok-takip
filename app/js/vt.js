// Veritabanı katmanı: Supabase istemcisi ve hata dönüşümü.
// Tarayıcı yalnız publishable key kullanır; yetkiyi veritabanındaki RLS ve
// iş kuralı fonksiyonları belirler (K-04, K-05).

const ayar = window.UYGULAMA_AYAR;

export const kurulumHatasi =
  !ayar ? 'Yapılandırma dosyası (config.js) bulunamadı. Yayın ortamında SUPABASE_URL ve SUPABASE_PUBLISHABLE_KEY tanımlı olmalı.'
  : !window.supabase ? 'Supabase kütüphanesi yüklenemedi. İnternet bağlantınızı kontrol edip sayfayı yenileyin.'
  : null;

export const vt = kurulumHatasi ? null : window.supabase.createClient(ayar.supabaseUrl, ayar.supabaseAnahtar, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

export const surum = ayar?.surum || 'yerel';

// Veritabanından gelen hata. `kod` = iş kuralı fonksiyonunun "hint" alanı
// (ör. S-03, IK-14); `baglanti` = istek sunucuya ulaşmadı ya da yanıt gelmedi.
export class VtHatasi extends Error {
  constructor({ mesaj, kod = null, ayrinti = null, sqlKodu = null, baglanti = false }) {
    super(mesaj);
    this.name = 'VtHatasi';
    this.kod = kod;
    this.ayrinti = ayrinti;
    this.sqlKodu = sqlKodu;
    this.baglanti = baglanti;
  }
}

const BAGLANTI_IZI = /failed to fetch|networkerror|network request failed|load failed|fetch failed|abort|timed? ?out|zaman aşımı/i;
const OTURUM_KODLARI = new Set(['PGRST301', 'PGRST302', 'PGRST303', '28000']);

export function hataCevir(hata) {
  if (hata instanceof VtHatasi) return hata;
  const mesaj = hata?.message || String(hata ?? 'Bilinmeyen hata');
  const sqlKodu = hata?.code || null;
  let kod = hata?.hint || null;
  if (!kod && OTURUM_KODLARI.has(sqlKodu)) kod = 'OTURUM';
  const baglanti = hata?.name === 'AbortError' || (!sqlKodu && !kod && BAGLANTI_IZI.test(mesaj));
  return new VtHatasi({ mesaj, kod, ayrinti: hata?.details || null, sqlKodu, baglanti });
}

// Okuma sorgusu: hata olursa VtHatasi fırlatır, yoksa veriyi döndürür
export async function oku(sorgu) {
  let sonuc;
  try {
    sonuc = await sorgu;
  } catch (e) {
    throw hataCevir(e);
  }
  if (sonuc.error) throw hataCevir(sonuc.error);
  return sonuc.data;
}

// Sayım sorgusu: select('*', { count: 'exact', head: true }) ile kullanılır
export async function say(sorgu) {
  let sonuc;
  try {
    sonuc = await sorgu;
  } catch (e) {
    throw hataCevir(e);
  }
  if (sonuc.error) throw hataCevir(sonuc.error);
  return sonuc.count ?? 0;
}

// İş kuralı fonksiyonu çağrısı. Yanıt `sure` ms içinde gelmezse istek iptal
// edilir ve bağlantı hatası olarak döner; ekran bu durumda işlemin kaydedilip
// kaydedilmediğini işlem kimliğiyle sorar (S-06).
export async function islemCagir(ad, parametreler, { sure = 15000 } = {}) {
  const denetci = new AbortController();
  const zamanlayici = setTimeout(() => denetci.abort(), sure);
  try {
    const { data, error } = await vt.rpc(ad, parametreler).abortSignal(denetci.signal);
    if (error) throw hataCevir(error);
    return data;
  } catch (e) {
    throw hataCevir(e);
  } finally {
    clearTimeout(zamanlayici);
  }
}

// Her form için tekil işlem kimliği (İK-03)
export const yeniIslemKimligi = () => crypto.randomUUID();
