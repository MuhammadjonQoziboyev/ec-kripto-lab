// key_strength.py ning JS nusxasi: bir xil hisob va harfma-harf bir xil stdout.
// Katta sonlar BigInt bilan aniq, entropiya va logarifmlar IEEE double bilan (Python float kabi).

export const YEAR = 31557600n;
const UNIVERSE = 13800000000n * YEAR;
const UNITS = [['yil', YEAR], ['kun', 86400n], ['soat', 3600n], ['min', 60n], ['s', 1n]];
export const ATTACKERS = [['Oddiy kompyuter', 10n ** 6n], ['GPU klaster', 10n ** 9n], ['Maxsus apparat', 10n ** 12n]];
const COMMON = ['123456', 'password', '12345678', 'qwerty', '123456789', '12345', '1234',
  '111111', '1234567', 'dragon', '123123', 'baseball', 'abc123', 'football',
  'monkey', 'letmein', '696969', 'shadow', 'master', '666666', 'qwertyuiop',
  '123321', 'mustang', '1234567890', 'michael', '654321', 'superman',
  '1qaz2wsx', '7777777', '121212', '000000', 'qazwsx', '123qwe', 'killer',
  'trustno1', 'jordan', 'jennifer', 'zxcvbnm', 'asdfgh', 'hunter', 'parol',
  'salom', 'admin', 'iloveyou', 'welcome', 'login', 'passw0rd', 'starwars'];
export const NIST_RSA = { 1024: 80, 2048: 112, 3072: 128, 7680: 192, 15360: 256 };
export const TABLE = [
  ['DES', 56, 56, 28, 'eskirgan, taqiqlangan'],
  ['AES-128', 128, 128, 64, 'ruxsat etilgan'],
  ['AES-192', 192, 192, 96, 'ruxsat etilgan'],
  ['AES-256', 256, 256, 128, 'post-kvant davri uchun tavsiya'],
  ['RSA-1024', 1024, 80, 0, 'eskirgan'],
  ['RSA-2048', 2048, 112, 0, '2030 yilgacha'],
  ['RSA-3072', 3072, 128, 0, 'ruxsat etilgan, Shorga zaif'],
  ['RSA-15360', 15360, 256, 0, 'amalda noqulay, Shorga zaif'],
  ['ECC P-256', 256, 128, 0, 'ruxsat etilgan, Shorga zaif'],
  ['ECC P-384', 384, 192, 0, 'ruxsat etilgan, Shorga zaif'],
  ['ML-KEM-768', 9472, 192, 192, 'FIPS 203, post-kvant']
];

class UErr extends Error {}
const fail = m => { throw new UErr(m); };

