// Protokol laboratoriyasi: ketma-ketlik diagrammasi + izoh + Python kodi bilan sinxron qadamlar.
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export const ACTORS = {
  A: { name: 'Alice', role: 'tashabbuskor', c: '#3b82f6' },
  B: { name: 'Bob', role: 'javob beruvchi', c: '#10b981' },
  S: { name: 'Server', role: 'kalitlar markazi', c: '#f59e0b' },
  T: { name: 'CA', role: 'sertifikat markazi', c: '#f59e0b' },
  E: { name: 'Eve', role: 'passiv tinglovchi', c: '#a855f7' },
  M: { name: 'Mallory', role: 'faol hujumchi', c: '#ef4444' }
};

const PY_KW = /\b(def|return|if|elif|else|for|while|in|not|and|or|import|from|as|class|try|except|raise|with|lambda|None|True|False|break|continue|pass|is)\b/g;
function hlPython(src) {
  let inDoc = false;
  return src.split('\n').map(line => {
    let out = '', rest = line;
    if (inDoc || /^\s*(r|f)?"""/.test(rest)) {
      const starts = !inDoc; inDoc = true;
      const body = starts ? rest.replace(/"""/, '') : rest;
      if (body.includes('"""')) inDoc = false;
      return `<span class="t-doc">${esc(line)}</span>`;
    }
    const re = /(#.*$)|(f?"(?:[^"\\]|\\.)*"|f?'(?:[^'\\]|\\.)*')|(\b\d+\b)/g;
    let i = 0, m;
    const plain = s => esc(s).replace(PY_KW, '<span class="t-kw">$1</span>').replace(/\b(print|pow|int|str|len|range|bytes|abs|dict|zip|sys|hashlib|secrets|hmac|math)\b/g, '<span class="t-bi">$1</span>');
    while ((m = re.exec(rest))) {
      out += plain(rest.slice(i, m.index));
      out += m[1] ? `<span class="t-com">${esc(m[1])}</span>` : m[2] ? `<span class="t-str">${esc(m[2])}</span>` : `<span class="t-num">${m[3]}</span>`;
      i = m.index + m[0].length;
    }
    return out + plain(rest.slice(i));
  });
}

