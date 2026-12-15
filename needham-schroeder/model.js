import { Rand, encrypt, decrypt, fields, sh, stamp, hex, unhex, modpow, modinv, sha256hex, utf8, py } from '../protokol/lib.js';

const T0 = 1796292000, WINDOW = 120;
const RSA_PRIMES = { Alice: [1000003n, 1000033n], Bob: [1000037n, 1000039n], Mallory: [1000081n, 1000099n] };
const E = 65537n, ID = { Alice: 1n, Bob: 2n, Mallory: 3n };
const cut = (h, n = 40) => h.length > n ? h.slice(0, n) + '…' : h;
const box = (label, body) => `<div class="f"><span class="muted">${label}</span><br>${body}</div>`;
const pt = t => `<b>${t.replace(/\|/g, '</b> | <b>').replace(/=([0-9a-f]{40,})/g, (m, h) => '=' + cut(h, 24))}</b>`;

export function randomSeed() { return String(Math.floor(Math.random() * 1e6)); }

export function compute(P, scen) {
  const [variant, sc] = scen.split('-');
  const seed = String(P.seed ?? '').trim();
  const rnd = new Rand(seed === '' ? null : seed);
  const r = variant === 'sym' ? symmetric(sc, rnd) : publicKey(sc, rnd);
  r.steps[0].out.unshift(variant === 'sym' ? 'Needham-Schroeder: simmetrik variant (kalitlar tarqatish markazi bilan)' : 'Needham-Schroeder: ochiq kalitli variant');
  r.cmd = `python needham_schroeder.py --variant ${variant} --scenario ${sc}${seed ? ' --seed ' + seed : ''}`;
  return r;
}