// ---------- aniq formatlash ----------
export function group(n) {
  let s = String(n), out = '';
  while (s.length > 3) { out = ' ' + s.slice(-3) + out; s = s.slice(0, -3); }
  return s + out;
}
const P10 = k => 10n ** BigInt(k);
export function fixed(a, b, d) {
  a = BigInt(a); b = BigInt(b);
  let q = a * P10(d) / b; const r = a * P10(d) % b;
  if (2n * r >= b) q += 1n;
  const s = String(q).padStart(d + 1, '0');
  return d ? s.slice(0, -d) + '.' + s.slice(-d) : s;
}
export function sci(a, b = 1n, sig = 3) {
  a = BigInt(a); b = BigInt(b);
  let e = String(a).length - String(b).length;
  if (a * P10(Math.max(0, -e)) < b * P10(Math.max(0, e))) e -= 1;
  const k = sig - 1 - e;
  const [num, den] = k >= 0 ? [a * P10(k), b] : [a, b * P10(-k)];
  let q = num / den; const r = num % den;
  if (2n * r >= den) q += 1n;
  if (q === P10(sig)) { q /= 10n; e += 1; }
  const s = String(q);
  return `${s[0]}.${s.slice(1)}e${e >= 0 ? '+' : '-'}${String(Math.abs(e)).padStart(2, '0')}`;
}
export function nice(a, b = 1n) {
  a = BigInt(a); b = BigInt(b);
  if (a >= b * P10(6)) return sci(a, b);
  if (a >= b * 1000n) return group(fixed(a, b, 0));
  if (a * 100n < b) return a ? sci(a, b) : '0';
  return fixed(a, b, 2);
}
export function human(a, b) {
  a = BigInt(a); b = BigInt(b);
  for (const [name, u] of UNITS) if (a >= b * u) return `${nice(a, b * u)} ${name}`;
  return `${nice(a, b)} s`;
}
export const f3 = (x, d = 3) => x.toFixed(d);
export function sciLog(l10, sig = 3) {
  let e = Math.floor(l10);
  let m = Number(f3(10 ** (l10 - e), sig - 1));
  if (m >= 10) { m /= 10; e += 1; }
  return `${f3(m, sig - 1)}e${e >= 0 ? '+' : '-'}${String(Math.abs(e)).padStart(2, '0')}`;
}
export function humanLog(l10) {
  for (const [name, u] of UNITS) {
    const lu = l10 - Math.log10(Number(u));
    if (lu >= 0) {
      const v = 10 ** lu;
      return (lu >= 6 ? sciLog(lu) : lu >= 3 ? group(f3(v, 0)) : f3(v, 2)) + ' ' + name;
    }
  }
  return (l10 >= -2 ? f3(10 ** l10, 2) : sciLog(l10)) + ' s';
}
export function parseInt10(s, name) {
  s = String(s).trim().replace(/[ _]/g, '');
  const m = /^(\d+)(?:(?:e|\*?10\^)(\d+))?$/i.exec(s);
  if (!m) fail(`${name} musbat butun son bo'lishi kerak (masalan 1000000, 1e12, 10^12)`);
  const v = BigInt(m[1]) * P10(+(m[2] || 0));
  if (v <= 0n) fail(`${name} > 0 bo'lishi kerak`);
  return v;
}
function parseProb(s) {
  s = String(s).trim();
  const m = /^(\d+)\/(\d+)$/.exec(s);
  if (m) { if (+m[2] === 0) fail("maxraj 0 bo'lmasligi kerak"); return +m[1] / +m[2]; }
  if (!/^\d*\.?\d+(e-?\d+)?$/i.test(s)) fail(`ehtimollik noto'g'ri: ${s}`);
  return Number(s);
}
const int = (v, name, lo = -Infinity) => {
  const s = String(v ?? '').trim();
  if (!/^-?\d+$/.test(s)) fail(`${name} butun son bo'lishi kerak`);
  const n = Number(s); if (n < lo) fail(`${name} >= ${lo} bo'lishi kerak`); return n;
};
const ints = (v, name) => String(v ?? '').trim().split(/[\s,;]+/).filter(Boolean).map(x => int(x, name));
// Python 3.12 sum() floatlar uchun Neumaier kompensatsiyasidan foydalanadi
function psum(arr) { let s = 0, c = 0; for (const x of arr) { const t = s + x; c += Math.abs(s) >= Math.abs(x) ? (s - t) + x : (x - t) + s; s = t; } return s + c; }
const log2 = Math.log2;

// ---------- buyruqlar ----------
function space(pr, ns) {
  pr('Kalitlar fazosi: N = 2^n'); pr('');
  const rows = [];
  for (const n of ns) {
    if (n < 1 || n > 4096) fail("n 1..4096 oralig'ida bo'lishi kerak");
    const N = 2n ** BigInt(n), digits = String(N).length;
    const val = n <= 64 ? group(N) : sci(N);
    pr(`   n = ${String(n).padStart(4)} bit   N = ${val}   (${digits} xonali son)`);
    rows.push({ n, N, digits, val });
  }
  if (ns.length > 1) { const a = ns[0], b = ns[ns.length - 1]; pr(''); pr(`   ${b} bitli fazo ${a} bitlidan 2^${b - a} marta katta (har +1 bit -> x2)`); }
  return { rows };
}

