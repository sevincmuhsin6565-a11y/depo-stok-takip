#!/usr/bin/env bash
# =====================================================================
# YALNIZ YEREL TEST. Aynı anda gelen istekleri gerçek iki ayrı veritabanı
# bağlantısıyla dener (S-04, S-05). calistir.sh'den sonra çalışır.
#
# Not: Gerçekte iki telefonun isteği arasında milisaniyeler olur. Testte
# birinci işlem, kaydı bitirdikten sonra 2 saniye açık tutulur; böylece
# ikinci istek tam o "çakışma anına" denk gelir ve kilit davranışı görünür.
# =====================================================================
set -uo pipefail

KLASOR="$(cd "$(dirname "$0")/.." && pwd)"
export PGHOST="${PGHOST:-/tmp/pgtest}" PGPORT="${PGPORT:-54329}" PGUSER="${PGUSER:-postgres}"
VT=depo_test
GECICI="$(mktemp -d)"
SONUC=0

sql()  { psql -X -q -At -v ON_ERROR_STOP=1 -d "$VT" -c "$1"; }
oturum() {  # oturum <e-posta> <dosya>: verilen kullanıcı olarak SQL dosyasını çalıştırır
  { echo "select set_config('request.jwt.claim.sub', (select id::text from auth.users where email = '$1'), false) \\g /dev/null"
    echo "set role authenticated;"
    cat "$2"; } | psql -X -q -At -d "$VT" 2>&1
}
rapor() {  # rapor <kod> <koşul 0/1> <açıklama>
  if [ "$2" = "1" ]; then echo "  $1  GEÇTİ  $3"; else echo "  $1  KALDI  $3"; SONUC=1; fi
}
demo_sifirla() { sql "select ic.demo_yukle((select id from auth.users where email = 'sorumlu@example.com'))" >/dev/null; }
RAF_A03="(select r.id from public.raf r join public.depo d on d.id = r.depo_id where d.kod = 'MRK' and r.kod = 'A-03')"
RAF_A06="(select r.id from public.raf r join public.depo d on d.id = r.depo_id where d.kod = 'MRK' and r.kod = 'A-06')"
RAF_A01="(select r.id from public.raf r join public.depo d on d.id = r.depo_id where d.kod = 'MRK' and r.kod = 'A-01')"
RAF_A02="(select r.id from public.raf r join public.depo d on d.id = r.depo_id where d.kod = 'MRK' and r.kod = 'A-02')"
URUN() { echo "(select id from public.urun where kod = '$1')"; }

# ---------------------------------------------------------------------
# E1 · S-04: Raftaki son 10 koliyi iki kullanıcı aynı anda çıkarmak istiyor
# ---------------------------------------------------------------------
demo_sifirla
cat > "$GECICI/hazirlik.sql" <<SQL
select public.stok_cikis(gen_random_uuid(), $(URUN AM-001), $RAF_A03, 30, 'adet', 'uretime', 'IE-500');
SQL
oturum hammadde@example.com "$GECICI/hazirlik.sql" >/dev/null

cat > "$GECICI/e1_ayse.sql" <<SQL
begin;
select public.stok_cikis(gen_random_uuid(), $(URUN AM-001), $RAF_A03, 10, 'adet', 'uretime', 'IE-501');
select pg_sleep(2);
commit;
SQL
cat > "$GECICI/e1_selin.sql" <<SQL
select public.stok_cikis(gen_random_uuid(), $(URUN AM-001), $RAF_A03, 10, 'adet', 'uretime', 'IE-502');
SQL

oturum hammadde@example.com "$GECICI/e1_ayse.sql" > "$GECICI/e1_ayse.out" &
sleep 0.5
BAS=$(date +%s.%N)
oturum sorumlu@example.com "$GECICI/e1_selin.sql" > "$GECICI/e1_selin.out"
BEKLEME=$(echo "$(date +%s.%N) - $BAS" | bc)
wait

KALAN=$(sql "select miktar from public.stok where urun_id = $(URUN AM-001) and raf_id = $RAF_A03")
CIKIS=$(sql "select count(*) from public.hareket where tur = 'cikis' and urun_id = $(URUN AM-001)")
echo "E1 · Son 10 adet için iki eşzamanlı çıkış (S-04)"
echo "    Ayşe:  $(grep -o '"hareket_no": [0-9]*' "$GECICI/e1_ayse.out" | head -1 || echo 'hata')"
echo "    Selin: $(grep -o 'Yetersiz stok[^"]*' "$GECICI/e1_selin.out" | head -1 || cat "$GECICI/e1_selin.out")"
echo "    Selin'in isteği $(printf '%.1f' "$BEKLEME") sn bekledi; kalan stok $KALAN; çıkış hareketi $CIKIS"
rapor E1a "$([ "$(grep -c '"hareket_no"' "$GECICI/e1_ayse.out")" = 1 ] && echo 1 || echo 0)" "İlk gelen işlem kaydedildi"
rapor E1b "$(grep -q 'Yetersiz stok: A-03 rafında 0 adet var, 10 adet istendi' "$GECICI/e1_selin.out" && echo 1 || echo 0)" "İkinci işlem bekledi, güncel stoğu (0) gördü ve reddedildi"
rapor E1c "$([ "$KALAN" = "0.00" ] && [ "$CIKIS" = 2 ] && echo 1 || echo 0)" "Stok eksiye düşmedi (0), yalnız 2 çıkış hareketi var (30 + 10)"

