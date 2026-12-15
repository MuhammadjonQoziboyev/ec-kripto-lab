"""
12-amaliy. Kriptografik kalitlarning bardoshliligini baholash.

Buyruqlar:
    python key_strength.py space   --n 8 16 32 56 128 192 256
    python key_strength.py entropy --p 0.5 0.25 0.125 0.125
    python key_strength.py password --text 12345678
    python key_strength.py password --length 8 --alphabet 94
    python key_strength.py brute   --n 56 --rate 1e12 --tries 1000
    python key_strength.py compare --rsa 1024 2048 3072 --ecc 256
    python key_strength.py mosca   --x 10 --y 5 --z 12
    python key_strength.py assess  --alg AES --bits 128 --source csprng --rate 1e12 --years 10

Katta sonlar butun sonli arifmetikada aniq hisoblanadi (2^n, R^L, T = 2^(n-1)/R),
shuning uchun 256 va 4096 bitli kalitlarda ham yaxlitlash xatosi bo'lmaydi.
"""
import argparse
import math
import re
import sys
from decimal import Decimal, ROUND_HALF_UP

YEAR = 31557600                      # 1 yil = 365.25 kun, s
UNIVERSE = 13_800_000_000 * YEAR     # koinot yoshi, s
UNITS = (("yil", YEAR), ("kun", 86400), ("soat", 3600), ("min", 60), ("s", 1))
ATTACKERS = (("Oddiy kompyuter", 10**6), ("GPU klaster", 10**9), ("Maxsus apparat", 10**12))
COMMON = ("123456", "password", "12345678", "qwerty", "123456789", "12345", "1234",
          "111111", "1234567", "dragon", "123123", "baseball", "abc123", "football",
          "monkey", "letmein", "696969", "shadow", "master", "666666", "qwertyuiop",
          "123321", "mustang", "1234567890", "michael", "654321", "superman",
          "1qaz2wsx", "7777777", "121212", "000000", "qazwsx", "123qwe", "killer",
          "trustno1", "jordan", "jennifer", "zxcvbnm", "asdfgh", "hunter", "parol",
          "salom", "admin", "iloveyou", "welcome", "login", "passw0rd", "starwars")


# ---------- aniq formatlash ----------
def group(n):
    """4294967296 -> '4 294 967 296'"""
    s = str(n)
    out = ""
    while len(s) > 3:
        out = " " + s[-3:] + out
        s = s[:-3]
    return s + out


def fixed(a, b, d):
    """a/b ni d kasr xonasigacha yaxlitlash (yarmi yuqoriga), aniq."""
    q, r = divmod(a * 10**d, b)
    if 2 * r >= b:
        q += 1
    s = str(q).rjust(d + 1, "0")
    return s[:-d] + "." + s[-d:] if d else s


def sci(a, b=1, sig=3):
    """a/b > 0 ni '3.40e+38' ko'rinishida, aniq butun sonli arifmetika bilan."""
    e = len(str(a)) - len(str(b))
    if (a * 10**max(0, -e)) < (b * 10**max(0, e)):
        e -= 1
    k = sig - 1 - e
    num, den = (a * 10**k, b) if k >= 0 else (a, b * 10**(-k))
    q, r = divmod(num, den)
    if 2 * r >= den:
        q += 1
    if q == 10**sig:
        q //= 10
        e += 1
    s = str(q)
    return f"{s[0]}.{s[1:]}e{'+' if e >= 0 else '-'}{abs(e):02d}"


def nice(a, b=1):
    """Kichik qiymatlar oddiy kasr, katta qiymatlar ilmiy ko'rinishda."""
    if a >= b * 10**6:
        return sci(a, b)
    if a >= b * 1000:
        return group(int(fixed(a, b, 0)))
    if a * 100 < b:
        return sci(a, b) if a else "0"
    return fixed(a, b, 2)


def human(a, b):
    """a/b sekundni o'qiladigan birlikda ifodalash."""
    for name, u in UNITS:
        if a >= b * u:
            return f"{nice(a, b * u)} {name}"
    return f"{nice(a, b)} s"


def f3(x, d=3):
    """Float uchun JS toFixed bilan bir xil yaxlitlash."""
    return str(Decimal(x).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP))


