import { modpow, isPrime, py, sessionKey, randBelow } from '../protokol/lib.js';

const int = (v, name) => { const s = String(v ?? '').trim(); if (!/^\d+$/.test(s)) throw new Error(`${name} musbat butun son bo‘lishi kerak`); return BigInt(s); };
export function randKey(p) { return String(randBelow(int(p, 'p') - 3n) + 2n); }
const sup = (b, e) => `${b}<sup>${e}</sup>`;

export function compute(P, scen) {
  const p = int(P.p, 'p'), g = int(P.g, 'g');
  if (p > 10n ** 15n) throw new Error('O‘quv rejimi: p ≤ 10¹⁵ (sonlar ekranga sig‘ishi uchun)');
  if (p < 5n || !isPrime(p)) throw new Error('XATO: p tub son emas');
  if (g < 2n || g > p - 2n) throw new Error('XATO: 2 <= g <= p-2 bo‘lishi kerak');
  const key = (v, name) => { const x = int(v, name); if (x < 2n || x > p - 2n) throw new Error(`XATO: ${name} = ${x}, 2 <= ${name} <= p-2 bo‘lishi kerak`); return x; };
  const a = key(P.a, 'a'), b = key(P.b, 'b'), x = key(P.x, 'x'), y = key(P.y, 'y');
  const E = (b0, e) => modpow(b0, e, p);
  const lanes = scen === 'mitm' ? ['T', 'A', 'M', 'B'] : scen === 'leak' ? ['T', 'A', 'B', 'E'] : ['T', 'A', 'B'];
  const steps = [];
  const pub = [[`p = ${p}`], [`g = ${g}`]];
  const kn0 = { T: pub, A: pub, B: pub }; if (scen === 'mitm') kn0.M = pub; if (scen === 'leak') kn0.E = pub;
  steps.push({
    phase: 'Tayyorgarlik', title: 'Domen parametrlari: p va g', note: { label: `Umumiy parametrlar: p = ${p}, g = ${g}` }, know: kn0,
    html: `<p>MTI/A0 (Matsumoto, Takashima, Imai, 1986) Diffie–Hellman bilan bir xil guruhda ishlaydi: tub p va generator g hammaga ma’lum.</p>
      <div class="f">p = ${p}, g = ${g}</div>
      <p>Oddiy DH dan farqi: har bir tomonning <b>uzoq muddatli (statik) kalit jufti</b> bor. Ularning ochiq qismi ishonchli markaz (CA) tomonidan sertifikat bilan tasdiqlangan.</p>`,
    py: ['def is_prime(n):', 'p, g = args.p, args.g', '[1] Domen parametrlari'], out: ['MTI/A0 kalit kelishuv protokoli', '', '[1] Domen parametrlari', `   p = ${p}`, `   g = ${g}`, '   p tub son: ha']
  });
  const zA = E(g, a), zB = E(g, b);
  steps.push({
    phase: 'Tayyorgarlik', title: 'Alice: uzoq muddatli kalit a, z_A = gᵃ', act: { who: 'A', label: `a = ${a} → z_A = ${zA}` }, know: { A: [[`a = ${a}`, 'sec'], [`z_A = ${zA}`]] },
    html: `<p>Alice bir marta uzoq muddatli yopiq kalit a ni tanlaydi va ochiq kalitini hisoblaydi:</p><div class="f">z<sub>A</sub> = ${sup(g, a)} mod ${p} = <b>${zA}</b></div><p>a yillar davomida o‘zgarmaydi. U Alicening «shaxsini» bildiradi.</p>`,
    py: ['a = key(args.a, p, "a")', 'zA = pow(g, a, p)', '[2] Alice: uzoq'], out: ['', '[2] Alice: uzoq muddatli kalit', `   a = ${a}`, `   z_A = g^a mod p = ${zA}`]
  });
  steps.push({
    phase: 'Tayyorgarlik', title: 'Bob: uzoq muddatli kalit b, z_B = gᵇ', act: { who: 'B', label: `b = ${b} → z_B = ${zB}` }, know: { B: [[`b = ${b}`, 'sec'], [`z_B = ${zB}`]] },
    html: `<div class="f">z<sub>B</sub> = ${sup(g, b)} mod ${p} = <b>${zB}</b></div><p>Bob ham o‘z statik kalit juftini yaratadi.</p>`,
    py: ['b = key(args.b, p, "b")', 'zB = pow(g, b, p)', '[3] Bob: uzoq'], out: ['', '[3] Bob: uzoq muddatli kalit', `   b = ${b}`, `   z_B = g^b mod p = ${zB}`]
  });
  steps.push({
    phase: 'Sertifikatlar', title: 'CA → Alice: Bobning sertifikati', msg: { from: 'T', to: 'A', label: `Cert(Bob, z_B = ${zB})`, note: 'CA imzosi bilan' }, know: { T: [[`z_B = ${zB}`]], A: [[`z_B = ${zB}`, 'yes']] },
    html: `<p>Ishonchli markaz (CA) Bobning ochiq kaliti z<sub>B</sub> haqiqatan Bobga tegishli ekanini o‘z imzosi bilan tasdiqlaydi. Alice imzoni tekshiradi va z<sub>B</sub> ga ishonadi.</p><p class="muted">Mallory z<sub>B</sub> ni o‘zining kalitiga almashtira olmaydi: buning uchun CA imzosini qalbakilashtirish kerak bo‘ladi.</p>`,
    py: ['CA -> Alice: Cert(Bob'], out: ['', `[4] CA -> Alice: Cert(Bob, z_B = ${zB})`]
  });
  steps.push({
    phase: 'Sertifikatlar', title: 'CA → Bob: Alicening sertifikati', msg: { from: 'T', to: 'B', label: `Cert(Alice, z_A = ${zA})`, note: 'CA imzosi bilan' }, know: { T: [[`z_A = ${zA}`]], B: [[`z_A = ${zA}`, 'yes']] },
    html: `<p>Bob ham Alicening tasdiqlangan ochiq kaliti z<sub>A</sub> ni oladi. Sertifikatlar bir marta olinadi va ko‘p seanslarda ishlatiladi.</p>`,
    py: ['CA -> Bob: Cert(Alice'], out: ['', `[5] CA -> Bob: Cert(Alice, z_A = ${zA})`]
  });
  const mA = E(g, x);
  steps.push({
    phase: 'Seans', title: 'Alice: vaqtinchalik x, m_A = gˣ', act: { who: 'A', label: `x = ${x} → m_A = ${mA}` }, know: { A: [[`x = ${x}`, 'sec'], [`m_A = ${mA}`]] },
    html: `<p>Har bir seans uchun Alice yangi tasodifiy x tanlaydi (bir martalik kalit):</p><div class="f">m<sub>A</sub> = ${sup(g, x)} mod ${p} = <b>${mA}</b></div><p>Bu qadam oddiy DH ga o‘xshaydi.</p>`,
    py: ['x = key(args.x, p, "x")', 'mA = pow(g, x, p)', '[6] Alice: vaqtinchalik'], out: ['', '[6] Alice: vaqtinchalik kalit', `   x = ${x}`, `   m_A = g^x mod p = ${mA}`]
  });

  if (scen === 'mitm') {
    const u = key(P.u, 'u'), v = key(P.v, 'v'), mA2 = E(g, u);
    steps.push({ phase: 'Hujum', title: 'Alice → Bob: m_A (Mallory ushlab qoladi)', msg: { from: 'A', to: 'M', label: `m_A = ${mA}`, note: 'ushlab qolindi ✂', kind: 'cut' }, know: { M: [[`m_A = ${mA}`]] },
      html: `<p>Mallory xuddi DH dagi kabi xabarni ushlab qoladi.</p>`, py: ['Alice -> Bob: m_A = {mA}  (Mallory'], out: ['', `[7] Alice -> Bob: m_A = ${mA}  (Mallory ushlab qoldi)`] });
    steps.push({ phase: 'Hujum', title: 'Mallory → Bob: m_A′ = gᵘ', msg: { from: 'M', to: 'B', label: `m_A' = ${mA2}`, note: '«men Alice»', kind: 'atk' }, know: { M: [[`u = ${u}`, 'sec']], B: [[`«m_A» = ${mA2}`]] },
      html: `<div class="f">m<sub>A</sub>′ = ${sup(g, u)} mod ${p} = <b>${mA2}</b></div><p>Mallory o‘z qiymatini yuboradi. Bob uni Alicedan kelgan deb qabul qiladi, chunki m<sub>A</sub> ning o‘zi imzolanmagan.</p>`,
      py: ["Mallory -> Bob: m_A' = g^u"], out: ['', `[8] Mallory -> Bob: m_A' = g^u = ${mA2}  (u = ${u})`] });
    const mB = E(g, y);
    steps.push({ phase: 'Seans', title: 'Bob: vaqtinchalik y, m_B = gʸ', act: { who: 'B', label: `y = ${y} → m_B = ${mB}` }, know: { B: [[`y = ${y}`, 'sec'], [`m_B = ${mB}`]] },
      html: `<div class="f">m<sub>B</sub> = ${sup(g, y)} mod ${p} = <b>${mB}</b></div>`, py: ['y = key(args.y, p, "y")', 'mB = pow(g, y, p)'], out: ['', '[9] Bob: vaqtinchalik kalit', `   y = ${y}`, `   m_B = g^y mod p = ${mB}`] });
    const mB2 = E(g, v);
    steps.push({ phase: 'Hujum', title: 'Bob → Alice: m_B (Mallory ushlab qoladi)', msg: { from: 'B', to: 'M', label: `m_B = ${mB}`, note: 'ushlab qolindi ✂', kind: 'cut' }, know: { M: [[`m_B = ${mB}`]] },
      html: `<p>Bobning javobi ham ushlab qolinadi.</p>`, py: ['Bob -> Alice: m_B = {mB}  (Mallory'], out: ['', `[10] Bob -> Alice: m_B = ${mB}  (Mallory ushlab qoldi)`] });
    steps.push({ phase: 'Hujum', title: 'Mallory → Alice: m_B′ = gᵛ', msg: { from: 'M', to: 'A', label: `m_B' = ${mB2}`, note: '«men Bob»', kind: 'atk' }, know: { M: [[`v = ${v}`, 'sec']], A: [[`«m_B» = ${mB2}`]] },
      html: `<div class="f">m<sub>B</sub>′ = ${sup(g, v)} mod ${p} = <b>${mB2}</b></div>`, py: ["Mallory -> Alice: m_B' = g^v"], out: ['', `[11] Mallory -> Alice: m_B' = g^v = ${mB2}  (v = ${v})`] });
    const t1 = E(mB2, a), t2 = E(zB, x), KA = t1 * t2 % p;
    steps.push({ phase: 'Kalit', title: 'Alice: K_A = m_B′ᵃ · z_Bˣ', act: { who: 'A', label: `K_A = ${KA}` }, know: { A: [[`K_A = ${KA}`, 'sec']] },
      html: `<div class="f">K<sub>A</sub> = ${sup(mB2, a)} · ${sup(zB, x)} mod ${p} = ${t1} · ${t2} mod ${p} = <b>${KA}</b></div><p>Formulada Alice sertifikatdagi <b>haqiqiy</b> z<sub>B</sub> dan foydalanadi. Mallory uni almashtira olmaydi.</p>`,
      py: ['KA = pow(mB2, a, p) * pow(zB, x, p) % p', "K_A = m_B'^a * z_B^x"], out: ['', '[12] Alice: umumiy kalit', `   K_A = m_B'^a * z_B^x mod p = ${t1} * ${t2} mod p = ${KA}`] });
    const s1 = E(mA2, b), s2 = E(zA, y), KB = s1 * s2 % p;
    steps.push({ phase: 'Kalit', title: 'Bob: K_B = m_A′ᵇ · z_Aʸ', act: { who: 'B', label: `K_B = ${KB}` }, know: { B: [[`K_B = ${KB}`, 'sec']] },
      html: `<div class="f">K<sub>B</sub> = ${sup(mA2, b)} · ${sup(zA, y)} mod ${p} = ${s1} · ${s2} mod ${p} = <b>${KB}</b></div>`,
      py: ['KB = pow(mA2, b, p) * pow(zA, y, p) % p', "K_B = m_A'^b * z_A^y"], out: ['', '[13] Bob: umumiy kalit', `   K_B = m_A'^b * z_A^y mod p = ${s1} * ${s2} mod p = ${KB}`] });
    const r1 = E(zA, v), r2 = E(zB, u);
    steps.push({ phase: 'Hujum', title: 'Mallory kalitni hisoblay olmaydi', act: { who: 'M', label: 'K_A = ?   K_B = ?', kind: 'good' }, know: { M: [['K_A = ?', 'no'], ['K_B = ?', 'no']] },
      html: `<p>K<sub>A</sub> = g<sup>av + bx</sup>. Mallory v ni biladi, shuning uchun g<sup>av</sup> = z<sub>A</sub><sup>v</sup> = <b>${r1}</b> ni hisoblaydi. Lekin g<sup>bx</sup> uchun b yoki x kerak. Ikkalasi ham maxfiy, g<sup>x</sup> va g<sup>b</sup> dan g<sup>bx</sup> ni topish esa Diffie–Hellman muammosi.</p>
        <div class="f">K<sub>A</sub> = z<sub>A</sub><sup>v</sup> · g<sup>bx</sup> = ${r1} · <b>?</b></div><div class="f">K<sub>B</sub> = z<sub>B</sub><sup>u</sup> · g<sup>ay</sup> = ${r2} · <b>?</b></div>
        <p class="muted">Eslatma: p = ${p} juda kichik bo‘lgani uchun Mallory b = log<sub>g</sub> z<sub>B</sub> ni oddiy qidiruv bilan topa olardi. Amalda p ≥ 2048 bit olinadi va bu imkonsiz bo‘ladi.</p>`,
      py: ['g^(bx) uchun b yoki x kerak', 'g^(ay) uchun a yoki y kerak'], out: ['', '[14] Mallory: kalitni hisoblashga urinish', `   K_A = z_A^v * g^(bx):  z_A^v = ${r1}, g^(bx) uchun b yoki x kerak => noma'lum`, `   K_B = z_B^u * g^(ay):  z_B^u = ${r2}, g^(ay) uchun a yoki y kerak => noma'lum`] });
    steps.push({ phase: 'Natija', title: 'Natija: yashirin autentifikatsiya hujumni to‘xtatdi', note: { label: `K_A = ${KA} ≠ K_B = ${KB}, Mallory hech birini bilmaydi`, kind: 'good' },
      html: `<p>DH da xuddi shu hujum muvaffaqiyatli edi. MTI/A0 da esa Mallory faqat aloqani buzadi, ya’ni Alice va Bob turli kalitga ega bo‘ladi. Lekin u hech bir kalitni bilmaydi va xabarlarni o‘qiy olmaydi.</p>
        <p><b>Yashirin (implicit) autentifikatsiya:</b> Alice ishonchi komil: K ni faqat b ni biladigan tomon, ya’ni Bob hisoblay oladi. Bu kafolat alohida imzosiz, kalit formulasi orqali beriladi.</p>
        <p class="muted">Kalit tasdig‘i (key confirmation) yo‘q: kalitlar farqli ekani birinchi shifrlangan xabarda (MAC xatosi) bilinadi.</p>`,
      verdict: { ok: true, text: 'MITM hujumi muvaffaqiyatsiz' }, py: ['K_A == K_B: {KA == KB}")', 'Mallory hech bir kalitni'], out: ['', '[15] Natija', `   K_A == K_B: ${py(KA === KB)}`, '   Mallory hech bir kalitni bila olmaydi => hujum muvaffaqiyatsiz'] });
    return { lanes, steps, cmd: `python mti_a0.py --p ${p} --g ${g} --a ${a} --b ${b} --x ${x} --y ${y} --scenario mitm --u ${u} --v ${v}` };
  }

  const eve = scen === 'leak';
  steps.push({ phase: 'Seans', title: 'Alice → Bob: m_A', msg: { from: 'A', to: 'B', label: `m_A = ${mA}`, note: eve ? 'Eve yozib oladi' : 'ochiq kanal' }, know: { B: [[`m_A = ${mA}`]], ...(eve ? { E: [[`m_A = ${mA}`]] } : {}) },
    html: `<p>Alice faqat g<sup>x</sup> ni yuboradi. Na imzo, na sertifikat qo‘shilmaydi: protokol 1 ta xabar ×2 yo‘nalishda, DH bilan bir xil trafik.</p>`, py: ['print(f"\\n[7] Alice -> Bob: m_A = {mA}")'], out: ['', `[7] Alice -> Bob: m_A = ${mA}`] });
  const mB = E(g, y);
  steps.push({ phase: 'Seans', title: 'Bob: vaqtinchalik y, m_B = gʸ', act: { who: 'B', label: `y = ${y} → m_B = ${mB}` }, know: { B: [[`y = ${y}`, 'sec'], [`m_B = ${mB}`]] },
    html: `<div class="f">m<sub>B</sub> = ${sup(g, y)} mod ${p} = <b>${mB}</b></div>`, py: ['y = key(args.y, p, "y")', 'mB = pow(g, y, p)'], out: ['', '[8] Bob: vaqtinchalik kalit', `   y = ${y}`, `   m_B = g^y mod p = ${mB}`] });
  steps.push({ phase: 'Seans', title: 'Bob → Alice: m_B', msg: { from: 'B', to: 'A', label: `m_B = ${mB}`, note: eve ? 'Eve yozib oladi' : 'ochiq kanal' }, know: { A: [[`m_B = ${mB}`]], ...(eve ? { E: [[`m_B = ${mB}`]] } : {}) },
    html: `<p>Bob g<sup>y</sup> ni qaytaradi.</p>`, py: ['print(f"\\n[9] Bob -> Alice: m_B = {mB}")'], out: ['', `[9] Bob -> Alice: m_B = ${mB}`] });
  const t1 = E(mB, a), t2 = E(zB, x), KA = t1 * t2 % p;
  steps.push({ phase: 'Kalit', title: 'Alice: K = m_Bᵃ · z_Bˣ mod p', act: { who: 'A', label: `K = ${t1}·${t2} = ${KA}` }, know: { A: [[`K = ${KA}`, 'sec']] },
    html: `<div class="f">K<sub>A</sub> = m<sub>B</sub><sup>a</sup> · z<sub>B</sub><sup>x</sup> = ${sup(mB, a)} · ${sup(zB, x)} mod ${p} = ${t1} · ${t2} mod ${p} = <b>${KA}</b></div>
      <p>Birinchi ko‘paytuvchi (g<sup>y</sup>)<sup>a</sup> = g<sup>ay</sup>. Uni faqat <b>a</b> egasi hisoblaydi. Ikkinchisi (g<sup>b</sup>)<sup>x</sup> = g<sup>bx</sup> sertifikatlangan z<sub>B</sub> dan olinadi.</p>`,
    py: ['KA = pow(mB, a, p) * pow(zB, x, p) % p', 'K_A = m_B^a * z_B^x'], out: ['', '[10] Alice: umumiy kalit', `   K_A = m_B^a * z_B^x mod p = ${t1} * ${t2} mod p = ${KA}`] });
  const s1 = E(mA, b), s2 = E(zA, y), KB = s1 * s2 % p;
  steps.push({ phase: 'Kalit', title: 'Bob: K = m_Aᵇ · z_Aʸ mod p', act: { who: 'B', label: `K = ${s1}·${s2} = ${KB}` }, know: { B: [[`K = ${KB}`, 'sec']] },
    html: `<div class="f">K<sub>B</sub> = m<sub>A</sub><sup>b</sup> · z<sub>A</sub><sup>y</sup> = ${sup(mA, b)} · ${sup(zA, y)} mod ${p} = ${s1} · ${s2} mod ${p} = <b>${KB}</b></div><p>(g<sup>x</sup>)<sup>b</sup> · (g<sup>a</sup>)<sup>y</sup> = g<sup>bx</sup> · g<sup>ay</sup>.</p>`,
    py: ['KB = pow(mA, b, p) * pow(zA, y, p) % p', 'K_B = m_A^b * z_A^y'], out: ['', '[11] Bob: umumiy kalit', `   K_B = m_A^b * z_A^y mod p = ${s1} * ${s2} mod p = ${KB}`] });
  const Kc = E(g, a * y + b * x), sk = sessionKey(KA);
  steps.push({ phase: 'Tekshiruv', title: 'K_A = K_B = g^(ay+bx)', note: { label: `K_A = K_B = g^(ay+bx) = ${Kc}`, kind: KA === KB ? 'good' : 'bad' },
    know: { A: [[`SHA-256(K) = ${sk.slice(0, 10)}…`, 'sec']], B: [[`SHA-256(K) = ${sk.slice(0, 10)}…`, 'sec']] },
    html: `<div class="f">g<sup>ay + bx</sup> = ${sup(g, `${a}·${y} + ${b}·${x}`)} = ${sup(g, a * y + b * x)} mod ${p} = <b>${Kc}</b></div>
      <table><tr><th></th><th>DH</th><th>MTI/A0</th></tr>
      <tr><td>Kalit</td><td>g<sup>xy</sup></td><td>g<sup>ay+bx</sup></td></tr>
      <tr><td>Kerakli sirlar</td><td>x yoki y</td><td>(a va y) yoki (b va x)</td></tr>
      <tr><td>Autentifikatsiya</td><td>yo‘q</td><td>yashirin (statik kalitlar orqali)</td></tr>
      <tr><td>MITM</td><td>muvaffaqiyatli</td><td>muvaffaqiyatsiz</td></tr></table>
      <div class="f">SHA-256(K) = ${sk}</div>`,
    verdict: { ok: KA === KB, text: KA === KB ? 'Umumiy kalit kelishildi' : 'Kalitlar teng emas' },
    py: ['K_A == K_B: {KA == KB}")', 'pow(g, a * y + b * x, p)', 'def session_key'], out: ['', '[12] Tekshiruv', `   K_A == K_B: ${py(KA === KB)}`, `   g^(ay+bx) mod p = ${Kc}`, `   sessiya kaliti = SHA-256(K) = ${sk}`] });
  if (eve) {
    steps.push({ phase: 'Kalit oshkor', title: 'Faqat a oshkor bo‘ldi: Eve K ni topa olmaydi', act: { who: 'E', label: 'a bor, lekin g^(bx) = ?', kind: 'good' }, know: { E: [[`a = ${a}`, 'pwn'], ['K = ?', 'no']] },
      html: `<p>Faraz qilaylik, keyinroq Alicening uzoq muddatli kaliti a o‘g‘irlandi. Eve oldin m<sub>A</sub>, m<sub>B</sub> ni yozib olgan edi.</p>
        <div class="f">K = m<sub>B</sub><sup>a</sup> · z<sub>B</sub><sup>x</sup> = ${t1} · <b>?</b></div><p>z<sub>B</sub><sup>x</sup> = g<sup>bx</sup> uchun b yoki x kerak. x seans tugagach o‘chirilgan, shuning uchun eski kalit hali himoyalangan.</p>`,
      py: ['Alice ning uzoq muddatli kaliti a oshkor', 'z_B^x uchun b yoki x kerak'], out: ['', "[13] Alice ning uzoq muddatli kaliti a oshkor bo'ldi", `   Eve biladi: a = ${a}, m_A = ${mA}, m_B = ${mB}`, `   K = m_B^a * z_B^x:  m_B^a = ${t1}, z_B^x uchun b yoki x kerak => topilmadi`] });
    const e2 = E(mA, b), KE = t1 * e2 % p;
    steps.push({ phase: 'Kalit oshkor', title: 'a va b oshkor: eski seans kaliti tiklandi', act: { who: 'E', label: `K = ${t1}·${e2} = ${KE}`, kind: 'bad' }, know: { E: [[`b = ${b}`, 'pwn'], [`K = ${KE}`, 'pwn']] },
      html: `<div class="f">K = m<sub>B</sub><sup>a</sup> · m<sub>A</sub><sup>b</sup> = ${sup(mB, a)} · ${sup(mA, b)} mod ${p} = ${t1} · ${e2} mod ${p} = <b>${KE}</b></div>
        <p>Ikkala statik kalit oshkor bo‘lsa, Eve yozib olingan har qanday eski seansni ochadi. Demak MTI/A0 <b>to‘liq oldinga maxfiylik (PFS)</b> bermaydi, faqat bitta kalit oshkor bo‘lishiga chidamli. TLS 1.3 shuning uchun har seansda yangi (ephemeral) DH kalitini imzo bilan birga ishlatadi.</p>`,
      verdict: { ok: false, text: 'MTI/A0 da to‘liq PFS yo‘q' },
      py: ['KE = pow(mB, a, p) * pow(mA, b, p) % p', 'MTI/A0 da to\'liq PFS'], out: ['', "[14] Bob ning kaliti b ham oshkor bo'ldi", `   K = m_B^a * m_A^b mod p = ${t1} * ${e2} mod p = ${KE}`, `   eski seans kaliti tiklandi: ${py(KE === KA)}  =>  MTI/A0 da to'liq PFS yo'q`] });
  }
  return { lanes, steps, cmd: `python mti_a0.py --p ${p} --g ${g} --a ${a} --b ${b} --x ${x} --y ${y}${scen === 'leak' ? ' --scenario leak' : ''}` };
}
