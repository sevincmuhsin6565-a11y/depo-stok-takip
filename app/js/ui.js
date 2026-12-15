// Ekran öğelerini kurmak için küçük yardımcılar.
// Kullanıcıdan veya veritabanından gelen metin her zaman metin düğümü olarak
// eklenir (innerHTML kullanılmaz); böylece metinle kod çalıştırılamaz (XSS).

const OZELLIKLER = new Set(['value', 'checked', 'disabled', 'selected', 'hidden', 'required', 'readOnly', 'multiple', 'autofocus']);

export function h(etiket, oz, ...cocuklar) {
  const el = document.createElement(etiket);
  for (const [ad, deger] of Object.entries(oz || {})) {
    if (deger == null || deger === false) continue;
    if (ad === 'class') el.className = deger;
    else if (ad === 'dataset') Object.assign(el.dataset, deger);
    else if (ad.startsWith('on') && typeof deger === 'function') el.addEventListener(ad.slice(2).toLowerCase(), deger);
    else if (OZELLIKLER.has(ad)) el[ad] = deger;
    else el.setAttribute(ad, deger === true ? '' : String(deger));
  }
  cocukEkle(el, cocuklar);
  return el;
}

export function cocukEkle(el, cocuklar) {
  for (const c of [cocuklar].flat(Infinity)) {
    if (c == null || c === false || c === '') continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

export function bosalt(el) {
  while (el.firstChild) el.firstChild.remove();
  return el;
}

// ---------- Simgeler: çizgi tabanlı, 24 × 24 ----------
const SIMGELER = {
  ana: ['M3 11 12 4l9 7', 'M5 9.5V20h5v-6h4v6h5V9.5'],
  ara: ['M16.5 10.5a6 6 0 1 1-12 0 6 6 0 0 1 12 0z', 'M15 15l5.5 5.5'],
  giris: ['M12 3v11', 'M7.5 9.5 12 14l4.5-4.5', 'M4 18v2h16v-2'],
  cikis: ['M12 14V3', 'M7.5 7.5 12 3l4.5 4.5', 'M4 18v2h16v-2'],
  transfer: ['M4 8h15', 'M15 4l4 4-4 4', 'M20 16H5', 'M9 12l-4 4 4 4'],
  sayim: ['M9 3.5h6v3H9z', 'M8 5H5v16h14V5h-3', 'M8.5 13.5l2.5 2.5 4.5-5'],
  gecmis: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M12 7v5l3.5 2'],
  panel: ['M4 4h7v7H4z', 'M13 4h7v4h-7z', 'M13 10h7v10h-7z', 'M4 13h7v7H4z'],
  yonetim: ['M4 7h9', 'M17 7h3', 'M15 5v4', 'M4 17h3', 'M11 17h9', 'M9 15v4'],
  uyari: ['M12 4 2.8 19.5h18.4z', 'M12 10v4.5', 'M12 17v.6'],
  basari: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M8 12.2l2.8 2.8 5.2-5.6'],
  hata: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M9 9l6 6', 'M15 9l-6 6'],
  bilgi: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M12 11v5.5', 'M12 7.6v.6'],
  belirsiz: ['M20.5 12a8.5 8.5 0 1 1-17 0 8.5 8.5 0 0 1 17 0z', 'M9.6 9.3a2.5 2.5 0 1 1 3.6 2.2c-.7.4-1.2.9-1.2 1.7v.6', 'M12 16.8v.6'],
  geri: ['M15 5l-7 7 7 7'],
  ileri: ['M9 5l7 7-7 7'],
  oturumuKapat: ['M14 4h5v16h-5', 'M10 8l-4 4 4 4', 'M6 12h10'],
  kutu: ['M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z', 'M3.5 7.5 12 11.5l8.5-4', 'M12 11.5v9'],
  yenile: ['M19.5 12a7.5 7.5 0 1 1-2.2-5.3', 'M19.5 4v5h-5'],
  arti: ['M12 5v14', 'M5 12h14'],
  goz: ['M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z', 'M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0z'],
  gozKapali: ['M3 3l18 18', 'M10.6 6a9.6 9.6 0 0 1 1.4-.1c6 0 9.5 6.1 9.5 6.1a16 16 0 0 1-2.6 3.3', 'M6.6 7.4C4 9.1 2.5 12 2.5 12S6 18.5 12 18.5c1.6 0 3-.4 4.2-1', 'M9.9 9.9a3 3 0 0 0 4.2 4.2'],
};

export function simge(ad, boyut = 24) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', boyut);
  svg.setAttribute('height', boyut);
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.9');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  for (const d of SIMGELER[ad] || []) {
    const yol = document.createElementNS(NS, 'path');
    yol.setAttribute('d', d);
    svg.append(yol);
  }
  return svg;
}

