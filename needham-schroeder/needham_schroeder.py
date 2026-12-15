"""
11-amaliy. Needham-Schroeder protokollari (R. Needham, M. Schroeder, 1978).

sym - simmetrik variant, kalitlar tarqatish markazi (Server) bilan:
    1. A -> S : A, B, N_A
    2. S -> A : E(K_AS, N_A | B | K_AB | E(K_BS, K_AB | A))
    3. A -> B : E(K_BS, K_AB | A)                      ("bilet")
    4. B -> A : E(K_AB, N_B)
    5. A -> B : E(K_AB, N_B - 1)
    attack - Denning-Sacco replay hujumi (eski bilet + oshkor bo'lgan K_AB)
    fix    - vaqt tamg'asi T bilan himoya (Denning-Sacco)

pk - ochiq kalitli variant:
    1. A -> B : E(PK_B, N_A | A)
    2. B -> A : E(PK_A, N_A | N_B)
    3. A -> B : E(PK_B, N_B)
    attack - Lowe hujumi (1995), fix - Needham-Schroeder-Lowe (2-xabarda B ismi)

Ishlatish:
    python needham_schroeder.py --variant sym --scenario normal --seed 11
    python needham_schroeder.py --variant pk --scenario attack --seed 11
O'quv rejimi: --seed berilsa tasodifiy qiymatlar SHA-256(seed|nom) dan olinadi
(natija takrorlanadi), berilmasa secrets moduli ishlatiladi.
"""
import argparse
import hashlib
import hmac
import secrets
import sys
from datetime import datetime, timezone

T0 = 1796292000                     # 2026-12-03 10:00:00 UTC
WINDOW = 120                        # vaqt tamg'asi uchun ruxsat etilgan farq, s

# O'quv o'lchamidagi RSA kalitlari (amalda >= 2048 bit)
RSA_PRIMES = {"Alice": (1000003, 1000033), "Bob": (1000037, 1000039), "Mallory": (1000081, 1000099)}
E = 65537
ID = {"Alice": 1, "Bob": 2, "Mallory": 3}


class Rand:
    def __init__(self, seed):
        self.seed = seed

    def bytes(self, label, n):
        if self.seed is None:
            return secrets.token_bytes(n)
        return hashlib.sha256(f"{self.seed}|{label}".encode()).digest()[:n]

    def nonce(self, label):
        return 10000 + int.from_bytes(self.bytes(label, 4), "big") % 90000


def encrypt(key, text, iv):
    """SHA-256 oqimli shifr (CTR) + HMAC-SHA256 butunlik tegi: iv | c | tag."""
    data = text.encode()
    stream, ctr = b"", 0
    while len(stream) < len(data):
        stream += hashlib.sha256(key + iv + ctr.to_bytes(4, "big")).digest()
        ctr += 1
    c = bytes(x ^ y for x, y in zip(data, stream))
    tag = hmac.new(key, iv + c, hashlib.sha256).digest()[:8]
    return (iv + c + tag).hex()


def decrypt(key, hexstr):
    raw = bytes.fromhex(hexstr)
    iv, c, tag = raw[:8], raw[8:-8], raw[-8:]
    if not hmac.compare_digest(tag, hmac.new(key, iv + c, hashlib.sha256).digest()[:8]):
        raise ValueError("MAC mos emas: kalit noto'g'ri yoki xabar o'zgartirilgan")
    stream, ctr = b"", 0
    while len(stream) < len(c):
        stream += hashlib.sha256(key + iv + ctr.to_bytes(4, "big")).digest()
        ctr += 1
    return bytes(x ^ y for x, y in zip(c, stream)).decode()


def fields(text):
    return dict(item.split("=", 1) for item in text.split("|"))


def sh(h):
    return f"{h[:16]}... ({len(h) // 2} bayt)"


def stamp(t):
    return datetime.fromtimestamp(t, timezone.utc).strftime("%Y-%m-%d %H:%M:%S")


