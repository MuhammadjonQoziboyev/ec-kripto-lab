import { run, gnfsBits, TABLE, sci } from './model.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
// "3.40e+38" -> 3.40·10³⁸ (HTML)
const sh = s => esc(s).replace(/2\^(\d+)/g, '2<sup>$1</sup>').replace(/(\d(?:\.\d+)?)e([+-])(\d+)/g, (_, m, sg, e) => `${m}·10<sup>${sg === '-' ? '−' : ''}${+e}</sup>`);
const LOG2 = Math.log10(2), LYEAR = Math.log10(31557600);
const RATES = [['10⁶', '1e6', 'oddiy kompyuter'], ['10⁹', '1e9', 'GPU klaster'], ['10¹²', '1e12', 'maxsus apparat'], ['10¹⁵', '1e15', 'superkompyuter'], ['10¹⁸', '1e18', 'gipotetik']];
const COL = { bad: '#ff5c72', mid: '#ffb547', good: '#3ddc97', acc: '#c084fc', info: '#5cc8ff' };
const ICON = '<svg viewBox="0 0 48 48"><circle cx="17" cy="24" r="9" fill="none" stroke="currentColor" stroke-width="3.4"/><circle cx="17" cy="24" r="3" fill="currentColor"/><path d="M26 24h17M37 24v7M43 24v5" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round"/><path d="M6 40h8M6 40v-4M30 40h12" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" opacity=".55"/></svg>';

const strength = h => h < 56 ? 'bad' : h < 112 ? 'mid' : 'good';
const uniq = a => [...new Set(a)].sort((x, y) => x - y);

