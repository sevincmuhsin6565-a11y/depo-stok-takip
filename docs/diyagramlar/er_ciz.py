"""ER diyagramını supabase/01_sema.sql ile birebir aynı tablo ve alanlarla çizer.

Kullanım:  python3 docs/diyagramlar/er_ciz.py   (Graphviz "dot" gerekir)
Çıktı:     er-tam.svg/png (tüm alanlar) ve er-ozet.svg/png (yalnız anahtarlar ve ana alanlar)
Gösterim:  Kaz ayağı (crow's foot). || tam bir · o| sıfır ya da bir · o< sıfır ya da çok · |< bir ya da çok
"""
import subprocess
import tempfile
from pathlib import Path

KLASOR = Path(__file__).parent
YAZI = "Liberation Sans"

# Gruplar: ana veri · güncel stok · işlem kayıtları
RENK = {"ana": "#e3e8ef", "stok": "#d5ecd4", "islem": "#f7e1c8", "dis": "#ffffff"}

# tablo: (grup, [(alan, tür, anahtar, özette_göster)])
TABLOLAR = {
    "DEPO": ("ana", [("id", "uuid", "PK", 1), ("kod", "text", "UK", 1), ("ad", "text", "", 1), ("aktif", "bool", "", 0)]),
    "RAF": ("ana", [("id", "uuid", "PK", 1), ("depo_id", "uuid", "FK", 1), ("kod", "text", "", 1), ("aktif", "bool", "", 1)]),
    "URUN": ("ana", [("id", "uuid", "PK", 1), ("kod", "text", "UK", 1), ("ad", "text", "", 1),
                     ("temel_birim", "text", "", 1), ("paket_birimi", "text", "", 0),
                     ("paket_carpani", "numeric", "", 1), ("aktif", "bool", "", 1)]),
    "KULLANICI": ("ana", [("id", "uuid", "PK, FK", 1), ("ad_soyad", "text", "", 1),
                          ("rol", "text", "", 1), ("aktif", "bool", "", 1)]),
    "DEPO_YETKI": ("ana", [("kullanici_id", "uuid", "PK, FK", 1), ("depo_id", "uuid", "PK, FK", 1)]),
    "KRITIK_SEVIYE": ("ana", [("urun_id", "uuid", "PK, FK", 1), ("depo_id", "uuid", "PK, FK", 1), ("esik", "numeric", "", 1)]),
    "STOK": ("stok", [("urun_id", "uuid", "PK, FK", 1), ("raf_id", "uuid", "PK, FK", 1),
                      ("miktar", "numeric", "", 1), ("guncelleme_zamani", "timestamptz", "", 0)]),
    "ISLEM_KAYDI": ("islem", [("islem_kimligi", "uuid", "PK", 1), ("islem_turu", "text", "", 1),
                              ("kullanici_id", "uuid", "FK", 1), ("zaman", "timestamptz", "", 0), ("sonuc", "jsonb", "", 0)]),
    "TRANSFER": ("islem", [("id", "bigint", "PK", 1), ("islem_kimligi", "uuid", "FK, UK", 1), ("urun_id", "uuid", "FK", 1),
                           ("kaynak_raf_id", "uuid", "FK", 1), ("hedef_depo_id", "uuid", "FK", 1), ("hedef_raf_id", "uuid", "FK", 1),
                           ("miktar", "numeric", "", 1), ("durum", "text", "", 1), ("gonderen_id", "uuid", "FK", 1),
                           ("gonderim_zamani", "timestamptz", "", 0), ("teslim_alan_id", "uuid", "FK", 1),
                           ("teslim_zamani", "timestamptz", "", 0), ("iptal_eden_id", "uuid", "FK", 1),
                           ("iptal_zamani", "timestamptz", "", 0), ("iptal_gerekcesi", "text", "", 0)]),
    "SAYIM": ("islem", [("id", "bigint", "PK", 1), ("islem_kimligi", "uuid", "FK, UK", 1), ("urun_id", "uuid", "FK", 1),
                        ("raf_id", "uuid", "FK", 1), ("sistem_miktari", "numeric", "", 1), ("sayilan_miktar", "numeric", "", 1),
                        ("fark", "numeric", "hesap", 1), ("durum", "text", "", 1), ("sayan_id", "uuid", "FK", 1),
                        ("sayim_zamani", "timestamptz", "", 0), ("karar_veren_id", "uuid", "FK", 1),
                        ("karar_zamani", "timestamptz", "", 0), ("gerekce", "text", "", 0)]),
    "HAREKET": ("islem", [("id", "bigint", "PK", 1), ("islem_kimligi", "uuid", "FK, UK", 1), ("tur", "text", "", 1),
                          ("urun_id", "uuid", "FK", 1), ("kaynak_raf_id", "uuid", "FK", 1), ("hedef_raf_id", "uuid", "FK", 1),
                          ("miktar", "numeric", "", 1), ("girilen_miktar", "numeric", "", 1), ("girilen_birim", "text", "", 1),
                          ("carpan", "numeric", "", 1), ("neden", "text", "", 0), ("belge_no", "text", "", 0),
                          ("aciklama", "text", "", 0), ("transfer_id", "bigint", "FK", 1), ("sayim_id", "bigint", "FK", 1),
                          ("ters_kayit_hareket_id", "bigint", "FK, UK", 1), ("kullanici_id", "uuid", "FK", 1),
                          ("zaman", "timestamptz", "", 1)]),
}

