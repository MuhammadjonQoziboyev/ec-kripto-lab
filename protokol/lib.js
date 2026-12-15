// Umumiy matematik va kriptografik yordamchilar (Python dasturlaridagi funksiyalarning aynan nusxasi).

export const BASES = [2n, 3n, 5n, 7n, 11n, 13n, 17n, 19n, 23n, 29n, 31n, 37n];

export const mod = (a, n) => ((a % n) + n) % n;

export function modpow(b, e, n) {
  let r = 1n % n, x = mod(b, n);
  while (e > 0n) { if (e & 1n) r = r * x % n; x = x * x % n; e >>= 1n; }
  return r;
}

export function modinv(a, n) {
  let [r0, r1, s0, s1] = [mod(a, n), n, 1n, 0n];
  while (r1) { const q = r0 / r1; [r0, r1] = [r1, r0 - q * r1]; [s0, s1] = [s1, s0 - q * s1]; }
  if (r0 !== 1n) throw new Error('teskari element yo‘q');
  return mod(s0, n);
}

export function isqrt(n) {
  if (n < 2n) return n;
  let x = BigInt(Math.floor(Math.sqrt(Number(n))));
  while (x * x > n) x--;
  while ((x + 1n) * (x + 1n) <= n) x++;
  return x;
}

export function isPrime(n) {
  if (n < 2n) return false;
  for (const q of BASES) if (n % q === 0n) return n === q;
  let d = n - 1n, s = 0;
  while (d % 2n === 0n) { d /= 2n; s++; }
  outer: for (const a of BASES) {
    let x = modpow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let i = 0; i < s - 1; i++) { x = x * x % n; if (x === n - 1n) continue outer; }
    return false;
  }
  return true;
}

export function primeFactors(n) {
  const fs = []; let d = 2n;
  while (d * d <= n) { if (n % d === 0n) { fs.push(d); while (n % d === 0n) n /= d; } d++; }
  if (n > 1n) fs.push(n);
  return fs;
}

export function elementOrder(g, p) {
  const q = (p - 1n) / 2n;
  if (isPrime(q)) { for (const o of [1n, 2n, q]) if (modpow(g, o, p) === 1n) return o; return p - 1n; }
  let o = p - 1n;
  for (const f of primeFactors(p - 1n)) while (o % f === 0n && modpow(g, o / f, p) === 1n) o /= f;
  return o;
}

// Shanks «kichik qadam – katta qadam»: [x, m, qadamlar]
export function bsgs(g, h, p) {
  const m = isqrt(p - 1n) + 1n, table = new Map();
  let e = 1n;
  for (let j = 0n; j < m; j++) { if (!table.has(e)) table.set(e, j); e = e * g % p; }
  const step = modinv(modpow(g, m, p), p);
  let y = h;
  for (let i = 0n; i < m; i++) { if (table.has(y)) return [i * m + table.get(y), m, m + i + 1n]; y = y * step % p; }
  return [null, m, 2n * m];
}

export const bitLength = x => x === 0n ? 0 : x.toString(2).length;
export function short(x) {
  const s = String(x);
  return s.length <= 24 ? s : `${s.slice(0, 10)}...${s.slice(-10)} (${bitLength(BigInt(x))} bit)`;
}
export const py = b => (b ? 'True' : 'False');

// ---------- SHA-256 / HMAC ----------
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2]);