def symmetric(scenario, rnd):
    KAS, KBS = rnd.bytes("K_AS", 16), rnd.bytes("K_BS", 16)
    print("\n[1] Uzoq muddatli kalitlar (Server bilan umumiy)")
    print(f"   K_AS = {KAS.hex()}")
    print(f"   K_BS = {KBS.hex()}")

    if scenario == "attack":
        old = rnd.bytes("K_AB_old", 16)
        ticket = encrypt(KBS, f"K_AB={old.hex()}|A=Alice", rnd.bytes("iv3_old", 8))
        print("\n[2] O'tgan seans (bir hafta oldin)")
        print(f"   K_AB_eski = {old.hex()}")
        print(f"   bilet_eski = E(K_BS, K_AB|Alice) = {sh(ticket)}")
        print(f"\n[3] Alice -> Bob: bilet_eski = {sh(ticket)}  (Mallory yozib oldi)")
        print("\n[4] K_AB_eski oshkor bo'ldi (Mallory qo'liga tushdi)")
        print(f"\n[5] Mallory (Alice nomidan) -> Bob: bilet_eski = {sh(ticket)}")
        f = fields(decrypt(KBS, ticket))
        print("\n[6] Bob: biletni ochadi")
        print(f"   K_AB = {f['K_AB']}, A = {f['A']}  =>  qabul qilindi (yangiligini tekshira olmaydi)")
        kab = bytes.fromhex(f["K_AB"])
        NB = rnd.nonce("N_B")
        m4 = encrypt(kab, f"N_B={NB}", rnd.bytes("iv4", 8))
        print(f"\n[7] Bob -> Alice: E(K_AB, N_B) = {sh(m4)}  (Mallory ushlab qoldi)")
        nb = int(fields(decrypt(old, m4))["N_B"])
        print(f"\n[8] Mallory: deshifrlaydi => N_B = {nb}")
        m5 = encrypt(old, f"N_B-1={nb - 1}", rnd.bytes("iv5", 8))
        print(f"\n[9] Mallory -> Bob: E(K_AB, N_B-1) = {sh(m5)}")
        ok = int(fields(decrypt(kab, m5))["N_B-1"]) == NB - 1
        print("\n[10] Bob: tekshiradi")
        print(f"   N_B-1 mos: {ok}  =>  Bob \"Alice\" bilan seans o'rnatdi deb o'ylaydi")
        print("   HUJUM MUVAFFAQIYATLI: Mallory Alice nomidan gaplashmoqda")
        return

    if scenario == "fix":
        print("\n[2] Alice -> Server: Alice, Bob")
        kab = rnd.bytes("K_AB", 16)
        ticket = encrypt(KBS, f"K_AB={kab.hex()}|A=Alice|T={T0}", rnd.bytes("iv_ticket", 8))
        print("\n[3] Server: seans kaliti va vaqt tamg'asi")
        print(f"   K_AB = {kab.hex()}")
        print(f"   T = {stamp(T0)}")
        print(f"   bilet = E(K_BS, K_AB|Alice|T) = {sh(ticket)}")
        m2 = encrypt(KAS, f"B=Bob|K_AB={kab.hex()}|T={T0}|bilet={ticket}", rnd.bytes("iv2", 8))
        print(f"\n[4] Server -> Alice: E(K_AS, Bob|K_AB|T|bilet) = {sh(m2)}")
        print(f"\n[5] Alice -> Bob: bilet = {sh(fields(decrypt(KAS, m2))['bilet'])}  (Mallory yozib oldi)")
        now = T0 + 2
        T = int(fields(decrypt(KBS, ticket))["T"])
        print("\n[6] Bob: biletni ochadi va T ni tekshiradi")
        print(f"   hozir = {stamp(now)}, |hozir - T| = {abs(now - T)} s <= {WINDOW} s  =>  qabul qilindi")
        print("\n[7] 7 kundan keyin: K_AB oshkor bo'ldi")
        print(f"\n[8] Mallory (Alice nomidan) -> Bob: eski bilet = {sh(ticket)}")
        now = T0 + 7 * 24 * 3600
        print("\n[9] Bob: T ni tekshiradi")
        print(f"   hozir = {stamp(now)}, |hozir - T| = {abs(now - T)} s > {WINDOW} s  =>  RAD ETILDI (replay aniqlandi)")
        return

    NA = rnd.nonce("N_A")
    print(f"\n[2] Alice -> Server: Alice, Bob, N_A = {NA}")
    kab = rnd.bytes("K_AB", 16)
    ticket = encrypt(KBS, f"K_AB={kab.hex()}|A=Alice", rnd.bytes("iv_ticket", 8))
    print("\n[3] Server: yangi seans kaliti")
    print(f"   K_AB = {kab.hex()}")
    print(f"   bilet = E(K_BS, K_AB|Alice) = {sh(ticket)}")
    m2 = encrypt(KAS, f"N_A={NA}|B=Bob|K_AB={kab.hex()}|bilet={ticket}", rnd.bytes("iv2", 8))
    print(f"\n[4] Server -> Alice: E(K_AS, N_A|Bob|K_AB|bilet) = {sh(m2)}")
    f = fields(decrypt(KAS, m2))
    print("\n[5] Alice: deshifrlaydi")
    print(f"   N_A mos: {int(f['N_A']) == NA}, B = {f['B']}, K_AB = {f['K_AB']}")
    print(f"\n[6] Alice -> Bob: bilet = {sh(f['bilet'])}")
    t = fields(decrypt(KBS, f["bilet"]))
    print("\n[7] Bob: biletni ochadi")
    print(f"   K_AB = {t['K_AB']}, A = {t['A']}")
    NB = rnd.nonce("N_B")
    m4 = encrypt(kab, f"N_B={NB}", rnd.bytes("iv4", 8))
    print(f"\n[8] Bob -> Alice: E(K_AB, N_B) = {sh(m4)}  (N_B = {NB})")
    nb = int(fields(decrypt(kab, m4))["N_B"])
    m5 = encrypt(kab, f"N_B-1={nb - 1}", rnd.bytes("iv5", 8))
    print(f"\n[9] Alice -> Bob: E(K_AB, N_B-1) = {sh(m5)}")
    ok = int(fields(decrypt(kab, m5))["N_B-1"]) == NB - 1
    print("\n[10] Bob: tekshiradi")
    print(f"   N_B-1 mos: {ok}  =>  seans o'rnatildi")