def sci_log(l10, sig=3):
    """10^l10 qiymatni ilmiy ko'rinishda (juda katta sonlar uchun)."""
    e = math.floor(l10)
    m = 10 ** (l10 - e)
    m = float(f3(m, sig - 1))
    if m >= 10:
        m /= 10
        e += 1
    return f"{f3(m, sig - 1)}e{'+' if e >= 0 else '-'}{abs(e):02d}"


def human_log(l10):
    """log10(T, s) bo'yicha o'qiladigan vaqt."""
    for name, u in UNITS:
        lu = l10 - math.log10(u)
        if lu >= 0:
            v = 10 ** lu
            return (sci_log(lu) if lu >= 6 else group(int(f3(v, 0))) if lu >= 3 else f3(v, 2)) + " " + name
    return (f3(10 ** l10, 2) if l10 >= -2 else sci_log(l10)) + " s"


def parse_int(s, name):
    """'1e12', '10^12', '1000000' -> butun son."""
    s = str(s).strip().replace(" ", "").replace("_", "")
    m = re.fullmatch(r"(\d+)(?:(?:e|\*?10\^)(\d+))?", s, re.I)
    if not m:
        raise ValueError(f"{name} musbat butun son bo'lishi kerak (masalan 1000000, 1e12, 10^12)")
    v = int(m.group(1)) * 10 ** int(m.group(2) or 0)
    if v <= 0:
        raise ValueError(f"{name} > 0 bo'lishi kerak")
    return v


def parse_prob(s):
    s = str(s).strip()
    m = re.fullmatch(r"(\d+)/(\d+)", s)
    if m:
        if int(m.group(2)) == 0:
            raise ValueError("maxraj 0 bo'lmasligi kerak")
        return int(m.group(1)) / int(m.group(2))
    if not re.fullmatch(r"\d*\.?\d+(e-?\d+)?", s, re.I):
        raise ValueError(f"ehtimollik noto'g'ri: {s}")
    return float(s)


# ---------- 1. Kalitlar fazosi ----------
def cmd_space(ns):
    print("Kalitlar fazosi: N = 2^n")
    print()
    for n in ns:
        if n < 1 or n > 4096:
            raise ValueError("n 1..4096 oralig'ida bo'lishi kerak")
        N = 2**n
        digits = len(str(N))
        val = group(N) if n <= 64 else sci(N)
        print(f"   n = {n:>4} bit   N = {val}   ({digits} xonali son)")
    if len(ns) > 1:
        a, b = ns[0], ns[-1]
        print()
        print(f"   {b} bitli fazo {a} bitlidan 2^{b - a} marta katta (har +1 bit -> x2)")


# ---------- 2. Entropiya ----------
def cmd_entropy(ps):
    p = [parse_prob(x) for x in ps]
    if len(p) < 2:
        raise ValueError("kamida 2 ta ehtimollik kiriting")
    if any(x <= 0 or x > 1 for x in p):
        raise ValueError("har bir p_i 0 < p_i <= 1 bo'lishi kerak")
    total = sum(p)
    if abs(total - 1) > 1e-9:
        raise ValueError(f"ehtimolliklar yig'indisi 1 bo'lishi kerak (hozir {f3(total, 6)})")
    k = len(p)
    print(f"Kalit entropiyasi: {k} ta kalit")
    print()
    print("[1] Shennon entropiyasi H = -sum p_i*log2(p_i)")
    H = 0.0
    for i, x in enumerate(p, 1):
        t = -x * math.log2(x)
        H += t
        print(f"   K{i}: p = {f3(x, 4)}   -log2 p = {f3(-math.log2(x), 3)}   hissa = {f3(t, 4)}")
    Hmax = math.log2(k)
    print(f"   H = {f3(H, 3)} bit,  Hmax = log2({k}) = {f3(Hmax, 3)} bit")
    print("   taqsimot tekis: H = Hmax" if abs(H - Hmax) < 1e-9
          else f"   taqsimot notekis: H < Hmax ({f3(Hmax - H, 3)} bit yo'qotildi)")
    print()
    print("[2] Min-entropiya H_inf = -log2(max p)")
    pm = max(p)
    Hmin = -math.log2(pm)
    print(f"   max p = {f3(pm, 4)}  ->  H_inf = {f3(Hmin, 3)} bit")
    print()
    print("[3] Taxmin entropiyasi G = sum i*p_i (p_i kamayish tartibida)")
    srt = sorted(p, reverse=True)
    G = sum(i * x for i, x in enumerate(srt, 1))
    print("   G = " + " + ".join(f"{i}*{f3(x, 4)}" for i, x in enumerate(srt, 1)))
    print(f"     = {f3(G, 3)} urinish (tekis taqsimotda {f3((k + 1) / 2, 3)})")
    print()
    print(f"Xulosa: H_inf <= H <= Hmax  ->  {f3(Hmin, 3)} <= {f3(H, 3)} <= {f3(Hmax, 3)}")