export function startLab(cfg) {
  document.title = cfg.title + ' — protokol laboratoriyasi';
  const root = $('#lab');
  const params = Object.fromEntries(cfg.params.map(p => [p.id, p.def]));
  let scen = cfg.scenarios[0].id, steps = [], lanes = [], cur = 0, playing = false, timer = null, speed = 1, srcLines = [], pyText = '', cmd = '', view = 'diag';

  root.innerHTML = `
  <header class="lh">
    <a class="back" href="../">← Modullar</a>
    <div class="ttl"><i class="ico">${cfg.icon}</i><div><h1>${cfg.title}</h1><p>${cfg.subtitle}</p></div></div>
    <button class="ptog" title="Parametrlar">⚙</button>
  </header>
  <nav class="scen">${cfg.scenarios.map(s => `<button data-s="${s.id}" title="${esc(s.hint || '')}">${s.label}</button>`).join('')}</nav>
  <section class="prm">
    ${cfg.presets ? `<label class="pf psel"><span>Tayyor parametrlar</span><select id="preset">${cfg.presets.map((p, i) => `<option value="${i}">${p.label}</option>`).join('')}<option value="-1">Qo‘lda</option></select></label>` : ''}
    ${cfg.params.map(p => `<label class="pf" data-p="${p.id}" style="--w:${p.w || 90}px"><span>${p.label}</span><span class="pin"><input id="p-${p.id}" value="${esc(p.def)}" spellcheck="false" autocomplete="off">${p.rand ? `<button class="rnd" data-r="${p.id}" title="Tasodifiy qiymat">🎲</button>` : ''}</span></label>`).join('')}
    <button class="go">Hisoblash</button>
  </section>
  <div class="err" hidden></div>
  <nav class="mtabs"><button data-v="diag" class="on">Sxema</button><button data-v="info">Izoh</button><button data-v="code">Python</button></nav>
  <main class="lm">
    <section class="pane diag"><div class="lanes"></div><div class="dsc"><svg class="sq"></svg></div><div class="know"></div></section>
    <section class="pane info"><div class="shd"><span class="sn"></span><span class="sph"></span></div><h2 class="st"></h2><div class="sb"></div></section>
    <section class="pane code">
      <div class="chd"><b>${cfg.pyFile}</b><span>Python 3 · faqat standart kutubxona</span><a href="${cfg.pyFile}" download>⬇ yuklab olish</a></div>
      <pre class="src"></pre>
      <div class="cmdl"></div>
      <pre class="con"></pre>
    </section>
  </main>
  <footer class="bar">
    <button class="b prev" title="← oldingi qadam">◀</button>
    <button class="b play" title="Probel">▶ Avto</button>
    <button class="b next" title="→ keyingi qadam">▶</button>
    <input type="range" class="scrub" min="0" value="0">
    <span class="cnt"></span>
    <span class="spd">${[0.5, 1, 2, 4].map(s => `<button data-x="${s}" class="${s === 1 ? 'on' : ''}">${s === 0.5 ? '½' : s}×</button>`).join('')}</span>
  </footer>`;

  const svg = $('.sq', root), dsc = $('.dsc', root), src = $('.src', root), con = $('.con', root);

  fetch(cfg.pyFile).then(r => r.text()).then(t => {
    pyText = t.replace(/\r/g, '');
    const hl = hlPython(pyText);
    srcLines = pyText.split('\n');
    src.innerHTML = hl.map((h, i) => `<div class="ln" data-i="${i}"><em>${i + 1}</em><code>${h || ' '}</code></div>`).join('');
    paintCode();
  }).catch(() => { src.textContent = cfg.pyFile + ' faylini yuklab bo‘lmadi (sahifani http server orqali oching).'; });

  // ---- parametrlar ----
  const visibleParams = () => cfg.params.filter(p => !p.scen || p.scen.includes(scen));
  function syncParamVis() { cfg.params.forEach(p => { $(`[data-p="${p.id}"]`, root).hidden = !!(p.scen && !p.scen.includes(scen)); }); }
  function readParams() { cfg.params.forEach(p => { params[p.id] = $('#p-' + p.id, root).value.trim(); }); }
  root.querySelectorAll('.rnd').forEach(b => b.onclick = () => { readParams(); const p = cfg.params.find(x => x.id === b.dataset.r); try { $('#p-' + p.id, root).value = p.rand(params); markManual(); run(); } catch (e) { showErr(e); } });
  function markManual() { const s = $('#preset', root); if (s) s.value = '-1'; }
  root.querySelectorAll('.prm input').forEach(i => { i.addEventListener('input', markManual); i.addEventListener('keydown', e => { if (e.key === 'Enter') run(); }); });
  const ps = $('#preset', root);
  if (ps) ps.onchange = () => { const pr = cfg.presets[+ps.value]; if (!pr) return; for (const k in pr.values) $('#p-' + k, root).value = pr.values[k]; run(); };
  $('.go', root).onclick = () => run();
  $('.ptog', root).onclick = () => root.classList.toggle('showp');

  root.querySelectorAll('.scen button').forEach(b => b.onclick = () => { scen = b.dataset.s; run(); });
  root.querySelectorAll('.mtabs button').forEach(b => b.onclick = () => { view = b.dataset.v; root.dataset.view = view; root.querySelectorAll('.mtabs button').forEach(x => x.classList.toggle('on', x === b)); render(false); });
  root.dataset.view = view;

  function showErr(e) { const el = $('.err', root); el.hidden = !e; el.textContent = e ? '⚠ ' + (e.message || e) : ''; }

  function run(keepPos = false) {
    stop(); readParams(); showErr(null); syncParamVis();
    root.querySelectorAll('.scen button').forEach(b => b.classList.toggle('on', b.dataset.s === scen));
    try {
      const r = cfg.compute({ ...params }, scen);
      steps = r.steps; lanes = r.lanes; cmd = r.cmd;
    } catch (e) { showErr(e); steps = []; lanes = []; cmd = ''; }
    cur = keepPos ? Math.min(cur, steps.length - 1) : 0;
    $('.lanes', root).innerHTML = lanes.map(k => { const a = ACTORS[k]; return `<div class="lane" style="--c:${a.c}"><b>${a.name[0]}</b><div><strong>${a.name}</strong><small>${a.role}</small></div></div>`; }).join('');
    $('.scrub', root).max = Math.max(0, steps.length - 1);
    $('.cmdl', root).innerHTML = cmd ? `<span>$</span> ${esc(cmd)}` : '';
    render(true);
  }

  // ---- chizish ----
  const ROW = 56, TOP = 18;
  function drawDiagram(animate) {
    const W = Math.max(300, dsc.clientWidth), n = lanes.length || 1, col = W / n;
    const X = k => (lanes.indexOf(k) + 0.5) * col;
    const H = Math.max(dsc.clientHeight, TOP + steps.length * ROW + 24);
    let s = `<defs>${['ok', 'atk', 'rep', 'fail', 'cut'].map(k => `<marker id="ah-${k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" class="mk-${k}"/></marker>`).join('')}</defs>`;
    lanes.forEach(k => { s += `<line class="life" x1="${X(k)}" x2="${X(k)}" y1="0" y2="${H}" style="stroke:${ACTORS[k].c}"/>`; });
    const fit = (t, w) => { const max = Math.max(4, Math.floor(w / 7.3)); return t.length > max ? t.slice(0, max - 1) + '…' : t; };
    steps.forEach((st, i) => {
      if (i > cur) return;
      const y = TOP + i * ROW + ROW / 2, now = i === cur;
      s += `<g class="row${now ? ' now' : ''}${now && animate ? ' anim' : ''}" data-i="${i}">`;
      if (now) s += `<rect class="band" x="0" y="${y - ROW / 2 + 2}" width="${W}" height="${ROW - 4}" rx="8"/>`;
      s += `<text class="num" x="8" y="${y + 4}">${i + 1}</text>`;
      if (st.msg) {
        const k = st.msg.kind || 'ok', x1 = X(st.msg.from), x2 = X(st.msg.to), dir = x2 > x1 ? 1 : -1;
        const a = x1 + dir * 10, b = x2 - dir * 12, mid = (x1 + x2) / 2, span = Math.abs(x2 - x1) - 20;
        s += `<line class="arr k-${k}" x1="${a}" y1="${y}" x2="${b}" y2="${y}" pathLength="1" marker-end="url(#ah-${k})"/>`;
        s += `<text class="ml" x="${mid}" y="${y - 8}">${esc(fit(st.msg.label, span))}</text>`;
        if (st.msg.note) s += `<text class="mn k-${k}" x="${mid}" y="${y + 16}">${esc(fit(st.msg.note, span))}</text>`;
        if (now && animate) s += `<circle class="pkt k-${k}" r="6" cy="${y}" cx="${a}"><animate attributeName="cx" from="${a}" to="${b}" dur="${0.75 / speed}s" fill="freeze"/></circle>`;
      } else if (st.act) {
        const x = X(st.act.who), t = fit(st.act.label, col - 26), w = Math.min(col - 14, t.length * 7.3 + 22);
        s += `<rect class="act k-${st.act.kind || 'ok'}" x="${x - w / 2}" y="${y - 15}" width="${w}" height="30" rx="8" style="--c:${ACTORS[st.act.who].c}"/>`;
        s += `<text class="al" x="${x}" y="${y + 4.5}">${esc(t)}</text>`;
      } else if (st.note) {
        s += `<rect class="note k-${st.note.kind || 'ok'}" x="${26}" y="${y - 15}" width="${W - 40}" height="30" rx="8"/>`;
        s += `<text class="nl" x="${W / 2 + 6}" y="${y + 4.5}">${esc(fit(st.note.label, W - 60))}</text>`;
      }
      s += '</g>';
    });
    svg.setAttribute('width', W); svg.setAttribute('height', H); svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = s;
    const y = TOP + cur * ROW;
    dsc.scrollTop = Math.max(0, y - dsc.clientHeight / 2 + ROW / 2);
    svg.querySelectorAll('.row').forEach(g => g.onclick = () => { stop(); go(+g.dataset.i); });
  }

  function drawKnowledge() {
    const kn = Object.fromEntries(lanes.map(k => [k, []]));
    steps.slice(0, cur + 1).forEach((st, i) => { for (const k in st.know || {}) (kn[k] ||= []).push(...st.know[k].map(x => ({ t: x[0], c: x[1] || 'pub', fresh: i === cur }))); });
    $('.know', root).innerHTML = lanes.map(k => `<div class="kc" style="--c:${ACTORS[k].c}"><h4>${ACTORS[k].name} biladi</h4>${kn[k].map(x => `<span class="kv ${x.c}${x.fresh ? ' fresh' : ''}">${x.c === 'sec' ? '🔒 ' : x.c === 'no' ? '✗ ' : x.c === 'pwn' ? '🔓 ' : x.c === 'yes' ? '✓ ' : ''}${esc(x.t)}</span>`).join('') || '<span class="kv none">—</span>'}</div>`).join('');
  }

  function paintCode() {
    if (!srcLines.length) return;
    const st = steps[cur], keys = st ? st.py || [] : [];
    let first = -1;
    src.querySelectorAll('.ln').forEach((el, i) => {
      const on = keys.some(k => srcLines[i].includes(k));
      el.classList.toggle('hl', on);
      if (on && first < 0) first = i;
    });
    if (first >= 0) { const el = src.children[first]; src.scrollTop = Math.max(0, el.offsetTop - src.clientHeight * 0.28); }
  }

  function paintConsole() {
    con.innerHTML = steps.slice(0, cur + 1).map((st, i) => (st.out || []).map(l => `<div class="${i === cur ? 'cur' : ''}">${esc(l) || ' '}</div>`).join('')).join('');
    con.scrollTop = con.scrollHeight;
  }

  function render(animate) {
    const st = steps[cur];
    $('.cnt', root).textContent = steps.length ? `${cur + 1} / ${steps.length}` : '0 / 0';
    $('.scrub', root).value = cur;
    $('.prev', root).disabled = cur <= 0; $('.next', root).disabled = cur >= steps.length - 1;
    $('.sn', root).textContent = st ? `Qadam ${cur + 1} / ${steps.length}` : '';
    $('.sph', root).textContent = st ? st.phase : '';
    $('.st', root).textContent = st ? st.title : 'Natija yo‘q';
    $('.sb', root).innerHTML = st ? st.html + (st.verdict ? `<div class="vd ${st.verdict.ok ? 'good' : 'bad'}">${st.verdict.ok ? '✔' : '✘'} ${st.verdict.text}</div>` : '') : '';
    $('.info', root).scrollTop = 0;
    drawDiagram(animate); drawKnowledge(); paintCode(); paintConsole();
  }

  function go(i) { if (!steps.length) return; cur = Math.max(0, Math.min(steps.length - 1, i)); render(true); }
  function tick() { if (!playing) return; if (cur >= steps.length - 1) return stop(); go(cur + 1); timer = setTimeout(tick, 2600 / speed); }
  function stop() { playing = false; clearTimeout(timer); const b = $('.play', root); b.textContent = '▶ Avto'; b.classList.remove('on'); }
  function play() { if (playing) return stop(); if (cur >= steps.length - 1) go(0); playing = true; const b = $('.play', root); b.textContent = '❚❚ Pauza'; b.classList.add('on'); timer = setTimeout(tick, 1400 / speed); }
  $('.play', root).onclick = play;
  $('.prev', root).onclick = () => { stop(); go(cur - 1); };
  $('.next', root).onclick = () => { stop(); go(cur + 1); };
  $('.scrub', root).oninput = e => { stop(); go(+e.target.value); };
  root.querySelectorAll('.spd button').forEach(b => b.onclick = () => { root.querySelectorAll('.spd button').forEach(x => x.classList.toggle('on', x === b)); speed = +b.dataset.x; });
  document.addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); stop(); go(cur + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); stop(); go(cur - 1); }
    else if (e.key === ' ') { e.preventDefault(); play(); }
  });
  new ResizeObserver(() => drawDiagram(false)).observe(dsc);

  // URL orqali ssenariy va qadam: ?s=mitm&q=5
  const u = new URLSearchParams(location.search);
  if (u.get('s') && cfg.scenarios.some(s => s.id === u.get('s'))) scen = u.get('s');
  run();
  if (u.get('q')) go(+u.get('q') - 1);
  if (u.get('v')) root.querySelector(`.mtabs [data-v="${u.get('v')}"]`)?.click();
  return { go, run };
}
