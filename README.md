# EC Kripto Laboratoriya

Elliptik egri chiziqli kriptografiyani qadam-baqadam ko‘rsatuvchi o‘quv dasturi (JavaScript, brauzerda ishlaydi):

1. **ECDSA** — kalit yaratish, imzolash, tekshirish
2. **GOST R 34.10/34.11-2018** — imzo shakllantirish va tekshirish
3. **EC ElGamal** — belgilarni nuqtalarga akslantirish jadvali, shifrlash/deshifrlash
4. **Elliptik egri chiziqlar** — p tubligi, singulyarlik, nuqta tekshiruvi, teskari element, P+Q, 2P, k·P, #E, ord(P)
5. **DH va ECDH** — parametrlar tahlili (p tubligi, xavfsiz tub, g generatorligi), kalit almashinuvi, umumiy sir, Eve (diskret logarifm) va Mallory (MITM) hujumlari, DH va ECDH taqqoslash
6. **AES** — 128-bitli blok, SubBytes, ShiftRows, MixColumns, AddRoundKey raundlari (`aes/`)
7. **SHA-256** — xabarni to‘ldirish, 64 raund, 256-bitli xesh (`sha256/`)
8. **Kuznechik** — GOST R 34.12-2015: S-box, L-almashtirish, 10 raund (`kuznechik/`)
9. **Diffie–Hellman (Python)** — p = 23, g = 5 va RFC 3526 2048-bit guruh, Eve (BSGS) va Mallory (MITM) (`diffie-hellman/`, `dh.py`)
10. **MTI/A0** — statik + vaqtinchalik kalitlar, K = g^(ay+bx), yashirin autentifikatsiya, MITM va PFS tahlili (`mti-a0/`, `mti_a0.py`)
11. **Needham–Schroeder** — KDC va ochiq kalitli variantlar, Denning–Sacco replay va Lowe hujumlari, vaqt tamg‘asi va NSL (`needham-schroeder/`, `needham_schroeder.py`)
12. **Kalit bardoshliligi** — kalitlar fazosi 2^n, Shennon/min/taxmin entropiyasi, parol entropiyasi, brute-force vaqti, AES/RSA/ECC bit-security (GNFS, Pollard rho), Grover/Shor, Mosca tengsizligi va 9 qadamli kompleks baholash (`kalit-bardoshliligi/`, `key_strength.py`)

9–11-modullar umumiy `protokol/` vizualizatorida ishlaydi: ketma-ketlik diagrammasi, «kim nimani biladi» paneli, Python kodining joriy qatorlari va stdout. Brauzerdagi hisob Python dasturlari bilan harfma-harf bir xil natija beradi.

Har bir hisob formula va raqamlar bilan ko‘rsatiladi; «Avto» tugmasi butun jarayonni sekin ijro etadi.
