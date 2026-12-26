LV_FILE('frontend/pager.js', function (G) {
  /* LinguaVec Web — frontend/pager.js
   * 페이지 넘김: besides the usual scroll, the text can be read a page at a time and turned sideways.
   *
   *   LVPager.set(on) · on() · turn(±1) · go(page) · reveal(el) · refresh() · reset() · view() · page() · pages()
   *
   * The sheet (#reader) becomes one page high and clips; its content moves into one strip (.pg-flow) laid out in CSS
   * columns, one page per view, the column gap being the two side margins. Turning slides the strip with a transform.
   * Only the pages near the one on screen (two either side) are drawn — the rest of the strip keeps its place but is not
   * painted (visibility), since drawing a whole long text again for every frame of a turn made it stutter (30 ms a frame
   * for 140 pages, 4 ms this way). The window moves along once a turn has come to rest. Nothing in the text changes, so
   * selecting, colours, translations and the pen work as in the scroll view.
   * A swipe (finger, pen, mouse drag, trackpad) moves the pages with the hand; on release a spring settles on the next
   * page, the previous one or back where it was — at most one page per swipe, and a quick flick is enough. Past the first
   * or last page the text follows less and less and springs back. Keys (in app.js), the side arrows and the page bar
   * turn pages too; the app asks reveal(el) to bring a selected sentence's page into view.
   * Pictures stay whole. A table starts where the text before it ends and goes on over the next pages, cut between rows,
   * with its heading row again on each page, so no page is left half empty; one wider than the page slides sideways
   * under the hand. */
  const $ = (s, r = document) => r.querySelector(s);
  const R = () => $('#reader'), W = () => $('#readerWrap');
  const F = () => { const r = R(), f = r && r.firstElementChild; return f && f.classList.contains('pg-flow') ? f : null; };
  const RM = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  let on = false, x = 0, v = 0, target = 0, raf = 0, last = 0, stepW = 1, pages = 1, maxX = 0, gap = 0, pad = [0, 0, 0, 0];
  let anchor = null, nav = null, dg = null, wh = null, dragged = 0, queued = 0, inited = false, dirty = false, mo = null;
  let ranges = [], win = null, findAll = false, barW = 0;

  /* ---------- the spring ----------
     response 0.42 s, damping ratio 0.82: it arrives quickly and gives a hint of overshoot before resting, as iOS pages do.
     A release carries the hand's speed into the spring, so a flick feels thrown and a slow drag eases in. */
  const RESP = 0.42, DAMP = 0.82, K = (2 * Math.PI / RESP) ** 2, C = 4 * Math.PI * DAMP / RESP;
  function springTo(t, v0) {
    target = t; if (v0 != null) v = v0;
    if (RM()) { stop(); v = 0; x = t; render(); settle(); return; }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
  }
  function tick(now) {
    let dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
    while (dt > 0) { const h = Math.min(dt, 1 / 240); v += (-K * (x - target) - C * v) * h; x += v * h; dt -= h; }
    if (Math.abs(x - target) < 0.35 && Math.abs(v) < 6) { x = target; v = 0; raf = 0; render(); settle(); return; }
    render(); raf = requestAnimationFrame(tick);
  }
  function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; }
  // past an edge the text follows the hand less and less (the iOS rubber band)
  const rubber = (d, dim) => Math.sign(d) * (1 - 1 / (Math.abs(d) * 0.55 / dim + 1)) * dim;
  function bound(raw, p0) {
    const lo = Math.max(0, (p0 - 1) * stepW), hi = Math.min(maxX, (p0 + 1) * stepW);
    return raw < lo ? lo + rubber(raw - lo, stepW) : raw > hi ? hi + rubber(raw - hi, stepW) : raw;
  }
  function render() {
    const f = F(); if (!f) return;
    f.style.transform = `translate3d(${(-x).toFixed(2)}px,0,0)`;
    progress(x / stepW);
  }
  const pageNow = () => Math.max(0, Math.min(pages - 1, Math.round(x / stepW)));

  /* ---------- the pages that are drawn ---------- */
  // the pages each block of the strip lies on (measured once per layout: it does not change while turning)
  function measure() {
    const f = F(); ranges = []; if (!f) return;
    const fr = f.getBoundingClientRect();
    for (const e of f.children) {
      let lo = 1e9, hi = -1;
      for (const b of e.getClientRects()) { const p = Math.floor((b.left + b.width / 2 - fr.left) / stepW); if (p < lo) lo = p; if (p > hi) hi = p; }
      ranges.push(hi < 0 ? null : [lo, hi]);
    }
  }
  // draw the pages c−2 … c+2 only (or everything while the browser's find is in use)
  function applyWindow(c) {
    const f = F(); if (!f) return;
    const kids = f.children; if (ranges.length !== kids.length) measure();
    win = c; const lo = c - 2, hi = c + 2;
    for (let i = 0; i < kids.length; i++) {
      const r = ranges[i], far = !findAll && !!r && (r[1] < lo || r[0] > hi);
      if (kids[i].classList.contains('pg-far') !== far) kids[i].classList.toggle('pg-far', far);
    }
  }
  function showAll() { const f = F(); if (f) for (const e of f.querySelectorAll(':scope > .pg-far')) e.classList.remove('pg-far'); }
  // the reader turned a page themself: the browser's find (which needs every page drawn) is over
  function userMoved() { if (findAll) { findAll = false; win = null; } }

  /* ---------- turning ---------- */
  function glide(p, v0) {
    if (!on) return;
    p = Math.max(0, Math.min(pages - 1, p));
    const from = x / stepW;
    if (Math.abs(p - from) > 1.5) {
      // a long way (Home / End, the page bar, a sentence far off): the pages between are not drawn, so the sheet comes in
      // from just beside the target instead of flying past blank pages
      const dir = Math.sign(p - from);
      stop(); applyWindow(p); x = (p - dir * 0.6) * stepW; v0 = dir * 900; render();
    } else if (win == null || Math.abs(p - win) > 1) applyWindow(p);
    springTo(p * stepW, v0);
  }
  function go(p) { userMoved(); glide(p); }
  function turn(d) {
    if (!on) return; userMoved();
    const p = Math.round(target / stepW) + d;
    if (p < 0 || p > pages - 1) { springTo(target, (v || 0) + d * 1100); return; }   // the first or last page: a small bump
    glide(p);
  }
  function release(vel, p0) {
    const d = x / stepW - p0;
    const dir = Math.abs(vel) > 320 ? Math.sign(vel) : Math.abs(d) > 0.45 ? Math.sign(d) : 0;
    glide(p0 + dir, vel);
  }
  function settle() {
    anchor = firstPlace() || anchor;
    const p = pageNow(); if (p !== win) applyWindow(p);
    progress(x / stepW);
    document.dispatchEvent(new CustomEvent('lvpage', { detail: { page: p, pages } }));
    if (dirty) { dirty = false; refresh(); }
  }

  /* ---------- where things are ----------
     A place in the text is a sentence and a number of characters into it, so it survives a new layout (other letters,
     another width) and even a fresh render. The page on screen is remembered by the place at its first line — not by
     the sentence, which may have begun on the page before. */
  const sidEl = sid => sid && R().querySelector(`.s[data-sid="${CSS.escape(sid)}"]`);
  // the page a box is on, by its middle (a paragraph may reach a little past its column, e.g. the 문단 highlight margins)
  const pageAt = b => { const f = F(); return f ? Math.max(0, Math.min(pages - 1, Math.floor((b.left + b.width / 2 - f.getBoundingClientRect().left) / stepW))) : 0; };
  // how to tell the page of el's boxes. A cell of a table wider than the page lies, on screen, past the page's right edge
  // (or, the table slid, past its left) — over the next page or the one before — so its page is told by its row, which
  // starts at the page's left edge once the slide is put back (a row is not cut between pages, unless it alone is taller
  // than one)
  function pager(el) {
    const tw = el && el.closest && el.closest('.pg-pan'), row = tw && el.closest('tr'), rs = row ? [...row.getClientRects()] : [];
    if (!rs.length) return pageAt;
    const P = pans.get(tw), sh = P ? P.p : 0;
    return b => { const m = (b.top + b.bottom) / 2, q = rs.find(r => m >= r.top - 1 && m <= r.bottom + 1) || rs[0]; return pageAt({ left: q.left + sh, width: 2 }); };
  }
  // the page a text element starts on, and every page it lies on
  function pageOf(el) { const b = el && ((el.getClientRects && el.getClientRects()[0]) || el.getBoundingClientRect()); return b ? pager(el)(b) : 0; }
  const pagesOf = el => [...el.getClientRects()].map(pager(el));
  // the first text of sentence s that passes test(box), as a place (worked out from the layout, not from what is under a
  // point of the screen, which an open menu may cover)
  function placeIn(s, test, strict) {
    const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT), rg = document.createRange(); let off = 0, n;
    while ((n = tw.nextNode())) {
      if (n.data.trim()) { rg.selectNodeContents(n); const b = rg.getClientRects()[0]; if (b && test(b)) return { sid: s.dataset.sid, off }; }
      off += n.data.length;
    }
    return strict ? null : { sid: s.dataset.sid, off: 0 };
  }
  // the box of the character at a place (a place may also be a block of the strip with no sentence in it: a figure)
  function placeRect(a) {
    if (a && a.bi != null) { const host = F() || R(), e = host && host.children[a.bi]; return e ? e.getClientRects()[0] || null : null; }
    const s = a && sidEl(a.sid); if (!s) return null;
    const tw = document.createTreeWalker(s, NodeFilter.SHOW_TEXT); let left = a.off, n;
    while ((n = tw.nextNode())) {
      if (left < n.data.length) { const rg = document.createRange(); rg.setStart(n, left); rg.setEnd(n, left + 1); const b = rg.getClientRects()[0]; if (b) return b; break; }
      left -= n.data.length;
    }
    return s.getClientRects()[0] || null;
  }
  const pageOfPlace = a => { const b = placeRect(a); return b ? pager(a && a.sid ? sidEl(a.sid) : null)(b) : null; };
  // the place at the first line of the page on screen
  function firstPlace() {
    const f = F(); if (!f || !on) return null;
    const p = pageNow(), kids = f.children; if (ranges.length !== kids.length) measure();
    for (let i = 0; i < kids.length; i++) {
      const rg = ranges[i]; if (!rg || rg[1] < p) continue; if (rg[0] > p) break;
      for (const s of kids[i].querySelectorAll('.s')) {
        const ps = pagesOf(s); if (!ps.length || Math.max(...ps) < p) continue;
        const pf = pager(s);
        return Math.min(...ps) > p ? { bi: i } : placeIn(s, b => pf(b) >= p);
      }
      return { bi: i };   // a figure or table opens the page
    }
    return null;
  }
  /* In the scroll view the reading line is where the app brings a chosen sentence: the top of the scrolling area plus the
     sentences' scroll margin (clear of the key row, and of the bar on phones). Leaving the pages puts the page's first line
     there, and coming back takes the line there, so going back and forth stays on the same page. */
  const wrapScrolls = w => w.scrollHeight > w.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(w).overflowY);
  function readingLine() {
    const w = W(), s = R().querySelector('.s');
    return (wrapScrolls(w) ? w.getBoundingClientRect().top : 0) + (s ? parseFloat(getComputedStyle(s).scrollMarginTop) || 0 : 0);
  }
  function topPlaceScroll() {
    // the first line whose middle is below (just above) the reading line: the line before it ends right on the reading line
    const y = readingLine() - 4, below = b => (b.top + b.bottom) / 2 > y;
    for (const s of R().querySelectorAll('.s')) {
      if (s.getBoundingClientRect().bottom <= y) continue;
      const a = placeIn(s, below, true); if (a) return a;
    }
    return null;
  }
  function scrollToPlace(a) {
    const w = W(), s = a && (a.bi != null ? R().children[a.bi] : sidEl(a.sid)); if (!s) { w.scrollTop = 0; return; }
    s.scrollIntoView({ block: 'start', behavior: 'instant' });
    const b = placeRect(a), dy = b ? b.top - readingLine() : 0;
    if (Math.abs(dy) > 2) { if (wrapScrolls(w)) w.scrollTop += dy; else window.scrollBy({ top: dy, behavior: 'instant' }); }
  }
  // the app chose a sentence: if no part of it is on the page, turn to where it begins
  function reveal(el) {
    if (!on || !el) return;
    const at = Math.round(target / stepW);
    if (!pagesOf(el).includes(at)) go(pageOf(el));
    uncover(el); panTo(el);
  }
  /* On a phone the analysis panel is a sheet over the bottom of the screen. Folded, it is a slim bar the page stops above;
     open, it covers the lower part of the page, and the page can then be pushed up (a vertical swipe) to read what is under
     it — and is pushed up by itself when the chosen sentence would be under it. */
  function panel() {
    const ins = $('#insp');
    return ins && getComputedStyle(ins).position === 'fixed' && ins.getClientRects().length ? ins : null;
  }
  const panelOpen = () => { const ins = panel(); return !!ins && !ins.classList.contains('min'); };
  function uncover(el) {
    const ins = panel(); if (!on || !el || !ins || ins.classList.contains('min')) return;
    const unit = el.closest('.para.cur') || el;   // what is lit: the sentence, or its whole paragraph
    const at = Math.round(target / stepW), pf = pager(unit), bs = [...unit.getClientRects()].filter(b => pf(b) === at); if (!bs.length) return;
    const top = Math.min(...bs.map(b => b.top)), bot = Math.max(...bs.map(b => b.bottom)), lim = ins.getBoundingClientRect().top - 16;
    let dy = 0;
    if (bot > lim) dy = Math.min(bot - lim, top - 8);   // up out from under the panel; one too tall keeps its start in view
    else if (top < 8) dy = top - 48;
    if (Math.abs(dy) > 2) window.scrollBy({ top: dy, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  /* ---------- tables wider than the page ----------
     Such a table is cut at the page's edge and slides sideways under the hand — on every page it runs over at once, so
     its columns stay in line from page to page. A swipe on it slides it while it can go that way; once its last (or first)
     column is in view, the next swipe turns the page, as a zoomed-in photo does on a phone. Let go with speed and it
     coasts, slowing down, and bounces softly at its ends. It moves by a transform, so nothing is laid out again. */
  const pans = new WeakMap(), panning = new Set(); let panRaf = 0, panLast = 0;
  const panOf = tw => { let P = pans.get(tw); if (!P) pans.set(tw, P = { tw, p: 0, v: 0, max: 0 }); return P; };
  // how far it can slide, measured afresh when a slide begins: a table can grow wider without a new layout (a chosen
  // sentence's highlight, a translation under a cell). (Its scrollWidth: once it runs over several pages, a table's
  // offsetWidth spans all of them.)
  const panMax = P => { const t = P.tw.firstElementChild; P.max = t ? Math.max(0, Math.ceil(t.scrollWidth - P.tw.clientWidth)) : 0; return P; };
  // can it slide the way the hand moves (dx > 0: the hand goes right, bringing in the columns on the left)
  const canPan = (tw, dx) => { const P = panMax(panOf(tw)); return dx > 0 ? P.p > 0.5 : P.p < P.max - 0.5; };
  function panShow(P) {
    const tw = P.tw, l = P.p > 1, r = P.p < P.max - 1;
    tw.style.setProperty('--pan', (-P.p).toFixed(1) + 'px');
    if (tw.classList.contains('pg-l') !== l) tw.classList.toggle('pg-l', l);   // the soft edge on the side with more columns
    if (tw.classList.contains('pg-r') !== r) tw.classList.toggle('pg-r', r);
  }
  // coasting slows as on iOS (about a second); at an end a soft spring that does not swing brings it back
  const TAU = 0.32, PK = (2 * Math.PI / 0.5) ** 2, PC = 4 * Math.PI / 0.5;
  function panGo(P, v0, to) {
    P.v = v0 || 0; P.to = to;
    if (RM()) { P.p = Math.max(0, Math.min(P.max, to != null ? to : P.p)); P.v = 0; panShow(P); return; }
    panning.add(P); if (!panRaf) { panLast = performance.now(); panRaf = requestAnimationFrame(panTick); }
  }
  function panTick(now) {
    const dt = Math.min(0.05, Math.max(0, (now - panLast) / 1000)); panLast = now;
    for (const P of panning) {
      for (let t = dt; t > 0; t -= 1 / 240) {
        const h = Math.min(t, 1 / 240), e = P.to != null ? P.to : P.p < 0 ? 0 : P.p > P.max ? P.max : null;
        if (e == null) P.v *= Math.exp(-h / TAU); else P.v += (-PK * (P.p - e) - PC * P.v) * h;
        P.p += P.v * h;
      }
      const e = P.to != null ? P.to : Math.max(0, Math.min(P.max, P.p));
      if (Math.abs(P.v) < 8 && Math.abs(P.p - e) < 0.5) { P.p = e; P.v = 0; P.to = null; panning.delete(P); }
      panShow(P);
    }
    panRaf = panning.size ? requestAnimationFrame(panTick) : 0;
  }
  // a cell chosen with the keys (or found) that lies outside the page's edge is slid into view — the whole cell
  function panTo(el) {
    const tw = el && el.closest && el.closest('.pg-pan'), P = tw && panMax(panOf(tw)), row = tw && el.closest('tr'), cell = row && el.closest('td, th');
    const b = cell && cell.getBoundingClientRect();
    if (!P || !P.max || !b) return;
    const m = (b.top + b.bottom) / 2, rs = [...row.getClientRects()], q = rs.find(r => m >= r.top - 1 && m <= r.bottom + 1) || rs[0];
    const l = b.left - q.left, w = tw.clientWidth;   // where it is in the table, from the table's left edge
    if (l >= P.p + 8 && l + b.width <= P.p + w - 8) return;
    panGo(P, 0, Math.max(0, Math.min(P.max, Math.round(b.width > w - 48 ? l - 24 : l < P.p + 8 ? l - 24 : l + b.width - w + 24))));
  }

  /* ---------- pen marks on a paragraph that runs over two pages ----------
     A paragraph's pen marks are one picture, and a picture is not cut between pages: it stays with the paragraph's first
     part. Each later part gets a window onto the same picture (a live copy, so a line being drawn shows there at once),
     shifted to the stretch of the paragraph it covers. */
  let inkN = 0, inkRaf = 0;
  function sliceInk(L) {
    const sv = L.querySelector(':scope > svg.ink-svg'); if (!sv) return;
    const parts = [...L.getClientRects()];
    let html = '';
    if (parts.length > 1) {
      if (!sv.id) sv.id = 'pg-ink-' + (++inkN);
      const W = parts[0].width, H = parts.reduce((s, b) => s + b.height, 0);
      for (let k = 1, off = parts[0].height; k < parts.length; off += parts[k].height, k++)
        html += `<div class="pg-slice" style="top:${off}px;height:${parts[k].height}px"><svg style="top:${-off}px;width:${W}px;height:${H}px"><use href="#${sv.id}" width="${W}" height="${H}"/></svg></div>`;
    }
    if ((L.dataset.pgSlice || '') === html) return;
    L.querySelectorAll(':scope > .pg-slice').forEach(e => e.remove());
    if (html) L.insertAdjacentHTML('beforeend', html);
    if (html) L.dataset.pgSlice = html; else delete L.dataset.pgSlice;
  }
  function sliceAll() {
    inkRaf = 0; const f = F(); if (!on || !f) return;
    f.querySelectorAll('.ink-layer').forEach(sliceInk);
    if (mo) mo.takeRecords();   // our own copies are not a change of the text
  }
  function unslice() {
    const r = R(); if (!r) return;
    r.querySelectorAll('.pg-slice').forEach(e => e.remove());
    r.querySelectorAll('.ink-layer[data-pg-slice]').forEach(L => delete L.dataset.pgSlice);
  }

  /* ---------- the strip ---------- */
  // everything the app put in the sheet goes into the strip (after each fresh render), and back out when paging ends
  function wrap() {
    const r = R(); if (!r) return null;
    let f = F();
    if (f && r.childNodes.length === 1) return f;
    if (!f) { f = document.createElement('div'); f.className = 'pg-flow'; }
    const rest = [...r.childNodes].filter(n => n !== f);
    if (rest.length) f.append(...rest);
    if (f.parentNode !== r) r.prepend(f);
    // pictures are loaded at once, not when their page comes near: each one that arrives late moves every page after it
    for (const im of f.querySelectorAll('img[loading="lazy"]')) im.loading = 'eager';
    if (mo) mo.takeRecords();   // our own moving is not a change of the text
    return f;
  }
  function unwrap() {
    const r = R(), f = F(); if (!r || !f) return; showAll(); unslice();
    for (const tw of f.querySelectorAll('.pg-pan')) { const P = pans.get(tw); if (P) panning.delete(P); pans.delete(tw); tw.style.removeProperty('--pan'); tw.classList.remove('pg-l', 'pg-r'); }
    for (const n of f.querySelectorAll('.pn.pg-seat')) { n.classList.remove('pg-seat'); n.style.removeProperty('translate'); }
    r.append(...f.childNodes); f.remove(); if (mo) mo.takeRecords();
  }
  // a 병렬 mark (insight.js) in a table row cut over two pages is set by the browser from where the row goes on in the next
  // page (over the heading row repeated there), not from its word: such a mark is moved back, by the difference, to just
  // above its word, as everywhere else (bottom .4em into the word's box — .3077em for a 절 mark, 1.3× as large — its own
  // left offset kept)
  function seatMarks(f) {
    for (const n of f.querySelectorAll('.pn.pg-seat')) { n.classList.remove('pg-seat'); n.style.removeProperty('translate'); }
    const ms = [...f.querySelectorAll('tr.pg-cut .pnw > .pn')]; if (!ms.length) return;
    const moves = ms.map(n => {
      const a = n.getBoundingClientRect(), r = n.parentElement.getClientRects()[0], H = n.offsetHeight; if (!r || !H) return null;
      const tx = r.left + (parseFloat(n.style.left) || 0) * H / 1.25 - a.left, ty = r.top + (n.dataset.k === 'clause' ? .246 : .32) * H - a.bottom;
      return Math.abs(tx) > 1 || Math.abs(ty) > 1 ? [n, tx, ty] : null;
    });
    for (const m of moves) if (m) { m[0].classList.add('pg-seat'); m[0].style.translate = `${m[1].toFixed(1)}px ${m[2].toFixed(1)}px`; }
  }

  /* ---------- the layout ---------- */
  function layout() {
    const r = R(), w = W(); if (!r || !w || !on) return;
    const f = wrap();
    if (w.scrollTop) w.scrollTop = 0;
    if (r.scrollLeft || r.scrollTop) r.scrollLeft = r.scrollTop = 0;
    const cs = getComputedStyle(r);
    pad = [parseFloat(cs.paddingTop), parseFloat(cs.paddingRight), parseFloat(cs.paddingBottom), parseFloat(cs.paddingLeft)];
    const rr = r.getBoundingClientRect(), wr = w.getBoundingClientRect();
    // one page is the sheet's width; the strip's column and gap add up to exactly that, since the sheet itself is often a
    // fraction of a pixel wide (351.35) and a step of 351 would let the text creep a little further sideways with every
    // page (50 px by page 180). The column is as wide as the text is in the scroll view, to the browser's own unit (1/64 px),
    // so every line breaks at the same word in both views and switching keeps the same first line.
    const inner = rr.width - (parseFloat(cs.borderLeftWidth) || 0) - (parseFloat(cs.borderRightWidth) || 0);
    stepW = Math.max(1, Math.round(inner));
    const colW = Math.max(60, Math.floor((inner - pad[1] - pad[3]) * 64) / 64);
    gap = stepW - colW;
    if (f.style.width !== colW + 'px') f.style.width = colW + 'px';
    if (f.style.columnGap !== gap + 'px') f.style.columnGap = gap + 'px';
    // the page reaches down to the bottom of the reading area, leaving room for the page bar — on a phone, above the folded
    // analysis panel (open or folded, the page is the same size, so opening it does not lay the pages out again). Measured
    // as if the window were not pushed up (it may be, under an open panel).
    const sy = window.scrollY || 0;
    let bottom = Math.min(wr.bottom + sy, window.visualViewport ? visualViewport.height + visualViewport.offsetTop : innerHeight);
    const ins = panel(), tabs = ins && ins.querySelector('.tabs');
    if (ins) bottom = Math.min(bottom, innerHeight - (tabs ? tabs.getBoundingClientRect().bottom - ins.getBoundingClientRect().top + 1 : 62));
    // (52 px for the page bar under the page; 전체화면 has no bar and says how much to leave in --pgfoot)
    const foot = parseFloat(cs.getPropertyValue('--pgfoot')), h = Math.max(280, Math.floor(bottom - (rr.top + sy) - (foot >= 0 ? foot : 52)));
    r.style.setProperty('--pgh', h + 'px');
    r.style.setProperty('--pgc', Math.max(120, h - pad[0] - pad[2]) + 'px');
    // (everything below is read first and written after, so the long column layout is worked out once, not per figure)
    // a table wider than the page is cut at its edge and slides sideways (see the tables wider than the page, above)
    const tables = new Map([...f.querySelectorAll('.ptable-wrap')].map(tw => [tw, { wide: !!tw.firstElementChild && tw.firstElementChild.scrollWidth > colW + 1 }]));
    const tall = e => [...e.getClientRects()].reduce((s, b) => s + b.height, 0);   // all its pieces, if it is split
    // a caption line just above a figure or table ("표 1-2. …", "그림 3 …") goes to the page the figure is on; and the
    // picture is made no taller than leaves room on one page for the caption and the figure's own label — so a picture is
    // never cut in two. (A table is cut wherever a page ends, between rows: style.js.)
    const pgc = Math.max(120, h - pad[0] - pad[2]);
    const figs = [...f.querySelectorAll(':scope > .para.fig')].map(fg => {
      const c = fg.previousElementSibling, t = c && !c.classList.contains('fig') && (c.textContent || '').trim();
      const cap = !!t && t.length < 140 && /^(?:[<〈《\[]?\s*)(?:표|그림|도표|사진|Table|Fig(?:ure)?\.?)\s*[\dIVX]/i.test(t);
      const fcs = getComputedStyle(fg), box = fg.querySelector('figure') || fg, px = v => parseFloat(v) || 0;
      // a caption or a heading just above keeps to the figure (and a heading above that caption to the caption), so the
      // room has to hold them too
      let capH = 0, k = c, below = fcs, isCap = cap;
      for (let n = 0; k && n < 3 && (isCap || k.classList.contains('h')); n++) {
        const ks = getComputedStyle(k);
        capH += tall(k) + Math.max(px(ks.marginBottom), px(below.marginTop));
        below = ks; k = k.previousElementSibling; isCap = false;
      }
      const label = [...box.children].filter(k => k.tagName !== 'IMG' && !k.classList.contains('ptable-wrap') && !k.querySelector('img'))
        .reduce((s, k) => { const ks = getComputedStyle(k); return s + tall(k) + px(ks.marginTop) + px(ks.marginBottom); }, 0);
      const x = Math.max(120, Math.floor(pgc - capH - label - px(fcs.paddingTop) - px(fcs.paddingBottom) - 10));
      return { fg, c, cap, x };
    });
    // a table row is kept whole on one page — unless it is taller than a quarter of a page (a narrow screen wraps a cell
    // to many lines): one like that would push the table on and leave most of a page empty, so it may go on over the page
    // turn, between two lines, like a row in a word processor. (A row once cut measures a little taller, its cell padding
    // on both pages: the slack keeps a row near the limit from changing back and forth at every new layout.)
    const cut = [...f.querySelectorAll('.ptable > tbody > tr')].map(tr => [tr, tall(tr) > pgc / 4 - (tr.classList.contains('pg-cut') ? 24 : 0)]);
    for (const [tw, m] of tables) {
      if (tw.classList.contains('pg-pan') !== m.wide) tw.classList.toggle('pg-pan', m.wide);
      if (!m.wide && pans.has(tw)) { pans.delete(tw); tw.style.removeProperty('--pan'); tw.classList.remove('pg-l', 'pg-r'); }
    }
    for (const { fg, c, cap, x } of figs) {
      if (c && c.classList.contains('pg-cap') !== cap) c.classList.toggle('pg-cap', cap);
      if (fg.style.getPropertyValue('--pgx') !== x + 'px') fg.style.setProperty('--pgx', x + 'px');
    }
    for (const [tr, t] of cut) if (tr.classList.contains('pg-cut') !== t) tr.classList.toggle('pg-cut', t);
    pages = Math.max(1, Math.round((f.scrollWidth + gap) / stepW));
    maxX = (pages - 1) * stepW;
    // how far each wide table can slide, now that the letters and the page width are settled
    const slide = [...tables].filter(([, m]) => m.wide).map(([tw]) => panMax(panOf(tw)));
    for (const P of slide) { P.p = Math.max(0, Math.min(P.max, P.p)); panShow(P); }
    measure();
    seatMarks(f);
    sliceAll();
    // the side arrows and the page bar sit around the sheet
    if (nav) {
      const L = r.offsetLeft, T = r.offsetTop, Wd = r.offsetWidth, room = L >= 60;
      nav.style.setProperty('--pgxl', (room ? L - 54 : L + 6) + 'px');
      nav.style.setProperty('--pgxr', (room ? L + Wd + 10 : L + Wd - 50) + 'px');
      nav.style.setProperty('--pgy', (T + h / 2) + 'px');
      nav.style.setProperty('--pgcx', (L + Wd / 2) + 'px');
      nav.style.setProperty('--pgby', (T + h + 12) + 'px');
      nav.hidden = pages < 2;
      barW = $('.pg-bar', nav).clientWidth; shownN = '';
    }
  }
  // after the text or the window changed: lay out again and stay on the same text. A fresh render is put in the strip at
  // once (so the scroll layout never shows); the measuring waits for the next frame, and for a turn in motion to end.
  function refresh() {
    if (!on) return;
    wrap();
    if (window.scrollY && !panelOpen()) window.scrollTo({ top: 0, behavior: 'instant' });   // the panel folded: the page comes back down
    if (queued) return;
    queued = requestAnimationFrame(() => {
      queued = 0; if (!on) return;
      if (raf || (dg && dg.live) || (wh && wh.mode === 'x' && !wh.done)) { dirty = true; return; }
      // the page keeps the text at its first line; if the chosen sentence was in view, it stays in view
      const cur = R().querySelector('.s.cur, .s.near'), curHere = !!cur && !!F() && pagesOf(cur).includes(Math.round(target / stepW));
      const keep = anchor; layout();
      let p = pageOfPlace(keep);
      if (p == null) p = Math.min(pages - 1, Math.round(target / stepW));
      if (curHere && cur.isConnected && !pagesOf(cur).includes(p)) p = pageOf(cur);
      x = target = p * stepW; v = 0; render(); applyWindow(p);
      if (!keep) anchor = firstPlace();
    });
  }
  // a new document starts on its first page
  function reset() { anchor = null; left = null; stop(); x = target = v = 0; win = null; if (on) { render(); refresh(); } }

  /* ---------- on and off ---------- */
  // where the scroll view was put on leaving the pages: coming straight back (not scrolled since) returns to that very
  // place, even where a line happens to break at another word in the two views
  let left = null;
  const scrollPos = () => { const w = W(); return wrapScrolls(w) ? w.scrollTop : window.scrollY; };
  function set(want) {
    want = !!want; init();
    if (want === on) return;
    const r = R(); if (!r) return;
    const keep = want ? (left && Math.abs(scrollPos() - left.y) < 2 && left.keep) || topPlaceScroll() : (firstPlace() || anchor);
    left = null;
    stop(); dg = null; wh = null; findAll = false; dirty = false;
    on = want; document.body.classList.toggle('paged', on); document.documentElement.classList.toggle('pg-root', on);
    if (on) {
      layout();
      const p = (keep && pageOfPlace(keep)) || 0;
      x = target = p * stepW; v = 0; render(); applyWindow(p); settle();
    } else {
      unwrap(); win = null; ranges = []; if (nav) nav.hidden = true;
      ['--pgh', '--pgg', '--pgc'].forEach(p => r.style.removeProperty(p));
      scrollToPlace(keep);
      if (keep) left = { keep, y: scrollPos() };
      document.dispatchEvent(new CustomEvent('lvpage', { detail: { page: 0, pages: 1 } }));
    }
  }

  /* ---------- the page bar and the side arrows ---------- */
  const SVG = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  function buildNav() {
    const w = W(); if (!w || nav) return;
    nav = document.createElement('div'); nav.className = 'pg-nav'; nav.hidden = true;
    nav.innerHTML = `<button class="pg-arr pg-prev" data-pg="-1" title="이전 쪽 (←)" aria-label="이전 쪽">${SVG('M15 5l-7 7 7 7')}</button>
      <button class="pg-arr pg-next" data-pg="1" title="다음 쪽 (→)" aria-label="다음 쪽">${SVG('M9 5l7 7-7 7')}</button>
      <div class="pg-ind"><span class="pg-bar" role="slider" tabindex="0" aria-label="쪽 고르기" aria-valuemin="1"><i></i><b></b></span><span class="pg-num" aria-hidden="true"></span></div>`;
    w.appendChild(nav);
    nav.addEventListener('click', e => { const b = e.target.closest('[data-pg]'); if (b) turn(+b.dataset.pg); });
    // the page bar: tap or drag along it to go to a page (the pages follow on the spring)
    const bar = $('.pg-bar', nav); let at0 = -1;
    const at = e => { const b = bar.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(1, (e.clientX - b.left) / b.width)) * (pages - 1)); };
    bar.addEventListener('pointerdown', e => { e.preventDefault(); try { bar.setPointerCapture(e.pointerId); } catch (_) { } bar.dataset.drag = '1'; at0 = at(e); go(at0); });
    bar.addEventListener('pointermove', e => { if (!bar.dataset.drag) return; const n = at(e); if (n !== at0) { at0 = n; go(n); } });
    const up = () => { delete bar.dataset.drag; };
    bar.addEventListener('pointerup', up); bar.addEventListener('pointercancel', up);
    bar.addEventListener('keydown', e => {
      const k = e.key; let d = 0;
      if (k === 'ArrowRight' || k === 'ArrowUp') d = 1; else if (k === 'ArrowLeft' || k === 'ArrowDown') d = -1;
      else if (k === 'Home' || k === 'End') { e.preventDefault(); e.stopPropagation(); return go(k === 'Home' ? 0 : pages - 1); }
      if (d) { e.preventDefault(); e.stopPropagation(); turn(d); }
    });
  }
  // the bar follows the pages as they move (a transform, so nothing is laid out again); the number changes with the page
  let shownN = '';
  function progress(pos) {
    if (!nav) return;
    const p = Math.max(0, Math.min(pages - 1, pos)), n = Math.round(p) + 1, f = pages > 1 ? p / (pages - 1) : 0;
    const bar = $('.pg-bar', nav);
    bar.firstElementChild.style.scale = `${f.toFixed(4)} 1`;
    bar.lastElementChild.style.translate = `${(f * barW).toFixed(1)}px 0`;
    const at = Math.round(target / stepW), key = n + '/' + pages + '/' + at;
    if (key === shownN) return; shownN = key;
    // the number is changed inside its text, not by putting a new text in: a new node would have the browser check the
    // whole page's styles again (a rule elsewhere asks which child an element is), a tenth of a second mid-turn
    const num = $('.pg-num', nav), txt = `${n} / ${pages}`;
    if (num.firstChild && num.firstChild.nodeType === 3 && !num.firstChild.nextSibling) { if (num.firstChild.data !== txt) num.firstChild.data = txt; }
    else num.textContent = txt;
    bar.setAttribute('aria-valuemax', pages); bar.setAttribute('aria-valuenow', n); bar.setAttribute('aria-valuetext', `${pages}쪽 가운데 ${n}쪽`);
    $('.pg-prev', nav).disabled = at <= 0; $('.pg-next', nav).disabled = at >= pages - 1;
  }

  /* ---------- swipes: finger, pen and mouse ---------- */
  function onDown(e) {
    if (!on || e.button !== 0 || !e.isPrimary || (pages < 2 && !e.target.closest('.pg-pan'))) return;
    if ((document.body.dataset.inktool || 'select') !== 'select') return;   // the pen is writing
    if (e.target.closest('button, a, input, textarea, select, [contenteditable="true"], .ink-text, .ink-note')) return;
    // on a wide table: a touch catches it if it is still coasting
    const tw = e.target.closest('.pg-pan'), P = tw && pans.get(tw);
    if (P && panning.has(P)) { panning.delete(P); P.v = 0; P.to = null; }
    dg = { id: e.pointerId, sx: e.clientX, sy: e.clientY, x0: x, p0: Math.round(target / stepW), live: false, s: [[e.timeStamp, e.clientX]], tw };
  }
  function onMove(e) {
    if (!dg || e.pointerId !== dg.id) return;
    const dx = e.clientX - dg.sx, dy = e.clientY - dg.sy;
    if (!dg.live) {
      if (Math.abs(dx) < 7 && Math.abs(dy) < 7) return;
      if (Math.abs(dx) < Math.abs(dy) * 1.15) { dg = null; return; }   // up or down: not a page swipe
      dg.live = true; dg.sx = e.clientX - Math.sign(dx) * 7;
      // on a wide table that can still slide this way, the swipe slides the table; otherwise it turns the page
      if (dg.tw && canPan(dg.tw, dx)) { dg.pan = panOf(dg.tw); dg.q0 = dg.pan.p; dg.dim = dg.tw.clientWidth; }
      else { stop(); userMoved(); dg.x0 = x; if (win !== dg.p0) applyWindow(dg.p0); }
      try { R().setPointerCapture(e.pointerId); } catch (_) { }
      document.body.classList.add('pg-drag'); const sel = getSelection(); if (sel && sel.rangeCount) sel.removeAllRanges();
    }
    e.preventDefault();
    dg.s.push([e.timeStamp, e.clientX]); if (dg.s.length > 8) dg.s.shift();
    if (dg.pan) {   // past its ends the table follows the hand less and less, as the pages do
      const P = dg.pan, raw = dg.q0 - (e.clientX - dg.sx);
      P.p = raw < 0 ? rubber(raw, dg.dim) : raw > P.max ? P.max + rubber(raw - P.max, dg.dim) : raw; panShow(P);
      return;
    }
    x = bound(dg.x0 - (e.clientX - dg.sx), dg.p0); target = x; render();
  }
  function onUp(e) {
    if (!dg || e.pointerId !== dg.id) return;
    const d = dg; dg = null; if (!d.live) return;
    document.body.classList.remove('pg-drag'); dragged = performance.now();
    // the hand's speed over its last ~90 ms, in page direction (a swipe to the left moves forward)
    const s = d.s.filter(q => e.timeStamp - q[0] < 90); let vel = 0;
    if (e.type !== 'pointercancel' && s.length > 1) { const a = s[0], b = s[s.length - 1], dt = (b[0] - a[0]) / 1000; if (dt > 0.004) vel = -(b[1] - a[1]) / dt; }
    if (d.pan) { panGo(d.pan, Math.max(-5000, Math.min(5000, vel))); return; }
    release(Math.max(-6000, Math.min(6000, vel)), d.p0);
  }

  /* ---------- the trackpad and the mouse wheel ----------
     Sideways (two fingers on a trackpad): the pages follow the fingers and settle on the spring when they lift — once the
     movement starts to die away on its own (the trackpad's coasting), the spring takes over with that speed.
     Up and down (a wheel, or two fingers vertically): one page per turn of the wheel. */
  function onWheel(e) {
    if (!on || e.ctrlKey) return;
    const unit = e.deltaMode === 1 ? 18 : e.deltaMode === 2 ? stepW : 1, dx = e.deltaX * unit, dy = e.deltaY * unit;
    // sideways over a wide table that can still slide that way (Shift + wheel too): the whole movement slides the table
    const now = performance.now(), fresh = !wh || now - wh.t > 170;
    const tw = fresh && Math.abs(dx) > Math.abs(dy) && e.target.closest && e.target.closest('.pg-pan');
    if (pages < 2 && !(tw || (wh && wh.mode === 'pan'))) return;
    if (fresh && !tw && Math.abs(dy) > Math.abs(dx) && panelOpen()) return;   // with the panel up, up and down pushes the page under it
    e.preventDefault();
    if (fresh) wh = tw && canPan(tw, -dx) ? { mode: 'pan', P: panOf(tw) } : { mode: Math.abs(dx) >= Math.abs(dy) ? 'x' : 'y', acc: 0, p0: Math.round(target / stepW), s: [], peak: 0, fall: 0, done: false, turned: 0, raw: null };
    const g = wh; g.t = now; clearTimeout(g.timer);
    g.timer = setTimeout(() => { if (wh === g) wh = null; }, 200);
    if (g.mode === 'pan') { const P = g.P; if (panning.has(P)) { panning.delete(P); P.v = 0; P.to = null; } P.p = Math.max(0, Math.min(P.max, P.p + dx)); panShow(P); return; }
    userMoved();
    if (g.mode === 'y') {
      g.acc += dy;
      if (Math.abs(g.acc) > 36 && now - g.turned > 420) { turn(Math.sign(g.acc)); g.turned = now; g.acc = 0; }
      return;
    }
    if (g.done) return;
    const a = Math.abs(dx);
    if (a >= g.peak) { g.peak = a; g.fall = 0; } else if (a < g.peak * 0.9) g.fall++;
    if (g.raw == null) { stop(); g.raw = x; if (win !== g.p0) applyWindow(g.p0); }
    g.raw += dx; x = bound(g.raw, g.p0); target = x; render();
    g.s.push([now, x]); if (g.s.length > 6) g.s.shift();
    const finish = () => {
      if (g.done) return; g.done = true;
      const t = performance.now(), s = g.s.filter(q => t - q[0] < 110); let vel = 0;
      if (s.length > 1) { const p = s[0], q = s[s.length - 1], dt = (q[0] - p[0]) / 1000; if (dt > 0.004) vel = (q[1] - p[1]) / dt; }
      release(Math.max(-5000, Math.min(5000, vel)), g.p0);
    };
    clearTimeout(g.fin);
    if (g.fall >= 3 && g.peak > 6) finish(); else g.fin = setTimeout(finish, 90);
  }

  /* ---------- wiring ---------- */
  function init() {
    if (inited || !R() || !W()) return; inited = true;
    buildNav();
    const r = R(), w = W();
    r.addEventListener('pointerdown', onDown);
    // the pen goes down on a paragraph that runs over two pages: give it its drawing layer and the copies first, so the
    // line shows under the pen on whichever part it is drawn (the pen reuses the layer it finds)
    r.addEventListener('pointerdown', e => {
      if (!on || document.body.dataset.inktool !== 'pen') return;
      const p = e.target.closest && e.target.closest('.pg-flow > .para'); if (!p || p.getClientRects().length < 2) return;
      let L = p.querySelector(':scope > .ink-layer');
      if (!L) { L = document.createElement('div'); L.className = 'ink-layer'; L.innerHTML = '<svg class="ink-svg"></svg>'; p.appendChild(L); }
      sliceInk(L); if (mo) mo.takeRecords();
    }, true);
    r.addEventListener('pointermove', onMove, { passive: false });
    r.addEventListener('pointerup', onUp); r.addEventListener('pointercancel', onUp);
    // a click that ends a swipe does not also select text
    r.addEventListener('click', e => { if (on && performance.now() - dragged < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    r.addEventListener('dragstart', e => { if (on) e.preventDefault(); });
    w.addEventListener('wheel', onWheel, { passive: false });
    // something else moved the sheet's content (the browser's find, a focused element): settle on the page it showed
    r.addEventListener('scroll', () => {
      if (!on) return;
      const off = r.scrollLeft; r.scrollLeft = r.scrollTop = 0;
      if (off) { stop(); x += off; render(); glide(Math.round(x / stepW), 0); }
    }, { passive: true });
    w.addEventListener('scroll', () => { if (on && w.scrollTop) w.scrollTop = 0; }, { passive: true });
    // the browser's find (Ctrl/⌘+F, F3) only finds what is drawn: draw every page until the reader turns a page again
    document.addEventListener('keydown', e => {
      if (!on) return;
      if (((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') || e.key === 'F3') { findAll = true; showAll(); }
    }, true);
    // the text changed in place (a translation filled in, 정밀분석, a pen layer): lay the pages out again
    // (a translation arriving sentence by sentence changes it many times a second: wait until it has been still a moment;
    // and not while a pen line is being drawn. Pen marks redrawn get their copies on later pages at the next frame.)
    let moT = 0;
    const later = () => { clearTimeout(moT); moT = setTimeout(() => { if (R().querySelector('.ink-layer path.live')) later(); else refresh(); }, 300); };
    const inkOnly = recs => recs.every(m => {   // pen marks sit over the text and never move it: no new layout for those
      const t = m.target.nodeType === 1 ? m.target : m.target.parentElement; if (t && t.closest('.ink-layer')) return true;
      const ns = [...m.addedNodes, ...m.removedNodes]; return ns.length > 0 && ns.every(n => n.nodeType === 1 && n.classList.contains('ink-layer'));
    });
    mo = new MutationObserver(recs => { if (!on) return; if (!inkRaf) inkRaf = requestAnimationFrame(sliceAll); if (!inkOnly(recs)) later(); });
    mo.observe(r, { childList: true, subtree: true, characterData: true });
    if (window.ResizeObserver) { const ro = new ResizeObserver(refresh); [w, $('#legend'), $('#insp')].forEach(n => n && ro.observe(n)); }
    window.addEventListener('resize', refresh);
    if (window.visualViewport) visualViewport.addEventListener('resize', refresh);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refresh);
    // a picture gets its height only once it has loaded, and everything after it moves on: lay the pages out again (without
    // this, the pages counted and the pages drawn fell behind the text, and pages came up blank)
    r.addEventListener('load', e => { if (on && e.target.tagName === 'IMG') refresh(); }, true);
  }

  // the region worth preparing (정밀분석, 오픈소스 번역): the page on screen and the next one
  function view() { const r = R(); if (!on || !r) return null; const b = r.getBoundingClientRect(); return { left: b.left - 2, right: b.right + stepW, top: b.top, bottom: b.bottom }; }

  G.LVPager = { set, on: () => on, turn, go, reveal, uncover, refresh, reset, view, page: () => pageNow(), pages: () => pages };
});