function entropy(pr, ps) {
  const p = ps.map(parseProb);
  if (p.length < 2) fail('kamida 2 ta ehtimollik kiriting');
  if (p.some(x => x <= 0 || x > 1)) fail("har bir p_i 0 < p_i <= 1 bo'lishi kerak");
  const total = psum(p);
  if (Math.abs(total - 1) > 1e-9) fail(`ehtimolliklar yig'indisi 1 bo'lishi kerak (hozir ${f3(total, 6)})`);
  const k = p.length;
  pr(`Kalit entropiyasi: ${k} ta kalit`); pr('');
  pr('[1] Shennon entropiyasi H = -sum p_i*log2(p_i)');
  let H = 0;
  p.forEach((x, i) => { const t = -x * log2(x); H += t; pr(`   K${i + 1}: p = ${f3(x, 4)}   -log2 p = ${f3(-log2(x), 3)}   hissa = ${f3(t, 4)}`); });
  const Hmax = log2(k);
  pr(`   H = ${f3(H, 3)} bit,  Hmax = log2(${k}) = ${f3(Hmax, 3)} bit`);
  pr(Math.abs(H - Hmax) < 1e-9 ? '   taqsimot tekis: H = Hmax' : `   taqsimot notekis: H < Hmax (${f3(Hmax - H, 3)} bit yo'qotildi)`);
  pr(''); pr('[2] Min-entropiya H_inf = -log2(max p)');
  const pm = Math.max(...p), Hmin = -log2(pm);
  pr(`   max p = ${f3(pm, 4)}  ->  H_inf = ${f3(Hmin, 3)} bit`);
  pr(''); pr('[3] Taxmin entropiyasi G = sum i*p_i (p_i kamayish tartibida)');
  const srt = [...p].sort((a, b) => b - a);
  const G = psum(srt.map((x, i) => (i + 1) * x));
  pr('   G = ' + srt.map((x, i) => `${i + 1}*${f3(x, 4)}`).join(' + '));
  pr(`     = ${f3(G, 3)} urinish (tekis taqsimotda ${f3((k + 1) / 2, 3)})`);
  pr(''); pr(`Xulosa: H_inf <= H <= Hmax  ->  ${f3(Hmin, 3)} <= ${f3(H, 3)} <= ${f3(Hmax, 3)}`);
  return { p, H, Hmax, Hmin, G };
}

export function classes(text) {
  const ch = [...text], c = [];
  if (ch.some(x => x >= 'a' && x <= 'z')) c.push(['kichik harf', 26]);
  if (ch.some(x => x >= 'A' && x <= 'Z')) c.push(['katta harf', 26]);
  if (ch.some(x => x >= '0' && x <= '9')) c.push(['raqam', 10]);
  if (ch.some(x => { const o = x.codePointAt(0); return o >= 33 && o <= 126 && !/[A-Za-z0-9]/.test(x); })) c.push(['belgi', 32]);
  if (ch.some(x => { const o = x.codePointAt(0); return o > 126 || o === 32; })) c.push(["bo'sh joy/Unicode", 33]);
  return c;
}
function weakness(text) {
  const low = text.toLowerCase(), i = COMMON.indexOf(low);
  if (i >= 0) return [`mashhur parollar ro'yxatida ${i + 1}-o'rinda`, i + 1];
  if (new Set([...text]).size === 1) return ['bitta belgi takrorlangan', [...text].length * 94];
  const seqs = ['0123456789', 'abcdefghijklmnopqrstuvwxyz', 'qwertyuiopasdfghjklzxcvbnm'];
  const rev = s => [...s].reverse().join('');
  if ([...low].length >= 4 && seqs.some(s => s.includes(low) || rev(s).includes(low))) return ['ketma-ket belgilar (klaviatura/alifbo)', 2000];
  if (/^[a-z]+(19|20)\d\d$/.test(low)) return ["so'z + yil qolipi", 10 ** 6];
  return [null, null];
}
function password(pr, text, length, alphabet) {
  pr('Parol entropiyasi: H = L * log2(R)'); pr('');
  let L, R, cl = null;
  if (text !== null) {
    if (!text) fail("parol bo'sh");
    L = [...text].length; cl = classes(text); R = cl.reduce((s, [, r]) => s + r, 0);
    pr(`   parol: ${text}`);
    pr('   belgilar sinflari: ' + cl.map(([n, r]) => `${n} (${r})`).join(' + ') + ` = ${R}`);
  } else {
    L = length; R = alphabet;
    if (L < 1 || R < 2) fail("L >= 1 va R >= 2 bo'lishi kerak");
  }
  const H = L * log2(R);
  pr(`   L = ${L},  R = ${R}`);
  pr(`   H = ${L} * log2(${R}) = ${L} * ${f3(log2(R), 3)} = ${f3(H, 2)} bit`);
  const N = BigInt(R) ** BigInt(L);
  pr(`   N = R^L = ${N < 10n ** 15n ? group(N) : sci(N)}`);
  const [weak, rank] = text === null ? [null, null] : weakness(text);
  pr('');
  let realH = null;
  if (weak) {
    realH = log2(rank);
    pr(`   OGOHLANTIRISH: ${weak}!`);
    pr(`   lug'at hujumi bilan ~${group(rank)} urinishda topiladi,`);
    pr(`   real entropiya ~ log2(${group(rank)}) = ${f3(realH, 2)} bit`);
    pr('   (formula faqat tasodifiy tanlangan parol uchun o\'rinli)'); pr('');
  }
  pr("   Brute-force, o'rtacha vaqt Tavg = R^L / 2 / R_hujum:");
  const times = ATTACKERS.map(([name, rate]) => { const t = human(N, 2n * rate); pr(`   ${name.padEnd(16)} R = ${sci(rate)}/s   Tavg = ${t}`); return [name, t]; });
  let level = H < 28 ? 'juda zaif' : H < 36 ? 'zaif' : H < 60 ? "o'rtacha" : H < 128 ? 'kuchli' : 'juda kuchli';
  if (weak) level = 'juda zaif';
  pr(''); pr(`Baho: ${level}`);
  return { L, R, H, N, cl, weak, realH, level, times };
}

