// E-01 Giriş (G-01). Yanlış bilgide hangi alanın yanlış olduğu söylenmez.

import { vt } from '../vt.js';
import { h, bosalt, simge, durumKutusu } from '../ui.js';

function girisHatasi(hata) {
  const kod = hata?.code || '';
  if (kod === 'invalid_credentials' || hata?.status === 400) return 'E-posta veya şifre hatalı.';
  if (kod === 'email_not_confirmed') return 'Bu hesap henüz onaylanmamış. Depo sorumlusuyla görüşün.';
  if (kod === 'over_request_rate_limit' || hata?.status === 429) return 'Çok fazla deneme yapıldı. Bir dakika sonra tekrar deneyin.';
  if (/fetch|network|load failed/i.test(hata?.message || '')) return 'Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin.';
  return 'Giriş yapılamadı. Tekrar deneyin.';
}

export default function girisEkrani(kok, { mesaj, girisYapildi }) {
  const hataAlani = h('div', { 'aria-live': 'assertive' });
  if (mesaj) hataAlani.append(durumKutusu('hata', mesaj));

  const eposta = h('input', { class: 'girdi', id: 'eposta', type: 'email', name: 'email', autocomplete: 'username', inputmode: 'email', required: true, spellcheck: 'false', autocapitalize: 'off' });
  const sifre = h('input', { class: 'girdi', id: 'sifre', type: 'password', name: 'password', autocomplete: 'current-password', required: true });
  const goster = h('button', { type: 'button', 'aria-label': 'Şifreyi göster', 'aria-pressed': 'false' }, simge('goz', 22));
  goster.addEventListener('click', () => {
    const acik = sifre.type === 'password';
    sifre.type = acik ? 'text' : 'password';
    goster.setAttribute('aria-pressed', String(acik));
    goster.setAttribute('aria-label', acik ? 'Şifreyi gizle' : 'Şifreyi göster');
    bosalt(goster).append(simge(acik ? 'gozKapali' : 'goz', 22));
  });
  const dugme = h('button', { class: 'dugme tam buyuk', type: 'submit' }, 'Giriş yap');

  const form = h('form', { class: 'yigin', novalidate: true },
    h('div', { class: 'alan' }, h('label', { for: 'eposta' }, 'E-posta'), eposta),
    h('div', { class: 'alan' }, h('label', { for: 'sifre' }, 'Şifre'), h('div', { class: 'sifre-kutusu' }, sifre, goster)),
    hataAlani,
    dugme);

  form.addEventListener('submit', async (olay) => {
    olay.preventDefault();
    bosalt(hataAlani);
    if (!eposta.value.trim() || !sifre.value) {
      hataAlani.append(durumKutusu('hata', 'E-posta ve şifreyi yazın.'));
      return;
    }
    dugme.disabled = true;
    dugme.textContent = 'Giriş yapılıyor…';
    const { data, error } = await vt.auth.signInWithPassword({ email: eposta.value.trim(), password: sifre.value });
    if (error) {
      hataAlani.append(durumKutusu('hata', girisHatasi(error)));
      dugme.disabled = false;
      dugme.textContent = 'Giriş yap';
      sifre.select();
      return;
    }
    await girisYapildi(data.session);
  });

  bosalt(kok).append(h('div', { class: 'giris-sayfasi' },
    h('div', { class: 'logo' }, simge('kutu', 30)),
    h('h1', null, 'Örnek Tekstil Depo'),
    h('p', { class: 'alt-baslik' }, 'Stok giriş, çıkış, transfer ve sayım'),
    form,
    h('p', { class: 'not' }, 'Demo sürüm · veriler sentetiktir · CENG 409')));
  eposta.focus();
}