export function sha256(msg) {
  const l = msg.length, nb = ((l + 9 + 63) >> 6) << 6, b = new Uint8Array(nb);
  b.set(msg); b[l] = 0x80;
  const dv = new DataView(b.buffer); dv.setUint32(nb - 4, l * 8); dv.setUint32(nb - 8, Math.floor(l / 0x20000000));
  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64), r = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < nb; o += 64) {
    for (let t = 0; t < 16; t++) W[t] = dv.getUint32(o + t * 4);
    for (let t = 16; t < 64; t++) W[t] = (r(W[t - 2], 17) ^ r(W[t - 2], 19) ^ (W[t - 2] >>> 10)) + W[t - 7] + (r(W[t - 15], 7) ^ r(W[t - 15], 18) ^ (W[t - 15] >>> 3)) + W[t - 16];
    let [a, bb, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K256[t] + W[t]) >>> 0;
      const t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & bb) ^ (a & c) ^ (bb & c))) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = bb; bb = a; a = (t1 + t2) >>> 0;
    }
    [a, bb, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) >>> 0; });
  }
  const out = new Uint8Array(32); const ov = new DataView(out.buffer); H.forEach((v, i) => ov.setUint32(i * 4, v));
  return out;
}

export const utf8 = s => new TextEncoder().encode(s);
export const fromUtf8 = b => new TextDecoder('utf-8', { fatal: true }).decode(b);
export const hex = b => [...b].map(x => x.toString(16).padStart(2, '0')).join('');
export const unhex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
export const concat = (...a) => { const o = new Uint8Array(a.reduce((s, x) => s + x.length, 0)); let i = 0; for (const x of a) { o.set(x, i); i += x.length; } return o; };
export const sha256hex = b => hex(sha256(b));

export function hmac(key, msg) {
  let k = key.length > 64 ? sha256(key) : key;
  const kb = new Uint8Array(64); kb.set(k);
  const ip = kb.map(x => x ^ 0x36), op = kb.map(x => x ^ 0x5c);
  return sha256(concat(op, sha256(concat(ip, msg))));
}

export function intBytes(k) {
  let h = k.toString(16); if (h.length % 2) h = '0' + h;
  return k === 0n ? new Uint8Array([0]) : unhex(h);
}
export const sessionKey = k => sha256hex(intBytes(k));

// ---------- O'quv shifri: SHA-256 oqimi (CTR) + HMAC teg ----------
function stream(key, iv, n) {
  const parts = []; let len = 0, ctr = 0;
  while (len < n) { const c = new Uint8Array(4); new DataView(c.buffer).setUint32(0, ctr++); const d = sha256(concat(key, iv, c)); parts.push(d); len += 32; }
  return concat(...parts).slice(0, n);
}
export function encrypt(key, text, iv) {
  const data = utf8(text), s = stream(key, iv, data.length), c = data.map((x, i) => x ^ s[i]);
  return hex(concat(iv, c, hmac(key, concat(iv, c)).slice(0, 8)));
}
export function decrypt(key, h) {
  const raw = unhex(h), iv = raw.slice(0, 8), c = raw.slice(8, -8), tag = raw.slice(-8);
  if (hex(hmac(key, concat(iv, c)).slice(0, 8)) !== hex(tag)) throw new Error('MAC mos emas: kalit noto‘g‘ri yoki xabar o‘zgartirilgan');
  const s = stream(key, iv, c.length);
  return fromUtf8(c.map((x, i) => x ^ s[i]));
}
export const fields = t => Object.fromEntries(t.split('|').map(x => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
export const sh = h => `${h.slice(0, 16)}... (${h.length / 2} bayt)`;
export const stamp = t => new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 19);

// Seed asosidagi takrorlanuvchi tasodifiylik (seed bo'lmasa — kriptografik tasodif)
export class Rand {
  constructor(seed) { this.seed = seed; }
  bytes(label, n) {
    if (this.seed == null || this.seed === '') return crypto.getRandomValues(new Uint8Array(n));
    return sha256(utf8(`${this.seed}|${label}`)).slice(0, n);
  }
  nonce(label) { const b = this.bytes(label, 4); return 10000 + (((b[0] << 24) >>> 0) + (b[1] << 16) + (b[2] << 8) + b[3]) % 90000; }
}

export function randBelow(n) { // [0, n)
  const bytes = Math.ceil(bitLength(n) / 8) + 8, b = crypto.getRandomValues(new Uint8Array(bytes));
  return BigInt('0x' + hex(b)) % n;
}
