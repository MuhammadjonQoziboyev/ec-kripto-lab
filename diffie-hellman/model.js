import { modpow, isPrime, elementOrder, bsgs, short, py, sessionKey, randBelow, bitLength } from '../protokol/lib.js';

export const RFC3526 = BigInt('0x' +
  'FFFFFFFFFFFFFFFFC90FDAA22168C234C4C6628B80DC1CD129024E088A67CC74' +
  '020BBEA63B139B22514A08798E3404DDEF9519B3CD3A431B302B0A6DF25F1437' +
  '4FE1356D6D51C245E485B576625E7EC6F44C42E9A637ED6B0BFF5CB6F406B7ED' +
  'EE386BFB5A899FA5AE9F24117C4B1FE649286651ECE45B3DC2007CB8A163BF05' +
  '98DA48361C55D39A69163FA8FD24CF5F83655D23DCA3AD961C62F356208552BB' +
  '9ED529077096966D670C354E4ABC9804F1746C08CA18217C32905E462E36CE3B' +
  'E39E772C180E86039B2783A2EC07A28FB5C55DF06F4C52C9DE2BCBF695581718' +
  '3995497CEA956AE515D2261898FA051015728E5A8AACAA68FFFFFFFFFFFFFFFF');

const int = (v, name) => { const s = String(v ?? '').trim(); if (!/^\d+$/.test(s)) throw new Error(`${name} musbat butun son bo‘lishi kerak`); return BigInt(s); };
const small = (...xs) => xs.every(x => String(x).length <= 16);
// g^e mod p = v — kichik sonlarda raqamlar bilan, kattalarida belgilar bilan
const pw = (b, e, m, v, sb, se) => small(b, e, m) ? `${b}<sup>${e}</sup> mod ${m} = <b>${v}</b>` : `${sb}<sup>${se}</sup> mod p = <b>${short(v)}</b>`;

export function randKey(p) { return String(randBelow(int(p, 'p') - 3n) + 2n); }