function brute(pr, n, rate, tries) {
  if (n < 1 || n > 4096) fail("n 1..4096 oralig'ida bo'lishi kerak");
  const N = 2n ** BigInt(n), big = x => n <= 64 ? group(x) : sci(x);
  pr(`Brute-force hujumi: n = ${n} bit, R = ${sci(rate)} kalit/s`); pr('');
  pr('[1] Kalitlar fazosi'); pr(`   N = 2^${n} = ${big(N)}`); pr('');
  pr('[2] Urinishlar soni'); pr(`   eng yomon holat: N = 2^${n}`); pr(`   o'rtacha: Navg = N/2 = 2^${n - 1} = ${big(N / 2n)}`); pr('');
  pr('[3] Vaqt');
  pr(`   Tmax = 2^${n} / R = ${nice(N, rate)} s` + (N >= 60n * rate ? ` = ${human(N, rate)}` : ''));
  pr(`   Tavg = 2^${n - 1} / R = ${nice(N, 2n * rate)} s` + (N >= 120n * rate ? ` = ${human(N, 2n * rate)}` : ''));
  let univ = null;
  if (N >= 2n * rate * UNIVERSE) { univ = sci(N, 2n * rate * UNIVERSE); pr(`   Tavg koinot yoshidan ${univ} marta katta`); }
  pr(''); pr("[4] Hujumchi turlari bo'yicha Tavg");
  const times = ATTACKERS.map(([name, r]) => { const t = human(N, 2n * r); pr(`   ${name.padEnd(16)} R = ${sci(r)}/s   Tavg = ${t}`); return [name, t]; });
  let prob = null;
  if (tries) {
    pr(''); pr(`[5] m = ${group(tries)} urinishda topish ehtimoli`);
    if (tries >= N) { prob = '1'; pr('   m >= N: P = 1 (kalit albatta topiladi)'); }
    else { prob = nice(100n * tries, N) + ' %'; pr(`   P = 1 - (1 - 1/N)^m ~ m/N = ${nice(tries, N)} = ${nice(100n * tries, N)} %`); }
  }
  pr('');
  pr(`[Grover] kvant qidiruvi ~ 2^${Math.floor(n / 2)}${n % 2 ? '.5' : ''} qadam (samarali uzunlik ~ ${f3(n / 2, 1)} bit)`);
  const verdict = N < 2n * rate * YEAR ? 'himoya bermaydi' : N < 2n * rate * YEAR * 100n ? 'zaif (yillar ichida topiladi)' : 'amalda bardoshli';
  pr(`Xulosa: ${n} bitli kalit R = ${sci(rate)}/s hujumchiga qarshi ${verdict}`);
  return { N, tavg: human(N, 2n * rate), tavgS: nice(N, 2n * rate), times, univ, prob, verdict };
}