TEK, SIFIR_BIR, SIFIR_COK, BIR_COK = "teetee", "teeodot", "crowodot", "crowtee"

# (ana tablo, ana alan, alt tablo, alt alan, ana uçtaki çokluk, alt uçtaki çokluk, etiket)
ILISKILER = [
    ("DEPO", "id", "RAF", "depo_id", TEK, SIFIR_COK, "içerir"),
    ("KULLANICI", "id", "DEPO_YETKI", "kullanici_id", TEK, SIFIR_COK, ""),
    ("DEPO", "id", "DEPO_YETKI", "depo_id", TEK, SIFIR_COK, ""),
    ("URUN", "id", "KRITIK_SEVIYE", "urun_id", TEK, SIFIR_COK, ""),
    ("DEPO", "id", "KRITIK_SEVIYE", "depo_id", TEK, SIFIR_COK, ""),
    ("URUN", "id", "STOK", "urun_id", TEK, SIFIR_COK, ""),
    ("RAF", "id", "STOK", "raf_id", TEK, SIFIR_COK, "tutar"),
    ("KULLANICI", "id", "ISLEM_KAYDI", "kullanici_id", TEK, SIFIR_COK, "başlatır"),
    ("ISLEM_KAYDI", "islem_kimligi", "TRANSFER", "islem_kimligi", TEK, SIFIR_BIR, ""),
    ("ISLEM_KAYDI", "islem_kimligi", "SAYIM", "islem_kimligi", TEK, SIFIR_BIR, ""),
    ("ISLEM_KAYDI", "islem_kimligi", "HAREKET", "islem_kimligi", TEK, SIFIR_BIR, "tek kayıt"),
    ("URUN", "id", "TRANSFER", "urun_id", TEK, SIFIR_COK, ""),
    ("RAF", "id", "TRANSFER", "kaynak_raf_id", TEK, SIFIR_COK, "kaynak"),
    ("DEPO", "id", "TRANSFER", "hedef_depo_id", TEK, SIFIR_COK, "hedef"),
    ("KULLANICI", "id", "TRANSFER", "gonderen_id", TEK, SIFIR_COK, "gönderir"),
    ("URUN", "id", "SAYIM", "urun_id", TEK, SIFIR_COK, ""),
    ("RAF", "id", "SAYIM", "raf_id", TEK, SIFIR_COK, ""),
    ("KULLANICI", "id", "SAYIM", "sayan_id", TEK, SIFIR_COK, "sayar"),
    ("URUN", "id", "HAREKET", "urun_id", TEK, SIFIR_COK, ""),
    ("RAF", "id", "HAREKET", "kaynak_raf_id", SIFIR_BIR, SIFIR_COK, "kaynak"),
    ("RAF", "id", "HAREKET", "hedef_raf_id", SIFIR_BIR, SIFIR_COK, "hedef"),
    ("TRANSFER", "id", "HAREKET", "transfer_id", SIFIR_BIR, BIR_COK, "gönderim, teslim, iptal"),
    ("SAYIM", "id", "HAREKET", "sayim_id", SIFIR_BIR, SIFIR_BIR, "düzeltme"),
    ("HAREKET", "id", "HAREKET", "ters_kayit_hareket_id", SIFIR_BIR, SIFIR_BIR, "ters kaydı"),
    ("KULLANICI", "id", "HAREKET", "kullanici_id", TEK, SIFIR_COK, "kaydeder"),
]
# Özet çizim: tablo çifti başına tek ilişki (kavramsal görünüm)
ILISKILER_OZET = [
    ("DEPO", "RAF", TEK, SIFIR_COK, "içerir"),
    ("KULLANICI", "DEPO_YETKI", TEK, SIFIR_COK, ""),
    ("DEPO", "DEPO_YETKI", TEK, SIFIR_COK, ""),
    ("URUN", "KRITIK_SEVIYE", TEK, SIFIR_COK, ""),
    ("DEPO", "KRITIK_SEVIYE", TEK, SIFIR_COK, ""),
    ("URUN", "STOK", TEK, SIFIR_COK, ""),
    ("RAF", "STOK", TEK, SIFIR_COK, "tutar"),
    ("URUN", "TRANSFER", TEK, SIFIR_COK, ""),
    ("RAF", "TRANSFER", TEK, SIFIR_COK, "kaynak raf"),
    ("DEPO", "TRANSFER", TEK, SIFIR_COK, "hedef depo"),
    ("URUN", "SAYIM", TEK, SIFIR_COK, ""),
    ("RAF", "SAYIM", TEK, SIFIR_COK, ""),
    ("URUN", "HAREKET", TEK, SIFIR_COK, ""),
    ("RAF", "HAREKET", SIFIR_BIR, SIFIR_COK, "kaynak / hedef raf"),
    ("KULLANICI", "HAREKET", TEK, SIFIR_COK, "kaydeder"),
    ("TRANSFER", "HAREKET", SIFIR_BIR, BIR_COK, "gönderim, teslim, iptal"),
    ("SAYIM", "HAREKET", SIFIR_BIR, SIFIR_BIR, "düzeltme"),
    ("ISLEM_KAYDI", "HAREKET", TEK, SIFIR_BIR, "çift kaydı önler"),
    ("KULLANICI", "ISLEM_KAYDI", TEK, SIFIR_COK, ""),
    ("HAREKET", "HAREKET", SIFIR_BIR, SIFIR_BIR, "ters kaydı"),
]

