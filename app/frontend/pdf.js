/* LinguaVec Web — notes → PDF.
 * Draws the notes onto A4 canvases with the page's own (already loaded) Korean web fonts,
 * then wraps each page as a JPEG in a minimal PDF. No external library and no font download,
 * so it works inside the artifact's content-security policy.
 *
 *   LVPdf.fromMarkdown(md, {title}) → Promise<{bytes: Uint8Array, base64: string, pages: number}>
 */
LV_FILE('frontend/pdf.js', function (G) {
  'use strict';
  const PW = 595.28, PH = 841.89;          // A4 in points
  const W = 1240, H = 1754;                // canvas pixels (150 dpi)
  const M = 120, BOTTOM = H - 130;         // margins
  const SANS = '"IBM Plex Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif';
  const SERIF = '"Noto Serif KR", "AppleMyungjo", "Batang", serif';
  const C = { ink: '#1b1f24', soft: '#5b6470', faint: '#8a929c', accent: '#1f6f6a', rule: '#d9dde2', head: '#eef4f3', quote: '#f6f7f8' };

  async function fontsReady() {
    if (!document.fonts) return;
    const probe = '가나다라 LinguaVec';
    await Promise.all([`400 24px ${SANS}`, `600 24px ${SANS}`, `600 40px ${SERIF}`].map(f => document.fonts.load(f, probe).catch(() => null)));
    await document.fonts.ready.catch(() => null);
  }

  /* ---------- markdown lines → blocks ---------- */
  function parse(md) {
    const out = [], lines = md.split('\n');
    const clean = s => s.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\x60([^\x60]+)\x60/g, '$1');
    let table = null;
    for (const raw of lines) {
      const l = raw.replace(/\s+$/, '');
      if (/^\|/.test(l)) {
        if (/^\|\s*-{3,}/.test(l)) continue;
        const cells = l.replace(/^\||\|$/g, '').split('|').map(c => clean(c.trim()));
        if (!table) { table = { k: 'table', head: cells, rows: [] }; out.push(table); } else table.rows.push(cells);
        continue;
      }
      table = null;
      let m;
      if (!l.trim()) out.push({ k: 'gap' });
      else if ((m = l.match(/^# (.*)/))) out.push({ k: 'h1', t: clean(m[1]) });
      else if ((m = l.match(/^#{2,} (.*)/))) out.push({ k: 'h2', t: clean(m[1]) });
      else if ((m = l.match(/^\s+> ?(.*)/))) out.push({ k: 'subquote', t: clean(m[1]) });
      else if ((m = l.match(/^> ?(.*)/))) out.push({ k: 'quote', t: clean(m[1]) });
      else if ((m = l.match(/^\s*[-*] (.*)/))) out.push({ k: 'li', t: clean(m[1]) });
      else if ((m = l.match(/^_(.*)_$/))) out.push({ k: 'meta', t: clean(m[1]) });
      else out.push({ k: 'p', t: clean(l) });
    }
    return out;
  }

  /* ---------- line wrapping (spaces first, then per character for CJK / long words) ---------- */
  function wrap(ctx, text, width) {
    const lines = [];
    for (const para of String(text).split('\n')) {
      let line = '';
      const tokens = para.match(/\S+\s*|\s+/g) || [''];
      for (const tok of tokens) {
        if (ctx.measureText(line + tok).width <= width) { line += tok; continue; }
        if (line.trim()) { lines.push(line.trimEnd()); line = ''; }
        if (ctx.measureText(tok).width <= width) { line = tok.trimStart(); continue; }
        for (const ch of tok) {                      // a token wider than the line: break by character
          if (ctx.measureText(line + ch).width > width && line) { lines.push(line); line = ''; }
          line += ch;
        }
      }
      lines.push(line.trimEnd());
    }
    return lines;
  }

  /* ---------- page layout ---------- */
  function render(blocks, title) {
    const pages = [];
    let cv, ctx, y;
    const newPage = () => {
      cv = document.createElement('canvas'); cv.width = W; cv.height = H;
      ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
      ctx.textBaseline = 'alphabetic';
      pages.push(cv); y = M;
      if (pages.length > 1) {                       // running head on later pages
        ctx.font = `400 19px ${SANS}`; ctx.fillStyle = C.faint;
        ctx.fillText(fit(ctx, title, W - 2 * M), M, M - 40);
        ctx.fillStyle = C.rule; ctx.fillRect(M, M - 26, W - 2 * M, 1.5);
        y = M + 10;
      }
    };
    const fit = (c, t, w) => { if (c.measureText(t).width <= w) return t; while (t && c.measureText(t + '…').width > w) t = t.slice(0, -1); return t + '…'; };
    const room = h => { if (y + h > BOTTOM) newPage(); };
    const text = (str, x, w, font, color, lh, opts = {}) => {
      ctx.font = font; const ls = wrap(ctx, str, w);
      ls.forEach((l, i) => {
        room(lh);
        if (opts.bar) { ctx.fillStyle = opts.bar; ctx.fillRect(x - 22, y - 4, 4, lh); }
        if (opts.bullet && i === 0) { ctx.fillStyle = C.accent; ctx.beginPath(); ctx.arc(x - 20, y + lh * 0.5, 4.5, 0, Math.PI * 2); ctx.fill(); }
        ctx.font = font; ctx.fillStyle = color; ctx.fillText(l, x, y + lh * 0.74);
        y += lh;
      });
    };
    newPage();
    let prevGap = true;
    for (const b of blocks) {
      if (b.k === 'gap') { if (!prevGap) y += 14; prevGap = true; continue; }
      prevGap = false;
      if (b.k === 'h1') {
        text(b.t, M, W - 2 * M, `600 42px ${SERIF}`, C.ink, 58);
        y += 10; ctx.fillStyle = C.accent; ctx.fillRect(M, y, 90, 5); y += 22;
      } else if (b.k === 'h2') {
        room(110); y += 22;
        text(b.t, M, W - 2 * M, `600 29px ${SANS}`, C.accent, 42);
        ctx.fillStyle = C.rule; ctx.fillRect(M, y + 4, W - 2 * M, 2); y += 22;
      } else if (b.k === 'meta') text(b.t, M, W - 2 * M, `400 20px ${SANS}`, C.faint, 32);
      else if (b.k === 'li') { text(b.t, M + 32, W - 2 * M - 32, `400 23px ${SANS}`, C.ink, 37, { bullet: true }); y += 6; }
      else if (b.k === 'subquote') { y -= 2; text(b.t, M + 56, W - 2 * M - 56, `400 20px ${SERIF}`, C.soft, 32, { bar: C.rule }); y += 8; }
      else if (b.k === 'quote') { text(b.t, M + 24, W - 2 * M - 24, `400 21px ${SERIF}`, C.soft, 34, { bar: C.rule }); y += 8; }
      else if (b.k === 'table') table(b);
      else text(b.t, M, W - 2 * M, `400 23px ${SANS}`, C.ink, 37);
    }

    function table(b) {
      const cols = Math.max(b.head.length, ...b.rows.map(r => r.length)), tw = W - 2 * M;
      const widths = cols === 2 ? [tw * 0.32, tw * 0.68] : Array(cols).fill(tw / cols), pad = 14, lh = 33;
      const row = (cells, head) => {
        const font = `${head ? 600 : 400} 21px ${SANS}`; ctx.font = font;
        const wrapped = widths.map((w, i) => wrap(ctx, cells[i] || '', w - 2 * pad));
        const h = Math.max(...wrapped.map(l => l.length)) * lh + 2 * pad - 8;
        room(h);
        if (head) { ctx.fillStyle = C.head; ctx.fillRect(M, y, tw, h); }
        let x = M;
        wrapped.forEach((ls, i) => { ctx.font = font; ctx.fillStyle = head ? C.accent : C.ink; ls.forEach((l, j) => ctx.fillText(l, x + pad, y + pad + j * lh + lh * 0.62)); x += widths[i]; });
        ctx.fillStyle = C.rule; ctx.fillRect(M, y + h, tw, 1.5);
        y += h;
      };
      room(lh * 3); row(b.head, true); b.rows.forEach(r => row(r, false)); y += 12;
    }

    pages.forEach((p, i) => {                        // footer: page numbers + source
      const c = p.getContext('2d');
      c.font = `400 18px ${SANS}`; c.fillStyle = C.faint;
      c.fillText('LinguaVec Web', M, H - 70);
      const n = `${i + 1} / ${pages.length}`; c.fillText(n, W - M - c.measureText(n).width, H - 70);
    });
    return pages;
  }

  /* ---------- minimal PDF writer: one JPEG image per page ---------- */
  const enc = new TextEncoder();
  function b64bytes(b) { const s = atob(b); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function bytesB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }
  function utf16hex(s) { let h = 'FEFF'; for (const ch of s) { const c = ch.codePointAt(0); if (c > 0xffff) { const v = c - 0x10000; h += (0xd800 + (v >> 10)).toString(16).padStart(4, '0') + (0xdc00 + (v & 0x3ff)).toString(16).padStart(4, '0'); } else h += c.toString(16).padStart(4, '0'); } return '<' + h.toUpperCase() + '>'; }

  function build(jpegs, title, source) {
    const parts = [], offs = []; let len = 0;
    const put = x => { const u = typeof x === 'string' ? enc.encode(x) : x; parts.push(u); len += u.length; };
    const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body(); put('\nendobj\n'); };
    const n = jpegs.length, first = 4;              // 1 catalog, 2 pages, 3 info, then 3 objects per page
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'.replace(/[\x80-\xff]/g, '~'));
    obj(1, () => put('<< /Type /Catalog /Pages 2 0 R >>'));
    obj(2, () => put(`<< /Type /Pages /Count ${n} /Kids [${jpegs.map((_, i) => `${first + i * 3} 0 R`).join(' ')}] >>`));
    obj(3, () => put(`<< /Title ${utf16hex(title)} /Producer (LinguaVec Web)${source ? ` /LVSource (${bytesB64(enc.encode(source))})` : ''} /CreationDate (D:${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}Z) >>`));
    jpegs.forEach((j, i) => {
      const p = first + i * 3, img = p + 1, cs = p + 2;
      const content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
      obj(p, () => put(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 ${img} 0 R >> >> /Contents ${cs} 0 R >>`));
      obj(img, () => { put(`<< /Type /XObject /Subtype /Image /Width ${W} /Height ${H} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${j.length} >>\nstream\n`); put(j); put('\nendstream'); });
      obj(cs, () => put(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
    });
    const total = first + n * 3, xref = len;
    let x = `xref\n0 ${total}\n0000000000 65535 f \n`;
    for (let i = 1; i < total; i++) x += String(offs[i]).padStart(10, '0') + ' 00000 n \n';
    put(x + `trailer\n<< /Size ${total} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(len); let o = 0; parts.forEach(u => { out.set(u, o); o += u.length; });
    return out;
  }

  async function fromMarkdown(md, { title = 'LinguaVec 노트' } = {}) {
    await fontsReady();
    const pages = render(parse(md), title);
    const jpegs = pages.map(c => b64bytes(c.toDataURL('image/jpeg', 0.9).split(',')[1]));
    const bytes = build(jpegs, title, md);   // the text rides along so LinguaVec can reopen its own image PDFs
    return { bytes, base64: bytesB64(bytes), pages: pages.length };
  }

  /* the notes / translation text embedded by fromMarkdown, or null for other PDFs */
  function sourceOf(bytes) {
    const head = bytes.subarray(0, Math.min(bytes.length, 8e6));   // the info object is written before the page images
    let s = ''; for (let i = 0; i < head.length; i += 0x8000) s += String.fromCharCode.apply(null, head.subarray(i, i + 0x8000));
    if (!s.startsWith('%PDF') || s.indexOf('/Producer (LinguaVec Web)') < 0) return null;
    const m = s.match(/\/LVSource \(([A-Za-z0-9+\/=]+)\)/); if (!m) return null;
    try { return new TextDecoder().decode(b64bytes(m[1])); } catch (e) { return null; }
  }
  G.LVPdf = { fromMarkdown, sourceOf };
});