// ======================= bo'limlar =======================
const TABS = [
  {
    id: 'space', label: 'Kalitlar fazosi', P: { n: '56', list: '8 16 32 56 128 192 256' },
    ctl: P => `
      <label class="f"><span>Kalit uzunligi n, bit</span><span class="rng"><input type="range" data-k="n" min="1" max="512" value="${esc(P.n)}"><input data-k="n" value="${esc(P.n)}" style="--w:76px"></span></label>
      <div class="f"><span>Tez tanlash</span><div class="chips">${[8, 16, 32, 40, 56, 64, 80, 128, 192, 256, 512].map(v => `<button data-set="n=${v}" class="${+P.n === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>
      <label class="f wide"><span>Jadval uchun n ro‘yxati</span><input data-k="list" value="${esc(P.list)}"></label>`,
    args: P => ({ n: uniq([...String(P.list).split(/[\s,;]+/).filter(Boolean).map(Number).filter(Number.isInteger), +P.n]).join(' ') }),
    vis: (r, P) => {
      const n = +P.n; if (!(n >= 1 && n <= 4096)) return '';
      const N = 2n ** BigInt(n), s = String(N);
      const shown = s.length > 400 ? s.slice(0, 200) + ' … ' + s.slice(-200) : s;
      return `
      <div class="blk row2">
        <div><h3>Kalitlar fazosi</h3><div class="formula">N = 2<sup>n</sup> = 2<sup>${n}</sup></div>
          <div class="big" style="margin-top:12px;${s.length > 9 ? 'font-size:clamp(24px,2.6vw,38px)' : ''}">${s.length <= 16 ? s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : sh((r.data.rows.find(x => x.n === n) || {}).val || '')}<small>${s.length} xonali</small></div></div>
        <div><h3>+1 bit → fazo ×2</h3><div class="cards" style="grid-template-columns:repeat(3,1fr)">${[n, n + 1, n + 2].map((k, i) => `<div class="card${i ? '' : ' hl'}"><span>n = ${k}</span><b>2<sup>${k}</sup></b><em>${i ? '×' + (2 ** i) + ' marta ko‘p' : 'joriy'}</em></div>`).join('')}</div></div>
      </div>
      <div class="blk"><h3>2<sup>${n}</sup> ning to‘liq qiymati</h3><div class="digits">${shown.replace(/^(\d{1,3})/, '<b>$1</b>')}</div></div>
      <div class="blk"><h3>Bit shkalasi: n qayerda turibdi</h3>${ruler(n)}</div>
      <div class="blk"><h3>Kalit uzunligi va fazo hajmi</h3>
        <table class="t"><tr><th>n, bit</th><th>N = 2<sup>n</sup></th><th>Xonalar</th></tr>
        ${r.data.rows.map(x => `<tr class="${x.n === n ? 'cur' : ''}"><td>${x.n}</td><td>${sh(x.val)}</td><td>${x.digits}</td></tr>`).join('')}</table>
        <p class="note">Har bir qo‘shimcha bit fazoni <b>2 barobar</b> oshiradi: 256 bitli fazo 128 bitlidan 2<sup>128</sup> marta katta, ya’ni farq «ikki baravar» emas, astronomik.</p></div>`;
    }
  },
  {
    id: 'entropy', label: 'Entropiya', P: { p: '0.5 0.25 0.125 0.125' },
    ctl: P => `
      <label class="f wide"><span>Kalitlar ehtimolliklari p₁ … p<sub>k</sub> (kasr yoki 1/3)</span><input data-k="p" value="${esc(P.p)}"></label>
      <div class="f"><span>Misollar</span><div class="chips">${[['Slayd misoli', '0.5 0.25 0.125 0.125'], ['Tekis, 4 ta', '0.25 0.25 0.25 0.25'], ['Tekis, 8 ta', Array(8).fill('1/8').join(' ')], ['0.7 / 0.2 / 0.1', '0.7 0.2 0.1'], ['Juda notekis', '0.9 0.05 0.03 0.02']].map(([l, v]) => `<button data-set="p=${v}" class="${P.p === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>`,
    args: P => P,
    vis: r => {
      const d = r.data; if (!d) return '';
      const W = 680, H = 190, k = d.p.length, bw = Math.min(70, (W - 40) / k - 12), mx = Math.max(...d.p);
      let svg = `<svg class="ch" viewBox="0 0 ${W} ${H + 40}"><line class="ax" x1="20" x2="${W}" y1="${H}" y2="${H}"/>`;
      d.p.forEach((p, i) => {
        const x = 30 + i * ((W - 40) / k), h = (p / mx) * (H - 34);
        svg += `<rect x="${x}" y="${H - h}" width="${bw}" height="${h}" rx="6" fill="${COL.acc}" opacity="${0.45 + 0.55 * p / mx}"/>
          <text x="${x + bw / 2}" y="${H - h - 6}" text-anchor="middle" style="fill:#fff;font-weight:700">${+p.toFixed(4)}</text>
          <text x="${x + bw / 2}" y="${H + 16}" text-anchor="middle">K${i + 1}</text>
          <text x="${x + bw / 2}" y="${H + 32}" text-anchor="middle" style="fill:${COL.info}">${(-Math.log2(p)).toFixed(2)} bit</text>`;
      });
      svg += '</svg>';
      const m = (v, c) => `<div class="meter"><i style="width:${Math.max(1.5, 100 * v / d.Hmax)}%;background:${c}"></i></div>`;
      const uniform = Math.abs(d.H - d.Hmax) < 1e-9;
      return `
      <div class="blk"><h3>Taqsimot (ustun ostida: −log₂ p — kalitning «axborot miqdori»)</h3>${svg}</div>
      <div class="blk"><h3>Uch o‘lchov: H<sub>∞</sub> ≤ H ≤ H<sub>max</sub></h3>
        <div class="row2"><div>
          <p class="note" style="margin:0 0 4px"><b>H<sub>max</sub> = log₂${d.p.length} = ${d.Hmax.toFixed(3)} bit</b> — tekis taqsimotda</p>${m(d.Hmax, '#5d5a7a')}
          <p class="note" style="margin:10px 0 4px"><b>H = ${d.H.toFixed(3)} bit</b> — Shennon entropiyasi</p>${m(d.H, COL.acc)}
          <p class="note" style="margin:10px 0 4px"><b>H<sub>∞</sub> = ${d.Hmin.toFixed(3)} bit</b> — min-entropiya (eng yomon holat)</p>${m(d.Hmin, COL.mid)}
        </div><div class="cards">
          <div class="card hl"><span>Shennon, H</span><b>${d.H.toFixed(3)} bit</b><em>−Σ pᵢ·log₂pᵢ</em></div>
          <div class="card"><span>Min-entropiya, H∞</span><b>${d.Hmin.toFixed(3)} bit</b><em>−log₂(max p)</em></div>
          <div class="card"><span>Taxmin, G</span><b>${d.G.toFixed(3)}</b><em>o‘rtacha urinish (tekisda ${((d.p.length + 1) / 2).toFixed(3)})</em></div>
          <div class="card ${uniform ? 'good' : 'mid'}"><span>Yo‘qotilgan entropiya</span><b>${(d.Hmax - d.H).toFixed(3)} bit</b><em>${uniform ? 'taqsimot tekis' : 'taqsimot notekis'}</em></div>
        </div></div>
        <p class="note">Hujumchi eng ehtimolli kalitlardan boshlab tekshiradi, shuning uchun amaliy baho uchun <b>H<sub>∞</sub></b> muhim: u eng ko‘p ehtimolli kalitni bir urinishda topish ehtimolini ifodalaydi. <b>Kalit uzunligi ≠ entropiya</b>: 128 bitli kalit vaqtdan olingan urug‘ bilan yaratilsa, uning haqiqiy entropiyasi bir necha o‘n bitdan oshmaydi.</p></div>`;
    }
  },
  {
    id: 'password', label: 'Parol', P: { mode: 'text', text: '12345678', length: '8', alphabet: '94' },
    ctl: P => `
      <div class="f"><span>Kiritish</span><div class="seg"><button data-set="mode=text" class="${P.mode === 'text' ? 'on' : ''}">Parol matni</button><button data-set="mode=len" class="${P.mode === 'len' ? 'on' : ''}">L va R</button></div></div>
      ${P.mode === 'text' ? `<label class="f wide"><span>Parol (faqat brauzerda hisoblanadi)</span><input data-k="text" value="${esc(P.text)}" spellcheck="false" autocomplete="off"></label>
      <div class="f"><span>Misollar</span><div class="chips">${['12345678', 'qwerty', 'toshkent2024', 'Tg7#kq2Lm9', 'correct horse battery staple'].map(v => `<button data-set="text=${v}" class="${P.text === v ? 'on' : ''}">${v.length > 14 ? v.slice(0, 13) + '…' : v}</button>`).join('')}</div></div>`
      : `<label class="f"><span>Uzunlik L</span><input data-k="length" value="${esc(P.length)}" style="--w:70px"></label>
      <label class="f"><span>Alifbo hajmi R</span><input data-k="alphabet" value="${esc(P.alphabet)}" style="--w:80px"></label>
      <div class="f"><span>R</span><div class="chips">${[['10', 'raqam'], ['26', 'a–z'], ['36', 'a–z0–9'], ['62', 'aA0'], ['94', 'ASCII']].map(([v, l]) => `<button data-set="alphabet=${v}" class="${P.alphabet === v ? 'on' : ''}">${v} · ${l}</button>`).join('')}</div></div>`}`,
    args: P => P,
    vis: (r, P) => {
      const d = r.data; if (!d) return '';
      const eff = d.weak ? d.realH : d.H, lv = { 'juda zaif': 'bad', zaif: 'bad', "o'rtacha": 'mid', kuchli: 'good', 'juda kuchli': 'good' }[d.level];
      const all = [['kichik harf', 26], ['katta harf', 26], ['raqam', 10], ['belgi', 32], ["bo'sh joy/Unicode", 33]];
      const on = new Set((d.cl || []).map(c => c[0]));
      const Ls = [6, 8, 10, 12, 16, 20], Rs = [10, 26, 62, 94];
      const heat = h => `background:color-mix(in srgb,${COL[strength(h)]} ${Math.min(70, 18 + h / 3)}%,transparent)`;
      return `
      <div class="blk row2">
        <div><h3>Entropiya</h3><div class="formula">H = L · log₂R = ${d.L} · ${Math.log2(d.R).toFixed(3)}</div>
          <div class="big" style="margin-top:12px;color:${COL[lv]}">${d.H.toFixed(2)}<small>bit</small></div>
          ${d.weak ? `<p class="note">real entropiya ≈ <b style="color:${COL.bad}">${d.realH.toFixed(2)} bit</b></p>` : ''}</div>
        <div><h3>Kuchlilik: ${esc(d.level)}</h3>
          <div class="meter"><i style="width:${Math.min(100, eff / 1.28)}%;background:${COL[lv]}"></i></div>
          <div class="ticks"><span>0</span><span>28</span><span>36</span><span>60</span><span>128 bit</span></div>
          ${d.cl ? `<div class="cls">${all.map(([n, v]) => `<span class="${on.has(n) ? 'on' : ''}">${n.replace("'", '‘')} · ${v}</span>`).join('')}</div>` : ''}
          <p class="note">N = R<sup>L</sup> = ${sh(fmtBig(d.N))}</p></div>
      </div>
      ${d.weak ? `<div class="warn"><b>Ogohlantirish:</b> ${esc(d.weak.replace(/'/g, '‘'))}. Formula H = L·log₂R faqat <b>tasodifiy</b> tanlangan parol uchun to‘g‘ri; lug‘at hujumi bunday parolni bir zumda topadi.</div>` : P.mode === 'text' ? `<div class="ok">Mashhur parollar ro‘yxatida va oddiy qoliplarda topilmadi. Baho tasodifiy tanlov faraziga asoslangan.</div>` : ''}
      <div class="blk"><h3>Brute-force: o‘rtacha vaqt T<sub>avg</sub> = R<sup>L</sup> / 2 / R<sub>hujum</sub></h3>
        <div class="cards">${d.times.map(([n, t], i) => `<div class="card"><span>${n}</span><b>${sh(t)}</b><em>R = ${['10⁶', '10⁹', '10¹²'][i]} parol/s</em></div>`).join('')}</div></div>
      <div class="blk"><h3>L × R jadvali: H, bit</h3>
        <table class="t heat"><tr><th>L \\ R</th>${Rs.map(R => `<th>${R}</th>`).join('')}</tr>
        ${Ls.map(L => `<tr><td>${L}</td>${Rs.map(R => { const h = L * Math.log2(R), cur = L === d.L && R === d.R; return `<td style="${heat(h)}${cur ? ';outline:2px solid #fff;outline-offset:-2px' : ''}">${h.toFixed(1)}</td>`; }).join('')}</tr>`).join('')}</table>
        <p class="note">Uzunlikni oshirish alifboni kengaytirishdan samaraliroq: 20 ta kichik harf (94 bit) 12 ta ASCII belgidan (78.7 bit) kuchliroq.</p></div>`;
    }
  },
  {
    id: 'brute', label: 'Brute-force', P: { n: '56', rate: '1e12', tries: '1000' },
    ctl: P => `
      <label class="f"><span>Kalit uzunligi n, bit</span><span class="rng"><input type="range" data-k="n" min="1" max="256" value="${esc(P.n)}"><input data-k="n" value="${esc(P.n)}" style="--w:70px"></span></label>
      <label class="f"><span>R, kalit/s</span><input data-k="rate" value="${esc(P.rate)}" style="--w:90px"></label>
      <div class="f"><span>Hujumchi</span><div class="chips">${RATES.map(([l, v, t]) => `<button data-set="rate=${v}" title="${t}" class="${P.rate === v ? 'on' : ''}">${l}</button>`).join('')}</div></div>
      <label class="f"><span>Urinishlar m</span><input data-k="tries" value="${esc(P.tries)}" style="--w:100px"></label>
      <div class="f"><span>Slayd misollari</span><div class="chips"><button data-set="n=32;rate=1e6;tries=0">32 · 10⁶</button><button data-set="n=56;rate=1e12;tries=0">DES</button><button data-set="n=40;rate=1e9;tries=0">40 · 10⁹</button><button data-set="n=20;rate=10000;tries=1000">20 · 10⁴</button></div></div>`,
    args: P => P,
    vis: (r, P) => {
      const d = r.data; if (!d) return '';
      const n = +P.n, cls = { 'himoya bermaydi': 'bad', 'zaif (yillar ichida topiladi)': 'mid', 'amalda bardoshli': 'good' }[d.verdict];
      return `
      <div class="blk cards">
        <div class="card"><span>Kalitlar fazosi N</span><b>2<sup>${n}</sup></b><em>${sh(fmtBig(d.N))}</em></div>
        <div class="card"><span>O‘rtacha urinish N<sub>avg</sub></span><b>2<sup>${n - 1}</sup></b><em>${sh(fmtBig(d.N / 2n || 1n))}</em></div>
        <div class="card hl ${cls}"><span>O‘rtacha vaqt T<sub>avg</sub></span><b>${sh(d.tavg)}</b><em>${sh(d.tavgS)} s</em></div>
        ${d.prob ? `<div class="card"><span>m urinishda topish, P</span><b>${sh(d.prob)}</b><em>P ≈ m / N</em></div>` : ''}
      </div>
      <div class="blk"><h3>T<sub>avg</sub> (yil, log shkala) — n ga bog‘liqlik</h3>${bruteChart(n, P.rate)}</div>
      <div class="blk"><h3>Hujumchi turlari</h3>
        <table class="t"><tr><th>Hujumchi</th><th>R, kalit/s</th><th>T<sub>avg</sub></th></tr>
        ${d.times.map(([nm, t], i) => `<tr><td class="tx">${nm}</td><td>${['10⁶', '10⁹', '10¹²'][i]}</td><td>${sh(t)}</td></tr>`).join('')}</table>
        <p class="note">${d.univ ? `Bu vaqt koinot yoshidan <b>${sh(d.univ)}</b> marta katta. ` : ''}Grover algoritmi kvant kompyuterda qidiruvni ~2<sup>${(n / 2).toFixed(1).replace('.0', '')}</sup> qadamga tushiradi: samarali uzunlik ikki baravar qisqaradi. Xulosa: <b style="color:${COL[cls]}">${esc(d.verdict)}</b>.</p></div>`;
    }
  },
  {
    id: 'compare', label: 'AES · RSA · ECC', P: { rsa: '3072', ecc: '256' },
    ctl: P => `
      <label class="f"><span>RSA moduli, bit</span><span class="rng"><input type="range" data-k="rsa" min="512" max="16384" step="256" value="${esc(P.rsa)}"><input data-k="rsa" value="${esc(P.rsa)}" style="--w:84px"></span></label>
      <label class="f"><span>ECC kaliti, bit</span><select data-k="ecc">${[160, 192, 224, 256, 384, 521].map(v => `<option ${+P.ecc === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="f"><span>RSA</span><div class="chips">${[1024, 2048, 3072, 7680, 15360].map(v => `<button data-set="rsa=${v}" class="${+P.rsa === v ? 'on' : ''}">${v}</button>`).join('')}</div></div>`,
    args: P => ({ rsa: uniq([1024, 2048, 3072, 7680, 15360, +P.rsa]).join(' '), ecc: uniq([256, 384, +P.ecc]).join(' ') }),
    vis: (r, P) => {
      if (!r.data) return '';
      const rb = +P.rsa, s = gnfsBits(rb), eb = +P.ecc;
      return `
      <div class="blk cards">
        <div class="card hl"><span>RSA-${rb} (GNFS)</span><b>${s.toFixed(2)} bit</b><em>≈ ${8 * Math.round(s / 8)} bit · kvant: 0 (Shor)</em></div>
        <div class="card"><span>ECC-${eb} (Pollard rho)</span><b>${(eb / 2).toFixed(1)} bit</b><em>s = n/2 · kvant: 0 (Shor)</em></div>
        <div class="card"><span>Simmetrik ekvivalent</span><b>${s >= 250 ? 'AES-256' : s >= 186 ? 'AES-192' : s >= 124 ? 'AES-128' : s >= 108 ? '3DES (112)' : '< 112 bit'}</b><em>RSA-${rb} ga teng</em></div>
      </div>
      <div class="blk"><h3>Xavfsizlik (bit) va kalit o‘lchami</h3>${secChart(rb, eb)}</div>
      <div class="blk"><h3>Klassik va kvant bardoshlilik</h3>${tableBars()}
        <p class="note">RSA faktorizatsiyaga, ECC ECDLP ga tayanadi, shuning uchun <b>2<sup>n</sup> formulasi qo‘llanmaydi</b>: 3072 bitli RSA atigi 128 bit xavfsizlik beradi. Shor algoritmi ikkalasini ham polinomial vaqtda buzadi, Grover esa AES kalitini faqat ikki baravar «qisqartiradi».</p></div>`;
    }
  },
  {
    id: 'mosca', label: 'Mosca', P: { x: '10', y: '5', z: '12' },
    ctl: P => [['x', 'X — maxfiylik muddati'], ['y', 'Y — migratsiya vaqti'], ['z', 'Z — kvant tahdidigacha']].map(([k, l]) =>
      `<label class="f"><span>${l}, yil</span><span class="rng"><input type="range" data-k="${k}" min="0" max="40" value="${esc(P[k])}" style="--w:150px"><input data-k="${k}" value="${esc(P[k])}" style="--w:56px"></span></label>`).join('') +
      `<div class="f"><span>Misollar</span><div class="chips"><button data-set="x=10;y=5;z=12">Bank arxivi</button><button data-set="x=25;y=7;z=15">Tibbiy ma’lumot</button><button data-set="x=1;y=3;z=15">Seans trafigi</button></div></div>`,
    args: P => P,
    vis: (r, P) => {
      if (!r.data) return '';
      const x = +P.x, y = +P.y, z = +P.z, risk = x + y > z;
      return `
      <div class="blk"><div class="formula">X + Y > Z → xavf bor</div></div>
      <div class="blk"><h3>Vaqt chizig‘i (bugun = ${YEAR0})</h3>${moscaChart(x, y, z)}</div>
      <div class="blk"><div class="verdict ${risk ? 'bad' : 'good'}"><strong>${risk ? 'XAVF BOR' : 'HOZIRCHA XAVFSIZ'}</strong>
        ${risk ? `X + Y = ${x + y} > ${z} = Z. Migratsiya oxirida shifrlangan ma’lumot ${YEAR0 + x + y} yilgacha maxfiy qolishi kerak, kvant kompyuter esa ${YEAR0 + z} yilda paydo bo‘ladi: <b>${x + y - z} yil</b> davomida ma’lumot ochiq qoladi. Hujumchi trafikni hozir yozib oladi va keyin ochadi («harvest now, decrypt later»).`
        : `X + Y = ${x + y} ≤ ${z} = Z. Zaxira ${z - x - y} yil, lekin migratsiyani rejalashtirish kerak.`}</div>
        <p class="note">Mosca tengsizligi kvant tahdidini muddatlar orqali baholaydi: bugun RSA/ECC bilan shifrlangan ma’lumot, agar u Z dan uzoqroq maxfiy turishi kerak bo‘lsa, allaqachon xavf ostida. Chiqish yo‘li — post-kvant algoritmlar: FIPS 203 ML-KEM, FIPS 204 ML-DSA, FIPS 205 SLH-DSA.</p></div>`;
    }
  },
  {
    id: 'assess', label: 'Kompleks baholash', P: { alg: 'AES', bits: '128', source: 'csprng', rate: '1e12', years: '10', plen: '10', palpha: '62' },
    ctl: P => `
      <div class="f"><span>Algoritm</span><div class="seg">${['AES', 'DES', 'RSA', 'ECC'].map(a => `<button data-set="alg=${a};bits=${BITS[a][a === 'RSA' ? 1 : a === 'ECC' ? 2 : 0]}" class="${P.alg === a ? 'on' : ''}">${a}</button>`).join('')}</div></div>
      <label class="f"><span>Kalit, bit</span><select data-k="bits">${BITS[P.alg].map(v => `<option ${+P.bits === v ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <label class="f"><span>Entropiya manbasi</span><select data-k="source" data-rebuild>${[['csprng', 'CSPRNG'], ['trng', 'TRNG'], ['time', 'Vaqt urug‘i'], ['password', 'Paroldan']].map(([v, l]) => `<option value="${v}" ${P.source === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      ${P.source === 'password' ? `<label class="f"><span>Parol L</span><input data-k="plen" value="${esc(P.plen)}" style="--w:56px"></label><label class="f"><span>Alifbo R</span><input data-k="palpha" value="${esc(P.palpha)}" style="--w:60px"></label>` : ''}
      <label class="f"><span>R, amal/s</span><input data-k="rate" value="${esc(P.rate)}" style="--w:80px"></label>
      <label class="f"><span>Maxfiylik, yil</span><input data-k="years" value="${esc(P.years)}" style="--w:60px"></label>
      <div class="f"><span>Ssenariylar</span><div class="chips"><button data-set="alg=AES;bits=256;source=time">AES-256 + vaqt urug‘i</button><button data-set="alg=RSA;bits=2048;source=csprng;years=30">RSA-2048, 30 yil</button><button data-set="alg=DES;bits=56;source=csprng;rate=1e9">DES</button></div></div>`,
    args: P => P,
    vis: r => {
      const d = r.data; if (!d) return '';
      const T = ['Algoritmni aniqlash', 'Kalit uzunligi', 'Entropiyani baholash', 'Kalitlar fazosi', 'Algoritmga xos hujumlar', 'Hujumchi quvvati (R)', 'Hujum vaqti', 'Standartlarga solishtirish (NIST SP 800-57)', 'Yakuniy xulosa'];
      const [word, ...rest] = d.verdict.split(': ');
      return `
      <div class="blk"><div class="verdict ${d.grade}"><strong>${esc(word)}</strong>${esc(rest.join(': '))}</div>
        <div class="chain">
          <div class="${d.limited ? 'weak' : ''}"><b>${d.H === null ? '—' : d.H.toFixed(2)}</b>entropiya H, bit</div>
          <div class="${d.H === null || d.algS < d.H ? 'weak' : ''}"><b>${(+d.algS).toFixed(2)}</b>algoritm bardoshliligi, bit</div>
          <div><b>${d.S.toFixed(2)}</b>S = min(H, s) — eng zaif bo‘g‘in</div>
          <div><b>${sh(r.out.match(/Tavg = 2\^\(S-1\) \/ R = (\S+)/)[1])} s</b>T<sub>avg</sub> = 2<sup>S−1</sup>/R</div>
        </div></div>
      <div class="blk"><h3>Kompleks baholash algoritmi — 9 qadam</h3>
        <ol class="pipe">${d.steps.map((s, i) => `<li class="${i === 2 && d.limited ? 'lim' : ''}"><b>${T[i]}</b><span>${sh(s.replace(/'/g, '‘'))}</span></li>`).join('')}</ol></div>`;
    }
  }
];
const BITS = { AES: [128, 192, 256], DES: [56], RSA: [1024, 2048, 3072, 4096, 7680, 15360], ECC: [160, 224, 256, 384, 521] };
const YEAR0 = 2026;

// ======================= grafiklar =======================
function fmtBig(N) {
  const s = String(N); if (s.length <= 15) return s.replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  return sci(N);
}
function ruler(n) {
  const W = 760, X0 = 16, X1 = W - 16, MAX = 300, x = b => X0 + (X1 - X0) * Math.min(b, MAX) / MAX, Y = 70;
  const marks = [[32, 'IPv4: 2³²', -1], [128, 'AES-128', -1], [192, 'AES-192', -1], [256, 'AES-256', -1], [80, '80 bit: eskirgan', -2], [166, 'Yer atomlari ≈2¹⁶⁶', -2], [56, 'DES', 1], [94, 'Bitcoin 1 yilda ≈2⁹⁴ xesh', 1], [266, 'koinot atomlari ≈10⁸⁰', 1]];
  let s = `<svg class="ch" viewBox="0 0 ${W} 150"><defs><linearGradient id="rg" x1="0" x2="1"><stop offset="0" stop-color="${COL.bad}"/><stop offset=".3" stop-color="${COL.mid}"/><stop offset=".45" stop-color="${COL.good}"/><stop offset="1" stop-color="${COL.info}"/></linearGradient></defs>
    <rect x="${X0}" y="${Y - 5}" width="${X1 - X0}" height="10" rx="5" fill="#1c1f2c"/>
    <rect x="${X0}" y="${Y - 5}" width="${x(n) - X0}" height="10" rx="5" fill="url(#rg)"/>`;
  for (let b = 0; b <= MAX; b += 32) s += `<line class="ax" x1="${x(b)}" x2="${x(b)}" y1="${Y + 8}" y2="${Y + 13}"/><text x="${x(b)}" y="${Y + 26}" text-anchor="middle">${b}</text>`;
  marks.forEach(([b, l, lvl]) => {
    const up = lvl < 0, ty = up ? Y - 14 - (-lvl - 1) * 20 : Y + 46;
    s += `<line x1="${x(b)}" x2="${x(b)}" y1="${up ? ty + 4 : Y + 6}" y2="${up ? Y - 6 : ty - 11}" stroke="#ffffff33"/><text x="${x(b)}" y="${ty}" text-anchor="${b > 260 ? 'end' : b < 40 ? 'start' : 'middle'}" style="fill:${up ? '#cfcbe6' : ''}">${l}</text>`;
  });
  s += `<circle cx="${x(n)}" cy="${Y}" r="8" fill="#fff" stroke="${COL.acc}" stroke-width="3"/>${n > MAX ? `<text x="${X1}" y="${Y - 50}" text-anchor="end" style="fill:#fff;font-weight:700">n = ${n} → shkaladan tashqarida</text>` : ''}</svg>`;
  return s;
}
function bruteChart(n, rateStr) {
  const W = 720, H = 300, L = 52, R = 14, T = 10, B = 30, ymin = -8, ymax = 70;
  const X = b => L + (W - L - R) * b / 256, Y = v => T + (H - T - B) * (1 - (Math.max(ymin, Math.min(ymax, v)) - ymin) / (ymax - ymin));
  const ly = (b, r) => (b - 1) * LOG2 - r - LYEAR;
  let lr; try { const m = /^(\d+)(?:(?:e|\*?10\^)(\d+))?$/i.exec(String(rateStr).trim().replace(/[ _]/g, '')); lr = Math.log10(+m[1]) + +(m[2] || 0); } catch { lr = 12; }
  let s = `<svg class="ch" viewBox="0 0 ${W} ${H}">`;
  for (let v = 0; v <= 70; v += 10) s += `<line class="gr" x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">10${sup(v)}</text>`;
  for (let b = 32; b <= 256; b += 32) s += `<text x="${X(b)}" y="${H - 10}" text-anchor="${b === 256 ? 'end' : 'middle'}">${b}</text>`;
  [[Math.log10(1 / 8766), '1 soat', 14], [0, '1 yil', -4], [Math.log10(1.38e10), 'koinot yoshi', -4]].forEach(([v, l, dy]) => { s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ffffff30" stroke-dasharray="4 4"/><text x="${W - R - 4}" y="${Y(v) + dy}" text-anchor="end" style="fill:#cfcbe6">${l}</text>`; });
  const line = (r, c, dash) => { let p = ''; for (let b = 1; b <= 256; b += 1) p += `${b === 1 ? 'M' : 'L'}${X(b).toFixed(1)} ${Y(ly(b, r)).toFixed(1)}`; return `<path d="${p}" fill="none" stroke="${c}" stroke-width="2.2" ${dash ? 'stroke-dasharray="6 4"' : ''}/>`; };
  [[6, '#5d6b8a'], [9, '#7e8bb0'], [12, '#a7b2d6']].forEach(([r, c]) => { if (Math.abs(r - lr) > 1e-9) s += line(r, c); });
  s += line(lr, COL.acc);
  const cy = Y(ly(n, lr));
  s += `<line x1="${X(n)}" x2="${X(n)}" y1="${T}" y2="${H - B}" stroke="${COL.acc}" stroke-opacity=".35"/><circle cx="${X(n)}" cy="${cy}" r="6" fill="#fff" stroke="${COL.acc}" stroke-width="3"/>
    <text x="${Math.min(X(n) + 10, W - 150)}" y="${Math.max(cy - 10, T + 12)}" style="fill:#fff;font-weight:700">n = ${n}, R = 10${sup(+lr.toFixed(2))}</text>
    <text x="${L + 6}" y="${T + 12}">kulrang: R = 10⁶, 10⁹, 10¹² · binafsha: tanlangan R · y: yil</text>
    <text x="${L}" y="${H - 10}" text-anchor="end" style="fill:#fff">n, bit →</text></svg>`;
  return s;
}
const SUP = { '-': '⁻', '.': '·', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹' };
const sup = v => String(v).split('').map(c => SUP[c] ?? c).join('');
function secChart(rb, eb) {
  const W = 720, H = 270, L = 44, R = 16, T = 12, B = 34, x0 = 7, x1 = 14.2;
  const X = k => L + (W - L - R) * (Math.log2(k) - x0) / (x1 - x0), Y = s => T + (H - T - B) * (1 - s / 300);
  let s = `<svg class="ch" viewBox="0 0 ${W} ${H}">`;
  [80, 112, 128, 192, 256].forEach(v => { s += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" stroke="#ffffff22" stroke-dasharray="3 5"/><text x="${L - 6}" y="${Y(v) + 4}" text-anchor="end">${v}</text>`; });
  [128, 256, 512, 1024, 2048, 4096, 8192, 16384].forEach(k => { s += `<text x="${X(k)}" y="${H - 14}" text-anchor="middle">${k}</text>`; });
  let p = ''; for (let k = 512; k <= 16384; k *= 1.04) p += `${p ? 'L' : 'M'}${X(k).toFixed(1)} ${Y(gnfsBits(k)).toFixed(1)}`;
  s += `<path d="${p}" fill="none" stroke="${COL.mid}" stroke-width="2.6"/><text x="${X(9000)}" y="${Y(gnfsBits(9000)) + 18}" style="fill:${COL.mid};font-weight:700">RSA (GNFS)</text>`;
  s += `<path d="M${X(160)} ${Y(80)}L${X(600)} ${Y(300)}" stroke="${COL.info}" stroke-width="2.6"/><text x="${X(400) + 10}" y="${Y(200)}" style="fill:${COL.info};font-weight:700">ECC: n/2</text>`;
  s += `<path d="M${X(128)} ${Y(128)}L${X(256)} ${Y(256)}" stroke="${COL.good}" stroke-width="2.6"/>${[128, 192, 256].map(k => `<circle cx="${X(k)}" cy="${Y(k)}" r="4" fill="${COL.good}"/>`).join('')}<text x="${X(128) - 4}" y="${Y(260)}" style="fill:${COL.good};font-weight:700">AES: n</text>`;
  s += `<circle cx="${X(rb)}" cy="${Y(gnfsBits(rb))}" r="7" fill="#fff" stroke="${COL.mid}" stroke-width="3"/><circle cx="${X(eb)}" cy="${Y(eb / 2)}" r="7" fill="#fff" stroke="${COL.info}" stroke-width="3"/>`;
  s += `<line x1="${X(eb)}" x2="${X(rb)}" y1="${Y(eb / 2)}" y2="${Y(eb / 2)}" stroke="#ffffff40" stroke-dasharray="2 3"/>`;
  s += `<text x="${W - R}" y="${H - 1}" text-anchor="end" style="fill:#fff">kalit o‘lchami, bit (log₂ shkala)</text><text x="${L}" y="${T - 2}" style="fill:#fff">xavfsizlik, bit</text></svg>`;
  return s;
}
function tableBars() {
  const fam = n => n.startsWith('AES') || n === 'DES' ? COL.good : n.startsWith('RSA') ? COL.mid : n.startsWith('ECC') ? COL.info : COL.acc;
  return `<table class="t">${TABLE.map(([n, k, c, q, st]) => `<tr><td style="width:110px">${n}</td><td style="width:44%"><div style="position:relative;height:16px;background:#1c1f2c;border-radius:4px">
    <i style="position:absolute;inset:0 auto 0 0;width:${c / 2.56}%;background:${fam(n)};opacity:.35;border-radius:4px"></i>
    <i style="position:absolute;inset:3px auto 3px 0;width:${q / 2.56}%;background:${fam(n)};border-radius:3px"></i></div></td>
    <td style="width:90px">${c} / ${q}</td><td class="tx">${st}</td></tr>`).join('')}</table>
    <p class="note">Och ustun — klassik xavfsizlik, to‘q ustun — kvant kompyuterga qarshi xavfsizlik (bit).</p>`;
}
function moscaChart(x, y, z) {
  const W = 720, H = 150, L = 110, R = 16, span = Math.max(x + y, z) + 4, X = t => L + (W - L - R) * t / span;
  let s = `<svg class="ch" viewBox="0 0 ${W} ${H}">`;
  const step = span > 30 ? 10 : 5;
  for (let t = 0; t <= span; t += step) s += `<line class="gr" x1="${X(t)}" x2="${X(t)}" y1="8" y2="${H - 26}"/><text x="${X(t)}" y="${H - 8}" text-anchor="middle">${YEAR0 + t}</text>`;
  s += `<text x="0" y="40">Y — migratsiya</text><rect x="${X(0)}" y="26" width="${X(y) - X(0)}" height="20" rx="4" fill="${COL.info}"/>`;
  s += `<text x="0" y="74">X — maxfiylik</text><rect x="${X(y)}" y="60" width="${X(x + y) - X(y)}" height="20" rx="4" fill="${COL.acc}"/>`;
  s += `<text x="0" y="108">Z — kvant</text><rect x="${X(0)}" y="94" width="${X(z) - X(0)}" height="20" rx="4" fill="#3a3f57"/><text x="${X(z) + 6}" y="108" style="fill:${COL.bad};font-weight:700">⚛ ${YEAR0 + z}</text>`;
  s += `<line x1="${X(z)}" x2="${X(z)}" y1="14" y2="${H - 26}" stroke="${COL.bad}" stroke-width="2" stroke-dasharray="5 4"/>`;
  if (x + y > z) s += `<rect x="${X(Math.max(z, y))}" y="56" width="${X(x + y) - X(Math.max(z, y))}" height="28" fill="${COL.bad}" opacity=".45"/><text x="${(X(Math.max(z, y)) + X(x + y)) / 2}" y="20" text-anchor="middle" style="fill:${COL.bad};font-weight:700">ochiq: ${x + y - z} yil</text>`;
  return s + '</svg>';
}

// ======================= qobiq =======================
const root = $('#kb');
let tab = TABS.find(t => t.id === location.hash.slice(1)) || TABS[0];
root.innerHTML = `
  <header class="kh">
    <a class="back" href="../">← Modullar</a>
    <div class="ttl"><i class="ico">${ICON}</i><div><h1>Kalit bardoshliligi</h1><p>Kriptografik kalitlarning bardoshliligini baholash · kalitlar fazosi, entropiya, brute-force, AES/RSA/ECC, kvant tahdidi</p></div></div>
  </header>
  <nav class="tabs">${TABS.map((t, i) => `<button data-t="${t.id}"><i>${String(i + 1).padStart(2, '0')}</i>${t.label}</button>`).join('')}</nav>
  <main class="km">
    <section class="pane ws"><div class="ctl"></div><div class="vis"></div></section>
    <section class="pane py">
      <div class="pyh"><b>key_strength.py</b><div class="seg"><button data-v="out" class="on">Natija</button><button data-v="src">Kod</button></div><a href="key_strength.py" download>⬇ yuklab olish</a></div>
      <div class="cmd"></div><pre class="out"></pre><pre class="src"></pre>
    </section>
  </main>`;

const ctl = $('.ctl', root), vis = $('.vis', root), py = $('.py', root);
function buildCtl() {
  ctl.innerHTML = tab.ctl(tab.P);
  root.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === tab.id));
}
function update() {
  let r;
  try { r = run(tab.id, tab.args(tab.P)); } catch (e) { r = { cmd: '', out: 'XATO: ' + e.message, data: null, error: e.message }; }
  $('.cmd', root).innerHTML = `<span>$</span>${esc(r.cmd)}`;
  $('.out', root).innerHTML = r.out.split('\n').map((l, i) => {
    const e = esc(l);
    return i === 0 ? `<span class="hd">${e}</span>` : /^XATO/.test(l) ? `<span class="x">${e}</span>` : /^(\[|[A-Z][^ ]+:)/.test(l) && !/^(Xulosa|Baho)/.test(l) ? `<span class="sec">${e}</span>` : /^(Xulosa|Baho)/.test(l) ? `<span class="v">${e}</span>` : e;
  }).join('\n');
  let html = '';
  if (r.error) html = `<div class="warn"><b>Xato:</b> ${esc(r.error.replace(/'/g, '‘'))}</div>`;
  else try { html = tab.vis(r, tab.P); } catch (e) { html = `<div class="warn">${esc(e.message)}</div>`; console.error(e); }
  vis.innerHTML = html;
}
function setTab(id) { tab = TABS.find(t => t.id === id) || TABS[0]; history.replaceState(null, '', '#' + tab.id); buildCtl(); update(); vis.scrollTop = 0; }

root.querySelector('.tabs').onclick = e => { const b = e.target.closest('button'); if (b) setTab(b.dataset.t); };
ctl.addEventListener('input', e => {
  const k = e.target.dataset.k; if (!k) return;
  tab.P[k] = e.target.value;
  ctl.querySelectorAll(`[data-k="${k}"]`).forEach(i => { if (i !== e.target) i.value = e.target.value; });
  ctl.querySelectorAll('[data-set]').forEach(b => b.classList.toggle('on', b.dataset.set.split(';').every(kv => { const [a, v] = kv.split('='); return String(tab.P[a]) === v; })));
  if (e.target.matches('select')) buildCtl();
  update();
});
ctl.addEventListener('click', e => {
  const b = e.target.closest('[data-set]'); if (!b) return;
  b.dataset.set.split(';').forEach(kv => { const i = kv.indexOf('='); tab.P[kv.slice(0, i)] = kv.slice(i + 1); });
  buildCtl(); update();
});
py.querySelector('.seg').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  py.classList.toggle('code', b.dataset.v === 'src');
  py.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
};

// Python kodini ko'rsatish
const KW = /\b(def|return|if|elif|else|for|while|in|not|and|or|import|from|as|class|try|except|raise|with|lambda|None|True|False|break|continue|pass|is)\b/g;
function hl(src) {
  let doc = false;
  return src.split('\n').map(line => {
    if (doc || /^\s*"""/.test(line)) { const st = !doc; doc = true; const body = st ? line.replace('"""', '') : line; if (body.includes('"""')) doc = false; return `<span class="t-doc">${esc(line)}</span>`; }
    const re = /(#.*$)|(f?"(?:[^"\\]|\\.)*"|f?'(?:[^'\\]|\\.)*')|(\b\d[\d_]*\b)/g;
    let i = 0, m, out = '';
    const plain = s => esc(s).replace(KW, '<span class="t-kw">$1</span>').replace(/\b(print|pow|int|str|len|range|sum|max|min|sorted|any|enumerate|float|round|abs|divmod|math|re|sys)\b/g, '<span class="t-bi">$1</span>').replace(/(def <\/span>)(\w+)/, '$1<span class="t-fn">$2</span>');
    while ((m = re.exec(line))) { out += plain(line.slice(i, m.index)); out += m[1] ? `<span class="t-com">${esc(m[1])}</span>` : m[2] ? `<span class="t-str">${esc(m[2])}</span>` : `<span class="t-num">${m[3]}</span>`; i = m.index + m[0].length; }
    return out + plain(line.slice(i));
  });
}
fetch('key_strength.py').then(r => r.text()).then(t => {
  $('.src', root).innerHTML = hl(t.replace(/\r/g, '').replace(/\n$/, '')).map((h, i) => `<div><em>${i + 1}</em><code>${h || ' '}</code></div>`).join('');
}).catch(() => { $('.src', root).textContent = 'key_strength.py yuklanmadi (sahifani http server orqali oching).'; });

window.addEventListener('hashchange', () => { if (location.hash.slice(1) !== tab.id) setTab(location.hash.slice(1)); });
setTab(tab.id);