# Tam çizimde ayrıca gösterilen, aynı tabloya giden ek yabancı anahtarlar
EK_ILISKILER = [
    ("RAF", "id", "TRANSFER", "hedef_raf_id", SIFIR_BIR, SIFIR_COK, "teslim rafı"),
    ("KULLANICI", "id", "TRANSFER", "teslim_alan_id", SIFIR_BIR, SIFIR_COK, "teslim alır"),
    ("KULLANICI", "id", "TRANSFER", "iptal_eden_id", SIFIR_BIR, SIFIR_COK, "iptal eder"),
    ("KULLANICI", "id", "SAYIM", "karar_veren_id", SIFIR_BIR, SIFIR_COK, "onaylar"),
]


def tablo_etiketi(ad, grup, alanlar, ozet):
    satirlar = [f'<TR><TD COLSPAN="3" BGCOLOR="{RENK[grup]}"><B>{ad}</B></TD></TR>']
    for alan, tur, anahtar, goster in alanlar:
        if ozet and not goster:
            continue
        kalin = ("<B>", "</B>") if "PK" in anahtar else ("", "")
        gri = lambda m: f'<FONT COLOR="#555555">{m}</FONT>' if m else ""   # boş FONT etiketini Graphviz kabul etmez
        satirlar.append(
            f'<TR><TD ALIGN="LEFT" PORT="{alan}_w">{kalin[0]}{alan}{kalin[1]}</TD>'
            f'<TD ALIGN="LEFT">{gri(tur)}</TD>'
            f'<TD ALIGN="LEFT" PORT="{alan}_e">{gri(anahtar)}</TD></TR>')
    return ('<<TABLE BORDER="0" CELLBORDER="1" CELLSPACING="0" CELLPADDING="4" COLOR="#7a7a7a">'
            + "".join(satirlar) + "</TABLE>>")


