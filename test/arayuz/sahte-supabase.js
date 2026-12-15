// =====================================================================
// YALNIZ ARAYÜZ TESTİ İÇİN. Supabase istemcisinin (supabase-js) kullanılan
// kısmını bellekte taklit eder: oturum, tablo/görünüm okuma, iş kuralı
// fonksiyonları. Veriler supabase/05_demo_kullanicilar.sql açılış verisinin
// aynısıdır; kurallar supabase/02_kurallar.sql'in sadeleştirilmiş kopyasıdır.
// Gerçek kuralların doğrulaması supabase/test/ altındaki veritabanı testleridir;
// bu dosya ekranların doğru çizildiğini ve mesajları doğru gösterdiğini dener.
// Test, sayfaya CDN adresinden yüklenen kütüphanenin yerine bunu verir.
// =====================================================================
(function () {
  const SAHTE = window.SAHTE = { gecikme: 30, kopacak: 0, cevapsiz: 0, yanitKaybi: 0, cagrilar: [], sifre: 'yerel-test' };
  const kopya = (x) => JSON.parse(JSON.stringify(x));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2));
  const simdi = () => new Date().toISOString();
  const yuvarla = (n) => Math.round(n * 100) / 100;

  // ---------------- Veri ----------------
  const D = {};
  // Ana veri (depo, raf, ürün, kullanıcı, yetki) bir kez kurulur; demo sıfırlama
  // gerçek veritabanındaki gibi yalnız işlem verisini yeniler (02_kurallar.sql, ic.demo_yukle).
  function veriKur() { anaVeriKur(); islemVerisiKur(); }
  function anaVeriKur() {
    D.depo = [
      { id: 'd-MRK', kod: 'MRK', ad: 'Merkez Hammadde Deposu', aktif: true },
      { id: 'd-URT', kod: 'URT', ad: 'Üretim Ara Deposu', aktif: true },
      { id: 'd-MAM', kod: 'MAM', ad: 'Mamul ve Sevkiyat Deposu', aktif: true },
    ];
    D.raf = [];
    for (const [depo, harf, adet] of [['MRK', 'A', 6], ['MRK', 'B', 4], ['URT', 'H', 4], ['MAM', 'M', 8]]) {
      for (let i = 1; i <= adet; i++) { const kod = `${harf}-${String(i).padStart(2, '0')}`; D.raf.push({ id: `r-${depo}-${kod}`, depo_id: `d-${depo}`, kod, aktif: true }); }
    }
    D.urun = [
      ['IP-001', 'Pamuk iplik Ne 20/1', 'kg', 'çuval', 25, true],
      ['BY-001', 'Reaktif boya, lacivert', 'kg', 'bidon', 20, true],
      ['AM-001', 'Karton koli 60×40×40', 'adet', 'paket', 50, true],
      ['HV-001', 'Havlu 50×90, beyaz', 'adet', 'koli', 24, true],
      ['HV-002', 'Havlu 70×140, lacivert', 'adet', 'koli', 12, true],
      ['BR-001', 'Bornoz, L beden, beyaz', 'adet', 'koli', 12, true],
      ['BR-002', 'Bornoz, M beden, kırmızı (üretimden kalktı)', 'adet', 'koli', 12, false],
    ].map(([kod, ad, temel_birim, paket_birimi, paket_carpani, aktif]) => ({ id: `u-${kod}`, kod, ad, temel_birim, paket_birimi, paket_carpani, aktif }));
    D.kullanici = [
      { id: 'k-selin', ad_soyad: 'Selin Aydın', rol: 'sorumlu', aktif: true, email: 'sorumlu@example.com' },
      { id: 'k-ayse', ad_soyad: 'Ayşe Kaya', rol: 'personel', aktif: true, email: 'hammadde@example.com' },
      { id: 'k-mehmet', ad_soyad: 'Mehmet Yıldız', rol: 'personel', aktif: true, email: 'mamul@example.com' },
    ];
    D.depo_yetki = [['k-ayse', 'd-MRK'], ['k-ayse', 'd-URT'], ['k-mehmet', 'd-URT'], ['k-mehmet', 'd-MAM']].map(([kullanici_id, depo_id]) => ({ kullanici_id, depo_id }));
  }
  function islemVerisiKur() {
    D.urun.forEach((u) => { u.aktif = u.kod !== 'BR-002'; });
    D.raf.forEach((r) => { r.aktif = true; });
    D.kritik_seviye = [['IP-001', 'MRK', 500], ['IP-001', 'URT', 100], ['BY-001', 'MRK', 100], ['BY-001', 'URT', 80], ['AM-001', 'MRK', 200], ['HV-001', 'MAM', 300], ['HV-002', 'MAM', 200], ['BR-001', 'MAM', 60]]
      .map(([u, d, esik]) => ({ urun_id: `u-${u}`, depo_id: `d-${d}`, esik }));
    D.stok = []; D.hareket = []; D.transfer = []; D.sayim = []; D.islem_kaydi = [];
    D.sayac = { hareket: 0, transfer: 0, sayim: 0 };
    for (const [u, d, r, m] of [['IP-001', 'MRK', 'A-01', 1500], ['IP-001', 'MRK', 'A-02', 750], ['IP-001', 'URT', 'H-01', 200], ['BY-001', 'MRK', 'B-01', 400], ['BY-001', 'URT', 'H-02', 60],
      ['AM-001', 'MRK', 'A-03', 40], ['AM-001', 'MRK', 'B-02', 1000], ['AM-001', 'URT', 'H-03', 10], ['HV-001', 'MAM', 'M-01', 480], ['HV-001', 'MAM', 'M-02', 100], ['HV-002', 'MAM', 'M-03', 230], ['BR-001', 'MAM', 'M-04', 144]]) {
      const urun = D.urun.find((x) => x.kod === u); const raf = rafBul(d, r);
      D.stok.push({ urun_id: urun.id, raf_id: raf.id, miktar: m, guncelleme_zamani: simdi() });
      const kimlik = uuid();
      D.islem_kaydi.push({ islem_kimligi: kimlik, islem_turu: 'acilis', kullanici_id: 'k-selin', zaman: simdi(), sonuc: {} });
      hareketEkle({ islem_kimligi: kimlik, tur: 'giris', urun_id: urun.id, hedef_raf_id: raf.id, miktar: m, girilen_miktar: m, girilen_birim: urun.temel_birim, carpan: 1, neden: 'acilis', belge_no: 'ACILIS', aciklama: 'Demo açılış stoğu', kullanici_id: 'k-selin' });
    }
  }
  const rafBul = (depoKod, rafKod) => D.raf.find((r) => r.depo_id === `d-${depoKod}` && r.kod === rafKod);
  function hareketEkle(h) {
    const satir = { id: ++D.sayac.hareket, kaynak_raf_id: null, hedef_raf_id: null, neden: null, belge_no: null, aciklama: null, transfer_id: null, sayim_id: null, ters_kayit_hareket_id: null, zaman: simdi(), ...h };
    D.hareket.push(satir); return satir;
  }
  veriKur();

  // ---------------- Oturum ----------------
  let oturum = null;
  try { oturum = JSON.parse(localStorage.getItem('sahte-oturum') || 'null'); } catch { oturum = null; }
  const dinleyiciler = [];
  const yay = (olay) => dinleyiciler.forEach((f) => f(olay, oturum));
  const ben = () => D.kullanici.find((k) => k.id === oturum?.user?.id) || null;

  const depoGorebilir = (depoId) => { const k = ben(); return !!k && k.aktif && (k.rol === 'sorumlu' || D.depo_yetki.some((y) => y.kullanici_id === k.id && y.depo_id === depoId)); };
  const rafDeposu = (rafId) => D.raf.find((r) => r.id === rafId)?.depo_id;
  const aktifMi = () => !!ben()?.aktif;

  // ---------------- Görünümler (RLS dahil) ----------------
  const urunu = (id) => D.urun.find((u) => u.id === id);
  const rafi = (id) => D.raf.find((r) => r.id === id);
  const deposu = (id) => D.depo.find((d) => d.id === id);
  const kisi = (id) => D.kullanici.find((k) => k.id === id);
  const TABLOLAR = {
    kullanici: () => D.kullanici.filter((k) => k.id === ben()?.id || aktifMi()).map(({ email, ...k }) => k),
    depo: () => (aktifMi() ? D.depo : []),
    raf: () => (aktifMi() ? D.raf : []),
    urun: () => (aktifMi() ? D.urun : []),
    kritik_seviye: () => (aktifMi() ? D.kritik_seviye : []),
    depo_yetki: () => D.depo_yetki.filter((y) => y.kullanici_id === ben()?.id || ben()?.rol === 'sorumlu'),
    v_depolarim: () => D.depo.filter((d) => d.aktif && depoGorebilir(d.id)).map(({ id, kod, ad }) => ({ id, kod, ad })),
    v_stok: () => D.stok.filter((s) => depoGorebilir(rafDeposu(s.raf_id))).map((s) => {
      const u = urunu(s.urun_id), r = rafi(s.raf_id), d = deposu(r.depo_id);
      return { urun_id: u.id, urun_kod: u.kod, urun_ad: u.ad, temel_birim: u.temel_birim, paket_birimi: u.paket_birimi, paket_carpani: u.paket_carpani, raf_id: r.id, raf_kod: r.kod, depo_id: d.id, depo_kod: d.kod, depo_ad: d.ad, miktar: s.miktar, guncelleme_zamani: s.guncelleme_zamani };
    }),
    v_depo_stok: () => {
      const ciftler = new Map();
      for (const s of D.stok) ciftler.set(`${s.urun_id}|${rafDeposu(s.raf_id)}`, [s.urun_id, rafDeposu(s.raf_id)]);
      for (const k of D.kritik_seviye) ciftler.set(`${k.urun_id}|${k.depo_id}`, [k.urun_id, k.depo_id]);
      for (const t of D.transfer.filter((t) => t.durum === 'yolda')) ciftler.set(`${t.urun_id}|${t.hedef_depo_id}`, [t.urun_id, t.hedef_depo_id]);
      return [...ciftler.values()].filter(([, d]) => depoGorebilir(d)).map(([uId, dId]) => {
        const u = urunu(uId), d = deposu(dId);
        const toplam = yuvarla(D.stok.filter((s) => s.urun_id === uId && rafDeposu(s.raf_id) === dId).reduce((a, s) => a + s.miktar, 0));
        const yolda = yuvarla(D.transfer.filter((t) => t.durum === 'yolda' && t.urun_id === uId && t.hedef_depo_id === dId).reduce((a, t) => a + t.miktar, 0));
        const esik = D.kritik_seviye.find((k) => k.urun_id === uId && k.depo_id === dId)?.esik ?? null;
        return { urun_id: uId, urun_kod: u.kod, urun_ad: u.ad, temel_birim: u.temel_birim, depo_id: dId, depo_kod: d.kod, depo_ad: d.ad, toplam, yolda_gelen: yolda, esik, kritik: esik != null && toplam < esik };
      });
    },
    v_transfer: () => D.transfer.filter((t) => depoGorebilir(rafDeposu(t.kaynak_raf_id)) || depoGorebilir(t.hedef_depo_id)).map((t) => {
      const u = urunu(t.urun_id), rk = rafi(t.kaynak_raf_id), rh = t.hedef_raf_id ? rafi(t.hedef_raf_id) : null;
      const bitis = t.teslim_zamani || t.iptal_zamani || simdi();
      return { transfer_no: t.id, durum: t.durum, urun_id: u.id, urun_kod: u.kod, urun_ad: u.ad, temel_birim: u.temel_birim, miktar: t.miktar,
        kaynak_raf_id: rk.id, kaynak_raf_kod: rk.kod, kaynak_depo_id: rk.depo_id, kaynak_depo_kod: deposu(rk.depo_id).kod,
        hedef_depo_id: t.hedef_depo_id, hedef_depo_kod: deposu(t.hedef_depo_id).kod, hedef_raf_id: rh?.id ?? null, hedef_raf_kod: rh?.kod ?? null,
        gonderen_id: t.gonderen_id, gonderen: kisi(t.gonderen_id).ad_soyad, gonderim_zamani: t.gonderim_zamani,
        teslim_alan_id: t.teslim_alan_id, teslim_alan: t.teslim_alan_id ? kisi(t.teslim_alan_id).ad_soyad : null, teslim_zamani: t.teslim_zamani,
        iptal_eden_id: t.iptal_eden_id, iptal_eden: t.iptal_eden_id ? kisi(t.iptal_eden_id).ad_soyad : null, iptal_zamani: t.iptal_zamani, iptal_gerekcesi: t.iptal_gerekcesi,
        gecen_saat: yuvarla((new Date(bitis) - new Date(t.gonderim_zamani)) / 36e5) };
    }),
    v_sayim: () => D.sayim.filter((s) => depoGorebilir(rafDeposu(s.raf_id))).map((s) => {
      const u = urunu(s.urun_id), r = rafi(s.raf_id);
      return { sayim_no: s.id, durum: s.durum, urun_id: u.id, urun_kod: u.kod, urun_ad: u.ad, temel_birim: u.temel_birim, raf_id: r.id, raf_kod: r.kod, depo_id: r.depo_id, depo_kod: deposu(r.depo_id).kod,
        sistem_miktari: s.sistem_miktari, sayilan_miktar: s.sayilan_miktar, fark: yuvarla(s.sayilan_miktar - s.sistem_miktari), sayan_id: s.sayan_id, sayan: kisi(s.sayan_id).ad_soyad, sayim_zamani: s.sayim_zamani,
        karar_veren_id: s.karar_veren_id, karar_veren: s.karar_veren_id ? kisi(s.karar_veren_id).ad_soyad : null, karar_zamani: s.karar_zamani, gerekce: s.gerekce };
    }),
    v_hareket: () => D.hareket.filter((h) => ben()?.rol === 'sorumlu' && aktifMi()
      || (h.kaynak_raf_id && depoGorebilir(rafDeposu(h.kaynak_raf_id))) || (h.hedef_raf_id && depoGorebilir(rafDeposu(h.hedef_raf_id)))
      || (h.transfer_id && (() => { const t = D.transfer.find((x) => x.id === h.transfer_id); return depoGorebilir(rafDeposu(t.kaynak_raf_id)) || depoGorebilir(t.hedef_depo_id); })())).map((h) => {
      const u = urunu(h.urun_id), rk = h.kaynak_raf_id ? rafi(h.kaynak_raf_id) : null, rh = h.hedef_raf_id ? rafi(h.hedef_raf_id) : null;
      const t = h.transfer_id ? D.transfer.find((x) => x.id === h.transfer_id) : null;
      return { hareket_no: h.id, zaman: h.zaman, tur: h.tur, urun_id: u.id, urun_kod: u.kod, urun_ad: u.ad, temel_birim: u.temel_birim, miktar: h.miktar, girilen_miktar: h.girilen_miktar, girilen_birim: h.girilen_birim, carpan: h.carpan,
        neden: h.neden, belge_no: h.belge_no, aciklama: h.aciklama, kaynak_raf_id: rk?.id ?? null, kaynak_raf_kod: rk?.kod ?? null, kaynak_depo_id: rk?.depo_id ?? null, kaynak_depo_kod: rk ? deposu(rk.depo_id).kod : null,
        hedef_raf_id: rh?.id ?? null, hedef_raf_kod: rh?.kod ?? null, hedef_depo_id: rh?.depo_id ?? null, hedef_depo_kod: rh ? deposu(rh.depo_id).kod : null,
        transfer_id: h.transfer_id, transfer_hedef_depo_id: t?.hedef_depo_id ?? null, transfer_hedef_depo_kod: t ? deposu(t.hedef_depo_id).kod : null,
        sayim_id: h.sayim_id, ters_kayit_hareket_id: h.ters_kayit_hareket_id, ters_kaydi_var: D.hareket.some((x) => x.ters_kayit_hareket_id === h.id),
        kullanici_id: h.kullanici_id, kullanici: kisi(h.kullanici_id).ad_soyad };
    }),
    islem_kaydi: () => D.islem_kaydi.filter((i) => i.kullanici_id === ben()?.id),
  };
  TABLOLAR.stok = () => D.stok.filter((s) => depoGorebilir(rafDeposu(s.raf_id)));
  TABLOLAR.transfer = () => D.transfer.filter((t) => depoGorebilir(rafDeposu(t.kaynak_raf_id)) || depoGorebilir(t.hedef_depo_id));
  TABLOLAR.sayim = () => D.sayim.filter((s) => depoGorebilir(rafDeposu(s.raf_id)));
  TABLOLAR.hareket = () => D.hareket.filter((h) => TABLOLAR.v_hareket().some((v) => v.hareket_no === h.id));

  // ---------------- İstek gecikmesi ve kesinti taklidi ----------------
  async function ag(signal) {
    await new Promise((cevap, red) => {
      const sure = SAHTE.cevapsiz > 0 ? (SAHTE.cevapsiz--, 600000) : SAHTE.gecikme;
      const z = setTimeout(cevap, sure);
      signal?.addEventListener('abort', () => { clearTimeout(z); const e = new Error('The operation was aborted.'); e.name = 'AbortError'; red(e); });
    });
    if (SAHTE.kopacak > 0) { SAHTE.kopacak--; throw new TypeError('Failed to fetch'); }
  }
  const hata = (message, hint, code = 'P0001', details = null) => ({ data: null, error: { message, hint, code, details }, count: null });

  // ---------------- Sorgu kurucusu ----------------
  class Sorgu {
    constructor(tablo) { this.tablo = tablo; this.filtreler = []; this.sira = []; this.sinir = null; this.tek = null; this.sayim = false; this.bas = false; this.sinyal = null; }
    select(_kolonlar, secenek = {}) { this.sayim = !!secenek.count; this.bas = !!secenek.head; return this; }
    eq(k, v) { this.filtreler.push((r) => r[k] === v); return this; }
    neq(k, v) { this.filtreler.push((r) => r[k] !== v); return this; }
    gt(k, v) { this.filtreler.push((r) => r[k] > v); return this; }
    gte(k, v) { this.filtreler.push((r) => r[k] >= v); return this; }
    lt(k, v) { this.filtreler.push((r) => r[k] < v); return this; }
    lte(k, v) { this.filtreler.push((r) => r[k] <= v); return this; }
    in(k, dizi) { this.filtreler.push((r) => dizi.includes(r[k])); return this; }
    is(k, v) { this.filtreler.push((r) => (r[k] ?? null) === v); return this; }
    or(ifade) { // yalnız "a.eq.x,b.eq.y" biçimi
      const kosullar = ifade.split(',').map((p) => p.split('.'));
      this.filtreler.push((r) => kosullar.some(([k, op, ...v]) => op === 'eq' && String(r[k]) === v.join('.')));
      return this;
    }
    order(k, { ascending = true } = {}) { this.sira.push([k, ascending]); return this; }
    limit(n) { this.sinir = n; return this; }
    maybeSingle() { this.tek = 'belki'; return this; }
    single() { this.tek = 'kesin'; return this; }
    abortSignal(s) { this.sinyal = s; return this; }
    then(cevap, red) { return this.calistir().then(cevap, red); }
    async calistir() {
      SAHTE.cagrilar.push({ tur: 'oku', tablo: this.tablo });
      try { await ag(this.sinyal); } catch (e) { return { data: null, error: { message: `${e.name}: ${e.message}`, details: '', hint: '', code: '' }, count: null }; }
      const kaynak = TABLOLAR[this.tablo];
      if (!kaynak) return hata(`relation "public.${this.tablo}" does not exist`, null, '42P01');
      if (!oturum) return hata(`permission denied for table ${this.tablo}`, null, '42501');
      let satirlar = kopya(kaynak()).filter((r) => this.filtreler.every((f) => f(r)));
      for (const [k, artan] of [...this.sira].reverse()) satirlar.sort((a, b) => (a[k] < b[k] ? -1 : a[k] > b[k] ? 1 : 0) * (artan ? 1 : -1));
      const adet = satirlar.length;
      if (this.sinir != null) satirlar = satirlar.slice(0, this.sinir);
      if (this.bas) return { data: null, error: null, count: adet };
      if (this.tek) {
        if (satirlar.length > 1 || (this.tek === 'kesin' && !satirlar.length)) return hata('JSON object requested, multiple (or no) rows returned', null, 'PGRST116');
        return { data: satirlar[0] ?? null, error: null, count: null };
      }
      return { data: satirlar, error: null, count: this.sayim ? adet : null };
    }
  }

  // ---------------- İş kuralı fonksiyonları (sadeleştirilmiş) ----------------
  class Red extends Error { constructor(m, hint, code = 'P0001') { super(m); this.hint = hint; this.code = code; } }
  const sayiYaz = (n) => (Number.isInteger(n) ? String(n) : String(n).replace('.', ','));
  function dogrula(sorumlu = false) {
    const k = ben();
    if (!k) throw new Red('Oturum bulunamadı. Lütfen yeniden giriş yapın.', 'OTURUM', '28000');
    if (!k.aktif) throw new Red('Hesabınız devre dışı. Depo sorumlusuyla görüşün.', 'S-14', '42501');
    if (sorumlu && k.rol !== 'sorumlu') throw new Red('Bu işlem için yetkiniz yok; yalnız depo sorumlusu yapabilir.', 'S-11', '42501');
    return k;
  }
  function yetkiIste(depoId) { if (!depoGorebilir(depoId)) throw new Red('Bu depoda işlem yetkiniz yok.', 'S-12', '42501'); }
  function urunGetir(id) { const u = urunu(id); if (!u) throw new Red('Ürün bulunamadı.', 'G-03'); if (!u.aktif) throw new Red('Bu ürün kullanımdan kaldırıldı (pasif). Depo sorumlusuna danışın.', 'S-13'); return u; }
  function rafGetir(id) { const r = rafi(id); if (!r) throw new Red('Raf bulunamadı.', 'RAF'); if (!r.aktif) throw new Red(`${r.kod} rafı kullanım dışı (pasif). Depo sorumlusuna danışın.`, 'S-13'); return r; }
  function miktarCevir(u, m, birim, sifir = false) {
    if (m == null || m < 0 || (m === 0 && !sifir)) throw new Red("Miktar 0'dan büyük olmalı.", 'S-02');
    let carpan;
    if (birim === u.temel_birim) {
      carpan = 1;
      if (u.temel_birim === 'adet' && !Number.isInteger(m)) throw new Red('Bu ürün adetle sayılır; tam sayı girin.', 'S-02');
      if (yuvarla(m) !== m) throw new Red('Miktar en fazla iki ondalık basamak içerebilir.', 'S-02');
    } else if (u.paket_birimi && birim === u.paket_birimi) {
      carpan = u.paket_carpani;
      if (!Number.isInteger(m)) throw new Red(`${u.paket_birimi[0].toLocaleUpperCase('tr')}${u.paket_birimi.slice(1)} sayısı tam sayı olmalı.`, 'S-02');
    } else throw new Red(`"${birim ?? '(boş)'}" bu ürün için tanımlı bir birim değil. Geçerli birimler: ${[u.temel_birim, u.paket_birimi].filter(Boolean).join(', ')}.`, 'S-01');
    return { temel: yuvarla(m * carpan), carpan };
  }
  function zorunlu(tur, neden, belge, aciklama) {
    const belgeVar = !!(belge && belge.trim()), aciklamaVar = (aciklama || '').trim().length >= 3;
    if (tur === 'giris') {
      if (!['tedarik', 'uretimden', 'iade'].includes(neden)) throw new Red('Giriş kaynağını seçin: tedarik, üretimden veya iade.', 'IK-14');
      if (neden === 'tedarik' && !belgeVar) throw new Red('Tedarik girişinde irsaliye numarası zorunlu.', 'IK-14');
    } else if (tur === 'cikis') {
      if (!['uretime', 'sevkiyat', 'fire', 'kayip', 'iade'].includes(neden)) throw new Red('Çıkış nedenini seçin: üretime, sevkiyat, fire, kayıp veya iade.', 'IK-14');
      if (['uretime', 'sevkiyat', 'iade'].includes(neden) && !belgeVar) throw new Red('Bu çıkış için belge numarası (iş emri veya sevk irsaliyesi) zorunlu.', 'IK-14');
      if (['fire', 'kayip'].includes(neden) && !aciklamaVar) throw new Red('Fire ve kayıpta açıklama zorunlu.', 'IK-14');
    }
  }
  function onceki(kimlik, k) {
    if (!kimlik) throw new Red('İşlem kimliği eksik; sayfayı yenileyip tekrar deneyin.', 'S-05');
    const v = D.islem_kaydi.find((i) => i.islem_kimligi === kimlik);
    if (!v) return null;
    if (v.kullanici_id !== k.id) throw new Red('Geçersiz işlem kimliği.', 'S-05');
    return { ...v.sonuc, tekrar: true };
  }
  const kayitAc = (kimlik, tur, k, sonuc) => { D.islem_kaydi.push({ islem_kimligi: kimlik, islem_turu: tur, kullanici_id: k.id, zaman: simdi(), sonuc }); return { ...sonuc, tekrar: false }; };
  const stokSatiri = (uId, rId) => D.stok.find((s) => s.urun_id === uId && s.raf_id === rId);
  function stokEkle(uId, rId, m) { let s = stokSatiri(uId, rId); if (!s) { s = { urun_id: uId, raf_id: rId, miktar: 0 }; D.stok.push(s); } s.miktar = yuvarla(s.miktar + m); s.guncelleme_zamani = simdi(); return s.miktar; }
  function stokDus(u, r, m) {
    const s = stokSatiri(u.id, r.id); const mevcut = s?.miktar ?? 0;
    if (mevcut < m) throw new Red(`Yetersiz stok: ${r.kod} rafında ${sayiYaz(mevcut)} ${u.temel_birim} var, ${sayiYaz(m)} ${u.temel_birim} istendi.`, 'S-03', 'P0001');
    s.miktar = yuvarla(mevcut - m); s.guncelleme_zamani = simdi(); return s.miktar;
  }
  function depoDurumu(uId, dId) {
    const toplam = yuvarla(D.stok.filter((s) => s.urun_id === uId && rafDeposu(s.raf_id) === dId).reduce((a, s) => a + s.miktar, 0));
    const esik = D.kritik_seviye.find((x) => x.urun_id === uId && x.depo_id === dId)?.esik ?? null;
    return { toplam, esik, kritik: esik != null && toplam < esik };
  }
  const bos = (x) => (x == null || !String(x).trim() ? null : String(x).trim());

  const RPC = {
    urun_ara({ p_metin = '' }) {
      if (!oturum || !aktifMi()) return [];
      const norm = (s) => s.replace(/[İIı]/g, 'i').replace(/[Ğğ]/g, 'g').replace(/[Üü]/g, 'u').replace(/[Şş]/g, 's').replace(/[Öö]/g, 'o').replace(/[Çç]/g, 'c').toLowerCase();
      const aranan = norm(p_metin.trim());
      return D.urun.filter((u) => norm(`${u.kod} ${u.ad}`).includes(aranan))
        .sort((a, b) => (b.aktif - a.aktif) || a.kod.localeCompare(b.kod))
        .map((u) => ({ ...u, toplam_stok: yuvarla(D.stok.filter((s) => s.urun_id === u.id && depoGorebilir(rafDeposu(s.raf_id))).reduce((a, s) => a + s.miktar, 0)) }));
    },
    stok_giris(p) { return stokHareketi('giris', p); },
    stok_cikis(p) { return stokHareketi('cikis', p); },
    raf_transfer(p) {
      const k = dogrula(); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const u = urunGetir(p.p_urun_id), rk = rafGetir(p.p_kaynak_raf_id), rh = rafGetir(p.p_hedef_raf_id);
      if (rk.id === rh.id) throw new Red('Kaynak ve hedef raf aynı olamaz.', 'S-08');
      if (rk.depo_id !== rh.depo_id) throw new Red('Raf transferi aynı depo içinde yapılır; başka depoya göndermek için Depo transferini kullanın.', 'IK-07');
      yetkiIste(rk.depo_id); const { temel, carpan } = miktarCevir(u, p.p_miktar, p.p_birim);
      const kalan = stokDus(u, rk, temel); const yeni = stokEkle(u.id, rh.id, temel);
      const h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'raf_transfer', urun_id: u.id, kaynak_raf_id: rk.id, hedef_raf_id: rh.id, miktar: temel, girilen_miktar: p.p_miktar, girilen_birim: p.p_birim, carpan, aciklama: bos(p.p_aciklama), kullanici_id: k.id });
      return kayitAc(p.p_islem_kimligi, 'raf_transfer', k, { hareket_no: h.id, urun: u.kod, miktar: temel, birim: u.temel_birim, kaynak_raf: rk.kod, kaynak_kalan: kalan, hedef_raf: rh.kod, hedef_yeni: yeni });
    },
    transfer_gonder(p) {
      const k = dogrula(); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const u = urunGetir(p.p_urun_id), rk = rafGetir(p.p_kaynak_raf_id), d = deposu(p.p_hedef_depo_id);
      if (!d || !d.aktif) throw new Red('Hedef depo bulunamadı veya kullanım dışı.', 'IK-07');
      if (d.id === rk.depo_id) throw new Red('Kaynak ve hedef depo aynı; aynı depo içindeki taşıma için Raf transferini kullanın.', 'S-08');
      yetkiIste(rk.depo_id); const { temel, carpan } = miktarCevir(u, p.p_miktar, p.p_birim);
      const kalan = stokDus(u, rk, temel);
      const t = { id: ++D.sayac.transfer, islem_kimligi: p.p_islem_kimligi, urun_id: u.id, kaynak_raf_id: rk.id, hedef_depo_id: d.id, hedef_raf_id: null, miktar: temel, durum: 'yolda', gonderen_id: k.id, gonderim_zamani: simdi(), teslim_alan_id: null, teslim_zamani: null, iptal_eden_id: null, iptal_zamani: null, iptal_gerekcesi: null };
      D.transfer.push(t);
      const h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'transfer_gonder', urun_id: u.id, kaynak_raf_id: rk.id, miktar: temel, girilen_miktar: p.p_miktar, girilen_birim: p.p_birim, carpan, aciklama: bos(p.p_aciklama), transfer_id: t.id, kullanici_id: k.id });
      return kayitAc(p.p_islem_kimligi, 'transfer_gonder', k, { transfer_no: t.id, hareket_no: h.id, urun: u.kod, miktar: temel, birim: u.temel_birim, kaynak_raf: rk.kod, kaynak_kalan: kalan, hedef_depo: d.kod, durum: 'yolda' });
    },
    transfer_teslim_al(p) {
      const k = dogrula(); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const t = D.transfer.find((x) => x.id === p.p_transfer_id);
      if (!t) throw new Red('Transfer bulunamadı.', 'S-09');
      if (t.durum === 'teslim_edildi') throw new Red('Bu transfer zaten teslim alınmış.', 'S-09');
      if (t.durum === 'iptal') throw new Red('Bu transfer iptal edilmiş; teslim alınamaz.', 'S-09');
      yetkiIste(t.hedef_depo_id);
      if (t.gonderen_id === k.id) throw new Red('Transferi gönderen kişi teslim alamaz; hedef depodaki başka bir kullanıcı veya depo sorumlusu teslim almalı.', 'S-09');
      const rh = rafGetir(p.p_hedef_raf_id);
      if (rh.depo_id !== t.hedef_depo_id) throw new Red('Seçilen raf transferin hedef deposunda değil.', 'S-09');
      const u = urunu(t.urun_id); const yeni = stokEkle(u.id, rh.id, t.miktar);
      Object.assign(t, { durum: 'teslim_edildi', hedef_raf_id: rh.id, teslim_alan_id: k.id, teslim_zamani: simdi() });
      const h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'transfer_teslim', urun_id: u.id, hedef_raf_id: rh.id, miktar: t.miktar, girilen_miktar: t.miktar, girilen_birim: u.temel_birim, carpan: 1, transfer_id: t.id, kullanici_id: k.id });
      return kayitAc(p.p_islem_kimligi, 'transfer_teslim', k, { transfer_no: t.id, hareket_no: h.id, urun: u.kod, miktar: t.miktar, birim: u.temel_birim, hedef_raf: rh.kod, raf_miktari: yeni, durum: 'teslim_edildi' });
    },
    transfer_iptal(p) {
      const k = dogrula(true); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const t = D.transfer.find((x) => x.id === p.p_transfer_id);
      if (!t) throw new Red('Transfer bulunamadı.', 'S-09');
      if (t.durum !== 'yolda') throw new Red('Yalnız yoldaki (teslim alınmamış) transfer iptal edilebilir.', 'IK-09');
      if ((p.p_gerekce || '').trim().length < 3) throw new Red('İptal için gerekçe yazın.', 'IK-14');
      const u = urunu(t.urun_id); const yeni = stokEkle(u.id, t.kaynak_raf_id, t.miktar);
      Object.assign(t, { durum: 'iptal', iptal_eden_id: k.id, iptal_zamani: simdi(), iptal_gerekcesi: p.p_gerekce.trim() });
      const h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'transfer_iptal', urun_id: u.id, hedef_raf_id: t.kaynak_raf_id, miktar: t.miktar, girilen_miktar: t.miktar, girilen_birim: u.temel_birim, carpan: 1, aciklama: p.p_gerekce.trim(), transfer_id: t.id, kullanici_id: k.id });
      return kayitAc(p.p_islem_kimligi, 'transfer_iptal', k, { transfer_no: t.id, hareket_no: h.id, urun: u.kod, miktar: t.miktar, birim: u.temel_birim, kaynak_raf: rafi(t.kaynak_raf_id).kod, raf_miktari: yeni, durum: 'iptal' });
    },
    sayim_gir(p) {
      const k = dogrula(); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const u = urunGetir(p.p_urun_id), r = rafGetir(p.p_raf_id); yetkiIste(r.depo_id);
      const { temel } = miktarCevir(u, p.p_sayilan_miktar, p.p_birim, true);
      if (D.sayim.some((s) => s.urun_id === u.id && s.raf_id === r.id && s.durum === 'bekliyor')) throw new Red('Bu raf ve ürün için onay bekleyen bir sayım zaten var; önce o sonuçlanmalı.', 'S-10');
      const sistem = stokSatiri(u.id, r.id)?.miktar ?? 0;
      const fark = yuvarla(temel - sistem);
      const s = { id: ++D.sayac.sayim, islem_kimligi: p.p_islem_kimligi, urun_id: u.id, raf_id: r.id, sistem_miktari: sistem, sayilan_miktar: temel, sayan_id: k.id, sayim_zamani: simdi(),
        durum: fark === 0 ? 'onaylandi' : 'bekliyor', karar_veren_id: fark === 0 ? k.id : null, karar_zamani: fark === 0 ? simdi() : null, gerekce: fark === 0 ? 'Fark yok; sayım kendiliğinden kapandı.' : null };
      D.sayim.push(s);
      return kayitAc(p.p_islem_kimligi, 'sayim', k, { sayim_no: s.id, urun: u.kod, raf: r.kod, birim: u.temel_birim, sistem_miktari: sistem, sayilan_miktar: temel, fark, durum: s.durum });
    },
    sayim_karar(p) {
      const k = dogrula(true); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const s = D.sayim.find((x) => x.id === p.p_sayim_id);
      if (!s) throw new Red('Sayım bulunamadı.', 'S-10');
      if (s.durum !== 'bekliyor') throw new Red('Bu sayım zaten sonuçlanmış.', 'S-10');
      const u = urunu(s.urun_id), r = rafi(s.raf_id), fark = yuvarla(s.sayilan_miktar - s.sistem_miktari);
      if (!p.p_onay) {
        if ((p.p_gerekce || '').trim().length < 3) throw new Red('Reddetmek için gerekçe yazın.', 'IK-14');
        Object.assign(s, { durum: 'reddedildi', karar_veren_id: k.id, karar_zamani: simdi(), gerekce: p.p_gerekce.trim() });
        return kayitAc(p.p_islem_kimligi, 'sayim_ret', k, { sayim_no: s.id, durum: 'reddedildi', urun: u.kod, raf: r.kod });
      }
      let yeni = null, h = null;
      if (fark < 0) {
        try { yeni = stokDus(u, r, -fark); } catch { throw new Red('Fark uygulanamıyor: sayımdan sonraki hareketlerle stok eksiye düşer. Sayımı reddedip yeniden saydırın.', 'S-10'); }
        h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'sayim_duzeltme', urun_id: u.id, kaynak_raf_id: r.id, miktar: -fark, girilen_miktar: -fark, girilen_birim: u.temel_birim, carpan: 1, aciklama: bos(p.p_gerekce) || 'Sayım farkı onaylandı', sayim_id: s.id, kullanici_id: k.id });
      } else if (fark > 0) {
        yeni = stokEkle(u.id, r.id, fark);
        h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'sayim_duzeltme', urun_id: u.id, hedef_raf_id: r.id, miktar: fark, girilen_miktar: fark, girilen_birim: u.temel_birim, carpan: 1, aciklama: bos(p.p_gerekce) || 'Sayım farkı onaylandı', sayim_id: s.id, kullanici_id: k.id });
      }
      Object.assign(s, { durum: 'onaylandi', karar_veren_id: k.id, karar_zamani: simdi(), gerekce: bos(p.p_gerekce) });
      return kayitAc(p.p_islem_kimligi, 'sayim_onay', k, { sayim_no: s.id, durum: 'onaylandi', urun: u.kod, raf: r.kod, birim: u.temel_birim, fark, hareket_no: h?.id ?? null, raf_miktari: yeni });
    },
    ters_kayit(p) {
      const k = dogrula(true); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
      const h = D.hareket.find((x) => x.id === p.p_hareket_no);
      if (!h) throw new Red('Hareket bulunamadı.', 'IK-11');
      if (!['giris', 'cikis', 'raf_transfer', 'transfer_teslim'].includes(h.tur)) throw new Red('Gönderim kaydı ters kayıtla düzeltilmez: transfer yoldaysa iptal edin, teslim alındıysa teslim kaydını ters kayıtla düzeltin.', 'IK-11');
      if (D.hareket.some((x) => x.ters_kayit_hareket_id === h.id)) throw new Red('Bu hareket zaten ters kayıtla düzeltilmiş.', 'IK-11');
      if ((p.p_aciklama || '').trim().length < 3) throw new Red('Ters kayıt için açıklama yazın.', 'IK-14');
      const u = urunGetir(h.urun_id);
      const dus = h.hedef_raf_id; const ekle = h.tur === 'transfer_teslim' ? D.transfer.find((t) => t.id === h.transfer_id).kaynak_raf_id : h.kaynak_raf_id;
      if (dus) stokDus(u, rafi(dus), h.miktar);
      if (ekle) { rafGetir(ekle); stokEkle(u.id, ekle, h.miktar); }
      const yeni = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur: 'ters_kayit', urun_id: u.id, kaynak_raf_id: dus, hedef_raf_id: ekle, miktar: h.miktar, girilen_miktar: h.girilen_miktar, girilen_birim: h.girilen_birim, carpan: h.carpan, aciklama: p.p_aciklama.trim(), transfer_id: h.transfer_id, ters_kayit_hareket_id: h.id, kullanici_id: k.id });
      return kayitAc(p.p_islem_kimligi, 'ters_kayit', k, { hareket_no: yeni.id, duzeltilen_hareket_no: h.id, urun: u.kod, miktar: h.miktar, birim: u.temel_birim, cikan_raf: dus ? rafi(dus).kod : null, giren_raf: ekle ? rafi(ekle).kod : null });
    },
    islem_sorgula({ p_islem_kimligi }) {
      const k = dogrula(); const v = D.islem_kaydi.find((i) => i.islem_kimligi === p_islem_kimligi && i.kullanici_id === k.id);
      return v ? { bulundu: true, islem_turu: v.islem_turu, zaman: v.zaman, sonuc: v.sonuc } : { bulundu: false };
    },
    urun_kaydet(p) {
      dogrula(true); const kod = (p.p_kod || '').trim().toUpperCase();
      if (!/^[A-Z]{2}-[0-9]{3}$/.test(kod)) throw new Red('Ürün kodu AA-000 biçiminde olmalı (ör. HV-003).', 'G-15');
      if (!(p.p_ad || '').trim()) throw new Red('Ürün adı boş olamaz.', 'G-15');
      if (!['adet', 'kg'].includes(p.p_temel_birim)) throw new Red('Temel birim adet veya kg olmalı.', 'IK-05');
      const paket = bos(p.p_paket_birimi);
      if ((paket == null) !== (p.p_paket_carpani == null) || (p.p_paket_carpani != null && p.p_paket_carpani <= 0)) throw new Red("Paket birimi ve çarpanı birlikte girilmeli; çarpan 0'dan büyük olmalı.", 'IK-05');
      const var_ = D.urun.find((u) => u.kod === kod);
      if (var_ && var_.temel_birim !== p.p_temel_birim && D.hareket.some((x) => x.urun_id === var_.id)) throw new Red('Hareketi olan ürünün temel birimi değiştirilemez.', 'IK-05');
      if (var_) { Object.assign(var_, { ad: p.p_ad.trim(), temel_birim: p.p_temel_birim, paket_birimi: paket, paket_carpani: p.p_paket_carpani }); return { urun_id: var_.id, kod, yeni: false }; }
      const u = { id: `u-${kod}`, kod, ad: p.p_ad.trim(), temel_birim: p.p_temel_birim, paket_birimi: paket, paket_carpani: p.p_paket_carpani, aktif: true };
      D.urun.push(u); return { urun_id: u.id, kod, yeni: true };
    },
    urun_durum_degistir({ p_urun_id, p_aktif }) {
      dogrula(true);
      if (!p_aktif && (D.stok.some((s) => s.urun_id === p_urun_id && s.miktar > 0) || D.transfer.some((t) => t.urun_id === p_urun_id && t.durum === 'yolda'))) throw new Red('Stoğu veya yoldaki transferi olan ürün pasife alınamaz.', 'S-13');
      const u = urunu(p_urun_id); if (!u) throw new Red('Ürün bulunamadı.', 'G-15'); u.aktif = !!p_aktif; return { urun_id: u.id, aktif: u.aktif };
    },
    raf_durum_degistir({ p_raf_id, p_aktif }) {
      dogrula(true); const r = rafi(p_raf_id); if (!r) throw new Red('Raf bulunamadı.', 'RAF');
      if (!p_aktif && D.stok.some((s) => s.raf_id === r.id && s.miktar > 0)) throw new Red(`${r.kod} rafında stok var; boşaltılmadan pasife alınamaz.`, 'S-13');
      if (!p_aktif && D.transfer.some((t) => t.kaynak_raf_id === r.id && t.durum === 'yolda')) throw new Red(`${r.kod} rafından yola çıkmış bir transfer var; sonuçlanmadan pasife alınamaz.`, 'S-13');
      r.aktif = !!p_aktif; return { raf_id: r.id, raf: r.kod, aktif: r.aktif };
    },
    kritik_seviye_ayarla({ p_urun_id, p_depo_id, p_esik }) {
      dogrula(true); D.kritik_seviye = D.kritik_seviye.filter((x) => !(x.urun_id === p_urun_id && x.depo_id === p_depo_id));
      if (p_esik == null) return { esik: null };
      if (p_esik < 0) throw new Red('Kritik seviye eksi olamaz.', 'IK-13');
      D.kritik_seviye.push({ urun_id: p_urun_id, depo_id: p_depo_id, esik: p_esik }); return { esik: p_esik };
    },
    kullanici_listesi() {
      dogrula(true);
      return D.kullanici.map((k) => ({ id: k.id, ad_soyad: k.ad_soyad, e_posta: k.email, rol: k.rol, aktif: k.aktif,
        depolar: D.depo_yetki.filter((y) => y.kullanici_id === k.id).map((y) => deposu(y.depo_id).kod).sort() }));
    },
    kullanici_guncelle({ p_kullanici_id, p_rol, p_aktif, p_depo_kodlari = [] }) {
      const k = dogrula(true);
      if (!['personel', 'sorumlu'].includes(p_rol)) throw new Red('Rol personel veya sorumlu olmalı.', 'G-17');
      if (p_kullanici_id === k.id && (!p_aktif || p_rol !== 'sorumlu')) throw new Red('Kendi hesabınızı pasife alamaz veya rolünüzü düşüremezsiniz.', 'G-17');
      const hedef = kisi(p_kullanici_id); if (!hedef) throw new Red('Kullanıcı bulunamadı.', 'G-17');
      Object.assign(hedef, { rol: p_rol, aktif: !!p_aktif });
      D.depo_yetki = D.depo_yetki.filter((y) => y.kullanici_id !== hedef.id).concat(D.depo.filter((d) => p_depo_kodlari.includes(d.kod)).map((d) => ({ kullanici_id: hedef.id, depo_id: d.id })));
      return { kullanici_id: hedef.id, rol: p_rol, aktif: !!p_aktif, depolar: p_depo_kodlari };
    },
    demo_verisi_yukle() { dogrula(true); islemVerisiKur(); return { acilis_hareketi: D.hareket.length }; },
  };
  function stokHareketi(tur, p) {
    const k = dogrula(); const o = onceki(p.p_islem_kimligi, k); if (o) return o;
    const u = urunGetir(p.p_urun_id), r = rafGetir(p.p_raf_id); yetkiIste(r.depo_id);
    const { temel, carpan } = miktarCevir(u, p.p_miktar, p.p_birim);
    zorunlu(tur, p.p_neden, p.p_belge_no, p.p_aciklama);
    const rafMiktari = tur === 'giris' ? stokEkle(u.id, r.id, temel) : stokDus(u, r, temel);
    const h = hareketEkle({ islem_kimligi: p.p_islem_kimligi, tur, urun_id: u.id, [tur === 'giris' ? 'hedef_raf_id' : 'kaynak_raf_id']: r.id, miktar: temel, girilen_miktar: p.p_miktar, girilen_birim: p.p_birim, carpan, neden: p.p_neden, belge_no: bos(p.p_belge_no), aciklama: bos(p.p_aciklama), kullanici_id: k.id });
    const dd = depoDurumu(u.id, r.depo_id);
    return kayitAc(p.p_islem_kimligi, tur, k, { hareket_no: h.id, urun: u.kod, raf: r.kod, miktar: temel, birim: u.temel_birim, raf_miktari: rafMiktari, depo_toplam: dd.toplam, esik: dd.esik, kritik: dd.kritik });
  }

  // ---------------- İstemci ----------------
  function createClient() {
    return {
      auth: {
        async getSession() { return { data: { session: oturum }, error: null }; },
        onAuthStateChange(f) { dinleyiciler.push(f); return { data: { subscription: { unsubscribe() {} } } }; },
        async signInWithPassword({ email, password }) {
          await ag();
          const k = D.kullanici.find((x) => x.email === email);
          if (!k || password !== SAHTE.sifre) return { data: { session: null, user: null }, error: { message: 'Invalid login credentials', status: 400, code: 'invalid_credentials' } };
          oturum = { access_token: `sahte-${k.id}`, user: { id: k.id, email: k.email } };
          try { localStorage.setItem('sahte-oturum', JSON.stringify(oturum)); } catch { /* */ }
          yay('SIGNED_IN'); return { data: { session: oturum, user: oturum.user }, error: null };
        },
        async signOut() { oturum = null; try { localStorage.removeItem('sahte-oturum'); } catch { /* */ } yay('SIGNED_OUT'); return { error: null }; },
      },
      from: (tablo) => new Sorgu(tablo),
      rpc(ad, parametreler = {}) {
        let sinyal = null;
        const calistir = async () => {
          SAHTE.cagrilar.push({ tur: 'rpc', ad, parametreler: kopya(parametreler) });
          try { await ag(sinyal); } catch (e) { return { data: null, error: { message: `${e.name}: ${e.message}`, details: '', hint: '', code: '' } }; }
          if (!oturum) return hata(`permission denied for function ${ad}`, null, '42501');
          const f = RPC[ad];
          if (!f) return hata(`Could not find the function public.${ad}`, null, 'PGRST202');
          let sonuc;
          try { sonuc = { data: kopya(f(kopya(parametreler))), error: null }; } catch (e) { if (e instanceof Red) return hata(e.message, e.hint, e.code); throw e; }
          // İşlem veritabanında yapıldı ama yanıt kullanıcıya ulaşmadı (S-06)
          if (SAHTE.yanitKaybi > 0) { SAHTE.yanitKaybi--; return { data: null, error: { message: 'TypeError: Failed to fetch', details: '', hint: '', code: '' } }; }
          return sonuc;
        };
        return { abortSignal(s) { sinyal = s; return this; }, then(c, r) { return calistir().then(c, r); } };
      },
    };
  }

  window.supabase = { createClient };
  SAHTE.veri = D;
  SAHTE.sifirla = () => { veriKur(); };
})();