export function gnfsBits(nbits) {
  const ln = nbits * Math.log(2);
  return (1.923 * (ln ** (1 / 3)) * (Math.log(ln) ** (2 / 3)) - 4.69) / Math.log(2);
}
function compare(pr, rsa, ecc) {
  pr('Algoritmlar bardoshliligi (bit-security)'); pr('');
  pr(`   ${'Algoritm'.padEnd(12)}${'kalit, bit'.padStart(11)}${'klassik'.padStart(9)}${'kvant'.padStart(7)}   holat`);
  for (const [name, k, c, q, st] of TABLE) pr(`   ${name.padEnd(12)}${String(k).padStart(11)}${String(c).padStart(9)}${String(q).padStart(7)}   ${st}`);
  pr(''); pr('   kvant: Grover simmetrik kalitni ~2 marta qisqartiradi, Shor RSA/ECC ni buzadi (0)');
  const rs = [];
  if (rsa.length) {
    pr(''); pr('RSA: GNFS murakkabligi (NIST SP 800-56B), s = (1.923*(ln N)^(1/3)*(ln ln N)^(2/3) - 4.69)/ln 2');
    for (const nb of rsa) {
      if (nb < 256 || nb > 65536) fail("RSA moduli 256..65536 bit bo'lishi kerak");
      const s = gnfsBits(nb), nist = NIST_RSA[nb];
      pr(`   RSA-${nb}: s = ${f3(s, 2)} bit  ~ ${8 * Math.round(s / 8)} bit` + (nist ? `  (NIST SP 800-57 jadvali: ${nist})` : ''));
      rs.push([nb, s]);
    }
  }
  if (ecc.length) {
    pr(''); pr('ECC: Pollard rho, s = n/2');
    for (const nb of ecc) {
      if (nb < 16 || nb > 1024) fail("ECC kaliti 16..1024 bit bo'lishi kerak");
      pr(`   ECC-${nb}: s = ${nb}/2 = ${f3(nb / 2, 1)} bit`);
    }
  }
  pr(''); pr('Xulosa: 128 bit xavfsizlik uchun AES-128 = RSA-3072 = ECC-256');
  return { rs };
}

function mosca(pr, x, y, z) {
  if (Math.min(x, y, z) < 0) fail("X, Y, Z manfiy bo'lmasligi kerak");
  pr('Mosca tengsizligi: X + Y > Z  ->  xavf bor'); pr('');
  pr(`   X (ma'lumot maxfiylik muddati) = ${x} yil`);
  pr(`   Y (post-kvantga o'tish vaqti)  = ${y} yil`);
  pr(`   Z (kvant tahdidigacha vaqt)    = ${z} yil`);
  pr(`   X + Y = ${x + y} ${x + y > z ? '>' : '<='} ${z} = Z`); pr('');
  if (x + y > z) {
    pr(`Xulosa: XAVF BOR. ${x + y - z} yil davomida ma'lumot ochilishi mumkin`);
    pr('   ("hozir yig\'ib ol, keyin dekodla" hujumi). Migratsiyani hozir boshlash kerak.');
  } else pr(`Xulosa: hozircha xavfsiz, zaxira ${z - x - y} yil. Migratsiyani rejalashtiring.`);
  return { risk: x + y > z };
}

