"""
11-amaliy. Diffie-Hellman kalit almashish protokoli.

Ishlatish:
    python dh.py                          p = 23, g = 5, a va b tasodifiy
    python dh.py --p 23 --g 5 --a 6 --b 15
    python dh.py --group rfc3526          2048-bitli MODP guruhi (RFC 3526), g = 2
    python dh.py --a 6 --b 15 --eve       passiv tinglovchi Eve (diskret logarifm)
    python dh.py --a 6 --b 15 --mallory 9 "o'rtadagi odam" hujumi
"""
import argparse
import hashlib
import math
import secrets
import sys

# RFC 3526, 14-guruh: 2048-bitli xavfsiz tub son, generator g = 2
RFC3526_2048 = int(
    "FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74"
    "020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F1437"
    "4FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED"
    "EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF05"
    "98DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB"
    "9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B"
    "E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF695581718"
    "3995497CEA956AE515D2261898FA051015728E5A8AACAA68FFFFFFFFFFFFFFFF", 16)

BASES = (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)


def is_prime(n):
    """Miller-Rabin testi (12 ta asos: n < 3.3*10^24 uchun aniq javob)."""
    if n < 2:
        return False
    for q in BASES:
        if n % q == 0:
            return n == q
    d, s = n - 1, 0
    while d % 2 == 0:
        d //= 2
        s += 1
    for a in BASES:
        x = pow(a, d, n)
        if x in (1, n - 1):
            continue
        for _ in range(s - 1):
            x = x * x % n
            if x == n - 1:
                break
        else:
            return False
    return True


def prime_factors(n):
    """n ning turli tub bo'luvchilari (sinov bo'lish)."""
    fs, d = [], 2
    while d * d <= n:
        if n % d == 0:
            fs.append(d)
            while n % d == 0:
                n //= d
        d += 1
    if n > 1:
        fs.append(n)
    return fs


