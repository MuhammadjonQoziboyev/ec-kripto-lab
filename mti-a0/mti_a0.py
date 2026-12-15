"""
11-amaliy. MTI/A0 kalit kelishuv protokoli (Matsumoto, Takashima, Imai, 1986).

Har bir tomonning uzoq muddatli kaliti bor (a, z_A = g^a va b, z_B = g^b),
ochiq kalitlar ishonchli markaz (CA) sertifikati bilan tasdiqlangan.
Seansda tomonlar faqat g^x va g^y ni almashadi, kalit esa
    K = g^(ay + bx)
bo'ladi. Uni faqat a yoki b ni biladigan tomon hisoblay oladi:
bu yashirin (implicit) autentifikatsiya.

Ishlatish:
    python mti_a0.py --a 6 --b 15 --x 3 --y 7
    python mti_a0.py --a 6 --b 15 --x 3 --y 7 --scenario mitm --u 9 --v 13
    python mti_a0.py --a 6 --b 15 --x 3 --y 7 --scenario leak
"""
import argparse
import hashlib
import secrets
import sys

BASES = (2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37)


def is_prime(n):
    """Miller-Rabin testi."""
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


def session_key(k):
    return hashlib.sha256(k.to_bytes((k.bit_length() + 7) // 8 or 1, "big")).hexdigest()


def key(value, p, name):
    if value is None:
        return secrets.randbelow(p - 3) + 2
    if not 2 <= value <= p - 2:
        sys.exit(f"XATO: {name} = {value}, 2 <= {name} <= p-2 bo'lishi kerak")
    return value


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="MTI/A0 kalit kelishuv protokoli")
    ap.add_argument("--p", type=int, default=23)
    ap.add_argument("--g", type=int, default=5)
    for name in "abxyuv":
        ap.add_argument(f"--{name}", type=int)
    ap.add_argument("--scenario", choices=["normal", "mitm", "leak"], default="normal")
    args = ap.parse_args()
    p, g = args.p, args.g

    print("MTI/A0 kalit kelishuv protokoli")
    print("\n[1] Domen parametrlari")
    print(f"   p = {p}")
    print(f"   g = {g}")
    if p < 5 or not is_prime(p):
        sys.exit("XATO: p tub son emas")
    if not 2 <= g <= p - 2:
        sys.exit("XATO: 2 <= g <= p-2 bo'lishi kerak")
    print("   p tub son: ha")

    # Uzoq muddatli (statik) kalitlar
    a = key(args.a, p, "a")
    zA = pow(g, a, p)
    print("\n[2] Alice: uzoq muddatli kalit")
    print(f"   a = {a}")
    print(f"   z_A = g^a mod p = {zA}")
    b = key(args.b, p, "b")
    zB = pow(g, b, p)
    print("\n[3] Bob: uzoq muddatli kalit")
    print(f"   b = {b}")
    print(f"   z_B = g^b mod p = {zB}")
    print(f"\n[4] CA -> Alice: Cert(Bob, z_B = {zB})")
    print(f"\n[5] CA -> Bob: Cert(Alice, z_A = {zA})")

    # Seans (vaqtinchalik) kalitlari
    x = key(args.x, p, "x")
    mA = pow(g, x, p)
    print("\n[6] Alice: vaqtinchalik kalit")
    print(f"   x = {x}")
    print(f"   m_A = g^x mod p = {mA}")

    if args.scenario == "mitm":
        u = key(args.u, p, "u")
        v = key(args.v, p, "v")
        mA2 = pow(g, u, p)
        print(f"\n[7] Alice -> Bob: m_A = {mA}  (Mallory ushlab qoldi)")
        print(f"\n[8] Mallory -> Bob: m_A' = g^u = {mA2}  (u = {u})")
        y = key(args.y, p, "y")
        mB = pow(g, y, p)
        print("\n[9] Bob: vaqtinchalik kalit")
        print(f"   y = {y}")
        print(f"   m_B = g^y mod p = {mB}")
        mB2 = pow(g, v, p)
        print(f"\n[10] Bob -> Alice: m_B = {mB}  (Mallory ushlab qoldi)")
        print(f"\n[11] Mallory -> Alice: m_B' = g^v = {mB2}  (v = {v})")
        KA = pow(mB2, a, p) * pow(zB, x, p) % p
        print("\n[12] Alice: umumiy kalit")
        print(f"   K_A = m_B'^a * z_B^x mod p = {pow(mB2, a, p)} * {pow(zB, x, p)} mod p = {KA}")
        KB = pow(mA2, b, p) * pow(zA, y, p) % p
        print("\n[13] Bob: umumiy kalit")
        print(f"   K_B = m_A'^b * z_A^y mod p = {pow(mA2, b, p)} * {pow(zA, y, p)} mod p = {KB}")
        print("\n[14] Mallory: kalitni hisoblashga urinish")
        print(f"   K_A = z_A^v * g^(bx):  z_A^v = {pow(zA, v, p)}, g^(bx) uchun b yoki x kerak => noma'lum")
        print(f"   K_B = z_B^u * g^(ay):  z_B^u = {pow(zB, u, p)}, g^(ay) uchun a yoki y kerak => noma'lum")
        print("\n[15] Natija")
        print(f"   K_A == K_B: {KA == KB}")
        print("   Mallory hech bir kalitni bila olmaydi => hujum muvaffaqiyatsiz")
        return

    print(f"\n[7] Alice -> Bob: m_A = {mA}")
    y = key(args.y, p, "y")
    mB = pow(g, y, p)
    print("\n[8] Bob: vaqtinchalik kalit")
    print(f"   y = {y}")
    print(f"   m_B = g^y mod p = {mB}")
    print(f"\n[9] Bob -> Alice: m_B = {mB}")

    KA = pow(mB, a, p) * pow(zB, x, p) % p
    print("\n[10] Alice: umumiy kalit")
    print(f"   K_A = m_B^a * z_B^x mod p = {pow(mB, a, p)} * {pow(zB, x, p)} mod p = {KA}")
    KB = pow(mA, b, p) * pow(zA, y, p) % p
    print("\n[11] Bob: umumiy kalit")
    print(f"   K_B = m_A^b * z_A^y mod p = {pow(mA, b, p)} * {pow(zA, y, p)} mod p = {KB}")
    print("\n[12] Tekshiruv")
    print(f"   K_A == K_B: {KA == KB}")
    print(f"   g^(ay+bx) mod p = {pow(g, a * y + b * x, p)}")
    print(f"   sessiya kaliti = SHA-256(K) = {session_key(KA)}")

    if args.scenario == "leak":
        print("\n[13] Alice ning uzoq muddatli kaliti a oshkor bo'ldi")
        print(f"   Eve biladi: a = {a}, m_A = {mA}, m_B = {mB}")
        print(f"   K = m_B^a * z_B^x:  m_B^a = {pow(mB, a, p)}, z_B^x uchun b yoki x kerak => topilmadi")
        print("\n[14] Bob ning kaliti b ham oshkor bo'ldi")
        KE = pow(mB, a, p) * pow(mA, b, p) % p
        print(f"   K = m_B^a * m_A^b mod p = {pow(mB, a, p)} * {pow(mA, b, p)} mod p = {KE}")
        print(f"   eski seans kaliti tiklandi: {KE == KA}  =>  MTI/A0 da to'liq PFS yo'q")


if __name__ == "__main__":
    main()