def rsa_keys(names):
    keys = {}
    for name in names:
        p, q = RSA_PRIMES[name]
        keys[name] = (p * q, pow(E, -1, (p - 1) * (q - 1)))
    return keys


def public_key(scenario, rnd):
    names = ["Alice", "Bob"] + (["Mallory"] if scenario != "normal" else [])
    keys = rsa_keys(names)
    enc = lambda who, m: pow(m, E, keys[who][0])
    dec = lambda who, c: pow(c, keys[who][1], keys[who][0])
    print(f"\n[1] Ochiq kalitlar (RSA, o'quv o'lchami, e = {E})")
    for name in names:
        print(f"   {name}: n = {keys[name][0]}")
    NA, NB = rnd.nonce("N_A"), rnd.nonce("N_B")

    if scenario == "normal":
        c1 = enc("Bob", NA * 100 + ID["Alice"])
        print(f"\n[2] Alice -> Bob: E(PK_B, N_A|Alice) = {c1}  (N_A = {NA})")
        m = dec("Bob", c1)
        print(f"\n[3] Bob: deshifrlaydi => N_A = {m // 100}, {'Alice' if m % 100 == 1 else '?'}")
        c2 = enc("Alice", (m // 100) * 100000 + NB)
        print(f"\n[4] Bob -> Alice: E(PK_A, N_A|N_B) = {c2}  (N_B = {NB})")
        m = dec("Alice", c2)
        print(f"\n[5] Alice: deshifrlaydi => N_A mos: {m // 100000 == NA}")
        c3 = enc("Bob", m % 100000)
        print(f"\n[6] Alice -> Bob: E(PK_B, N_B) = {c3}")
        ok = dec("Bob", c3) == NB
        print("\n[7] Bob: tekshiradi")
        print(f"   N_B mos: {ok}  =>  seans o'rnatildi")
        print(f"   kalit = SHA-256(N_A|N_B) = {hashlib.sha256(f'{NA}|{NB}'.encode()).hexdigest()}")
        return

    c1 = enc("Mallory", NA * 100 + ID["Alice"])
    print(f"\n[2] Alice -> Mallory: E(PK_M, N_A|Alice) = {c1}  (N_A = {NA})")
    na = dec("Mallory", c1) // 100
    print(f"\n[3] Mallory: deshifrlaydi => N_A = {na}")
    c1b = enc("Bob", na * 100 + ID["Alice"])
    print(f"\n[4] Mallory (Alice nomidan) -> Bob: E(PK_B, N_A|Alice) = {c1b}")
    m = dec("Bob", c1b)
    if scenario == "attack":
        c2 = enc("Alice", (m // 100) * 100000 + NB)
        print(f"\n[5] Bob -> Alice: E(PK_A, N_A|N_B) = {c2}  (Mallory ushlab qoldi)")
        print(f"\n[6] Mallory -> Alice: o'zgartirmasdan uzatadi = {c2}")
        r = dec("Alice", c2)
        print(f"\n[7] Alice: deshifrlaydi => N_A mos: {r // 100000 == NA}  (javob Mallorydan deb o'ylaydi)")
        c3 = enc("Mallory", r % 100000)
        print(f"\n[8] Alice -> Mallory: E(PK_M, N_B) = {c3}")
        nb = dec("Mallory", c3)
        print(f"\n[9] Mallory: deshifrlaydi => N_B = {nb}")
        c3b = enc("Bob", nb)
        print(f"\n[10] Mallory (Alice nomidan) -> Bob: E(PK_B, N_B) = {c3b}")
        ok = dec("Bob", c3b) == NB
        print("\n[11] Bob: tekshiradi")
        print(f"   N_B mos: {ok}  =>  Bob \"Alice\" bilan seans o'rnatdi deb o'ylaydi")
        print(f"   Mallory kalitni biladi: SHA-256(N_A|N_B) = {hashlib.sha256(f'{na}|{nb}'.encode()).hexdigest()}")
        print("   HUJUM MUVAFFAQIYATLI (Lowe, 1995)")
        return

    c2 = enc("Alice", ((m // 100) * 100000 + NB) * 100 + ID["Bob"])
    print(f"\n[5] Bob -> Alice: E(PK_A, N_A|N_B|Bob) = {c2}  (Mallory ushlab qoldi)")
    print(f"\n[6] Mallory -> Alice: o'zgartirmasdan uzatadi = {c2}")
    r = dec("Alice", c2)
    who = {v: k for k, v in ID.items()}[r % 100]
    print("\n[7] Alice: deshifrlaydi va ismni tekshiradi")
    print(f"   javobdagi ism: {who}, kutilgan: Mallory  =>  RAD ETILDI (Lowe hujumi aniqlandi)")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Needham-Schroeder protokollari")
    ap.add_argument("--variant", choices=["sym", "pk"], default="sym")
    ap.add_argument("--scenario", choices=["normal", "attack", "fix"], default="normal")
    ap.add_argument("--seed")
    args = ap.parse_args()
    rnd = Rand(args.seed)
    if args.variant == "sym":
        print("Needham-Schroeder: simmetrik variant (kalitlar tarqatish markazi bilan)")
        symmetric(args.scenario, rnd)
    else:
        print("Needham-Schroeder: ochiq kalitli variant")
        public_key(args.scenario, rnd)


if __name__ == "__main__":
    main()