function assess(pr, alg, bits, source, rate, years, plen, palpha) {
  alg = alg.toUpperCase();
  if (!['AES', 'DES', 'RSA', 'ECC'].includes(alg)) fail('algoritm: AES, DES, RSA yoki ECC');
  const steps = [];
  pr(`Kompleks baholash: ${alg}-${bits}`); pr('');
  const kind = alg === 'AES' || alg === 'DES' ? 'simmetrik' : 'asimmetrik';
  pr(`[1] Algoritm: ${alg} (${kind})`); steps.push(`${alg} (${kind})`);
  if (alg === 'AES' && ![128, 192, 256].includes(bits)) fail('AES kaliti 128, 192 yoki 256 bit');
  if (alg === 'DES' && bits !== 56) fail('DES kaliti 56 bit');
  if (alg === 'RSA' && !(bits >= 256 && bits <= 65536)) fail('RSA moduli 256..65536 bit');
  if (alg === 'ECC' && !(bits >= 16 && bits <= 1024)) fail('ECC kaliti 16..1024 bit');
  pr(`[2] Kalit uzunligi: n = ${bits} bit`); steps.push(`n = ${bits} bit`);
  let H, src;
  if (source === 'csprng' || source === 'trng') {
    H = kind === 'simmetrik' ? bits : null;
    src = source === 'csprng' ? "CSPRNG (to'liq entropiya)" : "TRNG (to'liq entropiya)";
  } else if (source === 'time') { H = log2(Number(YEAR)); src = "vaqtdan olingan urug' (1 yil ichidagi sekund)"; }
  else if (source === 'password') {
    if (plen < 1 || palpha < 2) fail('parol: L >= 1, R >= 2');
    H = plen * log2(palpha); src = `paroldan (L = ${plen}, R = ${palpha})`;
  } else fail('manba: csprng, trng, time yoki password');
  if (H !== null && H > bits) H = bits;
  pr(`[3] Entropiya manbasi: ${src}`);
  const hs = H !== null ? f3(H, 2) + ' bit' : 'kalit generatsiyasi uchun yetarli';
  pr(`    H = ${hs}`); steps.push(`H = ${hs}`);
  let algS, att, space;
  if (kind === 'simmetrik') {
    space = `N = 2^${bits} = ${sci(2n ** BigInt(bits))}`;
    pr(`[4] Kalitlar fazosi: ${space}`);
    algS = bits;
    att = alg === 'AES' ? "to'liq qidiruv (AES uchun biclique ~2 bitga kamaytiradi, amalda ahamiyatsiz)" : "to'liq qidiruv; 1998 yil EFF Deep Crack 56 soatda topgan";
  } else {
    space = "2^n formulasi qo'llanmaydi";
    pr(`[4] Kalitlar fazosi: ${space}`);
    if (alg === 'RSA') { const g = gnfsBits(bits); algS = NIST_RSA[bits] ?? 8 * Math.round(g / 8); att = `faktorizatsiya (GNFS): s = ${f3(g, 2)} bit ~ ${algS} bit`; }
    else { algS = bits / 2; att = `ECDLP (Pollard rho): s = n/2 = ${f3(algS, 1)} bit`; }
  }
  steps.push(space);
  pr(`[5] Algoritmga xos hujum: ${att}`);
  let S = H === null ? algS : Math.min(algS, H);
  S = Number(f3(S, 2));
  const limited = H !== null && H < algS;
  pr(`    samarali xavfsizlik: S = ${f3(S, 2)} bit` + (limited ? '  (entropiya cheklaydi!)' : ''));
  steps.push(`${att}; S = ${f3(S, 2)} bit`);
  pr(`[6] Hujumchi quvvati: R = ${sci(rate)} amal/s`); steps.push(`R = ${sci(rate)} amal/s`);
  const l10 = (S - 1) * Math.log10(2) - Math.log10(Number(rate));
  const tl = `${sciLog(l10)} s` + (l10 >= 0 ? ` = ${humanLog(l10)}` : '');
  pr(`[7] Hujum vaqti: Tavg = 2^(S-1) / R = ${tl}`); steps.push(`Tavg = ${tl}`);
  const level = S < 80 ? 'taqiqlangan' : S < 112 ? 'eskirgan (legacy)' : S < 128 ? '2030 yilgacha ruxsat' : "2031 yildan keyin ham ruxsat";
  const pq = kind === 'simmetrik' ? f3(S / 2, 1) + ' bit (Grover)' : '0 bit (Shor)';
  pr(`[8] NIST SP 800-57: S = ${f3(S, 2)} bit -> ${level}; kvant davrida ~ ${pq}`); steps.push(`${level}; kvant: ${pq}`);
  const need = Math.log10(years * Number(YEAR));
  let verdict, grade;
  if (l10 < need || S < 80) { grade = 'bad'; verdict = 'ZAIF: kalit maxfiylik muddati ichida topiladi yoki standart talabiga javob bermaydi'; }
  else if (S < 112 || kind === 'asimmetrik') { grade = 'mid'; verdict = 'CHEKLANGAN: hozir bardoshli, lekin ' + (S < 112 ? 'standart eskirgan' : "kvant tahdidiga (Shor) qarshi post-kvant algoritmga o'tish kerak"); }
  else { grade = 'good'; verdict = 'BARDOSHLI: tavsiya etilgan darajada'; }
  pr(`[9] Xulosa (maxfiylik muddati ${years} yil): ${verdict}`); steps.push(verdict);
  return { steps, S, H, algS, limited, l10, grade, verdict, kind };
}