# ---------- 3. Parol entropiyasi ----------
def classes(text):
    c = []
    if any("a" <= ch <= "z" for ch in text):
        c.append(("kichik harf", 26))
    if any("A" <= ch <= "Z" for ch in text):
        c.append(("katta harf", 26))
    if any("0" <= ch <= "9" for ch in text):
        c.append(("raqam", 10))
    if any(33 <= ord(ch) <= 126 and not ch.isalnum() for ch in text):
        c.append(("belgi", 32))
    if any(ord(ch) > 126 or ord(ch) == 32 for ch in text):
        c.append(("bo'sh joy/Unicode", 33))
    return c


def weakness(text):
    low = text.lower()
    if low in COMMON:
        return f"mashhur parollar ro'yxatida {COMMON.index(low) + 1}-o'rinda", COMMON.index(low) + 1
    if len(set(text)) == 1:
        return "bitta belgi takrorlangan", len(text) * 94
    seqs = "0123456789", "abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm"
    if len(low) >= 4 and any(low in s or low in s[::-1] for s in seqs):
        return "ketma-ket belgilar (klaviatura/alifbo)", 2000
    if re.fullmatch(r"[a-z]+(19|20)\d\d", low):
        return "so'z + yil qolipi", 10**6
    return None, None


def cmd_password(text, length, alphabet):
    print("Parol entropiyasi: H = L * log2(R)")
    print()
    if text is not None:
        if not text:
            raise ValueError("parol bo'sh")
        L = len(text)
        cl = classes(text)
        R = sum(r for _, r in cl)
        print(f"   parol: {text}")
        print("   belgilar sinflari: " + " + ".join(f"{n} ({r})" for n, r in cl) + f" = {R}")
    else:
        L, R = length, alphabet
        if L < 1 or R < 2:
            raise ValueError("L >= 1 va R >= 2 bo'lishi kerak")
    H = L * math.log2(R)
    print(f"   L = {L},  R = {R}")
    print(f"   H = {L} * log2({R}) = {L} * {f3(math.log2(R), 3)} = {f3(H, 2)} bit")
    N = R**L
    print(f"   N = R^L = {group(N) if N < 10**15 else sci(N)}")
    weak, rank = (None, None) if text is None else weakness(text)
    print()
    if weak:
        print(f"   OGOHLANTIRISH: {weak}!")
        print(f"   lug'at hujumi bilan ~{group(rank)} urinishda topiladi,")
        print(f"   real entropiya ~ log2({group(rank)}) = {f3(math.log2(rank), 2)} bit")
        print("   (formula faqat tasodifiy tanlangan parol uchun o'rinli)")
        print()
    print("   Brute-force, o'rtacha vaqt Tavg = R^L / 2 / R_hujum:")
    for name, rate in ATTACKERS:
        print(f"   {name:<16} R = {sci(rate)}/s   Tavg = {human(N, 2 * rate)}")
    level = ("juda zaif" if H < 28 else "zaif" if H < 36 else "o'rtacha" if H < 60
             else "kuchli" if H < 128 else "juda kuchli")
    if weak:
        level = "juda zaif"
    print()
    print(f"Baho: {level}")


