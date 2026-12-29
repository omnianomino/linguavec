/* LinguaVec Web — ink & comment layer (Acrobat-style), drawn on top of the reader.
   Tools: select · sticky note · highlight · underline · strikeout · pen · text box · eraser, plus undo/redo.
   Text markup is stored against words (sid:wi) so it follows reflow; pen strokes, notes and text boxes are
   anchored to their paragraph (x as a fraction of its width, y in em) so they stay close when the font changes. */
LV_FILE('frontend/ink.js', function () {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const PREF = 'lv.ink';
  const COLORS = ['#ffd400', '#7ed957', '#5cb8ff', '#ff7eb6', '#ff4d3d', '#7a5cff', '#222222'];
  const WIDTHS = [2, 12, 24];        // thin · medium · thick (medium and thick are three times the first release: 4 → 12, 8 → 24)
  const OPACS = [1, .75, .5, .25];   // pen transparency: 100 % → 25 %
  const svg = d => `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const ICON = {
    select: svg('<path d="M6 3l12 9-5.5 1L15 19l-2.5 1-2.5-6L6 17z"/>'),
    note: svg('<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>'),
    hl: svg('<path d="M14 4l6 6-7 7H7v-6z"/><path d="M4 21h9" stroke-width="3" class="ic-col"/>'),
    ul: svg('<path d="M7 4v6a5 5 0 0010 0V4"/><path d="M5 20h14" stroke-width="2.6" class="ic-col"/>'),
    st: svg('<path d="M16 6.5C15 5 13.6 4.5 12 4.5c-2.5 0-4 1.3-4 3 0 4 8 2.5 8 7 0 2-1.8 3.5-4.2 3.5-1.8 0-3.3-.7-4.3-2"/><path d="M4 12h16" stroke-width="2.4" class="ic-col"/>'),
    pen: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'),
    text: svg('<path d="M5 6V4h14v2"/><path d="M12 4v16"/><path d="M9 20h6"/>'),
    erase: svg('<path d="M4 15l9-9 7 7-6 6H8z"/><path d="M8 19h12"/><path d="M9.5 10.5l7 7"/>'),
    undo: svg('<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 010 12h-3"/>'),
    redo: svg('<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 000 12h3"/>'),
    ink: svg('<path d="M4 20l1-4L16 5l3 3L8 19z"/><path d="M14 7l3 3"/>'),
  };
  const TOOLS = [
    { k: 'select', n: '선택·스크롤', key: 'v', hint: '본문을 읽고 스크롤합니다. 메모·텍스트 상자를 눌러 고칠 수 있습니다.' },
    { k: 'note', n: '메모', key: 'n', hint: '메모를 붙일 곳을 누르세요.', col: true },
    { k: 'hl', n: '형광펜', key: 'h', hint: '글자 위를 끌어서 칠하세요. 한 단어는 눌러도 됩니다.', col: true },
    { k: 'ul', n: '밑줄', key: 'u', hint: '글자 위를 끌어서 밑줄을 그으세요.', col: true },
    { k: 'st', n: '취소선', key: 's', hint: '글자 위를 끌어서 취소선을 그으세요.', col: true },
    { k: 'pen', n: '펜', key: 'p', hint: '누르면 점이 찍히고, 끌면 선이 그려집니다.', col: true, width: true },
    { k: 'text', n: '텍스트 상자', key: 'x', hint: '글을 넣을 곳을 누르세요.', col: true },
    { k: 'erase', n: '지우개', key: 'e', hint: '지울 표시를 누르거나 문지르세요.' },
  ];
  const MARK = { hl: 1, ul: 1, st: 1 };
  const narrow = () => matchMedia('(max-width: 900px)').matches;
  // the pen bar starts folded to its small 필기 button every time (only the reading toolbar on screen at start); colours and widths are remembered
  let P = Object.assign({ open: false, c: { note: '#ffd400', hl: '#ffd400', ul: '#ff4d3d', st: '#ff4d3d', pen: '#ff4d3d', text: '#222222' }, w: 12, o: 1 }, read(), { open: false });
  if (!WIDTHS.includes(P.w)) P.w = P.w === 8 ? 24 : P.w < 4 ? 2 : 12;   // a width saved before the change keeps its place: middle stays middle, thick stays thick
  let tool = 'select', ctx = null, undoS = [], redoS = [], g = null, pop = null, raf = 0, lastAct = 0, fresh = null;

  function read() { try { return JSON.parse(localStorage.getItem(PREF) || '{}'); } catch (e) { return {}; } }
  function savePrefs() { try { localStorage.setItem(PREF, JSON.stringify({ open: P.open, c: P.c, w: P.w, o: P.o })); } catch (e) { } }
  const uid = () => Math.random().toString(36).slice(2, 9);
  const R = () => $('#reader');
  function ink() {
    const p = ctx && ctx.proj(); if (!p) return null;
    const d = p.ink = p.ink || {}; ['marks', 'strokes', 'notes', 'texts'].forEach(k => d[k] = d[k] || []); return d;
  }
  const fsPx = () => parseFloat(getComputedStyle(R()).fontSize) || 19;
  const tint = (c, a) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;

  /* ---------- history ---------- */
  // a snapshot shares the pen strokes (they never change once drawn) and copies only the small things that can change in
  // place (notes, text boxes, marks): writing for a long time no longer copies all the ink at every stroke
  const clone = d => ({ marks: d.marks.map(m => Object.assign({}, m)), strokes: d.strokes.slice(), notes: d.notes.map(n => Object.assign({}, n)), texts: d.texts.map(t => Object.assign({}, t)) });
  function snap() { const d = ink(); if (!d) return; undoS.push(clone(d)); if (undoS.length > 120) undoS.shift(); redoS = []; syncBar(); }
  // full: draw every mark again. A pen line or an erased mark is already right on screen, so those skip the redraw
  function commit(full) { ctx.touch(); if (full !== false) paint(); syncBar(); }
  const dropEmpty = () => { const d = ink(); if (d) d.texts = d.texts.filter(t => t.t.trim()); };
  function undo() { if (!undoS.length) return; redoS.push(clone(ink())); ctx.proj().ink = clone(undoS.pop()); dropEmpty(); closePop(); commit(); }
  function redo() { if (!redoS.length) return; undoS.push(clone(ink())); ctx.proj().ink = clone(redoS.pop()); dropEmpty(); closePop(); commit(); }

  /* ---------- toolbar (top-left of the page) ---------- */
  function buildBar() {
    const wrap = $('#readerWrap'); if (!wrap || $('#inkdock')) return;
    const dock = document.createElement('div'); dock.className = 'inkdock'; dock.id = 'inkdock'; dock.hidden = true;
    dock.innerHTML = `<div class="inkbar" id="inkbar" role="toolbar" aria-label="필기 도구">
      <button class="ink-tg" data-ia="toggle" aria-expanded="true" title="필기 도구 접기·펼치기">${ICON.ink}<span>필기</span></button>
      <div class="ink-tools">${TOOLS.map(t => `<button class="ink-b" data-tool="${t.k}" aria-pressed="false" title="${t.n} (${t.key.toUpperCase()}) — ${t.hint}" aria-label="${t.n}">${ICON[t.k]}</button>`).join('')}
        <span class="ink-sep ink-sep-opt" aria-hidden="true"></span>
        <button class="ink-b ink-colb" data-ia="color" aria-haspopup="true" aria-expanded="false" title="색 고르기" aria-label="색 고르기"><i class="ink-dot"></i></button>
        <button class="ink-b ink-wb" data-ia="width" aria-haspopup="true" aria-expanded="false" title="펜 굵기" aria-label="펜 굵기"><i class="ink-line"></i></button>
        <button class="ink-b ink-ob" data-ia="opacity" aria-haspopup="true" aria-expanded="false" title="펜 투명도" aria-label="펜 투명도"><i class="ink-chk"><i></i></i><small></small></button>
        <span class="ink-sep" aria-hidden="true"></span>
        <button class="ink-b" data-ia="undo" title="실행 취소 (Ctrl+Z)" aria-label="실행 취소">${ICON.undo}</button>
        <button class="ink-b" data-ia="redo" title="다시 실행 (Ctrl+Y)" aria-label="다시 실행">${ICON.redo}</button></div>
      <div class="ink-pal" id="inkPal" hidden role="menu"></div></div>`;
    wrap.insertBefore(dock, $('#reader', wrap));
    dock.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.tool) setTool(tool === b.dataset.tool && b.dataset.tool !== 'select' ? 'select' : b.dataset.tool);
      else if (b.dataset.ia === 'toggle') { P.open = !P.open; savePrefs(); if (!P.open) setTool('select'); syncBar(); }
      else if (b.dataset.ia === 'undo') undo();
      else if (b.dataset.ia === 'redo') redo();
      else if (b.dataset.ia === 'color' || b.dataset.ia === 'width' || b.dataset.ia === 'opacity') openPal(b.dataset.ia, b);
      else if (b.dataset.col) { P.c[tool] = b.dataset.col; savePrefs(); closePal(); syncBar(); }
      else if (b.dataset.w) { P.w = +b.dataset.w; savePrefs(); closePal(); syncBar(); }
      else if (b.dataset.o) { P.o = +b.dataset.o; savePrefs(); closePal(); syncBar(); }
    });
    // the palette is the only pop-up: it opens on demand next to its button and closes after a pick or a click elsewhere
    document.addEventListener('pointerdown', e => { if (!e.target.closest('#inkPal,[data-ia=color],[data-ia=width],[data-ia=opacity]')) closePal(); }, true);
    const L = $('#legend');
    const place = () => { const st = getComputedStyle(L); dock.style.setProperty('--inktop', (st.position === 'sticky' ? Math.max(0, L.offsetHeight + parseFloat(st.top || 0)) : 0) + 'px'); };
    if (window.ResizeObserver) new ResizeObserver(place).observe(L); window.addEventListener('resize', place); place();
  }
  function syncBar() {
    const bar = $('#inkbar'); if (!bar) return;
    bar.classList.toggle('closed', !P.open);
    $('.ink-tg', bar).setAttribute('aria-expanded', P.open);
    $$('[data-tool]', bar).forEach(b => {
      b.setAttribute('aria-pressed', b.dataset.tool === tool);
      const c = P.c[b.dataset.tool]; if (c) b.style.setProperty('--ic', c);
    });
    $('[data-ia=undo]', bar).disabled = !undoS.length; $('[data-ia=redo]', bar).disabled = !redoS.length;
    // colour and width show as one button each, only for the tools that use them
    const t = TOOLS.find(x => x.k === tool);
    const cb = $('[data-ia=color]', bar), wb = $('[data-ia=width]', bar);
    cb.hidden = !t.col; wb.hidden = !t.width; $('.ink-sep-opt', bar).hidden = !t.col;
    cb.style.setProperty('--c', P.c[tool] || 'transparent'); cb.title = `${t.n} 색 고르기`; cb.setAttribute("aria-label", cb.title);
    wb.style.setProperty('--w', P.w + 'px'); wb.style.setProperty('--c', P.c.pen);
    const ob = $('[data-ia=opacity]', bar); ob.hidden = !t.width; ob.style.setProperty('--c', P.c.pen); ob.style.setProperty('--o', P.o); $('small', ob).textContent = Math.round(P.o * 100) + '%'; ob.title = `펜 투명도 ${Math.round(P.o * 100)}%`;
    wb.style.setProperty('--o', P.o);
    document.body.dataset.inktool = P.open ? tool : 'select';
    const cur = P.open && tool !== 'select' ? cursorFor(tool) : '';
    document.documentElement.style.setProperty('--ink-cursor', cur || 'auto');
  }
  /* Mouse cursor in the shape of the active tool, tinted with its current colour.
     Each is a 32×32 SVG with a white halo so it stays visible on any background; the hotspot is the tool's tip. */
  function cursorFor(k) {
    const c = P.c[k] || '#222', o = k === 'pen' ? P.o : 1;
    const halo = d => `<g fill="none" stroke="#fff" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round">${d}</g>`;
    const body = (d, fill, stroke = '#1a1a1a') => `<g fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round">${d}</g>`;
    const ibeam = '<path d="M12 5h3m0 0h3m-3 0v16m-3 0h3m0 0h3"/>';
    const shapes = {
      // pen: tilted barrel in the ink colour (with its transparency), nib at bottom-left
      pen: [`${halo('<path d="M4 28l2-7L22 5l5 5-16 16z"/>')}${body('<path d="M4 28l2-7L22 5l5 5-16 16z"/>', c)}<path d="M4 28l2-7 5 5z" fill="#1a1a1a" fill-opacity="${o}"/><path d="M19 8l5 5" stroke="#1a1a1a" stroke-width="1.4"/>`, 3, 28],
      // highlighter: chisel marker, colour band at the tip
      hl: [`${halo('<path d="M5 27l3-8L21 6l5 5-13 13z"/>')}${body('<path d="M8 19L21 6l5 5-13 13z"/>', '#fff')}${body('<path d="M5 27l3-8 5 5z"/>', c)}<path d="M9 22l3 3" stroke="${c}" stroke-width="3"/>`, 5, 27],
      // underline / strikeout: text I-beam with a coloured bar where the line will go
      ul: [`${halo(ibeam + '<path d="M9 27h12"/>')}<g fill="none" stroke="#1a1a1a" stroke-width="1.8" stroke-linecap="round">${ibeam}</g><path d="M9 27h12" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/>`, 15, 14],
      st: [`${halo(ibeam + '<path d="M9 13h12"/>')}<g fill="none" stroke="#1a1a1a" stroke-width="1.8" stroke-linecap="round">${ibeam}</g><path d="M9 13h12" stroke="${c}" stroke-width="3.2" stroke-linecap="round"/>`, 15, 13],
      // sticky note: small speech bubble in the note colour, pinned at its top-left corner
      note: [`${halo('<path d="M3 3h22v15H12l-6 6v-6H3z"/>')}${body('<path d="M3 3h22v15H12l-6 6v-6H3z"/>', c)}<path d="M8 9h12M8 13h8" stroke="#1a1a1a" stroke-width="1.4" stroke-linecap="round"/>`, 3, 3],
      // text box: I-beam with a small coloured "T"
      text: [`${halo(ibeam)}<g fill="none" stroke="#1a1a1a" stroke-width="1.8" stroke-linecap="round">${ibeam}</g>${halo('<path d="M20 22h9M24.5 22v8"/>')}<path d="M20 22h9M24.5 22v8" stroke="${c}" stroke-width="2.4" stroke-linecap="round"/>`, 15, 13],
      // eraser: pink block, erasing edge at bottom-left
      erase: [`${halo('<path d="M4 22l12-12 9 9-8 8H9z"/>')}${body('<path d="M10 16l6-6 9 9-6 6z"/>', '#ff9fb8')}${body('<path d="M4 22l6-6 9 9-2 2H9z"/>', '#fff')}`, 6, 26],
    };
    const s = shapes[k]; if (!s) return '';
    const fallback = { pen: 'crosshair', hl: 'text', ul: 'text', st: 'text', note: 'copy', text: 'text', erase: 'cell' }[k];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${s[0]}</svg>`;
    return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${s[1]} ${s[2]}, ${fallback}`;
  }
  function openPal(kind, btn) {
    const pal = $('#inkPal'), was = !pal.hidden && pal.dataset.kind === kind; closePal(); if (was) return;
    pal.dataset.kind = kind;
    pal.innerHTML = kind === 'color'
      ? COLORS.map(c => `<button data-col="${c}" style="--c:${c}" role="menuitemradio" aria-checked="${P.c[tool] === c}" aria-label="색 ${c}"></button>`).join('')
      : kind === 'opacity'
      ? OPACS.map(o => `<button data-o="${o}" class="ink-op" role="menuitemradio" aria-checked="${P.o === o}" aria-label="투명도 ${Math.round(o * 100)}%"><i class="ink-chk"><i style="background:${P.c.pen};opacity:${o}"></i></i><span>${Math.round(o * 100)}%</span></button>`).join('')
      : WIDTHS.map(w => `<button data-w="${w}" role="menuitemradio" aria-checked="${P.w === w}" aria-label="굵기 ${w}"><i style="height:${w}px;background:${P.c.pen};opacity:${P.o}"></i></button>`).join('');
    const bar = $('#inkbar'), br = bar.getBoundingClientRect(), r = btn.getBoundingClientRect();
    const row = getComputedStyle(bar).flexDirection === 'row';
    pal.classList.toggle('row', row);
    pal.hidden = false; btn.setAttribute('aria-expanded', 'true');
    if (getComputedStyle(pal).position === 'fixed') {   // small screens: under the button (beside it when the bar stands upright), kept on screen
      if (row) { pal.style.left = Math.max(8, Math.min(innerWidth - pal.offsetWidth - 8, r.left)) + 'px'; pal.style.top = (r.bottom + 6) + 'px'; }
      else { pal.style.left = (r.right + 8) + 'px'; pal.style.top = Math.max(8, Math.min(innerHeight - pal.offsetHeight - 8, r.top)) + 'px'; }
    } else {
      pal.style.left = (row ? r.left - br.left : br.width + 6) + 'px';
      pal.style.top = (row ? br.height + 6 : r.top - br.top) + 'px';
    }
  }
  function closePal() { const pal = $('#inkPal'); if (pal) pal.hidden = true; $$('#inkbar [aria-haspopup]').forEach(b => b.setAttribute('aria-expanded', 'false')); }
  // the how-to line appears once per tool as a short message at the bottom, then fades — it never stays over the text
  const shown = {};
  function setTool(k) {
    tool = k; if (k !== 'select') P.open = true;
    closePop(); closePal(); syncBar();
    const t = TOOLS.find(x => x.k === k);
    if (k !== 'select' && !shown[k] && ctx.toast) { shown[k] = 1; ctx.toast(`${t.n} — ${t.hint}`); }
  }

  /* ---------- painting ---------- */
  function layer(para) {
    let L = $(':scope > .ink-layer', para);
    if (!L) { L = document.createElement('div'); L.className = 'ink-layer'; L.innerHTML = '<svg class="ink-svg"></svg>'; para.appendChild(L); }
    // a paragraph with pen marks is always drawn: style.js skips paragraphs far from the screen, and a mark may reach past its own
    para.classList.add('inked');
    return L;
  }
  const paraEl = pid => R().querySelector(`.para[data-pid="${pid}"]`);
  const wordEl = key => { const i = key.lastIndexOf(':'); return R().querySelector(`.s[data-sid="${CSS.escape(key.slice(0, i))}"] .w[data-i="${key.slice(i + 1)}"]`); };
  function pathD(pts) {
    if (!pts.length) return '';
    // one press = a dot (round caps make it a circle of the pen width)
    if (pts.length === 1) return `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}h.01`;
    if (pts.length < 3) return 'M' + pts.map(p => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L');
    let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
    for (let i = 1; i < pts.length - 1; i++) { const mx = (pts[i][0] + pts[i + 1][0]) / 2, my = (pts[i][1] + pts[i + 1][1]) / 2; d += ` Q${pts[i][0].toFixed(1)} ${pts[i][1].toFixed(1)} ${mx.toFixed(1)} ${my.toFixed(1)}`; }
    const l = pts[pts.length - 1]; return d + ` L${l[0].toFixed(1)} ${l[1].toFixed(1)}`;
  }
  // the line under the pen: the finished curve is kept as text and only its newest piece is added at each move, so a long
  // line costs the same at its end as at its start (pathD writes the whole line again, which grows with every point)
  function livePath(G) {
    const pts = G.pts, n = pts.length, f = v => v.toFixed(1);
    if (n < 3) return pathD(pts);
    if (!G.d) G.d = `M${f(pts[0][0])} ${f(pts[0][1])}`, G.di = 1;
    for (; G.di < n - 1; G.di++) { const a = pts[G.di], b = pts[G.di + 1]; G.d += ` Q${f(a[0])} ${f(a[1])} ${f((a[0] + b[0]) / 2)} ${f((a[1] + b[1]) / 2)}`; }
    const l = pts[n - 1]; return G.d + ` L${f(l[0])} ${f(l[1])}`;
  }
  const toPx = (s, para, fs) => s.p.map(([x, y]) => [x * para.clientWidth, y * fs]);
  function notePos(n, para, fs) {
    if (n.sid != null && n.wi != null) {
      const w = wordEl(n.sid + ':' + n.wi);
      if (w && para.contains(w)) { const r = w.getBoundingClientRect(), pr = org(para, r.left, r.top); return [r.right - pr.left + 2, r.top - pr.top - 14]; }
    }
    return [n.x * para.clientWidth, n.y * fs];
  }
  function notePara(n) {
    if (n.sid != null && n.wi != null) { const w = wordEl(n.sid + ':' + n.wi); if (w) return w.closest('.para'); }
    return paraEl(n.pid);
  }
  function paint() {
    const r = R(); if (!r) return;
    const d = ink(), has = !!(d && r.querySelector('.para'));
    const dock = $('#inkdock'); if (dock) dock.hidden = !has;
    const was = $$('.para.inked', r);
    $$('.ink-layer', r).forEach(e => e.remove());
    $$('.w[data-mk]', r).forEach(w => { w.removeAttribute('data-mk'); w.style.backgroundImage = ''; w.style.textDecoration = ''; });
    if (has) draw();
    was.forEach(p => { if (!p.querySelector(':scope > .ink-layer')) p.classList.remove('inked'); });
  }
  function draw() {
    const r = R(), d = ink(), fs = fsPx();
    // text markup
    const acc = new Map();
    d.marks.forEach(m => m.k.forEach(key => {
      const w = wordEl(key); if (!w) return;
      const a = acc.get(w) || { hl: [], ul: null, st: null, ids: [] }; acc.set(w, a);
      if (m.t === 'hl') a.hl.push(m.c); else a[m.t] = m.c; a.ids.push(m.id);
    }));
    acc.forEach((a, w) => {
      w.dataset.mk = a.ids.join(' ');
      if (a.hl.length) w.style.backgroundImage = a.hl.map(c => `linear-gradient(${tint(c, .5)},${tint(c, .5)})`).join(',');
      const lines = [a.ul && 'underline', a.st && 'line-through'].filter(Boolean);
      if (lines.length) w.style.textDecoration = `${lines.join(' ')} ${a.ul || a.st} 2px`;
    });
    // strokes
    d.strokes.forEach(s => {
      const para = paraEl(s.pid); if (!para) return;
      const L = layer(para), sv = $('svg', L);
      sv.insertAdjacentHTML('beforeend', `<path data-ink="s:${s.id}" d="${pathD(toPx(s, para, fs))}" stroke="${s.c}" stroke-width="${s.w}" stroke-opacity="${s.o == null ? 1 : s.o}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
    });
    // sticky notes
    d.notes.forEach(n => {
      const para = notePara(n); if (!para) return;
      const [x, y] = notePos(n, para, fs);
      layer(para).insertAdjacentHTML('beforeend', `<button class="ink-note${n.t ? '' : ' empty'}" data-ink="n:${n.id}" style="left:${x}px;top:${y}px;--c:${n.c}" title="${esc(n.t || '빈 메모')}" aria-label="메모: ${esc((n.t || '비어 있음').slice(0, 60))}">${ICON.note}</button>`);
    });
    // text boxes
    d.texts = d.texts.filter(t => t.t.trim() || t.id === fresh);
    d.texts.forEach(t => {
      const para = paraEl(t.pid); if (!para) return;
      layer(para).insertAdjacentHTML('beforeend', `<div class="ink-text" data-ink="t:${t.id}" style="left:${t.x * para.clientWidth}px;top:${t.y * fs}px;color:${t.c}"><span class="grip" title="끌어서 옮기기" aria-hidden="true">⠿</span><span class="tx" contenteditable="true" spellcheck="false" role="textbox" aria-label="텍스트 상자">${esc(t.t)}</span></div>`);
    });
  }
  function schedulePaint() { cancelAnimationFrame(raf); raf = requestAnimationFrame(paint); }

  /* ---------- hit testing ---------- */
  function findItem(el) {
    const h = el && el.closest && el.closest('[data-ink]'); if (!h) return null;
    const [t, id] = h.dataset.ink.split(':'), d = ink();
    const list = { s: d.strokes, n: d.notes, t: d.texts }[t];
    return { t, id, el: h, list, item: list.find(x => x.id === id) };
  }
  function nearestPara(y, x) {
    // in the page view the pages sit side by side: only the parts of paragraphs near x (on the page being read) count
    const paged = x != null && document.body.classList.contains('paged');
    let best = null, bd = 1e9;
    $$('.para', R()).forEach(p => {
      for (const r of paged ? p.getClientRects() : [p.getBoundingClientRect()]) {
        const dd = (y < r.top ? r.top - y : y > r.bottom ? y - r.bottom : 0) + (paged ? 4 * Math.max(r.left - x, 0, x - r.right) : 0);
        if (dd < bd) { bd = dd; best = p; }
      }
    });
    return best;
  }
  // where a paragraph's own drawing area begins on screen. In the page view a paragraph may run over two pages; a point on
  // its later part is then measured as if the paragraph were one piece, from where it begins
  function org(para, x, y) {
    const rs = para.getClientRects(); if (rs.length < 2) return para.getBoundingClientRect();
    let off = 0, best = rs[0], bo = 0, bd = Infinity;
    for (const b of rs) {
      const d = 4 * Math.max(b.left - x, 0, x - b.right) + Math.max(b.top - y, 0, y - b.bottom);
      if (d < bd) { bd = d; best = b; bo = off; }
      off += b.height;
    }
    return { left: best.left, top: best.top - bo };
  }
  const keyOf = w => w.closest('.s').dataset.sid + ':' + w.dataset.i;
  const wordAt = (x, y) => { const el = document.elementFromPoint(x, y); return el && el.closest && el.closest('#reader .w'); };

  /* ---------- pointer gestures ---------- */
  function onDown(e) {
    if (!ink() || (e.button != null && e.button !== 0)) return;
    const it = findItem(e.target);
    if (it && tool !== 'erase') {
      if (it.t === 'n') { e.preventDefault(); g = { type: 'drag', it, x0: e.clientX, y0: e.clientY, moved: false, pid: e.pointerId }; capture(e); return; }
      if (it.t === 't') { if (e.target.closest('.grip')) { e.preventDefault(); g = { type: 'drag', it, x0: e.clientX, y0: e.clientY, moved: false, pid: e.pointerId }; capture(e); } return; }
    }
    if (tool === 'select' || !P.open) return;
    const para = e.target.closest('.para') || nearestPara(e.clientY, e.clientX);
    if (MARK[tool]) {
      const w = e.target.closest('.w') || wordAt(e.clientX, e.clientY); if (!w) return;
      e.preventDefault(); const all = $$('.w', R());
      g = { type: 'mark', all, a: all.indexOf(w), b: all.indexOf(w) }; preview(); capture(e); return;
    }
    if (tool === 'pen' && para) {
      e.preventDefault(); const r = org(para, e.clientX, e.clientY);
      const L = layer(para), sv = $('svg', L);
      sv.insertAdjacentHTML('beforeend', `<path class="live" stroke="${P.c.pen}" stroke-width="${P.w}" stroke-opacity="${P.o}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
      g = { type: 'pen', para, r, pts: [[e.clientX - r.left, e.clientY - r.top]], path: sv.lastElementChild, d: '' };
      g.path.setAttribute('d', pathD(g.pts));   // ink appears the moment the button goes down
      capture(e); return;
    }
    if (tool === 'erase') { e.preventDefault(); g = { type: 'erase', snapped: false, changed: false }; eraseAt(e.clientX, e.clientY); capture(e); return; }
    if ((tool === 'note' || tool === 'text') && para) {
      lastAct = Date.now();
      e.preventDefault(); snap();
      const r = org(para, e.clientX, e.clientY), fs = fsPx(), d = ink();
      if (tool === 'note') {
        const w = e.target.closest('.w'), n = { id: uid(), t: '', c: P.c.note };
        if (w) Object.assign(n, { sid: w.closest('.s').dataset.sid, wi: +w.dataset.i });
        else Object.assign(n, { pid: +para.dataset.pid, x: (e.clientX - r.left) / para.clientWidth, y: (e.clientY - r.top - 12) / fs });
        d.notes.push(n); tool = 'select'; commit(); openPop(n.id);
      } else {
        const t = { id: uid(), pid: +para.dataset.pid, x: (e.clientX - r.left) / para.clientWidth, y: (e.clientY - r.top - fs * .7) / fs, t: '', c: P.c.text };
        d.texts.push(t); fresh = t.id; tool = 'select'; commit();
        const tx = $(`[data-ink="t:${t.id}"] .tx`, R()); tx && tx.focus();
      }
    }
  }
  function capture(e) { try { e.target.setPointerCapture && R().setPointerCapture(e.pointerId); } catch (x) { } }
  function onMove(e) {
    if (!g) return;
    if (g.type === 'mark') { const w = wordAt(e.clientX, e.clientY); if (w) { const i = g.all.indexOf(w); if (i >= 0 && i !== g.b) { g.b = i; preview(); } } }
    else if (g.type === 'pen') { const p = [e.clientX - g.r.left, e.clientY - g.r.top], l = g.pts[g.pts.length - 1]; if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 1.5) { g.pts.push(p); g.path.setAttribute('d', livePath(g)); } }
    else if (g.type === 'erase') eraseAt(e.clientX, e.clientY);
    else if (g.type === 'drag') {
      const dx = e.clientX - g.x0, dy = e.clientY - g.y0;
      if (!g.moved && Math.hypot(dx, dy) > 4) { g.moved = true; snap(); }
      if (g.moved) { g.it.el.style.transform = `translate(${dx}px,${dy}px)`; }
    }
  }
  function onUp(e) {
    if (!g) return; const G = g; g = null; lastAct = Date.now();
    const d = ink();
    if (G.type === 'mark') {
      $$('.ink-pre', R()).forEach(w => w.classList.remove('ink-pre'));
      const [a, b] = [Math.min(G.a, G.b), Math.max(G.a, G.b)];
      const keys = G.all.slice(a, b + 1).map(keyOf);
      const same = keys.length === 1 && d.marks.find(m => m.t === tool && m.c === P.c[tool] && m.k.includes(keys[0]));
      snap();
      if (same) { same.k = same.k.filter(k => k !== keys[0]); if (!same.k.length) d.marks.splice(d.marks.indexOf(same), 1); }
      else d.marks.push({ id: uid(), t: tool, c: P.c[tool], k: keys });
      commit();
    } else if (G.type === 'pen') {
      const fs = fsPx(), W = G.para.clientWidth;   // a press without movement is kept too: it is a dot
      const s = { id: uid(), pid: +G.para.dataset.pid, c: P.c.pen, w: P.w, o: P.o, p: G.pts.map(([x, y]) => [+(x / W).toFixed(4), +(y / fs).toFixed(3)]) };
      snap(); d.strokes.push(s);
      // the line drawn is already where it belongs: it becomes the stored stroke as it is, without drawing every mark again
      if (G.path.isConnected) { G.path.classList.remove('live'); G.path.removeAttribute('class'); G.path.setAttribute('data-ink', 's:' + s.id); G.path.setAttribute('d', pathD(toPx(s, G.para, fs))); commit(false); }
      else commit();
    } else if (G.type === 'erase') { if (G.changed) commit(false); }   // what was rubbed out is already off the screen
    else if (G.type === 'drag') {
      const { it } = G;
      if (!G.moved) { if (it.t === 'n') openPop(it.id); return; }
      const box = it.el.getBoundingClientRect(), para = nearestPara(e.clientY, e.clientX), r = org(para, box.left, box.top), fs = fsPx();
      const x = (box.left - r.left) / para.clientWidth, y = (box.top - r.top) / fs;
      const o = it.item; delete o.sid; delete o.wi; Object.assign(o, { pid: +para.dataset.pid, x, y });
      if (it.t === 'n') o.y = (box.top - r.top) / fs;
      commit();
    }
  }
  function preview() {
    $$('.ink-pre', R()).forEach(w => w.classList.remove('ink-pre'));
    const [a, b] = [Math.min(g.a, g.b), Math.max(g.a, g.b)];
    document.documentElement.style.setProperty('--ink-pre', P.c[tool]);
    document.documentElement.dataset.inkPre = tool;
    g.all.slice(a, b + 1).forEach(w => w.classList.add('ink-pre'));
  }
  function eraseAt(x, y) {
    const d = ink(), el = document.elementFromPoint(x, y); if (!el) return;
    const kill = fn => { if (!g.snapped) { snap(); g.snapped = true; } fn(); g.changed = true; };
    const it = findItem(el);
    if (it && it.item) { kill(() => it.list.splice(it.list.indexOf(it.item), 1)); it.el.remove(); return; }
    const w = el.closest('.w[data-mk]');
    if (w) { const ids = w.dataset.mk.split(' '); kill(() => { d.marks = d.marks.filter(m => !ids.includes(m.id)); ctx.proj().ink.marks = d.marks; }); w.removeAttribute('data-mk'); w.style.backgroundImage = ''; w.style.textDecoration = ''; schedulePaint(); return; }
    // strokes: geometric hit test, generous radius for fingers
    const para = el.closest('.para') || nearestPara(y, x); if (!para) return;
    const r = org(para, x, y), fs = fsPx(), px = x - r.left, py = y - r.top;
    const hit = d.strokes.filter(s => s.pid === +para.dataset.pid && toPx(s, para, fs).some((p, i, a) => segDist(px, py, p, a[i + 1] || p) <= Math.max(10, s.w / 2 + 6)));
    if (hit.length) { kill(() => { d.strokes = d.strokes.filter(s => !hit.includes(s)); ctx.proj().ink.strokes = d.strokes; }); hit.forEach(s => { const pe = $(`[data-ink="s:${s.id}"]`, para); pe && pe.remove(); }); }
  }
  function segDist(x, y, a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
    return Math.hypot(x - (a[0] + t * dx), y - (a[1] + t * dy));
  }

  /* ---------- sticky-note popover ---------- */
  function openPop(id) {
    closePop();
    const n = ink().notes.find(x => x.id === id); if (!n) return;
    const pin = $(`[data-ink="n:${id}"]`, R()); if (!pin) return;
    snap();
    const ctxText = n.sid ? ((ctx.doc().sentences.find(s => s.id === n.sid) || {}).text || '') : '';
    pop = document.createElement('div'); pop.className = 'ink-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '메모');
    pop.innerHTML = `<div class="ink-pop-h"><b>메모</b><span class="ink-cols">${COLORS.slice(0, 6).map(c => `<button data-nc="${c}" style="--c:${c}" aria-pressed="${n.c === c}" aria-label="메모 색 ${c}"></button>`).join('')}</span>
      <button data-pa="del" class="pa" title="메모 삭제">삭제</button><button data-pa="close" class="pa" aria-label="닫기">✕</button></div>
      <textarea placeholder="생각, 질문, 연결되는 내용…">${esc(n.t)}</textarea>${ctxText ? `<small>“${esc(ctxText.slice(0, 120))}${ctxText.length > 120 ? '…' : ''}”</small>` : ''}`;
    document.body.appendChild(pop);
    const r = pin.getBoundingClientRect(), W = Math.min(300, innerWidth - 16);
    pop.style.width = W + 'px';
    pop.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.right + 8)) + 'px';
    pop.style.top = Math.max(8, Math.min(innerHeight - 220, r.top - 6)) + 'px';
    const ta = $('textarea', pop);
    ta.addEventListener('input', () => { n.t = ta.value; pin.classList.toggle('empty', !n.t); pin.title = n.t || '빈 메모'; ctx.touch(); });
    pop.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.nc) { n.c = b.dataset.nc; P.c.note = n.c; savePrefs(); pin.style.setProperty('--c', n.c); $$('[data-nc]', pop).forEach(x => x.setAttribute('aria-pressed', x === b)); ctx.touch(); }
      if (b.dataset.pa === 'del') { const d = ink(); d.notes.splice(d.notes.indexOf(n), 1); closePop(true); commit(); }
      if (b.dataset.pa === 'close') closePop();
    });
    setTimeout(() => ta.focus(), 0);
  }
  function closePop(keep) {
    if (!pop) return; pop.remove(); pop = null;
    if (!keep) { const d = ink(); if (d) { const before = d.notes.length; d.notes = d.notes.filter(n => n.t.trim()); ctx.proj().ink.notes = d.notes; if (d.notes.length !== before) commit(); else syncBar(); } }
  }

  /* ---------- text boxes ---------- */
  function onText(e) {
    const it = findItem(e.target); if (!it || it.t !== 't' || !it.item) return;
    if (e.type === 'focusin' && it.item.t.trim()) snap();
    if (e.type === 'input') { it.item.t = e.target.textContent; ctx.touch(); }
    if (e.type === 'focusout' && !it.item.t.trim()) { it.list.splice(it.list.indexOf(it.item), 1); commit(); }
  }

  /* ---------- keys ---------- */
  function onKey(e) {
    if (!ink() || !$('#dlg').hidden) return;
    const t = e.target;
    if (t.closest && t.closest('input,textarea,select,[contenteditable="true"]')) { if (e.key === 'Escape' && t.closest('.ink-pop,.ink-text')) { t.blur(); closePop(); } return; }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey) {
      if (k === 'z' && !e.shiftKey) { e.preventDefault(); e.stopImmediatePropagation(); undo(); }
      else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); e.stopImmediatePropagation(); redo(); }
      return;
    }
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    const tl = TOOLS.find(x => x.key === k);
    if (tl) { e.preventDefault(); e.stopImmediatePropagation(); setTool(tool === tl.k && tl.k !== 'select' ? 'select' : tl.k); }
    else if (e.key === 'Escape' && (tool !== 'select' || pop)) { e.stopImmediatePropagation(); closePop(); setTool('select'); }
  }

  /* ---------- export ---------- */
  function markdown() {
    const d = ink(), doc = ctx.doc(); if (!d || !doc) return [];
    const order = new Map(doc.sentences.map((s, i) => [s.id, i])), sent = id => doc.sentences.find(s => s.id === id);
    const wordsText = keys => { let last = null; return keys.map(k => { const i = k.lastIndexOf(':'), sid = k.slice(0, i), s = sent(sid), w = s && s.words[+k.slice(i + 1)]; if (!w) return ''; const gap = w.sp || (last !== null && last !== sid); last = sid; return (gap ? ' ' : '') + w.t; }).join('').replace(/\s+/g, ' ').trim(); };
    const pos = k => { const i = k.lastIndexOf(':'); return (order.get(k.slice(0, i)) || 0) * 1000 + +k.slice(i + 1); };
    const out = [];
    const marks = d.marks.filter(m => m.k.length).sort((a, b) => pos(a.k[0]) - pos(b.k[0]));
    if (marks.length) { out.push('## 표시한 부분', ''); marks.forEach(m => out.push(`- ${({ hl: '형광펜', ul: '밑줄', st: '취소선' })[m.t]}: “${wordsText(m.k)}”`)); out.push(''); }
    const notes = d.notes.filter(n => n.t.trim());
    if (notes.length) { out.push('## 메모', ''); notes.forEach(n => { const s = n.sid && sent(n.sid); out.push(`- ${n.t.trim().replace(/\n/g, ' ')}${s ? `\n  > ${s.text}` : ''}`); }); out.push(''); }
    const texts = d.texts.filter(t => t.t.trim());
    if (texts.length) { out.push('## 텍스트 상자', ''); texts.forEach(t => out.push(`- ${t.t.trim()} (문단 ${t.pid + 1})`)); out.push(''); }
    if (d.strokes.length) out.push(`_펜 필기 ${d.strokes.length}개는 LinguaVec 파일(.lv)에 저장되어 있습니다._`, '');
    return out;
  }

  /* ---------- migration of the old per-sentence highlighter and memo ---------- */
  function migrate(p, doc) {
    if (!p || !doc || !p.ann) return;
    p.ink = p.ink || {}; ['marks', 'strokes', 'notes', 'texts'].forEach(k => p.ink[k] = p.ink[k] || []);
    const HL = { yellow: '#ffd400', green: '#7ed957', blue: '#5cb8ff', pink: '#ff7eb6' };
    Object.entries(p.ann).forEach(([key, a]) => {
      const i = key.indexOf(':'), sid = i < 0 ? key : key.slice(0, i), s = doc.sentences.find(x => x.id === sid); if (!s || !a) return;
      if (HL[a.hl]) { p.ink.marks.push({ id: uid(), t: 'hl', c: HL[a.hl], k: i < 0 ? s.words.map((w, j) => sid + ':' + j) : [key] }); delete a.hl; }
      if (a.memo && i < 0) { p.ink.notes.push({ id: uid(), sid, wi: Math.max(0, s.words.length - 1), t: a.memo, c: '#ffd400' }); delete a.memo; }
    });
  }

  /* ---------- public ---------- */
  window.LVInk = {
    init(c) {
      ctx = c; buildBar(); syncBar(); paint();
      const r = R();
      r.addEventListener('pointerdown', onDown);
      r.addEventListener('pointermove', onMove);
      r.addEventListener('pointerup', onUp); r.addEventListener('pointercancel', onUp);
      r.addEventListener('focusin', onText); r.addEventListener('focusout', onText); r.addEventListener('input', onText);
      document.addEventListener('keydown', onKey, true);
      document.addEventListener('pointerdown', e => { if (pop && !pop.contains(e.target) && !e.target.closest('.ink-note')) closePop(); }, true);
      if (window.ResizeObserver) new ResizeObserver(schedulePaint).observe(r);
      $('#readerWrap').addEventListener('scroll', () => { if (pop) closePop(); }, { passive: true });
    },
    reset() { undoS = []; redoS = []; closePop(true); tool = 'select'; syncBar(); },
    paint, migrate, markdown,
    // the reader's own click handling (select sentence / word) stands aside while an ink tool is active
    swallow(e) { return (P.open && tool !== 'select') || Date.now() - lastAct < 500 || !!(e.target.closest && e.target.closest('.ink-layer')); },
  };
});