# ---------------------------------------------------------------------
# E2 · S-05: Aynı işlem iki kez gönderiliyor (çift tıklama / yeniden deneme)
# ---------------------------------------------------------------------
demo_sifirla
KIMLIK=$(cat /proc/sys/kernel/random/uuid)
cat > "$GECICI/e2_ilk.sql" <<SQL
begin;
select public.stok_giris('$KIMLIK', $(URUN IP-001), $RAF_A06, 4, 'çuval', 'tedarik', 'IRS-777');
select pg_sleep(2);
commit;
SQL
cat > "$GECICI/e2_tekrar.sql" <<SQL
select public.stok_giris('$KIMLIK', $(URUN IP-001), $RAF_A06, 4, 'çuval', 'tedarik', 'IRS-777');
SQL

oturum hammadde@example.com "$GECICI/e2_ilk.sql" > "$GECICI/e2_ilk.out" &
sleep 0.5
oturum hammadde@example.com "$GECICI/e2_tekrar.sql" > "$GECICI/e2_tekrar.out"
wait

ADET=$(sql "select count(*) from public.hareket where islem_kimligi = '$KIMLIK'")
STOK=$(sql "select miktar from public.stok where urun_id = $(URUN IP-001) and raf_id = $RAF_A06")
echo "E2 · Aynı işlemin eşzamanlı ikinci gönderimi (S-05)"
echo "    hareket sayısı $ADET; A-06 stoğu $STOK kg (4 çuval × 25)"
rapor E2a "$(grep -q '"tekrar": false' "$GECICI/e2_ilk.out" && grep -q '"tekrar": true' "$GECICI/e2_tekrar.out" && echo 1 || echo 0)" "İkinci istek yeni işlem yapmadı, ilkinin sonucunu aldı"
rapor E2b "$([ "$ADET" = 1 ] && [ "$STOK" = "100.00" ] && echo 1 || echo 0)" "Tek hareket var; stok bir kez arttı (100 kg)"

# ---------------------------------------------------------------------
# E3 · Yük altında tutarlılık: 8 oturum × 25 işlem aynı iki rafta, karışık yönlerde
# ---------------------------------------------------------------------
demo_sifirla
for i in $(seq 1 8); do
  : > "$GECICI/e3_$i.sql"
  for j in $(seq 1 25); do
    case $((RANDOM % 4)) in
      0) echo "select public.raf_transfer(gen_random_uuid(), $(URUN IP-001), $RAF_A01, $RAF_A02, 5, 'kg');" ;;
      1) echo "select public.raf_transfer(gen_random_uuid(), $(URUN IP-001), $RAF_A02, $RAF_A01, 5, 'kg');" ;;
      2) echo "select public.stok_cikis(gen_random_uuid(), $(URUN IP-001), $RAF_A01, 3, 'kg', 'uretime', 'IE-$i$j');" ;;
      3) echo "select public.stok_giris(gen_random_uuid(), $(URUN IP-001), $RAF_A02, 2, 'kg', 'tedarik', 'IRS-$i$j');" ;;
    esac >> "$GECICI/e3_$i.sql"
  done
done
for i in $(seq 1 8); do
  if [ $((i % 2)) = 0 ]; then KIM=sorumlu@example.com; else KIM=hammadde@example.com; fi
  oturum "$KIM" "$GECICI/e3_$i.sql" > "$GECICI/e3_$i.out" &
done
wait

HATA=$(cat "$GECICI"/e3_*.out | grep -c 'ERROR' || true)
KILIT=$(cat "$GECICI"/e3_*.out | grep -c 'deadlock' || true)
YENI=$(sql "select count(*) from public.hareket where coalesce(neden, '') <> 'acilis'")
TUTARSIZ=$(sql "select count(*) from public.stok s where s.miktar <>
  coalesce((select sum(h.miktar) from public.hareket h where h.urun_id = s.urun_id and h.hedef_raf_id = s.raf_id), 0)
- coalesce((select sum(h.miktar) from public.hareket h where h.urun_id = s.urun_id and h.kaynak_raf_id = s.raf_id), 0)")
TOPLAM=$(sql "select sum(miktar) from public.stok where urun_id = $(URUN IP-001) and raf_id in ($RAF_A01, $RAF_A02)")
BEKLENEN=$(cat "$GECICI"/e3_*.sql | awk '/stok_cikis/ {s -= 3} /stok_giris/ {s += 2} END {printf "%.2f", 2250 + s}')
echo "E3 · 8 eşzamanlı oturum × 25 işlem (200 işlem)"
echo "    hata $HATA, kilitlenme (deadlock) $KILIT, kaydedilen hareket $YENI, A-01 + A-02 = $TOPLAM kg (beklenen $BEKLENEN)"
rapor E3a "$([ "$HATA" = 0 ] && [ "$KILIT" = 0 ] && [ "$YENI" = 200 ] && echo 1 || echo 0)" "200 işlemin hepsi kaydedildi; kilitlenme yok"
rapor E3b "$([ "$TUTARSIZ" = 0 ] && [ "$TOPLAM" = "$BEKLENEN" ] && echo 1 || echo 0)" "Her raftaki stok hareket defteriyle tutarlı; toplam beklenen değerde"

demo_sifirla
rm -rf "$GECICI"
exit $SONUC