# ---------- 4. Brute-force ----------
def cmd_brute(n, rate, tries):
    if n < 1 or n > 4096:
        raise ValueError("n 1..4096 oralig'ida bo'lishi kerak")
    N = 2**n
    print(f"Brute-force hujumi: n = {n} bit, R = {sci(rate)} kalit/s")
    print()
    print("[1] Kalitlar fazosi")
    print(f"   N = 2^{n} = {group(N) if n <= 64 else sci(N)}")
    print()
    print("[2] Urinishlar soni")
    print(f"   eng yomon holat: N = 2^{n}")
    print(f"   o'rtacha: Navg = N/2 = 2^{n - 1} = {group(N // 2) if n <= 64 else sci(N // 2)}")
    print()
    print("[3] Vaqt")
    print(f"   Tmax = 2^{n} / R = {nice(N, rate)} s" + (f" = {human(N, rate)}" if N >= 60 * rate else ""))
    print(f"   Tavg = 2^{n - 1} / R = {nice(N, 2 * rate)} s" + (f" = {human(N, 2 * rate)}" if N >= 120 * rate else ""))
    if N >= 2 * rate * UNIVERSE:
        print(f"   Tavg koinot yoshidan {sci(N, 2 * rate * UNIVERSE)} marta katta")
    print()
    print("[4] Hujumchi turlari bo'yicha Tavg")
    for name, r in ATTACKERS:
        print(f"   {name:<16} R = {sci(r)}/s   Tavg = {human(N, 2 * r)}")
    if tries:
        print()
        print(f"[5] m = {group(tries)} urinishda topish ehtimoli")
        if tries >= N:
            print("   m >= N: P = 1 (kalit albatta topiladi)")
        else:
            print(f"   P = 1 - (1 - 1/N)^m ~ m/N = {nice(tries, N)} = {nice(100 * tries, N)} %")
    print()
    print(f"[Grover] kvant qidiruvi ~ 2^{n // 2}{'.5' if n % 2 else ''} qadam (samarali uzunlik ~ {f3(n / 2, 1)} bit)")
    verdict = ("himoya bermaydi" if N < 2 * rate * YEAR else
               "zaif (yillar ichida topiladi)" if N < 2 * rate * YEAR * 100 else
               "amalda bardoshli")
    print(f"Xulosa: {n} bitli kalit R = {sci(rate)}/s hujumchiga qarshi {verdict}")


# ---------- 5. Taqqoslash ----------
def gnfs_bits(nbits):
    """NIST SP 800-56B, D-ilova: RSA modulining taxminiy xavfsizlik darajasi."""
    ln = nbits * math.log(2)
    return (1.923 * (ln ** (1 / 3)) * (math.log(ln) ** (2 / 3)) - 4.69) / math.log(2)


TABLE = (
    ("DES", 56, 56, 28, "eskirgan, taqiqlangan"),
    ("AES-128", 128, 128, 64, "ruxsat etilgan"),
    ("AES-192", 192, 192, 96, "ruxsat etilgan"),
    ("AES-256", 256, 256, 128, "post-kvant davri uchun tavsiya"),
    ("RSA-1024", 1024, 80, 0, "eskirgan"),
    ("RSA-2048", 2048, 112, 0, "2030 yilgacha"),
    ("RSA-3072", 3072, 128, 0, "ruxsat etilgan, Shorga zaif"),
    ("RSA-15360", 15360, 256, 0, "amalda noqulay, Shorga zaif"),
    ("ECC P-256", 256, 128, 0, "ruxsat etilgan, Shorga zaif"),
    ("ECC P-384", 384, 192, 0, "ruxsat etilgan, Shorga zaif"),
    ("ML-KEM-768", 9472, 192, 192, "FIPS 203, post-kvant"),
)


NIST_RSA = {1024: 80, 2048: 112, 3072: 128, 7680: 192, 15360: 256}


def cmd_compare(rsa, ecc):
    print("Algoritmlar bardoshliligi (bit-security)")
    print()
    print(f"   {'Algoritm':<12}{'kalit, bit':>11}{'klassik':>9}{'kvant':>7}   holat")
    for name, k, c, q, st in TABLE:
        print(f"   {name:<12}{k:>11}{c:>9}{q:>7}   {st}")
    print()
    print("   kvant: Grover simmetrik kalitni ~2 marta qisqartiradi, Shor RSA/ECC ni buzadi (0)")
    if rsa:
        print()
        print("RSA: GNFS murakkabligi (NIST SP 800-56B), s = (1.923*(ln N)^(1/3)*(ln ln N)^(2/3) - 4.69)/ln 2")
        for nb in rsa:
            if nb < 256 or nb > 65536:
                raise ValueError("RSA moduli 256..65536 bit bo'lishi kerak")
            s = gnfs_bits(nb)
            nist = NIST_RSA.get(nb)
            print(f"   RSA-{nb}: s = {f3(s, 2)} bit  ~ {8 * round(s / 8)} bit"
                  + (f"  (NIST SP 800-57 jadvali: {nist})" if nist else ""))
    if ecc:
        print()
        print("ECC: Pollard rho, s = n/2")
        for nb in ecc:
            if nb < 16 or nb > 1024:
                raise ValueError("ECC kaliti 16..1024 bit bo'lishi kerak")
            print(f"   ECC-{nb}: s = {nb}/2 = {f3(nb / 2, 1)} bit")
    print()
    print("Xulosa: 128 bit xavfsizlik uchun AES-128 = RSA-3072 = ECC-256")