function symmetric(sc, rnd) {
  const steps = [], KAS = rnd.bytes('K_AS', 16), KBS = rnd.bytes('K_BS', 16);
  const lanes = sc === 'normal' ? ['S', 'A', 'B'] : ['S', 'A', 'M', 'B'];
  steps.push({
    phase: 'Tayyorgarlik', title: 'Uzoq muddatli kalitlar: K_AS va K_BS', note: { label: 'Har bir foydalanuvchi Server bilan umumiy maxfiy kalitga ega' },
    know: { S: [[`K_AS = ${hex(KAS).slice(0, 8)}…`, 'sec'], [`K_BS = ${hex(KBS).slice(0, 8)}…`, 'sec']], A: [[`K_AS = ${hex(KAS).slice(0, 8)}…`, 'sec']], B: [[`K_BS = ${hex(KBS).slice(0, 8)}…`, 'sec']] },
    html: `<p>Simmetrik Needham–Schroeder (1978) protokolida ishonchli <b>Server</b> (kalitlar tarqatish markazi, KDC) bor. Har bir foydalanuvchi u bilan oldindan umumiy kalitga ega:</p>
      <div class="f">K<sub>AS</sub> = ${hex(KAS)}</div><div class="f">K<sub>BS</sub> = ${hex(KBS)}</div>
      <p>Maqsad: Alice va Bob oldin hech qachon uchrashmagan bo‘lsa ham, yangi seans kaliti K<sub>AB</sub> ni xavfsiz kelishib olish. Kerberos aynan shu protokolga asoslangan.</p>
      <p class="muted">Shifrlash E(K, m) dasturda SHA-256 oqimli shifr (CTR) va HMAC teg bilan qilingan. Teg xabar o‘zgartirilsa yoki kalit noto‘g‘ri bo‘lsa xato beradi (amalda AES-GCM ishlatiladi).</p>`,
    py: ['def encrypt(key, text, iv):', 'KAS, KBS = rnd.bytes("K_AS", 16)', '[1] Uzoq muddatli kalitlar'], out: ['', '[1] Uzoq muddatli kalitlar (Server bilan umumiy)', `   K_AS = ${hex(KAS)}`, `   K_BS = ${hex(KBS)}`]
  });

  if (sc === 'attack') {
    const old = rnd.bytes('K_AB_old', 16), ticket = encrypt(KBS, `K_AB=${hex(old)}|A=Alice`, rnd.bytes('iv3_old', 8));
    steps.push({ phase: 'O‘tgan seans', title: 'Bir hafta oldingi seans: K_AB_eski va bilet', note: { label: 'O‘tgan seans: Server Alicega K_AB_eski va bilet bergan edi' },
      know: { A: [[`K_AB_eski = ${hex(old).slice(0, 8)}…`, 'sec']], B: [[`K_AB_eski = ${hex(old).slice(0, 8)}…`, 'sec']] },
      html: `<p>Bir hafta oldin Alice va Bob protokolni to‘liq bajarib, K<sub>AB</sub><sup>eski</sup> kaliti bilan gaplashgan.</p><div class="f">K_AB_eski = ${hex(old)}</div>${box('bilet = E(K<sub>BS</sub>, K_AB | Alice)', cut(ticket, 64))}`,
      py: ['old = rnd.bytes("K_AB_old", 16)', 'ticket = encrypt(KBS, f"K_AB={old.hex()}|A=Alice"'], out: ['', "[2] O'tgan seans (bir hafta oldin)", `   K_AB_eski = ${hex(old)}`, `   bilet_eski = E(K_BS, K_AB|Alice) = ${sh(ticket)}`] });
    steps.push({ phase: 'O‘tgan seans', title: 'Alice → Bob: bilet (Mallory yozib oladi)', msg: { from: 'A', to: 'B', label: 'E(K_BS, K_AB|Alice)', note: 'Mallory nusxasini saqlaydi', kind: 'ok' }, know: { M: [['bilet_eski', 'pwn']] },
      html: `<p>3-xabar (bilet) tarmoq orqali o‘tadi. Mallory uni o‘qiy olmaydi (K<sub>BS</sub> ni bilmaydi), lekin <b>nusxasini saqlab qo‘yadi</b>.</p>`,
      py: ['Alice -> Bob: bilet_eski'], out: ['', `[3] Alice -> Bob: bilet_eski = ${sh(ticket)}  (Mallory yozib oldi)`] });
    steps.push({ phase: 'Hujum', title: 'K_AB_eski oshkor bo‘ldi', note: { label: 'Keyinroq eski seans kaliti K_AB_eski Mallory qo‘liga tushdi', kind: 'bad' }, know: { M: [[`K_AB_eski = ${hex(old).slice(0, 8)}…`, 'pwn']] },
      html: `<p>Seans kalitlari uzoq muddatli kalitlarga qaraganda kamroq himoyalanadi: xotirada qoladi, jurnalga yoziladi, zaif algoritm bilan ishlatiladi. Faraz qilaylik, Mallory eski K<sub>AB</sub> ni qo‘lga kiritdi.</p><p>Bu <b>Denning–Sacco (1981)</b> hujumining sharti.</p>`,
      py: ["K_AB_eski oshkor bo'ldi"], out: ['', "[4] K_AB_eski oshkor bo'ldi (Mallory qo'liga tushdi)"] });
    steps.push({ phase: 'Hujum', title: 'Mallory (Alice nomidan) → Bob: eski bilet', msg: { from: 'M', to: 'B', label: 'E(K_BS, K_AB|Alice)', note: 'qayta yuborish (replay)', kind: 'rep' },
      html: `<p>Mallory saqlangan biletni Bobga qayta yuboradi. Bilet haqiqiy: u Server tomonidan K<sub>BS</sub> bilan shifrlangan, MAC to‘g‘ri.</p>`,
      py: ['Mallory (Alice nomidan) -> Bob: bilet_eski'], out: ['', `[5] Mallory (Alice nomidan) -> Bob: bilet_eski = ${sh(ticket)}`] });
    const f = fields(decrypt(KBS, ticket));
    steps.push({ phase: 'Hujum', title: 'Bob biletni ochadi va qabul qiladi', act: { who: 'B', label: `K_AB, A = ${f.A} → qabul`, kind: 'bad' }, know: { B: [[`K_AB = ${f.K_AB.slice(0, 8)}…`, 'sec']] },
      html: `${box('Bob deshifrladi', pt(`K_AB=${f.K_AB}|A=${f.A}`))}<p><b>Zaiflik:</b> biletda Bob uchun yangilik belgisi (nonce yoki vaqt) yo‘q. Bob bu biletning bugun berilganmi yoki bir hafta oldin berilganmi, farqlay olmaydi.</p>`,
      py: ['f = fields(decrypt(KBS, ticket))', 'qabul qilindi (yangiligini tekshira olmaydi)'], out: ['', '[6] Bob: biletni ochadi', `   K_AB = ${f.K_AB}, A = ${f.A}  =>  qabul qilindi (yangiligini tekshira olmaydi)`] });
    const kab = unhex(f.K_AB), NB = rnd.nonce('N_B'), m4 = encrypt(kab, `N_B=${NB}`, rnd.bytes('iv4', 8));
    steps.push({ phase: 'Hujum', title: 'Bob → «Alice»: E(K_AB, N_B)', msg: { from: 'B', to: 'M', label: 'E(K_AB, N_B)', note: 'ushlab qolindi ✂', kind: 'cut' }, know: { B: [[`N_B = ${NB}`]] },
      html: `<p>Bob yangilikni tekshirish uchun nonce N<sub>B</sub> = ${NB} yuboradi. U «Alice» K<sub>AB</sub> ni biladimi, shuni tekshirmoqchi.</p>${box('shifrmatn', cut(m4, 64))}`,
      py: ['NB = rnd.nonce("N_B")', 'm4 = encrypt(kab, f"N_B={NB}"'], out: ['', `[7] Bob -> Alice: E(K_AB, N_B) = ${sh(m4)}  (Mallory ushlab qoldi)`] });
    const nb = Number(fields(decrypt(old, m4)).N_B);
    steps.push({ phase: 'Hujum', title: 'Mallory N_B ni ochadi', act: { who: 'M', label: `N_B = ${nb}`, kind: 'bad' }, know: { M: [[`N_B = ${nb}`, 'pwn']] },
      html: `<p>Mallory eski K<sub>AB</sub> ni bilgani uchun Bobning xabarini deshifrlaydi:</p><div class="f">D(K_AB_eski, …) = N_B=${nb}</div>`,
      py: ['nb = int(fields(decrypt(old, m4))["N_B"])'], out: ['', `[8] Mallory: deshifrlaydi => N_B = ${nb}`] });
    const m5 = encrypt(old, `N_B-1=${nb - 1}`, rnd.bytes('iv5', 8));
    steps.push({ phase: 'Hujum', title: 'Mallory → Bob: E(K_AB, N_B − 1)', msg: { from: 'M', to: 'B', label: 'E(K_AB, N_B−1)', note: '«men Alice»', kind: 'atk' },
      html: `<div class="f">N_B − 1 = ${nb - 1}</div>${box('shifrmatn', cut(m5, 64))}`, py: ['m5 = encrypt(old, f"N_B-1={nb - 1}"'], out: ['', `[9] Mallory -> Bob: E(K_AB, N_B-1) = ${sh(m5)}`] });
    const ok = Number(fields(decrypt(kab, m5))['N_B-1']) === NB - 1;
    steps.push({ phase: 'Natija', title: 'Bob «Alice» bilan seans o‘rnatdi deb o‘ylaydi', act: { who: 'B', label: 'N_B − 1 mos ✓ → «Alice»', kind: 'bad' }, know: { B: [['suhbatdosh: «Alice»', 'no']] },
      html: `<p>Bob javobni tekshiradi: N<sub>B</sub> − 1 to‘g‘ri. U Alice bilan gaplashyapman deb o‘ylaydi, aslida Mallory bilan.</p>
        <p><b>Himoya choralari:</b> biletga vaqt tamg‘asi T qo‘shish (Denning–Sacco, Kerberos), yoki Bobning nonce’ini Server so‘roviga kiritish (Needham–Schroeder 1987 tuzatmasi).</p>`,
      verdict: { ok: false, text: 'Replay hujumi muvaffaqiyatli' }, py: ['ok = int(fields(decrypt(kab, m5))["N_B-1"]) == NB - 1', 'HUJUM MUVAFFAQIYATLI: Mallory'],
      out: ['', '[10] Bob: tekshiradi', `   N_B-1 mos: ${py(ok)}  =>  Bob "Alice" bilan seans o'rnatdi deb o'ylaydi`, '   HUJUM MUVAFFAQIYATLI: Mallory Alice nomidan gaplashmoqda'] });
    return { lanes, steps };
  }

  if (sc === 'fix') {
    steps.push({ phase: 'Protokol', title: 'Alice → Server: Alice, Bob', msg: { from: 'A', to: 'S', label: 'Alice, Bob', note: 'ochiq so‘rov' },
      html: `<p>Denning–Sacco varianti: so‘rovda nonce o‘rniga Server <b>vaqt tamg‘asi</b> T qo‘yadi. Barcha soatlar sinxronlangan deb hisoblanadi.</p>`, py: ['print("\\n[2] Alice -> Server: Alice, Bob")'], out: ['', '[2] Alice -> Server: Alice, Bob'] });
    const kab = rnd.bytes('K_AB', 16), ticket = encrypt(KBS, `K_AB=${hex(kab)}|A=Alice|T=${T0}`, rnd.bytes('iv_ticket', 8));
    steps.push({ phase: 'Protokol', title: 'Server: K_AB, T va bilet', act: { who: 'S', label: `T = ${stamp(T0).slice(11)}` }, know: { S: [[`K_AB = ${hex(kab).slice(0, 8)}…`, 'sec']] },
      html: `<div class="f">K_AB = ${hex(kab)}</div><div class="f">T = ${stamp(T0)} (UTC)</div>${box('bilet = E(K<sub>BS</sub>, K_AB | Alice | T)', cut(ticket, 64))}<p>T bilet ichida K<sub>BS</sub> bilan shifrlangan. Mallory uni o‘zgartira olmaydi, aks holda MAC xato beradi.</p>`,
      py: ['ticket = encrypt(KBS, f"K_AB={kab.hex()}|A=Alice|T={T0}"', 'print(f"   T = {stamp(T0)}")'], out: ['', "[3] Server: seans kaliti va vaqt tamg'asi", `   K_AB = ${hex(kab)}`, `   T = ${stamp(T0)}`, `   bilet = E(K_BS, K_AB|Alice|T) = ${sh(ticket)}`] });
    const m2 = encrypt(KAS, `B=Bob|K_AB=${hex(kab)}|T=${T0}|bilet=${ticket}`, rnd.bytes('iv2', 8));
    steps.push({ phase: 'Protokol', title: 'Server → Alice: E(K_AS, Bob|K_AB|T|bilet)', msg: { from: 'S', to: 'A', label: 'E(K_AS, Bob|K_AB|T|bilet)', note: sh(m2) }, know: { A: [[`K_AB = ${hex(kab).slice(0, 8)}…`, 'sec'], ['bilet']] },
      html: box('shifrmatn', cut(m2, 64)) + `<p>Alice xabarni K<sub>AS</sub> bilan ochadi: K<sub>AB</sub>, T va Bob uchun biletni oladi.</p>`, py: ['m2 = encrypt(KAS, f"B=Bob|K_AB={kab.hex()}|T={T0}'], out: ['', `[4] Server -> Alice: E(K_AS, Bob|K_AB|T|bilet) = ${sh(m2)}`] });
    steps.push({ phase: 'Protokol', title: 'Alice → Bob: bilet (Mallory yozib oladi)', msg: { from: 'A', to: 'B', label: 'E(K_BS, K_AB|Alice|T)', note: 'Mallory nusxasini saqlaydi' }, know: { M: [['bilet', 'pwn']] },
      html: `<p>Alice biletni Bobga uzatadi. Mallory yana nusxa oladi.</p>`, py: ["(Mallory yozib oldi)\")"], out: ['', `[5] Alice -> Bob: bilet = ${sh(fields(decrypt(KAS, m2)).bilet)}  (Mallory yozib oldi)`] });
    const T = Number(fields(decrypt(KBS, ticket)).T); let now = T0 + 2;
    steps.push({ phase: 'Protokol', title: 'Bob: |hozir − T| ≤ 120 s → qabul', act: { who: 'B', label: `Δt = ${Math.abs(now - T)} s ✓`, kind: 'good' }, know: { B: [[`K_AB = ${hex(kab).slice(0, 8)}…`, 'sec']] },
      html: `<div class="f">hozir = ${stamp(now)}, T = ${stamp(T)}</div><div class="f">|hozir − T| = ${Math.abs(now - T)} s ≤ ${WINDOW} s ⇒ <b>yangi bilet</b></div><p>Bob K<sub>AB</sub> ni qabul qiladi.</p>`,
      py: ['T = int(fields(decrypt(KBS, ticket))["T"])', '=>  qabul qilindi")'], out: ['', '[6] Bob: biletni ochadi va T ni tekshiradi', `   hozir = ${stamp(now)}, |hozir - T| = ${Math.abs(now - T)} s <= ${WINDOW} s  =>  qabul qilindi`] });
    steps.push({ phase: 'Hujum', title: '7 kundan keyin: K_AB oshkor bo‘ldi', note: { label: '7 kun o‘tdi: K_AB Mallory qo‘liga tushdi', kind: 'bad' }, know: { M: [[`K_AB = ${hex(kab).slice(0, 8)}…`, 'pwn']] },
      html: `<p>Shart avvalgi hujum bilan bir xil: Mallory eski bilet va eski K<sub>AB</sub> ni biladi.</p>`, py: ['7 kundan keyin: K_AB oshkor'], out: ['', "[7] 7 kundan keyin: K_AB oshkor bo'ldi"] });
    steps.push({ phase: 'Hujum', title: 'Mallory → Bob: eski bilet', msg: { from: 'M', to: 'B', label: 'E(K_BS, K_AB|Alice|T)', note: 'qayta yuborish (replay)', kind: 'rep' },
      html: `<p>Mallory biletni qayta yuboradi. T ni yangilay olmaydi, chunki u K<sub>BS</sub> bilan shifrlangan.</p>`, py: ['Mallory (Alice nomidan) -> Bob: eski bilet'], out: ['', `[8] Mallory (Alice nomidan) -> Bob: eski bilet = ${sh(ticket)}`] });
    now = T0 + 7 * 24 * 3600;
    steps.push({ phase: 'Natija', title: 'Bob: |hozir − T| > 120 s → rad etildi', act: { who: 'B', label: `Δt = ${now - T} s ✗ rad`, kind: 'good' },
      html: `<div class="f">hozir = ${stamp(now)}, T = ${stamp(T)}</div><div class="f">|hozir − T| = ${Math.abs(now - T)} s &gt; ${WINDOW} s ⇒ <b>eski bilet</b></div>
        <p>Vaqt tamg‘asi replay hujumini to‘xtatdi. Bu himoyaning narxi: soatlar sinxron bo‘lishi kerak, oyna ichida takrorlashni esa qabul qilingan biletlar keshi (replay cache) bilan to‘sish kerak (Kerberos shunday qiladi).</p>`,
      verdict: { ok: true, text: 'Replay hujumi aniqlandi va rad etildi' }, py: ['RAD ETILDI (replay aniqlandi)'], out: ['', '[9] Bob: T ni tekshiradi', `   hozir = ${stamp(now)}, |hozir - T| = ${Math.abs(now - T)} s > ${WINDOW} s  =>  RAD ETILDI (replay aniqlandi)`] });
    return { lanes, steps };
  }

  const NA = rnd.nonce('N_A');
  steps.push({ phase: 'Protokol', title: '1. Alice → Server: A, B, N_A', msg: { from: 'A', to: 'S', label: `Alice, Bob, N_A=${NA}`, note: 'ochiq so‘rov' }, know: { A: [[`N_A = ${NA}`]], S: [[`N_A = ${NA}`]] },
    html: `<p>Alice Serverdan Bob bilan gaplashish uchun kalit so‘raydi. <b>N<sub>A</sub></b> (nonce, bir martalik tasodifiy son) javobning yangiligini tekshirish uchun kerak.</p><div class="f">A → S: Alice, Bob, N_A = ${NA}</div>`,
    py: ['NA = rnd.nonce("N_A")', 'Alice -> Server: Alice, Bob, N_A'], out: ['', `[2] Alice -> Server: Alice, Bob, N_A = ${NA}`] });
  const kab = rnd.bytes('K_AB', 16), ticket = encrypt(KBS, `K_AB=${hex(kab)}|A=Alice`, rnd.bytes('iv_ticket', 8));
  steps.push({ phase: 'Protokol', title: 'Server: K_AB va Bob uchun bilet', act: { who: 'S', label: 'K_AB, bilet' }, know: { S: [[`K_AB = ${hex(kab).slice(0, 8)}…`, 'sec']] },
    html: `<div class="f">K_AB = ${hex(kab)}</div>${box('bilet = E(K<sub>BS</sub>, K_AB | Alice)', cut(ticket, 64))}<p>Biletni faqat Bob ocha oladi.</p>`,
    py: ['kab = rnd.bytes("K_AB", 16)', 'ticket = encrypt(KBS, f"K_AB={kab.hex()}|A=Alice", rnd.bytes("iv_ticket"'], out: ['', '[3] Server: yangi seans kaliti', `   K_AB = ${hex(kab)}`, `   bilet = E(K_BS, K_AB|Alice) = ${sh(ticket)}`] });
  const m2 = encrypt(KAS, `N_A=${NA}|B=Bob|K_AB=${hex(kab)}|bilet=${ticket}`, rnd.bytes('iv2', 8));
  steps.push({ phase: 'Protokol', title: '2. Server → Alice: E(K_AS, N_A|B|K_AB|bilet)', msg: { from: 'S', to: 'A', label: 'E(K_AS, N_A|Bob|K_AB|bilet)', note: sh(m2) },
    html: `${box('ochiq matn', pt(`N_A=${NA}|B=Bob|K_AB=${hex(kab)}|bilet=${ticket}`))}${box('shifrmatn (K<sub>AS</sub>)', cut(m2, 64))}<p>Bilet Alice uchun xabar ichiga joylangan (ikki qavat shifr).</p>`,
    py: ['m2 = encrypt(KAS, f"N_A={NA}|B=Bob'], out: ['', `[4] Server -> Alice: E(K_AS, N_A|Bob|K_AB|bilet) = ${sh(m2)}`] });
  const f = fields(decrypt(KAS, m2));
  steps.push({ phase: 'Protokol', title: 'Alice: N_A va B ni tekshiradi', act: { who: 'A', label: 'N_A ✓, B = Bob ✓', kind: 'good' }, know: { A: [[`K_AB = ${f.K_AB.slice(0, 8)}…`, 'sec'], ['bilet']] },
    html: `<p>Alice K<sub>AS</sub> bilan ochadi va tekshiradi: N<sub>A</sub> o‘zi yuborgan son (javob yangi, eski xabar takrorlanmagan), B = Bob (Server to‘g‘ri odam uchun kalit bergan).</p><div class="f">N_A mos: ${py(Number(f.N_A) === NA)}, B = ${f.B}</div>`,
    py: ['f = fields(decrypt(KAS, m2))', "N_A mos: {int(f['N_A']) == NA}"], out: ['', '[5] Alice: deshifrlaydi', `   N_A mos: ${py(Number(f.N_A) === NA)}, B = ${f.B}, K_AB = ${f.K_AB}`] });
  steps.push({ phase: 'Protokol', title: '3. Alice → Bob: bilet', msg: { from: 'A', to: 'B', label: 'E(K_BS, K_AB|Alice)', note: sh(f.bilet) },
    html: `<p>Alice ocha olmaydigan biletni Bobga uzatadi.</p>`, py: ["Alice -> Bob: bilet = {sh(f['bilet'])}"], out: ['', `[6] Alice -> Bob: bilet = ${sh(f.bilet)}`] });
  const t = fields(decrypt(KBS, f.bilet));
  steps.push({ phase: 'Protokol', title: 'Bob biletni ochadi', act: { who: 'B', label: `K_AB, A = ${t.A}` }, know: { B: [[`K_AB = ${t.K_AB.slice(0, 8)}…`, 'sec']] },
    html: `${box('Bob deshifrladi (K<sub>BS</sub>)', pt(`K_AB=${t.K_AB}|A=${t.A}`))}<p>Endi Bob ham K<sub>AB</sub> ni biladi va kalit Alice uchun berilganini ko‘radi.</p><p class="muted">E’tibor bering: biletda yangilik belgisi yo‘q. Bu keyingi «Replay» ssenariysida zaiflikka aylanadi.</p>`,
    py: ['t = fields(decrypt(KBS, f["bilet"]))'], out: ['', '[7] Bob: biletni ochadi', `   K_AB = ${t.K_AB}, A = ${t.A}`] });
  const NB = rnd.nonce('N_B'), m4 = encrypt(kab, `N_B=${NB}`, rnd.bytes('iv4', 8));
  steps.push({ phase: 'Protokol', title: '4. Bob → Alice: E(K_AB, N_B)', msg: { from: 'B', to: 'A', label: 'E(K_AB, N_B)', note: `N_B = ${NB}` }, know: { B: [[`N_B = ${NB}`]], A: [[`N_B = ${NB}`]] },
    html: `<p>Bob Alice K<sub>AB</sub> ni haqiqatan bilishini tekshiradi (kalit tasdig‘i).</p>${box('shifrmatn', cut(m4, 64))}`,
    py: ['NB = rnd.nonce("N_B")', 'Bob -> Alice: E(K_AB, N_B)'], out: ['', `[8] Bob -> Alice: E(K_AB, N_B) = ${sh(m4)}  (N_B = ${NB})`] });
  const nb = Number(fields(decrypt(kab, m4)).N_B), m5 = encrypt(kab, `N_B-1=${nb - 1}`, rnd.bytes('iv5', 8));
  steps.push({ phase: 'Protokol', title: '5. Alice → Bob: E(K_AB, N_B − 1)', msg: { from: 'A', to: 'B', label: 'E(K_AB, N_B−1)', note: `N_B − 1 = ${nb - 1}` },
    html: `<p>Alice N<sub>B</sub> − 1 ni qaytaradi. Aynan N<sub>B</sub> ning o‘zini qaytarish xavfli bo‘lardi: hujumchi Bobning xabarini aynan qaytarib yuborishi mumkin edi.</p>${box('shifrmatn', cut(m5, 64))}`,
    py: ['m5 = encrypt(kab, f"N_B-1={nb - 1}"'], out: ['', `[9] Alice -> Bob: E(K_AB, N_B-1) = ${sh(m5)}`] });
  const ok = Number(fields(decrypt(kab, m5))['N_B-1']) === NB - 1;
  steps.push({ phase: 'Natija', title: 'Bob: N_B − 1 mos → seans o‘rnatildi', note: { label: `Alice ↔ Bob: umumiy K_AB = ${hex(kab).slice(0, 16)}…`, kind: 'good' },
    html: `<p>Ikkala tomon K<sub>AB</sub> ga ega va bir-birining kalitni bilishini tasdiqladi.</p>
      <table><tr><th>Xabar</th><th>Kimdan → kimga</th><th>Mazmuni</th></tr>
      <tr><td>1</td><td>A → S</td><td>A, B, N<sub>A</sub></td></tr><tr><td>2</td><td>S → A</td><td>{N<sub>A</sub>, B, K<sub>AB</sub>, {K<sub>AB</sub>, A}<sub>K<sub>BS</sub></sub>}<sub>K<sub>AS</sub></sub></td></tr>
      <tr><td>3</td><td>A → B</td><td>{K<sub>AB</sub>, A}<sub>K<sub>BS</sub></sub></td></tr><tr><td>4</td><td>B → A</td><td>{N<sub>B</sub>}<sub>K<sub>AB</sub></sub></td></tr><tr><td>5</td><td>A → B</td><td>{N<sub>B</sub> − 1}<sub>K<sub>AB</sub></sub></td></tr></table>`,
    verdict: { ok, text: ok ? 'Seans kaliti xavfsiz kelishildi' : 'Tekshiruv o‘tmadi' }, py: ['ok = int(fields(decrypt(kab, m5))["N_B-1"]) == NB - 1', '=>  seans o\'rnatildi")'], out: ['', '[10] Bob: tekshiradi', `   N_B-1 mos: ${py(ok)}  =>  seans o'rnatildi`] });
  return { lanes, steps };
}