def element_order(g, p):
    """g elementning Z_p* guruhidagi tartibi."""
    q = (p - 1) // 2
    if is_prime(q):                     # xavfsiz tub: tartib 1, 2, q yoki 2q
        for o in (1, 2, q):
            if pow(g, o, p) == 1:
                return o
        return p - 1
    o = p - 1
    for f in prime_factors(p - 1):
        while o % f == 0 and pow(g, o // f, p) == 1:
            o //= f
    return o


def bsgs(g, h, p):
    """Shanks usuli: g^x = h (mod p) ni ~sqrt(p) qadamda yechadi."""
    m = math.isqrt(p - 1) + 1
    table = {}
    e = 1
    for j in range(m):                  # kichik qadamlar: g^j
        table.setdefault(e, j)
        e = e * g % p
    step = pow(g, -m, p)                # katta qadam: g^(-m)
    y = h
    for i in range(m):
        if y in table:
            return i * m + table[y], m, m + i + 1
        y = y * step % p
    return None, m, 2 * m


def short(x):
    s = str(x)
    return s if len(s) <= 24 else f"{s[:10]}...{s[-10:]} ({x.bit_length()} bit)"


def session_key(k):
    return hashlib.sha256(k.to_bytes((k.bit_length() + 7) // 8 or 1, "big")).hexdigest()


def private_key(value, p, name):
    if value is None:
        return secrets.randbelow(p - 3) + 2      # 2 <= x <= p-2
    if not 2 <= value <= p - 2:
        sys.exit(f"XATO: {name} = {value}, 2 <= {name} <= p-2 bo'lishi kerak")
    return value


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Diffie-Hellman kalit almashish")
    ap.add_argument("--p", type=int, default=23)
    ap.add_argument("--g", type=int, default=5)
    ap.add_argument("--group", choices=["rfc3526"])
    ap.add_argument("--a", type=int)
    ap.add_argument("--b", type=int)
    ap.add_argument("--eve", action="store_true")
    ap.add_argument("--mallory", type=int, metavar="M")
    args = ap.parse_args()
    p, g = (RFC3526_2048, 2) if args.group else (args.p, args.g)

    print("Diffie-Hellman kalit almashish protokoli")
    print("\n[1] Ochiq parametrlar")
    print(f"   p = {short(p)}")
    print(f"   g = {g}")
    if p < 5 or not is_prime(p):
        sys.exit("XATO: p tub son emas")
    q = (p - 1) // 2
    safe = is_prime(q)
    if not safe and p > 10 ** 12:
        sys.exit("XATO: katta p xavfsiz tub son bo'lishi kerak")
    if not 2 <= g <= p - 2:
        sys.exit("XATO: 2 <= g <= p-2 bo'lishi kerak")
    print(f"   p tub son: ha;  q = (p-1)/2 tub: {'ha (xavfsiz tub son)' if safe else 'yoq'}")
    o = element_order(g, p)
    if o == p - 1:
        print(f"   ord(g) = p-1 = {short(o)}  =>  g generator")
    elif safe and o == q:
        print(f"   ord(g) = q = {short(o)}  =>  g q tartibli qism-guruhni hosil qiladi")
    else:
        print(f"   ord(g) = {short(o)} < p-1  =>  g generator emas!")

    a = private_key(args.a, p, "a")
    A = pow(g, a, p)
    print("\n[2] Alice: yopiq va ochiq kalit")
    print(f"   a = {short(a)}")
    print(f"   A = g^a mod p = {short(A)}")

    b = private_key(args.b, p, "b")
    B = pow(g, b, p)
    print("\n[3] Bob: yopiq va ochiq kalit")
    print(f"   b = {short(b)}")
    print(f"   B = g^b mod p = {short(B)}")

    n = 4
    if args.mallory is None:
        print(f"\n[{n}] Alice -> Bob: A = {short(A)}")
        print(f"\n[{n + 1}] Bob -> Alice: B = {short(B)}")
        n += 2
        K_A = pow(B, a, p)
        print(f"\n[{n}] Alice: umumiy kalit")
        print(f"   K_A = B^a mod p = {short(K_A)}")
        K_B = pow(A, b, p)
        print(f"\n[{n + 1}] Bob: umumiy kalit")
        print(f"   K_B = A^b mod p = {short(K_B)}")
        print(f"\n[{n + 2}] Tekshiruv")
        print(f"   K_A == K_B: {K_A == K_B}")
        print(f"   sessiya kaliti = SHA-256(K) = {session_key(K_A)}")
        n += 3
        if args.eve:
            print(f"\n[{n}] Eve: diskret logarifm")
            print("   Eve biladi: p, g, A, B")
            if p < 10 ** 12:
                x, m, steps = bsgs(g, A, p)
                print(f"   BSGS: m = {m}, x = log_g(A) = {x}  ({steps} qadam)")
                K_E = pow(B, x, p)
                print(f"   K_Eve = B^x mod p = {K_E}  =>  kalit topildi: {K_E == K_A}")
            else:
                print(f"   p {p.bit_length()} bit: BSGS ~2^{p.bit_length() // 2} qadam talab qiladi")
                print("   =>  amalda imkonsiz, kalit topilmadi")
        return

    m = private_key(args.mallory, p, "m")
    M = pow(g, m, p)
    print(f"\n[{n}] Mallory: o'z kaliti")
    print(f"   m = {short(m)}")
    print(f"   M = g^m mod p = {short(M)}")
    print(f"\n[{n + 1}] Alice -> Bob: A = {short(A)}  (Mallory ushlab qoldi)")
    print(f"\n[{n + 2}] Mallory -> Bob: M = {short(M)}  (A o'rniga)")
    print(f"\n[{n + 3}] Bob -> Alice: B = {short(B)}  (Mallory ushlab qoldi)")
    print(f"\n[{n + 4}] Mallory -> Alice: M = {short(M)}  (B o'rniga)")
    n += 5
    K1 = pow(M, a, p)
    print(f"\n[{n}] Alice: umumiy kalit")
    print(f"   K1 = M^a mod p = {short(K1)}")
    K2 = pow(M, b, p)
    print(f"\n[{n + 1}] Bob: umumiy kalit")
    print(f"   K2 = M^b mod p = {short(K2)}")
    print(f"\n[{n + 2}] Mallory: ikkala kalit")
    print(f"   K1 = A^m mod p = {short(pow(A, m, p))}")
    print(f"   K2 = B^m mod p = {short(pow(B, m, p))}")
    print(f"\n[{n + 3}] Natija")
    print(f"   Alice va Bob kalitlari teng: {K1 == K2}")
    print("   Mallory K1 va K2 ni biladi => barcha xabarlarni o'qiydi va o'zgartiradi")


if __name__ == "__main__":
    main()