export function compute(P, scen) {
  const p = int(P.p, 'p'), g = int(P.g, 'g');
  const isRfc = p === RFC3526 && g === 2n;
  const steps = [], lanes = scen === 'eve' ? ['A', 'E', 'B'] : scen === 'mitm' ? ['A', 'M', 'B'] : ['A', 'B'];
  const spy = scen === 'eve' ? 'E' : scen === 'mitm' ? 'M' : null;
  const out1 = ['Diffie-Hellman kalit almashish protokoli', '', '[1] Ochiq parametrlar', `   p = ${short(p)}`, `   g = ${g}`];
  if (p < 5n || !isPrime(p)) throw new Error('XATO: p tub son emas');
  const q = (p - 1n) / 2n, safe = isPrime(q);
  if (!safe && p > 10n ** 12n) throw new Error('XATO: katta p xavfsiz tub son bo‘lishi kerak');
  if (g < 2n || g > p - 2n) throw new Error('XATO: 2 <= g <= p-2 bo‘lishi kerak');
  const key = (v, name) => { const x = int(v, name); if (x < 2n || x > p - 2n) throw new Error(`XATO: ${name} = ${x}, 2 <= ${name} <= p-2 bo‘lishi kerak`); return x; };
  const a = key(P.a, 'a'), b = key(P.b, 'b');
  const o = elementOrder(g, p);
  out1.push(`   p tub son: ha;  q = (p-1)/2 tub: ${safe ? 'ha (xavfsiz tub son)' : 'yoq'}`);
  let ordTxt, ordOk;
  if (o === p - 1n) { out1.push(`   ord(g) = p-1 = ${short(o)}  =>  g generator`); ordTxt = `ord(g) = p − 1 = ${short(o)} ⇒ <b>g generator</b>: g<sup>k</sup> Z<sub>p</sub>* ning barcha elementlarini hosil qiladi.`; ordOk = true; }
  else if (safe && o === q) { out1.push(`   ord(g) = q = ${short(o)}  =>  g q tartibli qism-guruhni hosil qiladi`); ordTxt = `ord(g) = q ⇒ g tub tartibli q qism-guruhni hosil qiladi (RFC 3526 da aynan shunday: kalitlar ${bitLength(q)} bitli tub tartibli guruhda).`; ordOk = true; }
  else { out1.push(`   ord(g) = ${short(o)} < p-1  =>  g generator emas!`); ordTxt = `ord(g) = ${short(o)} &lt; p − 1 ⇒ <b>g generator emas</b>: kalitlar kichik qism-guruhda yotadi, Eve uchun qidiruv osonlashadi.`; ordOk = false; }
  const allKnow = { A: [[`p = ${short(p)}`], [`g = ${g}`]], B: [[`p = ${short(p)}`], [`g = ${g}`]] };
  if (spy) allKnow[spy] = [[`p = ${short(p)}`], [`g = ${g}`]];
  steps.push({
    phase: 'Parametrlar', title: 'Ochiq parametrlar: p va g', note: { label: `Hammaga ochiq: p = ${short(p)}, g = ${g}` }, know: allKnow,
    html: `<p>Ikki tomon oldindan katta tub son <b>p</b> va generator <b>g</b> ni kelishib oladi. Bu qiymatlar maxfiy emas: ularni Eve ham biladi.</p>
      <div class="f">p = ${short(p)}${isRfc ? ' (RFC 3526, 14-guruh, 2048 bit)' : ''}</div><div class="f">g = ${g}</div>
      <p><code>is_prime</code> funksiyasi Miller–Rabin testi bilan p ning tubligini tekshiradi. q = (p − 1)/2 ham tub bo‘lsa, p <b>xavfsiz tub son</b> bo‘ladi. Bunda Pohlig–Hellman hujumi ishlamaydi.</p>
      <div class="f">q = (p − 1)/2 = ${short(q)} → ${safe ? 'tub ✔ (xavfsiz tub son)' : 'tub emas'}</div>
      <p>${ordTxt}</p>`,
    verdict: { ok: ordOk, text: ordOk ? 'Parametrlar yaroqli' : 'g generator emas — boshqa g tanlash tavsiya etiladi' },
    py: ['RFC3526_2048 = int(', 'def is_prime(n):', 'def element_order(g, p):', 'p, g = (RFC3526_2048', 'o = element_order(g, p)'], out: out1
  });

  const A = modpow(g, a, p), B = modpow(g, b, p);
  steps.push({
    phase: 'Kalitlar', title: 'Alice: yopiq a va ochiq A = gᵃ mod p', act: { who: 'A', label: `a = ${short(a)} → A = ${short(A)}` },
    know: { A: [[`a = ${short(a)}`, 'sec'], [`A = ${short(A)}`]] },
    html: `<p>Alice tasodifiy yopiq kalit tanlaydi: 2 ≤ a ≤ p − 2. Python’da bu <code>secrets.randbelow(p - 3) + 2</code>, chunki oddiy <code>random</code> moduli kriptografik jihatdan xavfsiz emas.</p>
      <div class="f">a = ${short(a)}</div><div class="f">A = ${pw(g, a, p, A, 'g', 'a')}</div>
      <p><code>pow(g, a, p)</code> modulli darajaga ko‘tarishni «kvadratga oshirish va ko‘paytirish» usulida log₂a qadamda bajaradi, shuning uchun 2048 bitli son ham bir zumda hisoblanadi.</p>`,
    py: ['def private_key', 'secrets.randbelow(p - 3) + 2', 'a = private_key(args.a', 'A = pow(g, a, p)', '[2] Alice'], out: ['', '[2] Alice: yopiq va ochiq kalit', `   a = ${short(a)}`, `   A = g^a mod p = ${short(A)}`]
  });
  steps.push({
    phase: 'Kalitlar', title: 'Bob: yopiq b va ochiq B = gᵇ mod p', act: { who: 'B', label: `b = ${short(b)} → B = ${short(B)}` },
    know: { B: [[`b = ${short(b)}`, 'sec'], [`B = ${short(B)}`]] },
    html: `<p>Bob ham mustaqil ravishda o‘z yopiq kalitini tanlaydi va ochiq kalitini hisoblaydi.</p>
      <div class="f">b = ${short(b)}</div><div class="f">B = ${pw(g, b, p, B, 'g', 'b')}</div>
      <p>Yopiq a va b hech qachon tarmoqqa chiqmaydi. Kanalda faqat A va B uzatiladi.</p>`,
    py: ['b = private_key(args.b', 'B = pow(g, b, p)', '[3] Bob'], out: ['', '[3] Bob: yopiq va ochiq kalit', `   b = ${short(b)}`, `   B = g^b mod p = ${short(B)}`]
  });

  const sk = k => sessionKey(k);
  if (scen !== 'mitm') {
    const eveNote = spy ? 'Eve ham ko‘radi' : 'ochiq kanal';
    steps.push({
      phase: 'Almashinuv', title: 'Alice → Bob: A', msg: { from: 'A', to: 'B', label: `A = ${short(A)}`, note: eveNote },
      know: { B: [[`A = ${short(A)}`]], ...(spy ? { E: [[`A = ${short(A)}`]] } : {}) },
      html: `<p>Alice ochiq kalit A ni ochiq kanal orqali yuboradi.</p><div class="f">Alice → Bob: A = ${short(A)}</div>${spy ? '<p>Eve kanalni tinglaydi va A ni yozib oladi. Lekin u xabarni o‘zgartira olmaydi (passiv hujumchi).</p>' : ''}`,
      py: ['print(f"\\n[{n}] Alice -> Bob: A = {short(A)}")'], out: ['', `[4] Alice -> Bob: A = ${short(A)}`]
    });
    steps.push({
      phase: 'Almashinuv', title: 'Bob → Alice: B', msg: { from: 'B', to: 'A', label: `B = ${short(B)}`, note: eveNote },
      know: { A: [[`B = ${short(B)}`]], ...(spy ? { E: [[`B = ${short(B)}`]] } : {}) },
      html: `<p>Bob javob sifatida B ni yuboradi.</p><div class="f">Bob → Alice: B = ${short(B)}</div><p>Endi har ikki tomonda umumiy kalitni hisoblash uchun kerakli hamma narsa bor: o‘zining yopiq kaliti va boshqa tomonning ochiq kaliti.</p>`,
      py: ['print(f"\\n[{n + 1}] Bob -> Alice: B = {short(B)}")'], out: ['', `[5] Bob -> Alice: B = ${short(B)}`]
    });
    const KA = modpow(B, a, p), KB = modpow(A, b, p);
    steps.push({
      phase: 'Umumiy kalit', title: 'Alice: K = Bᵃ mod p', act: { who: 'A', label: `K = ${short(KA)}` }, know: { A: [[`K = ${short(KA)}`, 'sec']] },
      html: `<div class="f">K<sub>A</sub> = ${pw(B, a, p, KA, 'B', 'a')}</div><p>Alice Bobning ochiq kalitini o‘zining yopiq kaliti darajasiga ko‘taradi: (g<sup>b</sup>)<sup>a</sup> = g<sup>ab</sup>.</p>`,
      py: ['K_A = pow(B, a, p)', 'print(f"   K_A = B^a mod p'], out: ['', '[6] Alice: umumiy kalit', `   K_A = B^a mod p = ${short(KA)}`]
    });
    steps.push({
      phase: 'Umumiy kalit', title: 'Bob: K = Aᵇ mod p', act: { who: 'B', label: `K = ${short(KB)}` }, know: { B: [[`K = ${short(KB)}`, 'sec']] },
      html: `<div class="f">K<sub>B</sub> = ${pw(A, b, p, KB, 'A', 'b')}</div><p>Bob ham xuddi shu qiymatni boshqa yo‘l bilan oladi: (g<sup>a</sup>)<sup>b</sup> = g<sup>ab</sup>.</p>`,
      py: ['K_B = pow(A, b, p)', 'print(f"   K_B = A^b mod p'], out: ['', '[7] Bob: umumiy kalit', `   K_B = A^b mod p = ${short(KB)}`]
    });
    const s = sk(KA);
    steps.push({
      phase: 'Tekshiruv', title: 'K_A = K_B va sessiya kaliti', note: { label: `K_A = K_B = ${short(KA)} → SHA-256(K) = ${s.slice(0, 16)}…`, kind: KA === KB ? 'good' : 'bad' },
      know: { A: [[`SHA-256(K) = ${s.slice(0, 10)}…`, 'sec']], B: [[`SHA-256(K) = ${s.slice(0, 10)}…`, 'sec']] },
      html: `<div class="f">K<sub>A</sub> = (g<sup>b</sup>)<sup>a</sup> = g<sup>ab</sup> = (g<sup>a</sup>)<sup>b</sup> = K<sub>B</sub> = <b>${short(KA)}</b></div>
        <p>Umumiy son K ni to‘g‘ridan-to‘g‘ri kalit sifatida ishlatmaslik kerak. Undan xesh yoki KDF (masalan, HKDF) orqali simmetrik kalit olinadi:</p>
        <div class="f">SHA-256(K) = ${s}</div><p class="muted">Bu 256 bitli kalit keyin AES-GCM yoki ChaCha20-Poly1305 bilan xabarlarni shifrlashda ishlatiladi.</p>`,
      verdict: { ok: KA === KB, text: KA === KB ? 'Alice va Bob bir xil kalitga ega bo‘ldi' : 'Kalitlar teng emas' },
      py: ['print(f"   K_A == K_B: {K_A == K_B}")', 'def session_key', 'hashlib.sha256(k.to_bytes'], out: ['', '[8] Tekshiruv', `   K_A == K_B: ${py(KA === KB)}`, `   sessiya kaliti = SHA-256(K) = ${s}`]
    });
    if (scen === 'eve') {
      const out = ['', '[9] Eve: diskret logarifm', '   Eve biladi: p, g, A, B'];
      let html = `<p>Eve faqat p, g, A va B ni biladi. K ni topish uchun unga a = log<sub>g</sub>A, ya’ni <b>diskret logarifm</b> kerak. DH xavfsizligi aynan shu muammoning qiyinligiga tayanadi (aniqrog‘i, Diffie–Hellman hisoblash muammosiga: g<sup>a</sup> va g<sup>b</sup> dan g<sup>ab</sup> ni topish).</p>`;
      let know, act, verdict;
      if (p < 10n ** 12n) {
        const [x, m, st] = bsgs(g, A, p), KE = modpow(B, x, p);
        out.push(`   BSGS: m = ${m}, x = log_g(A) = ${x}  (${st} qadam)`, `   K_Eve = B^x mod p = ${KE}  =>  kalit topildi: ${py(KE === KA)}`);
        html += `<p>Shanks’ning «kichik qadam – katta qadam» (BSGS) usuli: m = ⌈√(p−1)⌉ = ${m}. Avval g<sup>j</sup> jadvali tuziladi (j &lt; m), keyin A·g<sup>−im</sup> shu jadvaldan qidiriladi.</p>
          <div class="f">x = log<sub>${g}</sub> ${A} = <b>${x}</b> (${st} qadamda)</div><div class="f">K<sub>Eve</sub> = ${pw(B, x, p, KE, 'B', 'x')}</div>
          <p>Kichik p da Eve kalitni bir zumda topadi. Murakkablik ≈ √p, ya’ni p ning bit uzunligining yarmiga teng eksponentda o‘sadi.</p>`;
        know = { E: [[`x = ${x}`, 'sec'], [`K = ${KE}`, 'pwn']] }; act = { who: 'E', label: `BSGS: x = ${x} → K = ${KE}`, kind: 'bad' };
        verdict = { ok: false, text: `Kichik p: Eve ${st} qadamda kalitni tikladi` };
      } else {
        const bits = bitLength(p);
        out.push(`   p ${bits} bit: BSGS ~2^${Math.floor(bits / 2)} qadam talab qiladi`, '   =>  amalda imkonsiz, kalit topilmadi');
        html += `<p>p = ${bits} bit. BSGS taxminan 2<sup>${Math.floor(bits / 2)}</sup> qadam talab qiladi. Eng kuchli ma’lum usul (sonli maydon g‘alviri) ham ≈ 2<sup>112</sup> amal talab qiladi. Bu hozirgi hisoblash quvvati bilan imkonsiz.</p>`;
        know = { E: [['K = ?', 'no']] }; act = { who: 'E', label: `log_g(A) = ? (2^${Math.floor(bits / 2)} qadam)`, kind: 'good' };
        verdict = { ok: true, text: `${bits} bitli guruhda Eve kalitni topa olmaydi` };
      }
      steps.push({ phase: 'Passiv hujum', title: 'Eve: diskret logarifmni topishga urinish', act, know, html, verdict, py: ['def bsgs(g, h, p):', 'x, m, steps = bsgs(g, A, p)', 'K_E = pow(B, x, p)', 'Eve biladi: p, g, A, B'], out });
    }
  } else {
    const m = key(P.m, 'm'), M = modpow(g, m, p);
    const K1 = modpow(M, a, p), K2 = modpow(M, b, p);
    steps.push({
      phase: 'Hujum', title: 'Mallory: o‘z kalitlari m va M', act: { who: 'M', label: `m = ${short(m)} → M = ${short(M)}`, kind: 'bad' },
      know: { M: [[`m = ${short(m)}`, 'sec'], [`M = ${short(M)}`]] },
      html: `<p>Mallory — <b>faol</b> hujumchi: u xabarlarni ushlab qoladi va almashtiradi. U o‘zining yopiq kaliti m ni tanlaydi.</p><div class="f">M = ${pw(g, m, p, M, 'g', 'm')}</div>`,
      py: ['m = private_key(args.mallory', 'M = pow(g, m, p)'], out: ['', "[4] Mallory: o'z kaliti", `   m = ${short(m)}`, `   M = g^m mod p = ${short(M)}`]
    });
    steps.push({ phase: 'Hujum', title: 'Alice → Bob: A (Mallory ushlab qoladi)', msg: { from: 'A', to: 'M', label: `A = ${short(A)}`, note: 'ushlab qolindi ✂', kind: 'cut' }, know: { M: [[`A = ${short(A)}`]] },
      html: `<p>Alice A ni Bobga yuboradi, lekin xabar Bobga yetmaydi: Mallory uni ushlab qoladi.</p><div class="f">A = ${short(A)} → Mallory</div>`,
      py: ['(Mallory ushlab qoldi)")'], out: ['', `[5] Alice -> Bob: A = ${short(A)}  (Mallory ushlab qoldi)`] });
    steps.push({ phase: 'Hujum', title: 'Mallory → Bob: M (A o‘rniga)', msg: { from: 'M', to: 'B', label: `M = ${short(M)}`, note: '«men Alice»', kind: 'atk' }, know: { B: [[`«A» = ${short(M)}`]] },
      html: `<p>Mallory Bobga A o‘rniga o‘zining M kalitini yuboradi. Bob uni Alicening kaliti deb qabul qiladi, chunki DH da ochiq kalitning egasi tekshirilmaydi.</p>`,
      py: ['(A o\'rniga)")'], out: ['', `[6] Mallory -> Bob: M = ${short(M)}  (A o'rniga)`] });
    steps.push({ phase: 'Hujum', title: 'Bob → Alice: B (Mallory ushlab qoladi)', msg: { from: 'B', to: 'M', label: `B = ${short(B)}`, note: 'ushlab qolindi ✂', kind: 'cut' }, know: { M: [[`B = ${short(B)}`]] },
      html: `<p>Bobning javobi ham Mallory qo‘liga tushadi.</p>`, py: ['Bob -> Alice: B = {short(B)}  (Mallory'], out: ['', `[7] Bob -> Alice: B = ${short(B)}  (Mallory ushlab qoldi)`] });
    steps.push({ phase: 'Hujum', title: 'Mallory → Alice: M (B o‘rniga)', msg: { from: 'M', to: 'A', label: `M = ${short(M)}`, note: '«men Bob»', kind: 'atk' }, know: { A: [[`«B» = ${short(M)}`]] },
      html: `<p>Alicega ham B o‘rniga M boradi.</p>`, py: ['(B o\'rniga)")'], out: ['', `[8] Mallory -> Alice: M = ${short(M)}  (B o'rniga)`] });
    steps.push({ phase: 'Kalitlar', title: 'Alice: K₁ = Mᵃ mod p', act: { who: 'A', label: `K1 = ${short(K1)}` }, know: { A: [[`K = ${short(K1)}`, 'sec']] },
      html: `<div class="f">K₁ = ${pw(M, a, p, K1, 'M', 'a')}</div><p>Alice bu kalitni Bob bilan umumiy deb o‘ylaydi.</p>`, py: ['K1 = pow(M, a, p)', 'K1 = M^a mod p'], out: ['', '[9] Alice: umumiy kalit', `   K1 = M^a mod p = ${short(K1)}`] });
    steps.push({ phase: 'Kalitlar', title: 'Bob: K₂ = Mᵇ mod p', act: { who: 'B', label: `K2 = ${short(K2)}` }, know: { B: [[`K = ${short(K2)}`, 'sec']] },
      html: `<div class="f">K₂ = ${pw(M, b, p, K2, 'M', 'b')}</div>`, py: ['K2 = pow(M, b, p)', 'K2 = M^b mod p'], out: ['', '[10] Bob: umumiy kalit', `   K2 = M^b mod p = ${short(K2)}`] });
    const k1 = modpow(A, m, p), k2 = modpow(B, m, p);
    steps.push({ phase: 'Hujum', title: 'Mallory ikkala kalitni hisoblaydi', act: { who: 'M', label: `K1 = ${short(k1)}, K2 = ${short(k2)}`, kind: 'bad' }, know: { M: [[`K1 = ${short(k1)}`, 'pwn'], [`K2 = ${short(k2)}`, 'pwn']] },
      html: `<div class="f">K₁ = ${pw(A, m, p, k1, 'A', 'm')}</div><div class="f">K₂ = ${pw(B, m, p, k2, 'B', 'm')}</div><p>Mallory Alice bilan K₁, Bob bilan K₂ kalitga ega. Endi u Alicening xabarini K₁ bilan ochib o‘qiydi, xohlasa o‘zgartiradi va K₂ bilan Bobga uzatadi.</p>`,
      py: ['K1 = A^m mod p', 'K2 = B^m mod p'], out: ['', '[11] Mallory: ikkala kalit', `   K1 = A^m mod p = ${short(k1)}`, `   K2 = B^m mod p = ${short(k2)}`] });
    steps.push({ phase: 'Natija', title: 'Natija: autentifikatsiyasiz DH buzildi', note: { label: 'Mallory ikkala kanalni ham nazorat qiladi', kind: 'bad' },
      html: `<p>Alice va Bob kalitlari teng emas (K₁ = ${short(K1)}, K₂ = ${short(K2)}), lekin ular buni sezmaydi. Mallory ikkalasini ham biladi.</p>
        <p><b>Sababi:</b> DH ochiq kalit kimga tegishli ekanini tekshirmaydi. <b>Himoya:</b> ochiq kalitlarni imzolash (STS, TLS 1.3 da sertifikat + CertificateVerify), yoki MTI/A0 kabi yashirin autentifikatsiyali protokollar.</p>`,
      verdict: { ok: false, text: 'MITM hujumi muvaffaqiyatli' },
      py: ["Alice va Bob kalitlari teng", 'Mallory K1 va K2 ni biladi'], out: ['', '[12] Natija', `   Alice va Bob kalitlari teng: ${py(K1 === K2)}`, "   Mallory K1 va K2 ni biladi => barcha xabarlarni o'qiydi va o'zgartiradi"] });
  }
  const args = [isRfc ? '--group rfc3526' : `--p ${p} --g ${g}`, `--a ${a}`, `--b ${b}`, scen === 'eve' ? '--eve' : scen === 'mitm' ? `--mallory ${P.m}` : ''].filter(Boolean);
  return { lanes, steps, cmd: `python dh.py ${args.join(' ')}` };
}