def dot_metni(ozet):
    s = ["digraph ER {",
         f'  graph [rankdir=LR, splines=true, nodesep=0.45, ranksep=1.1, fontname="{YAZI}", bgcolor="white", pad=0.3];',
         f'  node [shape=plaintext, fontname="{YAZI}", fontsize=11];',
         f'  edge [fontname="{YAZI}", fontsize=10, color="#555555", fontcolor="#333333", dir=both, arrowsize=0.9];']
    s.append('  AUTH [label=<<TABLE BORDER="1" STYLE="dashed" CELLBORDER="0" CELLPADDING="6" COLOR="#7a7a7a">'
             '<TR><TD PORT="id">auth.users<BR/><FONT POINT-SIZE="9" COLOR="#555555">Supabase Auth (e-posta, şifre)</FONT></TD></TR></TABLE>>];')
    for ad, (grup, alanlar) in TABLOLAR.items():
        s.append(f"  {ad} [label={tablo_etiketi(ad, grup, alanlar, ozet)}];")
    if ozet:
        s.append('  AUTH -> KULLANICI [arrowtail=teetee, arrowhead=teeodot, style=dashed, label="profil"];')
        for ana, alt, uc_ana, uc_alt, etiket in ILISKILER_OZET:
            s.append(f'  {ana} -> {alt} [arrowtail={uc_ana}, arrowhead={uc_alt}, label="{etiket}"];')
    else:
        s.append('  AUTH:id:e -> KULLANICI:id_w:w [arrowtail=teetee, arrowhead=teeodot, style=dashed, label="profil"];')
        for ana, aa, alt, ala, uc_ana, uc_alt, etiket in ILISKILER + EK_ILISKILER:
            hedef_port = f"{alt}:{ala}_w:w" if ana != alt else f"{alt}:{ala}_e:e"
            kaynak_port = f"{ana}:{aa}_e:e"
            s.append(f'  {kaynak_port} -> {hedef_port} [arrowtail={uc_ana}, arrowhead={uc_alt}, label="{etiket}"];')
    # Sütunlar: ana veri solda, stok ortada, işlem kayıtları sağda
    s.append("  { rank=same; AUTH; }")
    s.append("  { rank=same; KULLANICI; URUN; DEPO; }")
    s.append("  { rank=same; RAF; DEPO_YETKI; KRITIK_SEVIYE; ISLEM_KAYDI; }")
    s.append("  { rank=same; STOK; TRANSFER; SAYIM; }")
    aciklama = ("Kaz ayağı gösterimi: iki çizgi = tam bir · çizgi ve daire = sıfır ya da bir · "
                "kaz ayağı ve daire = sıfır ya da çok · kaz ayağı ve çizgi = bir ya da çok\\l"
                "Renkler: mavi-gri = ana veri · yeşil = güncel stok · turuncu = işlem kayıtları "
                "(HAREKET silinemez ve değiştirilemez)\\l")
    s.append(f'  label="{aciklama}"; labelloc=b; labeljust=l; fontsize=10;')
    s.append("}")
    return "\n".join(s)


for ozet, ad in ((False, "er-tam"), (True, "er-ozet")):
    dot = Path(tempfile.gettempdir()) / f"{ad}.dot"   # ara dosya depoya girmez
    dot.write_text(dot_metni(ozet), encoding="utf-8")
    for bicim, ek in (("svg", []), ("png", ["-Gdpi=170"])):
        subprocess.run(["dot", f"-T{bicim}", *ek, str(dot), "-o", str(KLASOR / f"{ad}.{bicim}")], check=True)
    print("çizildi:", ad)
