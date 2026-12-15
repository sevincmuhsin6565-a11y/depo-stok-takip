#!/usr/bin/env bash
# =====================================================================
# YALNIZ YEREL TEST. Boş bir test veritabanı açar; Supabase taklidini ve
# proje SQL dosyalarını Supabase'deki sırayla çalıştırır, sonra testleri koşar.
# Kullanım:  bash supabase/test/calistir.sh
# Ortam değişkenleri: PGHOST, PGPORT, PGUSER (varsayılan /tmp/pgtest, 54329, postgres)
# =====================================================================
set -euo pipefail

KLASOR="$(cd "$(dirname "$0")/.." && pwd)"
export PGHOST="${PGHOST:-/tmp/pgtest}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
VT=depo_test
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -d "$VT")                     # süper kullanıcı: yalnız taklit ve testler
SAHIP=(psql -X -q -v ON_ERROR_STOP=1 -d "$VT" -U proje_sahibi)    # Supabase'deki "postgres" gibi, süper kullanıcı değil

psql -X -q -d postgres -c "drop database if exists $VT" -c "create database $VT" >/dev/null

echo "1) Supabase taklidi (süper kullanıcı), proje dosyaları 01–04 (proje_sahibi)"
"${PSQL[@]}" -f "$KLASOR/test/00_yerel_supabase_taklidi.sql"
for f in 01_sema 02_kurallar 03_guvenlik 04_ana_veri; do
  "${SAHIP[@]}" -f "$KLASOR/$f.sql"
done

echo "2) Demo kullanıcıları: Supabase Auth'un yaptığı gibi supabase_auth_admin rolüyle eklenir"
"${PSQL[@]}" <<'SQL'
set role supabase_auth_admin;
insert into auth.users (email, raw_user_meta_data) values
  ('sorumlu@example.com',  '{"ad_soyad": "Selin Aydın"}'),
  ('hammadde@example.com', '{}'),
  ('mamul@example.com',    '{}');
reset role;
SQL
PROFIL=$("${PSQL[@]}" -At -c "select count(*) from public.kullanici")
echo "   tetikleyicinin açtığı profil sayısı: $PROFIL"
"${SAHIP[@]}" -f "$KLASOR/05_demo_kullanicilar.sql"

echo "3) Tekrar çalıştırılabilirlik: 01–05 ikinci kez (proje_sahibi)"
for f in 01_sema 02_kurallar 03_guvenlik 04_ana_veri 05_demo_kullanicilar; do
  "${SAHIP[@]}" -f "$KLASOR/$f.sql"
done

echo "4) Testler"
"${PSQL[@]}" -f "$KLASOR/test/testler.sql" >/dev/null

"${PSQL[@]}" -P footer=off <<'SQL'
\pset border 1
select kod as "Test", case when gecti then 'GEÇTİ' else 'KALDI' end as "Sonuç", aciklama as "Açıklama"
from test.sonuc order by no;
select count(*) filter (where gecti) as "Geçen", count(*) filter (where not gecti) as "Kalan", count(*) as "Toplam"
from test.sonuc;
SQL

KALAN=$("${PSQL[@]}" -At -c "select count(*) from test.sonuc where not gecti")
if [ "$KALAN" != "0" ]; then
  echo "KALAN TESTLERİN AYRINTISI:"
  "${PSQL[@]}" -c "select kod, ayrinti from test.sonuc where not gecti order by no"
  exit 1
fi

echo "5) Eşzamanlılık testleri"
bash "$KLASOR/test/eszamanlilik.sh"
