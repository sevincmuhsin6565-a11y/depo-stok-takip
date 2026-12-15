// Uygulamanın girişi: oturum, kabuk (üst çubuk + alt menü) ve ekranlar arası yönlendirme.

import { vt, oku, kurulumHatasi, surum } from './vt.js';
import { durum, sorumluMu, depoSec, kayitliDepoSecimi, durumuSifirla } from './durum.js';
import { h, bosalt, simge, yukleniyor, durumKutusu } from './ui.js';
import { hataBilgisi } from './mesajlar.js';
import girisEkrani from './ekranlar/giris.js';

const kok = document.getElementById('uygulama');

// Ekranlar ihtiyaç olunca yüklenir. `rol: 'sorumlu'` olanlar personele açılmaz
// (arayüzde yol da görünmez; veritabanı ayrıca reddeder, K-04).
const ROTALAR = [
  { yol: /^\/$/, ekran: () => import('./ekranlar/ana.js'), menu: 'ana' },
  { yol: /^\/ara$/, ekran: () => import('./ekranlar/ara.js'), menu: 'ara' },
  { yol: /^\/urun\/([^/]+)$/, ekran: () => import('./ekranlar/urun.js'), menu: 'ara' },
  { yol: /^\/islem\/(giris|cikis)$/, ekran: () => import('./ekranlar/hareket.js'), menu: 'ana' },
  { yol: /^\/transfer$/, ekran: () => import('./ekranlar/transfer.js'), menu: 'ana' },
  { yol: /^\/gelen$/, ekran: () => import('./ekranlar/gelen.js'), menu: 'ana' },
  { yol: /^\/sayim$/, ekran: () => import('./ekranlar/sayim.js'), menu: 'ana' },
  { yol: /^\/gecmis$/, ekran: () => import('./ekranlar/gecmis.js'), menu: 'gecmis' },
  { yol: /^\/panel$/, ekran: () => import('./ekranlar/panel.js'), menu: 'panel', rol: 'sorumlu' },
  { yol: /^\/yonetim$/, ekran: () => import('./ekranlar/yonetim.js'), menu: 'panel', rol: 'sorumlu' },
];

let icerik = null;
let altMenu = null;
let girisEkraniAcik = false;

// ---------- Başlangıç ----------
async function baslat() {
  if (kurulumHatasi) {
    bosalt(kok).append(h('div', { class: 'giris-sayfasi' }, durumKutusu('hata', 'Uygulama başlatılamadı', kurulumHatasi)));
    return;
  }
  vt.auth.onAuthStateChange((olay) => {
    // Oturum başka sekmede kapatılırsa ya da süresi dolup yenilenemezse giriş ekranına dön
    if (olay === 'SIGNED_OUT') setTimeout(() => { if (!girisEkraniAcik) girisGoster(); }, 0);
  });
  window.addEventListener('hashchange', yonlendir);
  const { data } = await vt.auth.getSession();
  if (data.session) await oturumuAc(data.session);
  else girisGoster();
}

export function girisGoster(mesaj) {
  girisEkraniAcik = true;
  durumuSifirla();
  icerik = null;
  altMenu = null;
  girisEkrani(kok, { mesaj, girisYapildi: oturumuAc });
}

// Oturum açılınca profili ve depoları yükle. Pasif hesap işlem yapamaz (S-14).
async function oturumuAc(oturum) {
  girisEkraniAcik = false;
  bosalt(kok).append(h('div', { class: 'acilis' }, yukleniyor('Hesap bilgileri yükleniyor…')));
  try {
    const profil = await oku(vt.from('kullanici').select('id, ad_soyad, rol, aktif').eq('id', oturum.user.id).maybeSingle());
    if (!profil) return oturumuKapat('Bu hesap için kullanıcı profili tanımlı değil. Depo sorumlusuyla görüşün.');
    if (!profil.aktif) return oturumuKapat('Hesabınız devre dışı. Depo sorumlusuyla görüşün.');
    durum.kullanici = { ...profil, e_posta: oturum.user.email };
    durum.depolar = await oku(vt.from('v_depolarim').select('id, kod, ad').order('kod'));
    depoSeciminiKur();
    kabukKur();
    await yonlendir();
  } catch (e) {
    const bilgi = hataBilgisi(e);
    bosalt(kok).append(h('div', { class: 'giris-sayfasi yigin' },
      durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin),
      h('button', { class: 'dugme tam', onclick: () => location.reload() }, 'Tekrar dene')));
  }
}

// Personelin tek deposu varsa o seçilir (G-02); sorumlu "Tüm depolar"ı da seçebilir
function depoSeciminiKur() {
  const kayitli = kayitliDepoSecimi();
  if (durum.depolar.some((d) => d.id === kayitli)) durum.seciliDepoId = kayitli;
  else if (sorumluMu() && kayitli === 'tum') durum.seciliDepoId = null;
  else durum.seciliDepoId = sorumluMu() ? null : (durum.depolar[0]?.id ?? null);
}

export async function oturumuKapat(mesaj) {
  icerik = null;
  // Yalnız bu cihazdaki oturum kapanır; aynı hesabın diğer cihazdaki oturumu sürer
  try { await vt.auth.signOut({ scope: 'local' }); } catch { /* yerel oturum yine de silinir */ }
  girisGoster(mesaj);
}