# ---------- 6. Mosca ----------
def cmd_mosca(x, y, z):
    if min(x, y, z) < 0:
        raise ValueError("X, Y, Z manfiy bo'lmasligi kerak")
    print("Mosca tengsizligi: X + Y > Z  ->  xavf bor")
    print()
    print(f"   X (ma'lumot maxfiylik muddati) = {x} yil")
    print(f"   Y (post-kvantga o'tish vaqti)  = {y} yil")
    print(f"   Z (kvant tahdidigacha vaqt)    = {z} yil")
    print(f"   X + Y = {x + y} {'>' if x + y > z else '<='} {z} = Z")
    print()
    if x + y > z:
        print(f"Xulosa: XAVF BOR. {x + y - z} yil davomida ma'lumot ochilishi mumkin")
        print("   (\"hozir yig'ib ol, keyin dekodla\" hujumi). Migratsiyani hozir boshlash kerak.")
    else:
        print(f"Xulosa: hozircha xavfsiz, zaxira {z - x - y} yil. Migratsiyani rejalashtiring.")


# ---------- 7. Kompleks baholash ----------
def cmd_assess(alg, bits, source, rate, years, plen, palpha):
    alg = alg.upper()
    if alg not in ("AES", "DES", "RSA", "ECC"):
        raise ValueError("algoritm: AES, DES, RSA yoki ECC")
    print(f"Kompleks baholash: {alg}-{bits}")
    print()
    kind = "simmetrik" if alg in ("AES", "DES") else "asimmetrik"
    print(f"[1] Algoritm: {alg} ({kind})")
    if alg == "AES" and bits not in (128, 192, 256):
        raise ValueError("AES kaliti 128, 192 yoki 256 bit")
    if alg == "DES" and bits != 56:
        raise ValueError("DES kaliti 56 bit")
    if alg == "RSA" and not 256 <= bits <= 65536:
        raise ValueError("RSA moduli 256..65536 bit")
    if alg == "ECC" and not 16 <= bits <= 1024:
        raise ValueError("ECC kaliti 16..1024 bit")
    print(f"[2] Kalit uzunligi: n = {bits} bit")

    if source in ("csprng", "trng"):
        H = float(bits) if kind == "simmetrik" else None
        src = "CSPRNG (to'liq entropiya)" if source == "csprng" else "TRNG (to'liq entropiya)"
    elif source == "time":
        H = math.log2(YEAR)
        src = "vaqtdan olingan urug' (1 yil ichidagi sekund)"
    elif source == "password":
        if plen < 1 or palpha < 2:
            raise ValueError("parol: L >= 1, R >= 2")
        H = plen * math.log2(palpha)
        src = f"paroldan (L = {plen}, R = {palpha})"
    else:
        raise ValueError("manba: csprng, trng, time yoki password")
    if H is not None and H > bits:
        H = float(bits)
    print(f"[3] Entropiya manbasi: {src}")
    print(f"    H = {f3(H, 2) + ' bit' if H is not None else 'kalit generatsiyasi uchun yetarli'}")

    if kind == "simmetrik":
        print(f"[4] Kalitlar fazosi: N = 2^{bits} = {sci(2**bits)}")
        alg_s = float(bits)
        att = "to'liq qidiruv (AES uchun biclique ~2 bitga kamaytiradi, amalda ahamiyatsiz)" \
            if alg == "AES" else "to'liq qidiruv; 1998 yil EFF Deep Crack 56 soatda topgan"
    else:
        print("[4] Kalitlar fazosi: 2^n formulasi qo'llanmaydi")
        if alg == "RSA":
            g = gnfs_bits(bits)
            alg_s = float(NIST_RSA.get(bits, 8 * round(g / 8)))
            att = f"faktorizatsiya (GNFS): s = {f3(g, 2)} bit ~ {int(alg_s)} bit"
        else:
            alg_s = bits / 2
            att = f"ECDLP (Pollard rho): s = n/2 = {f3(alg_s, 1)} bit"
    print(f"[5] Algoritmga xos hujum: {att}")
    S = alg_s if H is None else min(alg_s, H)
    S = float(f3(S, 2))
    print(f"    samarali xavfsizlik: S = {f3(S, 2)} bit"
          + ("  (entropiya cheklaydi!)" if H is not None and H < alg_s else ""))
    print(f"[6] Hujumchi quvvati: R = {sci(rate)} amal/s")
    l10 = (S - 1) * math.log10(2) - math.log10(rate)
    print(f"[7] Hujum vaqti: Tavg = 2^(S-1) / R = {sci_log(l10)} s"
          + (f" = {human_log(l10)}" if l10 >= 0 else ""))
    level = ("taqiqlangan" if S < 80 else "eskirgan (legacy)" if S < 112
             else "2030 yilgacha ruxsat" if S < 128 else "2031 yildan keyin ham ruxsat")
    pq = f3(S / 2, 1) + " bit (Grover)" if kind == "simmetrik" else "0 bit (Shor)"
    print(f"[8] NIST SP 800-57: S = {f3(S, 2)} bit -> {level}; kvant davrida ~ {pq}")
    need = math.log10(years * YEAR)
    if l10 < need or S < 80:
        verdict = "ZAIF: kalit maxfiylik muddati ichida topiladi yoki standart talabiga javob bermaydi"
    elif S < 112 or kind == "asimmetrik":
        verdict = "CHEKLANGAN: hozir bardoshli, lekin " + \
            ("standart eskirgan" if S < 112 else "kvant tahdidiga (Shor) qarshi post-kvant algoritmga o'tish kerak")
    else:
        verdict = "BARDOSHLI: tavsiya etilgan darajada"
    print(f"[9] Xulosa (maxfiylik muddati {years} yil): {verdict}")


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="12-amaliy: kalit bardoshliligini baholash")
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("space")
    s.add_argument("--n", type=int, nargs="+", default=[8, 16, 32, 56, 128, 192, 256])
    s = sub.add_parser("entropy")
    s.add_argument("--p", nargs="+", default=["0.5", "0.25", "0.125", "0.125"])
    s = sub.add_parser("password")
    s.add_argument("--text")
    s.add_argument("--length", type=int, default=8)
    s.add_argument("--alphabet", type=int, default=94)
    s = sub.add_parser("brute")
    s.add_argument("--n", type=int, default=56)
    s.add_argument("--rate", default="1e12")
    s.add_argument("--tries", default="0")
    s = sub.add_parser("compare")
    s.add_argument("--rsa", type=int, nargs="*", default=[1024, 2048, 3072, 7680, 15360])
    s.add_argument("--ecc", type=int, nargs="*", default=[256, 384])
    s = sub.add_parser("mosca")
    s.add_argument("--x", type=int, default=10)
    s.add_argument("--y", type=int, default=5)
    s.add_argument("--z", type=int, default=12)
    s = sub.add_parser("assess")
    s.add_argument("--alg", default="AES")
    s.add_argument("--bits", type=int, default=128)
    s.add_argument("--source", default="csprng")
    s.add_argument("--rate", default="1e12")
    s.add_argument("--years", type=int, default=10)
    s.add_argument("--plen", type=int, default=8)
    s.add_argument("--palpha", type=int, default=94)
    a = ap.parse_args()
    try:
        if a.cmd == "space":
            cmd_space(a.n)
        elif a.cmd == "entropy":
            cmd_entropy(a.p)
        elif a.cmd == "password":
            cmd_password(a.text, a.length, a.alphabet)
        elif a.cmd == "brute":
            t = str(a.tries).strip()
            cmd_brute(a.n, parse_int(a.rate, "R"), 0 if t in ("", "0") else parse_int(t, "m"))
        elif a.cmd == "compare":
            cmd_compare(a.rsa, a.ecc)
        elif a.cmd == "mosca":
            cmd_mosca(a.x, a.y, a.z)
        elif a.cmd == "assess":
            if a.years < 1:
                raise ValueError("maxfiylik muddati >= 1 yil")
            cmd_assess(a.alg, a.bits, a.source, parse_int(a.rate, "R"), a.years, a.plen, a.palpha)
    except ValueError as e:
        print(f"XATO: {e}")
        sys.exit(1)


if __name__ == "__main__":
    main()