function publicKey(sc, rnd) {
  const names = ['Alice', 'Bob', ...(sc !== 'normal' ? ['Mallory'] : [])];
  const keys = Object.fromEntries(names.map(nm => { const [p, q] = RSA_PRIMES[nm]; return [nm, [p * q, modinv(E, (p - 1n) * (q - 1n))]]; }));
  const enc = (who, m) => modpow(BigInt(m), E, keys[who][0]), dec = (who, c) => modpow(c, keys[who][1], keys[who][0]);
  const lanes = sc === 'normal' ? ['A', 'B'] : ['A', 'M', 'B'];
  const steps = [];
  const pkKnow = Object.fromEntries(lanes.map(k => [k, names.map(nm => [`PK_${nm[0]}: n = ${keys[nm][0]}`]).concat([[`SK_${({ A: 'A', B: 'B', M: 'M' })[k]} (d)`, 'sec']])]));
  steps.push({ phase: 'Tayyorgarlik', title: 'Ochiq kalitlar (RSA)', note: { label: 'Har kimning RSA kalit jufti bor, ochiq kalitlar hammaga ma’lum' }, know: pkKnow,
    html: `<p>Ochiq kalitli Needham–Schroeder (1978) protokolida Server faqat ochiq kalitlarni tarqatadi (bu yerda ular oldindan ma’lum deb olingan). Shifrlash — o‘quv o‘lchamidagi RSA: c = m<sup>e</sup> mod n, e = 65537.</p>
      <table><tr><th></th><th>n = p·q</th></tr>${names.map(nm => `<tr><td>${nm}</td><td>${keys[nm][0]} = ${RSA_PRIMES[nm][0]}·${RSA_PRIMES[nm][1]}</td></tr>`).join('')}</table>
      ${sc !== 'normal' ? '<p><b>Muhim:</b> Mallory — tizimning qonuniy foydalanuvchisi, uning ham sertifikatli kaliti bor. Alice u bilan o‘z ixtiyori bilan seans boshlaydi.</p>' : ''}
      <p class="muted">Maydonlar bitta butun songa joylanadi: {N, A} → N·100 + id, {N<sub>A</sub>, N<sub>B</sub>} → N<sub>A</sub>·10⁵ + N<sub>B</sub> (Alice = 1, Bob = 2, Mallory = 3).</p>`,
    py: ['RSA_PRIMES = {', 'def rsa_keys(names):', 'pow(E, -1, (p - 1) * (q - 1))'], out: ['', "[1] Ochiq kalitlar (RSA, o'quv o'lchami, e = 65537)", ...names.map(nm => `   ${nm}: n = ${keys[nm][0]}`)] });
  const NA = rnd.nonce('N_A'), NB = rnd.nonce('N_B');

  if (sc === 'normal') {
    const c1 = enc('Bob', BigInt(NA) * 100n + ID.Alice);
    steps.push({ phase: 'Protokol', title: '1. Alice → Bob: E(PK_B, N_A | Alice)', msg: { from: 'A', to: 'B', label: 'E(PK_B, N_A|Alice)', note: `c = ${c1}` }, know: { A: [[`N_A = ${NA}`]] },
      html: `<div class="f">m = N_A·100 + 1 = ${BigInt(NA) * 100n + 1n}</div><div class="f">c = m<sup>e</sup> mod n<sub>B</sub> = <b>${c1}</b></div><p>Faqat Bob (yopiq kaliti bilan) N<sub>A</sub> ni o‘qiy oladi.</p>`,
      py: ['c1 = enc("Bob", NA * 100 + ID["Alice"])'], out: ['', `[2] Alice -> Bob: E(PK_B, N_A|Alice) = ${c1}  (N_A = ${NA})`] });
    const m = dec('Bob', c1);
    steps.push({ phase: 'Protokol', title: 'Bob: deshifrlaydi', act: { who: 'B', label: `N_A = ${m / 100n}, Alice` }, know: { B: [[`N_A = ${m / 100n}`]] },
      html: `<div class="f">m = c<sup>d</sup> mod n<sub>B</sub> = ${m} ⇒ N_A = ${m / 100n}, id = ${m % 100n} (Alice)</div>`, py: ['m = dec("Bob", c1)'], out: ['', `[3] Bob: deshifrlaydi => N_A = ${m / 100n}, ${m % 100n === 1n ? 'Alice' : '?'}`] });
    const c2 = enc('Alice', (m / 100n) * 100000n + BigInt(NB));
    steps.push({ phase: 'Protokol', title: '2. Bob → Alice: E(PK_A, N_A | N_B)', msg: { from: 'B', to: 'A', label: 'E(PK_A, N_A|N_B)', note: `c = ${c2}` }, know: { B: [[`N_B = ${NB}`]] },
      html: `<div class="f">m = N_A·10⁵ + N_B = ${(m / 100n) * 100000n + BigInt(NB)}</div><p>N<sub>A</sub> ni qaytarish Alicega «javobni Bob yozdi» degan dalil beradi. N<sub>B</sub> esa Bobning chaqirig‘i.</p>`,
      py: ['c2 = enc("Alice", (m // 100) * 100000 + NB)'], out: ['', `[4] Bob -> Alice: E(PK_A, N_A|N_B) = ${c2}  (N_B = ${NB})`] });
    const mm = dec('Alice', c2);
    steps.push({ phase: 'Protokol', title: 'Alice: N_A ni tekshiradi', act: { who: 'A', label: 'N_A ✓', kind: 'good' }, know: { A: [[`N_B = ${mm % 100000n}`]] },
      html: `<div class="f">N_A mos: ${py(mm / 100000n === BigInt(NA))}, N_B = ${mm % 100000n}</div>`, py: ['N_A mos: {m // 100000 == NA}'], out: ['', `[5] Alice: deshifrlaydi => N_A mos: ${py(mm / 100000n === BigInt(NA))}`] });
    const c3 = enc('Bob', mm % 100000n);
    steps.push({ phase: 'Protokol', title: '3. Alice → Bob: E(PK_B, N_B)', msg: { from: 'A', to: 'B', label: 'E(PK_B, N_B)', note: `c = ${c3}` }, html: `<p>Alice Bobning chaqirig‘iga javob beradi.</p>`, py: ['c3 = enc("Bob", m % 100000)'], out: ['', `[6] Alice -> Bob: E(PK_B, N_B) = ${c3}`] });
    const ok = dec('Bob', c3) === BigInt(NB), key = sha256hex(utf8(`${NA}|${NB}`));
    steps.push({ phase: 'Natija', title: 'Bob: N_B mos → seans o‘rnatildi', note: { label: `Umumiy sir: N_A = ${NA}, N_B = ${NB}`, kind: 'good' }, know: { A: [[`kalit = ${key.slice(0, 10)}…`, 'sec']], B: [[`kalit = ${key.slice(0, 10)}…`, 'sec']] },
      html: `<p>N<sub>A</sub> va N<sub>B</sub> ni faqat Alice va Bob biladi. Seans kaliti ulardan olinadi:</p><div class="f">SHA-256(N_A|N_B) = ${key}</div>`,
      verdict: { ok, text: 'O‘zaro autentifikatsiya muvaffaqiyatli (go‘yo)' }, py: ['ok = dec("Bob", c3) == NB', "kalit = SHA-256(N_A|N_B)"], out: ['', '[7] Bob: tekshiradi', `   N_B mos: ${py(ok)}  =>  seans o'rnatildi`, `   kalit = SHA-256(N_A|N_B) = ${key}`] });
    return { lanes, steps };
  }

  const c1 = enc('Mallory', BigInt(NA) * 100n + ID.Alice);
  steps.push({ phase: 'Protokol', title: '1. Alice → Mallory: E(PK_M, N_A | Alice)', msg: { from: 'A', to: 'M', label: 'E(PK_M, N_A|Alice)', note: `c = ${c1}` }, know: { A: [[`N_A = ${NA}`]] },
    html: `<p>Alice <b>Mallory</b> bilan seans boshlaydi (masalan, Mallory — Alice ishlatadigan server). Bu qonuniy harakat.</p><div class="f">c = (N_A·100 + 1)<sup>e</sup> mod n<sub>M</sub> = <b>${c1}</b></div>`,
    py: ['c1 = enc("Mallory", NA * 100 + ID["Alice"])'], out: ['', `[2] Alice -> Mallory: E(PK_M, N_A|Alice) = ${c1}  (N_A = ${NA})`] });
  const na = dec('Mallory', c1) / 100n;
  steps.push({ phase: 'Hujum', title: 'Mallory N_A ni oladi', act: { who: 'M', label: `N_A = ${na}`, kind: 'bad' }, know: { M: [[`N_A = ${na}`, 'pwn']] },
    html: `<p>Xabar Malloryga yozilgan, u o‘z yopiq kaliti bilan ochadi: N<sub>A</sub> = ${na}. Endi u <b>Alice nomidan</b> Bobga murojaat qiladi.</p>`, py: ['na = dec("Mallory", c1) // 100'], out: ['', `[3] Mallory: deshifrlaydi => N_A = ${na}`] });
  const c1b = enc('Bob', na * 100n + ID.Alice);
  steps.push({ phase: 'Hujum', title: '1′. Mallory (Alice nomidan) → Bob', msg: { from: 'M', to: 'B', label: 'E(PK_B, N_A|Alice)', note: '«men Alice»', kind: 'atk' },
    html: `<p>Mallory xuddi shu N<sub>A</sub> va «Alice» ismini Bobning ochiq kaliti bilan qayta shifrlaydi.</p><div class="f">c′ = <b>${c1b}</b></div>`, py: ['c1b = enc("Bob", na * 100 + ID["Alice"])'], out: ['', `[4] Mallory (Alice nomidan) -> Bob: E(PK_B, N_A|Alice) = ${c1b}`] });
  const m = dec('Bob', c1b);
  if (sc === 'attack') {
    const c2 = enc('Alice', (m / 100n) * 100000n + BigInt(NB));
    steps.push({ phase: 'Hujum', title: '2′. Bob → «Alice»: E(PK_A, N_A | N_B)', msg: { from: 'B', to: 'M', label: 'E(PK_A, N_A|N_B)', note: 'ushlab qolindi ✂', kind: 'cut' }, know: { B: [[`N_B = ${NB}`], ['suhbatdosh: «Alice»']] },
      html: `<p>Bob so‘rov Alicedan keldi deb o‘ylaydi va javobni <b>Alicening</b> kaliti bilan shifrlaydi. Mallory uni ocha olmaydi.</p><div class="f">c = ${c2}</div>`, py: ['c2 = enc("Alice", (m // 100) * 100000 + NB)'], out: ['', `[5] Bob -> Alice: E(PK_A, N_A|N_B) = ${c2}  (Mallory ushlab qoldi)`] });
    steps.push({ phase: 'Hujum', title: '2. Mallory → Alice: o‘zgartirmasdan uzatadi', msg: { from: 'M', to: 'A', label: 'E(PK_A, N_A|N_B)', note: 'Mallorydan kelgandek', kind: 'atk' },
      html: `<p>Mallory xabarni o‘zgartirmasdan Alicega yuboradi. Alice uni Mallorydan kelgan 2-xabar deb qabul qiladi.</p>`, py: ["Mallory -> Alice: o'zgartirmasdan uzatadi"], out: ['', `[6] Mallory -> Alice: o'zgartirmasdan uzatadi = ${c2}`] });
    const rr = dec('Alice', c2);
    steps.push({ phase: 'Hujum', title: 'Alice: N_A mos → javob beradi', act: { who: 'A', label: 'N_A ✓ (Mallorydan deb)', kind: 'bad' }, know: { A: [[`N_B = ${rr % 100000n}`]] },
      html: `<div class="f">N_A mos: ${py(rr / 100000n === BigInt(NA))}</div><p>Hammasi to‘g‘ri ko‘rinadi: Alice o‘z N<sub>A</sub> sini ko‘radi. 2-xabarda kim yozgani ko‘rsatilmagan, bu protokolning asosiy kamchiligi.</p>`,
      py: ['r = dec("Alice", c2)', '(javob Mallorydan deb o\'ylaydi)'], out: ['', `[7] Alice: deshifrlaydi => N_A mos: ${py(rr / 100000n === BigInt(NA))}  (javob Mallorydan deb o'ylaydi)`] });
    const c3 = enc('Mallory', rr % 100000n);
    steps.push({ phase: 'Hujum', title: '3. Alice → Mallory: E(PK_M, N_B)', msg: { from: 'A', to: 'M', label: 'E(PK_M, N_B)', note: `c = ${c3}` },
      html: `<p>Alice protokol bo‘yicha N<sub>B</sub> ni o‘z suhbatdoshi Malloryning kaliti bilan shifrlab yuboradi. Shu bilan Bobning sirini Malloryga oshkor qiladi.</p>`, py: ['c3 = enc("Mallory", r % 100000)'], out: ['', `[8] Alice -> Mallory: E(PK_M, N_B) = ${c3}`] });
    const nb = dec('Mallory', c3);
    steps.push({ phase: 'Hujum', title: 'Mallory N_B ni oladi', act: { who: 'M', label: `N_B = ${nb}`, kind: 'bad' }, know: { M: [[`N_B = ${nb}`, 'pwn']] },
      html: `<div class="f">N_B = ${nb}</div>`, py: ['nb = dec("Mallory", c3)'], out: ['', `[9] Mallory: deshifrlaydi => N_B = ${nb}`] });
    const c3b = enc('Bob', nb);
    steps.push({ phase: 'Hujum', title: '3′. Mallory → Bob: E(PK_B, N_B)', msg: { from: 'M', to: 'B', label: 'E(PK_B, N_B)', note: '«men Alice»', kind: 'atk' },
      html: `<div class="f">c = ${c3b}</div>`, py: ['c3b = enc("Bob", nb)'], out: ['', `[10] Mallory (Alice nomidan) -> Bob: E(PK_B, N_B) = ${c3b}`] });
    const ok = dec('Bob', c3b) === BigInt(NB), key = sha256hex(utf8(`${na}|${nb}`));
    steps.push({ phase: 'Natija', title: 'Bob «Alice» bilan seans o‘rnatdi deb o‘ylaydi', act: { who: 'B', label: 'N_B ✓ → «Alice»', kind: 'bad' }, know: { M: [[`kalit = ${key.slice(0, 10)}…`, 'pwn']], B: [[`kalit = ${key.slice(0, 10)}…`, 'sec']] },
      html: `<p>Bob tekshiruvdan o‘tdi va Alice bilan gaplashyapman deb ishonadi. Mallory esa N<sub>A</sub> va N<sub>B</sub> ni, ya’ni seans kalitini biladi:</p><div class="f">SHA-256(N_A|N_B) = ${key}</div>
        <p>Bu <b>Lowe hujumi</b> (1995). Protokol 17 yil davomida xavfsiz deb hisoblangan. Lowe uni FDR model tekshiruvchisi yordamida topgan. Masalan, bank «Alice’dan pul o‘tkazilsin» buyrug‘ini bajarib yuborishi mumkin.</p>`,
      verdict: { ok: false, text: 'Lowe hujumi muvaffaqiyatli' }, py: ['ok = dec("Bob", c3b) == NB', 'HUJUM MUVAFFAQIYATLI (Lowe, 1995)'],
      out: ['', '[11] Bob: tekshiradi', `   N_B mos: ${py(ok)}  =>  Bob "Alice" bilan seans o'rnatdi deb o'ylaydi`, `   Mallory kalitni biladi: SHA-256(N_A|N_B) = ${key}`, '   HUJUM MUVAFFAQIYATLI (Lowe, 1995)'] });
    return { lanes, steps };
  }
  const c2 = enc('Alice', ((m / 100n) * 100000n + BigInt(NB)) * 100n + ID.Bob);
  steps.push({ phase: 'NSL', title: '2′. Bob → «Alice»: E(PK_A, N_A | N_B | Bob)', msg: { from: 'B', to: 'M', label: 'E(PK_A, N_A|N_B|Bob)', note: 'ushlab qolindi ✂', kind: 'cut' }, know: { B: [[`N_B = ${NB}`]] },
    html: `<p><b>Lowe tuzatmasi (NSL):</b> 2-xabarga javob beruvchining ismi qo‘shiladi: {N<sub>A</sub>, N<sub>B</sub>, <b>B</b>}.</p><div class="f">m = (N_A·10⁵ + N_B)·100 + 2 = ${((m / 100n) * 100000n + BigInt(NB)) * 100n + 2n}</div>`,
    py: ['c2 = enc("Alice", ((m // 100) * 100000 + NB) * 100 + ID["Bob"])'], out: ['', `[5] Bob -> Alice: E(PK_A, N_A|N_B|Bob) = ${c2}  (Mallory ushlab qoldi)`] });
  steps.push({ phase: 'NSL', title: 'Mallory → Alice: o‘zgartirmasdan uzatadi', msg: { from: 'M', to: 'A', label: 'E(PK_A, N_A|N_B|Bob)', note: 'o‘zgartira olmaydi', kind: 'atk' },
    html: `<p>Mallory ichidagi «Bob» ni «Mallory» ga almashtira olmaydi: xabar PK<sub>A</sub> bilan shifrlangan, uni faqat Alice ochadi.</p>`, py: ["(Mallory ushlab qoldi)\")"], out: ['', `[6] Mallory -> Alice: o'zgartirmasdan uzatadi = ${c2}`] });
  const rr = dec('Alice', c2), who = Object.keys(ID).find(k => ID[k] === rr % 100n);
  steps.push({ phase: 'Natija', title: 'Alice: ism mos emas → rad etildi', act: { who: 'A', label: `${who} ≠ Mallory → STOP`, kind: 'good' }, know: { M: [['N_B = ?', 'no']] },
    html: `<div class="f">javobdagi ism: <b>${who}</b>, kutilgan: <b>Mallory</b></div><p>Alice seansni Mallory bilan boshlagan, lekin javobni Bob yozgan. U 3-xabarni yubormaydi, shuning uchun N<sub>B</sub> Malloryga oshkor bo‘lmaydi va hujum to‘xtaydi.</p>
      <p>Needham–Schroeder–Lowe protokoli formal tekshiruvdan o‘tgan. Xulosa: har bir xabar kim tomonidan va kim uchun yozilganini aniq ko‘rsatishi kerak (Abadi–Needham tamoyillari).</p>`,
    verdict: { ok: true, text: 'NSL: Lowe hujumi aniqlandi' }, py: ['who = {v: k for k, v in ID.items()}[r % 100]', 'RAD ETILDI (Lowe hujumi aniqlandi)'],
    out: ['', '[7] Alice: deshifrlaydi va ismni tekshiradi', `   javobdagi ism: ${who}, kutilgan: Mallory  =>  RAD ETILDI (Lowe hujumi aniqlandi)`] });
  return { lanes, steps };
}