// ---------- Kabuk ----------
function kabukKur() {
  icerik = h('main', { class: 'icerik', id: 'icerik', tabindex: '-1' });
  const menuOgeleri = [
    ['ana', '#/', 'ana', 'Ana ekran'],
    ['ara', '#/ara', 'ara', 'Ara'],
    ['gecmis', '#/gecmis', 'gecmis', 'Geçmiş'],
    ...(sorumluMu() ? [['panel', '#/panel', 'panel', 'Panel']] : []),
  ];
  altMenu = h('nav', { class: 'alt-menu', 'aria-label': 'Ana menü' },
    menuOgeleri.map(([ad, adres, simgeAdi, etiket]) => h('a', { href: adres, dataset: { menu: ad } }, simge(simgeAdi), etiket)));
  const ustBar = h('header', { class: 'ust-bar' },
    h('div', { class: 'marka' }, simge('kutu', 26), h('span', null, 'Örnek Tekstil')),
    h('div', { class: 'kisi' }, durum.kullanici.ad_soyad),
    h('button', { class: 'ust-dugme', type: 'button', 'aria-label': 'Oturumu kapat', title: 'Oturumu kapat', onclick: () => { history.replaceState(null, '', `${location.pathname}#/`); oturumuKapat(); } }, simge('oturumuKapat')));
  bosalt(kok).append(h('div', { class: 'kabuk' }, ustBar, icerik, altMenu));
}

// ---------- Yönlendirme ----------
let cizimSirasi = 0;

export async function yonlendir() {
  if (!icerik) return;
  const ham = location.hash.replace(/^#/, '') || '/';
  const [yol, sorguMetni = ''] = ham.split('?');
  const sorgu = new URLSearchParams(sorguMetni);
  const rota = ROTALAR.find((r) => r.yol.test(yol));
  const sira = ++cizimSirasi;

  // Her geçişte yeni bir alan açılır; geç biten eski bir çizim görünmez kalır
  const alan = h('div', { class: 'ekran' });
  bosalt(icerik).append(alan);
  altMenu.querySelectorAll('a').forEach((a) => a.toggleAttribute('aria-current', false));

  if (!rota || (rota.rol === 'sorumlu' && !sorumluMu())) {
    alan.append(durumKutusu('bilgi', 'Sayfa bulunamadı', 'Ana ekrana dönün.'), h('p', { class: 'ortala' }, h('a', { class: 'dugme ikincil', href: '#/' }, 'Ana ekran')));
    return;
  }
  altMenu.querySelector(`[data-menu="${rota.menu}"]`)?.setAttribute('aria-current', 'page');
  alan.append(yukleniyor());
  try {
    const modul = await ekranYukle(rota);
    if (sira !== cizimSirasi) return;
    bosalt(alan);
    if (!modul) {
      alan.append(durumKutusu('belirsiz', 'Ekran yüklenemedi', 'Bağlantınızı kontrol edip sayfayı yenileyin.'),
        h('p', { class: 'ortala' }, h('button', { class: 'dugme ikincil', type: 'button', onclick: () => location.reload() }, simge('yenile', 20), 'Sayfayı yenile')));
      return;
    }
    await modul.default(alan, { eslesme: yol.match(rota.yol), sorgu });
  } catch (e) {
    if (sira !== cizimSirasi) return;
    const bilgi = hataBilgisi(e);
    if (bilgi.kod === 'OTURUM') return oturumuKapat('Oturumunuz sona erdi. Lütfen yeniden giriş yapın.');
    if (bilgi.kod === 'S-14') return oturumuKapat('Hesabınız devre dışı. Depo sorumlusuyla görüşün.');
    bosalt(alan).append(durumKutusu(bilgi.tur, bilgi.baslik, bilgi.metin),
      h('p', { class: 'ortala' }, h('button', { class: 'dugme ikincil', type: 'button', onclick: yonlendir }, simge('yenile', 20), 'Tekrar dene')));
  }
  window.scrollTo(0, 0);
}

// Ekran modülünü yükler. Yeni sürüm yayına çıktığında açık kalmış bir sekmede eski
// kodla yeni modül uyuşmayabilir ya da dosya adı değişmiş olabilir; bu durumda sayfa
// bir kez kendiliğinden yenilenir (sonsuz döngüyü sessionStorage'daki işaret önler).
async function ekranYukle(rota) {
  const isaret = 'ekran-yenilendi';
  try {
    const modul = await rota.ekran();
    try { sessionStorage.removeItem(isaret); } catch { /* depolama kapalı olabilir */ }
    return modul;
  } catch (e) {
    console.error('Ekran yüklenemedi:', e);
    let yenilendi = true;
    try { yenilendi = !!sessionStorage.getItem(isaret); if (!yenilendi) sessionStorage.setItem(isaret, '1'); } catch { /* */ }
    if (!yenilendi) { location.reload(); return new Promise(() => {}); }
    return null;
  }
}

// Depo seçimi değişince ekranı yeniden çiz
export function depoDegistir(depoId) {
  depoSec(depoId);
  yonlendir();
}

console.info(`Depo ve Stok Takip · sürüm ${surum}`);
baslat();
