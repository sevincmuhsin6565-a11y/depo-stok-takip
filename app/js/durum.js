// Uygulama genelinde paylaşılan durum: oturumdaki kullanıcı ve seçili depo.

export const durum = {
  kullanici: null,     // { id, ad_soyad, rol, aktif, e_posta }
  depolar: [],         // işlem yapabildiği depolar (v_depolarim): [{ id, kod, ad }]
  seciliDepoId: null,  // null = sorumlu için "Tüm depolar"
};

export const sorumluMu = () => durum.kullanici?.rol === 'sorumlu';

export const seciliDepo = () => durum.depolar.find((d) => d.id === durum.seciliDepoId) || null;

export const ilkAd = () => (durum.kullanici?.ad_soyad || '').split(' ')[0];

export const rolAdi = (rol = durum.kullanici?.rol) => (rol === 'sorumlu' ? 'Depo sorumlusu' : 'Depo personeli');

const anahtar = () => `depo-secimi:${durum.kullanici?.id}`;

// Seçimi bu tarayıcıda hatırla (yalnız kolaylık; tarayıcı belleği kapalıysa sessizce geçer)
export function depoSec(depoId) {
  durum.seciliDepoId = depoId || null;
  try { localStorage.setItem(anahtar(), depoId || 'tum'); } catch { /* bellek kullanılamıyor */ }
}

export function kayitliDepoSecimi() {
  try { return localStorage.getItem(anahtar()); } catch { return null; }
}

export function durumuSifirla() {
  durum.kullanici = null;
  durum.depolar = [];
  durum.seciliDepoId = null;
}