// ---------- kirish nuqtasi: buyruq + parametrlar -> stdout ----------
const q = s => /^[\w.+\-/^*=:@%,]+$/.test(s) ? s : `"${s.replace(/(["\\$`])/g, '\\$1')}"`;
export function run(cmd, P) {
  const lines = [], pr = s => lines.push(s);
  let args = [], data = null, error = null;
  try {
    if (cmd === 'space') { const ns = ints(P.n, 'n'); args = ['--n', ...ns]; data = space(pr, ns); }
    else if (cmd === 'entropy') { const ps = String(P.p).trim().split(/[\s,;]+/).filter(Boolean); args = ['--p', ...ps]; data = entropy(pr, ps); }
    else if (cmd === 'password') {
      if (P.mode === 'text') { args = ['--text', q(P.text ?? '')]; data = password(pr, P.text ?? '', 8, 94); }
      else { const L = int(P.length, 'L'), R = int(P.alphabet, 'R'); args = ['--length', L, '--alphabet', R]; data = password(pr, null, L, R); }
    } else if (cmd === 'brute') {
      const n = int(P.n, 'n'), t = String(P.tries ?? '').trim();
      args = ['--n', n, '--rate', String(P.rate).trim()];
      if (t && t !== '0') args.push('--tries', t);
      data = brute(pr, n, parseInt10(P.rate, 'R'), t === '' || t === '0' ? 0n : parseInt10(t, 'm'));
    } else if (cmd === 'compare') {
      const rsa = ints(P.rsa, 'RSA'), ecc = ints(P.ecc, 'ECC');
      args = ['--rsa', ...rsa, '--ecc', ...ecc]; data = compare(pr, rsa, ecc);
    } else if (cmd === 'mosca') {
      const x = int(P.x, 'X'), y = int(P.y, 'Y'), z = int(P.z, 'Z');
      args = ['--x', x, '--y', y, '--z', z]; data = mosca(pr, x, y, z);
    } else if (cmd === 'assess') {
      const bits = int(P.bits, 'n'), years = int(P.years, 'X');
      args = ['--alg', P.alg, '--bits', bits, '--source', P.source, '--rate', String(P.rate).trim(), '--years', years];
      let plen = 8, palpha = 94;
      if (P.source === 'password') { plen = int(P.plen, 'L'); palpha = int(P.palpha, 'R'); args.push('--plen', plen, '--palpha', palpha); }
      if (years < 1) fail('maxfiylik muddati >= 1 yil');
      data = assess(pr, P.alg, bits, P.source, parseInt10(P.rate, 'R'), years, plen, palpha);
    } else throw new Error('noma’lum buyruq ' + cmd);
  } catch (e) {
    if (!(e instanceof UErr)) throw e;
    error = e.message; pr(`XATO: ${e.message}`);
  }
  return { cmd: `python key_strength.py ${cmd} ${args.join(' ')}`.trim(), out: lines.join('\n'), data, error };
}