// ---------- Biçimlendirme ----------
const SAYI = new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 2 });
export const sayiYaz = (n) => (n == null || Number.isNaN(Number(n)) ? '—' : SAYI.format(Number(n)));
export const miktarYaz = (n, birim) => `${sayiYaz(n)} ${birim ?? ''}`.trim();

const TARIH_SAAT = new Intl.DateTimeFormat('tr-TR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const SAAT = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' });
export function tarihSaatYaz(deger) {
  if (!deger) return '—';
  const t = new Date(deger);
  const bugun = new Date();
  if (t.toDateString() === bugun.toDateString()) return `Bugün ${SAAT.format(t)}`;
  return TARIH_SAAT.format(t);
}
export function gecenSureYaz(saat) {
  if (saat == null) return '—';
  const s = Number(saat);
  if (s < 1) return `${Math.max(1, Math.round(s * 60))} dk`;
  if (s < 48) return `${SAYI.format(Math.floor(s))} sa`;
  return `${SAYI.format(Math.floor(s / 24))} gün`;
}

// ---------- Hazır parçalar ----------
export function yukleniyor(metin = 'Yükleniyor…') {
  return h('div', { class: 'yukleniyor', role: 'status' }, h('div', { class: 'donme', 'aria-hidden': 'true' }), h('span', { class: 'gizli' }, metin));
}

export function bosDurum(simgeAdi, metin, ...ek) {
  return h('div', { class: 'bos' }, simge(simgeAdi, 40), h('p', null, metin), ...ek);
}

export function durumKutusu(tur, baslik, metin, ...ek) {
  const simgeAdi = { basari: 'basari', uyari: 'uyari', hata: 'hata', bilgi: 'bilgi', belirsiz: 'belirsiz' }[tur] || 'bilgi';
  return h('div', { class: `durum ${tur}`, role: tur === 'hata' ? 'alert' : 'status' },
    simge(simgeAdi),
    h('div', { class: 'yigin' }, h('div', null, baslik && h('p', { class: 'baslik' }, baslik), metin && h('p', null, metin)), ...ek));
}

export function sayfaBasligi(baslik, geriAdres = '#/') {
  return h('div', { class: 'sayfa-basligi' },
    h('a', { class: 'geri', href: geriAdres, 'aria-label': 'Geri' }, simge('geri')),
    h('h1', null, baslik));
}

// Kısa süreli bildirim (örn. "Depo değiştirildi")
export function bildir(metin, tur = 'bilgi') {
  let kutu = document.querySelector('.bildirimler');
  if (!kutu) {
    kutu = h('div', { class: 'bildirimler', 'aria-live': 'polite' });
    document.body.append(kutu);
  }
  const b = h('div', { class: 'bildirim', role: 'status' }, simge(tur === 'hata' ? 'hata' : tur === 'basari' ? 'basari' : 'bilgi', 20), h('span', null, metin));
  kutu.append(b);
  setTimeout(() => b.remove(), 4000);
}
