// Vercel derlemesinde çalışır: ortam değişkenlerinden app/config.js dosyasını üretir.
// Böylece Supabase adresi ve publishable key GitHub'a girmez (şartname §8).
// Secret key yanlışlıkla girilirse derleme durur: tarayıcıya yalnız publishable key gider (K-05).

import { writeFileSync } from 'node:fs';

const url = (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
const anahtar = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();

function dur(mesaj) {
  console.error(`\n[config-olustur] ${mesaj}\n`);
  process.exit(1);
}

if (!url || !anahtar) dur('SUPABASE_URL ve SUPABASE_PUBLISHABLE_KEY ortam değişkenleri tanımlı olmalı (Vercel > Settings > Environment Variables).');
if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url)) dur('SUPABASE_URL "https://<proje>.supabase.co" biçiminde olmalı.');
if (anahtar.startsWith('sb_secret_')) dur('Bu bir SECRET key. Tarayıcıya yalnız publishable key (sb_publishable_...) gönderilebilir. Secret key\'i hemen Supabase\'te iptal edin.');
if (!anahtar.startsWith('sb_publishable_')) dur('SUPABASE_PUBLISHABLE_KEY "sb_publishable_" ile başlamalı.');

const ayar = {
  supabaseUrl: url,
  supabaseAnahtar: anahtar,
  surum: (process.env.VERCEL_GIT_COMMIT_SHA || 'yerel').slice(0, 7),
};

writeFileSync(new URL('../app/config.js', import.meta.url),
  `// Derleme sırasında üretildi; elle düzenlemeyin.\nwindow.UYGULAMA_AYAR = ${JSON.stringify(ayar)};\n`);
console.log(`[config-olustur] app/config.js üretildi (sürüm ${ayar.surum}).`);
