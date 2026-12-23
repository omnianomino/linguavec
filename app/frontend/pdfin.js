/* LinguaVec Web — PDF import with figures and tables.
 *
 *   LVPdfIn.read(bytes, {progress}) → Promise<{ text, figs }>
 *
 * text: the body text in reading order. Each figure or table sits in it as its own paragraph "[[fig:ID]]",
 *       placed at the next paragraph break after the point where it appears on the page.
 * figs: { ID: { id, kind: 'figure'|'table', label, caption, src (JPEG data URL), w, h (pt), page } }
 *
 * How regions are found on each page:
 *  - graphics: image draws and vector paths from the operator list, mapped to page coordinates
 *  - tables:  ONLY the rectangle a drawn frame encloses — a box / grid of crossing lines, or the frame of a ruled
 *             table (equally long horizontal rules, top to bottom). Found from the lines alone, never from a caption
 *             or from aligned text. The table is redrawn (figs[ID].table) from the text inside the frame; its caption
 *             and notes are outside the frame and stay body text, as paragraphs next to the table.
 *  - figures: clusters of graphics, grown to take in their labels; a "Figure n" / "그림 n" caption nearby
 * Every text line inside a region (and a figure's caption) is taken out of the body so nothing is duplicated.
 */
LV_FILE('frontend/pdfin.js', function (G) {
  'use strict';
  const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  function load(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('스크립트를 불러오지 못했습니다: ' + src)); document.head.appendChild(s); }); }
  async function lib() {
    if (!G.pdfjsLib) {
      await load(CDN + 'pdf.min.js');
      await load(CDN + 'pdf.worker.min.js');   // runs in-page (workers from CDNs are blocked)
      G.pdfjsLib.GlobalWorkerOptions.workerSrc = CDN + 'pdf.worker.min.js';
    }
    return G.pdfjsLib;
  }

  /* captions: "Figure 3:", "Fig. 3.", "FIGURE 3", "Table 2.", "TABLE II", "그림 1.", "<표 1>", "[그림 2]" — not body references like "Figure 3 shows" */
  const NUM = '(?:[A-Z]?\\d+(?:[.\\-]\\d+)*[a-z]?|[IVXL]+)';
  const FIG_CAP = new RegExp(`^\\s*(?:(?:Figure|Fig\\.?|Chart|Scheme|Plate)\\s*${NUM}\\s*[.:|—–\\-]|(?:FIGURE|FIG\\.?)\\s*${NUM}\\b|[<\\[〈【(]?\\s*(?:그림|도표|사진)\\s*\\d+(?:[.\\-]\\d+)*\\s*[>\\]〉】)]?\\s*(?:[.:]|\\s(?![가-힣]{0,2}(?:에|은|는|과|와|을|를|의|이|가)\\b)))`);
  const TAB_CAP = new RegExp(`^\\s*(?:(?:Table|Tab\\.)\\s*${NUM}\\s*[.:|—–\\-]|TABLE\\s*${NUM}\\b|[<\\[〈【(]?\\s*표\\s*\\d+(?:[.\\-]\\d+)*\\s*[>\\]〉】)]?\\s*(?:[.:]|\\s(?![가-힣]{0,2}(?:에|은|는|과|와|을|를|의|이|가)\\b)))`);
  const TAB_LOOSE = new RegExp(`^\\s*[<\\[〈【(]?\\s*(?:Table|TABLE|Tab\\.|표)\\s*${NUM}(?![\\dA-Za-z])`);
  const labelOf = (t, kind) => { const m = t.match(kind === 'table' ? /(Table|TABLE|Tab\.|표)\s*([A-Z]?[\dIVXL]+(?:[.\-]\d+)*)/ : /(Figure|FIGURE|Fig\.?|FIG\.?|Chart|Scheme|Plate|그림|도표|사진)\s*([A-Z]?[\dIVXL]+(?:[.\-]\d+)*[a-z]?)/); return m ? `${kind === 'table' ? '표' : '그림'} ${m[2]}` : ''; };
  const ENDS = /[.!?。？！다요]["'”’)\]]?$/;
  // list marks at the start of a line: a bullet always opens an item; a dash or a number ("- ", "1. ", "(2) ", "③ ") only
  // after a finished sentence, a colon, a short line or another item (a line may wrap before "— " or a year's "12. ")
  const BULLET = /^[•◦▪▫■□●○◆◇▶▷►▸‣⁃∙➢➤✓✔☐☑※]/;
  const NUMBERED = /^(?:[-–—*·]|\d{1,2}[.)]|\(\d{1,2}\)|[a-z]\)|[①-⑳])\s/;
  const FOLIO = /^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$|^[-–—]\s*\d{1,4}\s*[-–—]$|^\d{1,4}\s*(?:쪽|페이지)$/i;

  /* ---------- Korean words cut by a line end ----------
     Korean lines may break inside a word, and a PDF does not record whether a line ended at a space. Where a line
     ends because the next character did not fit, a mark is left in the text; once the whole document has been read
     the mark becomes a space or nothing. That is decided from the document itself: inside its lines every place
     between two characters is known to be joined or spaced, so the same characters met at a line end are treated
     the way they are mostly written elsewhere: four characters of context, then three; failing that, how often the
     two characters stand together, how often the left one ends a word and the right one starts one, and whether
     the pieces are likelier as one word or as two, going by how long the document's words are. */
  // the marks are two private-use characters: one for a line end in a paragraph, one for a line end in a cell or caption
  const HG = /[가-힣]/, J_BODY = String.fromCharCode(0xE000), J_CELL = String.fromCharCode(0xE001);
  const J_ONE = new RegExp('[' + J_BODY + J_CELL + ']'), J_ANY = new RegExp('[' + J_BODY + J_CELL + ']', 'g');
  const cutAt = (p, n) => { const a = p.slice(-1), b = n.charAt(0); return !!a && !!b && !/[\s.,;:!?…。]/.test(a) && !/\s/.test(b) && (HG.test(a) || HG.test(b)); };
  // the first piece of a line that a line break cannot split: a character with the closing marks after it (. , ' " ) …),
  // after an opening mark the character it opens, a run of Latin letters or digits as a whole. A line can end short of
  // the edge only because this piece did not fit — "맡을 수 있" ends a line when "다." does not fit, though "다" would.
  const NB_BEFORE = /[.,!?;:…'"”’)\]}」』〉》%·、。，．？！）〕]/, NB_AFTER = /['"“‘(\[{「『〈《〔]/, WORDCH = /[A-Za-z0-9]/;
  function leadW(its) {   // its: the items of a line from its start
    const ch = [];
    for (const it of its) { const s = [...it.str], w = (it.b.x1 - it.b.x0) / Math.max(1, s.length); s.forEach((c, k) => ch.push({ c, x0: it.b.x0 + w * k, x1: it.b.x0 + w * (k + 1) })); if (ch.length > 40) break; }
    let i = 0; while (i < ch.length && /\s/.test(ch[i].c)) i++; if (i >= ch.length) return 0;
    let e = i; while (e + 1 < ch.length) { const p = ch[e].c, c = ch[e + 1].c; if (/\s/.test(c) || !(NB_BEFORE.test(c) || NB_AFTER.test(p) || (WORDCH.test(p) && WORDCH.test(c)))) break; e++; }
    return ch[e].x1 - ch[i].x0;
  }
  // a number and its counter (1951|년), a Latin word or a bracket and the particles after it (GPT|를): written together
  // (the whole piece after the number must be counters, their suffixes and particles: "1|차분", "20|세기의" — not "3000.09|초판")
  const CNT_C = '년월일명개장쪽세회차배건곳시분초주대위점권호번층원절항편종여억만천백';
  const COUNTER = new RegExp(`^[${CNT_C}](?:[${CNT_C}]|째|간|씩|경|쯤|가량|말|중|후|전|국|사|소|도|생|급|형|기|부터|까지|에서|에게|으로|이다|이며|이고|[의에은는이가을를과와로도만])*$`);
  const PART = /^(?:은|는|이|가|을|를|의|에|에서|에게|와|과|도|로|으로|만|까지|부터|처럼|보다|이다|이며|이고|이나|라는|란|라고|다)+$/;
  // particles after a Korean word (이 and 가 alone are left out: "그리고 | 이 교재의"), and the forms of 하다 / 되다
  const P_AFTER = /^(?:은|는|을|를|의|에|에서|에게|와|과|도|로|으로|만|까지|부터|처럼|만큼|마다|조차|밖에|이다|이며|이고|이나|이라는|이란|이라고|이었다|였다)+$/;
  const HA = /^(?:하[는고며여였지기게면니다던겠도자려므]|한다|했|해[서야도]|되[는고며어었지기게면니다던겠도]|된다|됐|시키|시켜|시켰|시킨|시킬|시킴)/;
  // a Latin word (with the marks that close it) and the particles the file sets apart from it, by a space or by the end
  // of a line ("AI 를", "Weber 는", "A330 이", "‘AI’ 가", "AI⏎의"): written together. 나 and 다 alone are left out (the
  // words 나 "I" and 다 "all"), and so is one syllable before . or ) — a list marker such as "가."
  const P_LAT = /^(?:(?:에|에서|에게|로|으로|와|과|만|까지|부터|처럼|보다|마다|만큼|조차|랑|이랑)(?:서|써|는|은|도|의|만|을|를|이|부터|까지|처럼|보다){0,2}|은|는|이|가|을|를|의|도|이다|이며|이고|이나|이라는|이란|이라고|이었다|이지만|이라면|라는|란|라고|였다|라면)$/;
  const glueLatin = s => s.replace(/(\S*[A-Za-z][A-Za-z0-9+#\-]*[)\]'"’”」』〉》]*)[ \n]([가-힣]+)(?=$|[\s.,;:!?…)\]'"’”」』〉》·])/g, (m, w, p, at, str) =>
    P_LAT.test(p) && /[A-Za-z0-9+#][)\]'"’”」』〉》]*$/.test(w) && !(p.length === 1 && /[.)]/.test(str.charAt(at + m.length))) ? (glued++, w + p) : m);
  let glued = 0;
  const bare = w => w.replace(/^[(\[{'"“‘「『〈《]+|[,;:)\]}'"”’」』〉》]+$/g, '');
  // words of three characters or more from the translation word list, to recognise a word the document uses only once
  let LEX = null;
  const lex = () => LEX || (LEX = new Set(G.LVLexicon ? ['N', 'V', 'A', 'D'].flatMap(k => String(G.LVLexicon[k] || '').match(/[가-힣]{3,}/g) || []) : []));
  let NOUNS = null;   // nouns of two characters or more from the same list ("비용", "하락")
  const nouns = () => NOUNS || (NOUNS = new Set(G.LVLexicon ? String(G.LVLexicon.N || '').match(/[가-힣]{2,}/g) || [] : []));
  function Joiner() {
    const adj = new Map(), sp = new Map(), tok = new Map(), len = new Array(17).fill(0); let nA = 0, nS = 0, nW = 0, keys = null;
    const inc = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    // text: a run of words from one line. Its first and last word may be pieces of cut words, so only the places
    // between the words in the middle are counted.
    const learn = text => {
      const tk = text.split(' ').filter(Boolean); if (tk.length < 3) return;
      const s = ' ' + tk.slice(1, -1).join(' ') + ' ';
      tk.slice(1, -1).forEach(w => { len[Math.min(16, w.length)]++; nW++; inc(tok, bare(w)); }); keys = null;
      for (let i = 1; i < s.length - 1; i++) {
        const a = s[i]; if (a === ' ') continue;
        const gap = s[i + 1] === ' ', at = gap ? i + 2 : i + 1, b = s[at];
        if (!b || b === ' ' || !(HG.test(a) || HG.test(b))) continue;
        const L2 = s.slice(i - 1, i + 1), R2 = s.slice(at, at + 2), m = gap ? sp : adj;
        if (gap) nS++; else nA++;
        inc(m, L2 + '|' + R2); inc(m, L2 + '|' + b); inc(m, a + '|' + R2); inc(m, a + '|' + b); inc(m, a + '|'); inc(m, '|' + b); inc(m, 'c' + cls(a) + '|' + cls(b));
      }
    };
    const get = k => [adj.get(k) || 0, sp.get(k) || 0];
    const cls = ch => HG.test(ch) ? 'H' : /\d/.test(ch) ? '9' : /[A-Za-z]/.test(ch) ? 'A' : ch;   // kinds of neighbours: Hangul, digit, Latin, or the mark itself
    const PL = n => (len[Math.min(16, n)] + 0.5) / (nW + 8);   // how common words of n characters are
    // L: the text before the line end (some twenty characters), R: the text after it → 0 when a space belongs there;
    // otherwise how the join was decided: 1 = four characters of context seen in the document, 2 = three,
    // 3 = the two characters together with the single ones and the word lengths, 4 = single characters and word lengths
    const joined = (L, R) => {
      const a = L.slice(-1), b = R.charAt(0); if (!a || !b) return 0;
      const L2 = (L.length > 1 ? L.slice(-2) : ' ' + a).replace(/\n/g, ' '), R2 = (R.length > 1 ? R.slice(0, 2) : b + ' ').replace(/\n/g, ' ');
      // the two pieces: lw before the line end, rw after it
      const edge = ch => /\s/.test(ch) || ch === J_BODY || ch === J_CELL;
      let la = 0, lb = 0; while (la < L.length && !edge(L[L.length - 1 - la])) la++; while (lb < R.length && !edge(R[lb])) lb++;
      const lw = bare(L.slice(L.length - la)), rw = bare(R.slice(0, lb)), rwp = rw.replace(/[.!?]+$/, '');
      // what Korean always writes together, before what the document's statistics say: a word and the particles after it
      // ("프로그램|처럼"), a word and the suffix 적 ("인과|적으로"), a noun and the verb 하다 / 되다 after it ("주도|하는" —
      // not a verb form, an adverb or a word with its particle before it: "맞추어야 한다", "많이 하는", "그것도 하는")
      if (/^[가-힣]{2,}$/.test(lw) && HG.test(b)) {
        if ((rwp.length >= 2 || /^[를을의에와과로는은]$/.test(rwp)) && P_AFTER.test(rwp)) return 2;
        if (/^적(?:인|으로|이다|이고|이며|임|일)/.test(rw)) return 2;
        if (HA.test(rw) && !/(?:[이히게고서어아여야지며면록듯나요다까려러자니해워]|기[도로는를만은]?)$/.test(lw)
          && (!/[도은는을를가의에와과로만]$/.test(lw) || (lw.length === 2 ? !tok.get(lw[0]) : tok.get(lw) && !tok.get(lw.slice(0, -1))))) return 2;
          // (a word that ends like a particle is a noun when what comes before that ending is no word of the document's:
          //  "주도 · 평가 · 논의" — not "그것도", "자동화를")
      }
      // two whole nouns of the word list on either side ("예측 비용|하락", "보조|도구를"): two words, unless the document
      // writes them together somewhere
      if (/^[가-힣]{2,}$/.test(lw) && HG.test(b)) {   // (not before a bracket: "측면|(역량에" stays as the document writes it)
        const rn = rwp.replace(/(?:은|는|이|가|을|를|의|에|에서|에게|와|과|도|로|으로|만|까지|부터|처럼|보다|이다|이며|이고)$/, '');
        if (/^[가-힣]{2,}$/.test(rn) && nouns().has(lw) && nouns().has(rn) && !lex().has(lw + rn)) { keys = keys || [...tok.keys()]; if (!keys.some(k => k.includes(lw + rn))) return 0; }
      }
      const okL = !J_ONE.test(L2[0]), okR = !J_ONE.test(R2[1]);   // (context that runs into another line end is not used)
      if (okL && okR) { const [A, S] = get(L2 + '|' + R2); if (A !== S) return A > S ? 1 : 0; }
      { let A = 0, S = 0; if (okL) { const c = get(L2 + '|' + b); A += c[0]; S += c[1]; } if (okR) { const c = get(a + '|' + R2); A += c[0]; S += c[1]; } if (A !== S) return A > S ? 2 : 0; }
      // a digit, a Latin letter or a mark at the cut, if not settled above: a number joins only its counter ("1951|년", not
      // "목록 5|연도"); a Latin word or a bracket joins its particles ("GPT|를"); after Hangul, and around a middle dot, as the
      // document mostly writes those two kinds of character side by side ("불용|(불신" like "오용(", "시간·|동작", not
      // "계보|Dec" or "지식노동자|319명"); anything else is two words
      if (!HG.test(a) || !HG.test(b)) {
        if (/\d/.test(a)) return COUNTER.test((rwp.match(/^[가-힣]+/) || [''])[0]) ? 2 : 0;
        if (HG.test(b) && PART.test(rw.replace(/[.!?]+$/, ''))) return 2;
        if (HG.test(a) || a === '·' || b === '·') { const [A, S] = get('c' + cls(a) + '|' + cls(b)); return A > S * 2 ? 2 : 0; }
        return 0;
      }
      // the piece after the cut is a word the document uses on its own (not a verb ending such as 하는지 · 된다: "속|하는지"),
      // the two together appear nowhere, and the piece before it is a word of its own too ("때|근거를" — one syllable only
      // if the document never joins these two characters) or ends in a particle or an ending ("사회적인|지식을"): two words
      if (rw.replace(/[^가-힣]/g, '').length >= 2 && tok.get(rw) && !/^(하[는고며여였지기게면니다던겠도자려므]|한다|할|해|했|되|된|될|됐|시키|시켜|시켰|시킨|시킬|시킴|받|당하|드리)/.test(rw)
        && (tok.get(lw) ? lw.length >= 2 || !get(a + '|' + b)[0] : lw.length >= 2 && /[은는을를인던의]$/.test(lw))) { keys = keys || [...tok.keys()]; if (!keys.some(k => k.includes(lw + rw))) return 0; }
      // a word of the word list running across the cut: one word, though the document uses it only here ("서|비스직으로")
      if (lw && rw) { const X = lex(); for (let k = Math.min(5, lw.length); k >= 1; k--) for (let m = Math.min(5, rw.length); m >= 1; m--) if (k + m >= 3 && X.has(lw.slice(-k) + rw.slice(0, m))) return 3; }
      // the characters: joined versus spaced, each as a share of all joined / all spaced places
      const [A, S] = get(a + '|' + b), [aA, aS] = get(a + '|'), [bA, bS] = get('|' + b);
      const uni = ((aA + 0.5) / (nA + 1)) * ((bA + 0.5) / (nA + 1)) / (((aS + 0.5) / (nS + 1)) * ((bS + 0.5) / (nS + 1)));
      const bi = A + S >= 2 ? ((A + 0.5) / (nA + 1)) / ((S + 0.5) / (nS + 1)) : 0;
      // the lengths: one word of la + lb characters, or a word of la and a word of lb
      const lens = PL(la + lb) / (PL(la) * PL(lb));
      return (bi ? Math.sqrt(bi * uni) : uni) * lens > 1.5 ? (bi ? 3 : 4) : 0;   // (leaning a little towards the space)
    };
    return { learn, joined, size: () => nA + nS };
  }

  const box = (x0, y0, x1, y1) => ({ x0, y0, x1, y1 });
  const W_ = b => b.x1 - b.x0, H_ = b => b.y1 - b.y0, area = b => Math.max(0, W_(b)) * Math.max(0, H_(b));
  const union = (a, b) => box(Math.min(a.x0, b.x0), Math.min(a.y0, b.y0), Math.max(a.x1, b.x1), Math.max(a.y1, b.y1));
  const grow = (b, d) => box(b.x0 - d, b.y0 - d, b.x1 + d, b.y1 + d);
  const hits = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
  const inter = (a, b) => area(box(Math.max(a.x0, b.x0), Math.max(a.y0, b.y0), Math.min(a.x1, b.x1), Math.min(a.y1, b.y1)));
  const xOverlap = (a, b) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0));
  const median = a => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[s.length >> 1]; };

  /* ---------- graphics boxes from the operator list ---------- */
  async function graphics(pdfjs, page, vp) {
    const OPS = pdfjs.OPS, U = pdfjs.Util, ol = await page.getOperatorList();
    const out = [], stack = [];
    const PAINT = new Map([[OPS.stroke, 'S'], [OPS.closeStroke, 'S'], [OPS.fill, 'F'], [OPS.eoFill, 'F'], [OPS.fillStroke, 'B'], [OPS.eoFillStroke, 'B'], [OPS.closeFillStroke, 'B'], [OPS.closeEOFillStroke, 'B'], [OPS.endPath, 'N']]);
    let ctm = [1, 0, 0, 1, 0, 0];
    const toVp = (x, y) => { const p = U.applyTransform(U.applyTransform([x, y], ctm), vp.transform); return p; };
    const fromPts = (pts, kind) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      pts.forEach(([x, y]) => { const p = toVp(x, y); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); });
      if (isFinite(x0)) out.push(Object.assign(box(x0, y0, x1, y1), { kind }));
    };
    for (let i = 0; i < ol.fnArray.length; i++) {
      const fn = ol.fnArray[i], a = ol.argsArray[i];
      if (fn === OPS.save) stack.push(ctm);
      else if (fn === OPS.restore) ctm = stack.pop() || ctm;
      else if (fn === OPS.transform) ctm = U.transform(ctm, a);
      else if (fn === OPS.paintFormXObjectBegin) { stack.push(ctm); if (Array.isArray(a[0]) && a[0].length === 6) ctm = U.transform(ctm, a[0]); }
      else if (fn === OPS.paintFormXObjectEnd) ctm = stack.pop() || ctm;
      else if (fn === OPS.paintImageXObject || fn === OPS.paintInlineImageXObject || fn === OPS.paintImageMaskXObject || fn === OPS.paintImageXObjectRepeat || fn === OPS.paintSolidColorImageMask)
        fromPts([[0, 0], [1, 0], [0, 1], [1, 1]], 'img');
      else if (fn === OPS.constructPath) {
        // Straight horizontal / vertical pieces are kept one by one (table borders, rules, axes): a whole table grid
        // is often drawn as a single path, and one bounding box for it would hide the grid. Everything else
        // (curves, slanted lines) counts as one drawing box for the path.
        // How the path is painted decides what it can be: a clipping path draws nothing; a filled shape has no
        // border lines (only a thin filled bar is a line); stroked shapes give lines.
        let paint = 'S';
        for (let j = i + 1; j < Math.min(i + 4, ol.fnArray.length); j++) { const p = PAINT.get(ol.fnArray[j]); if (p) { paint = p; break; } if (ol.fnArray[j] !== OPS.clip && ol.fnArray[j] !== OPS.eoClip) break; }
        if (paint === 'N') continue;
        const fillOnly = paint === 'F';
        const ops = a[0], args = a[1], rest = []; let k = 0, sub = [];
        const thinBox = pts => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), bx = box(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)); return bx; };
        const seg = (p, q, edge) => {
          const dx = Math.abs(p[0] - q[0]), dy = Math.abs(p[1] - q[1]);
          if (dy < 0.6 && dx > 0.6) out.push(Object.assign(box(Math.min(p[0], q[0]), p[1] - 0.3, Math.max(p[0], q[0]), p[1] + 0.3), { kind: 'path', seg: 'h', edge }));
          else if (dx < 0.6 && dy > 0.6) out.push(Object.assign(box(p[0] - 0.3, Math.min(p[1], q[1]), p[0] + 0.3, Math.max(p[1], q[1])), { kind: 'path', seg: 'v', edge }));
          else return false;
          return true;
        };
        const flush = () => {
          if (fillOnly && sub.length > 1) {   // a filled shape: a line only if it is a thin bar; a filled rectangle is shading
            const bx = thinBox(sub), axis = sub.every((p, j) => !j || Math.abs(p[0] - sub[j - 1][0]) < 0.6 || Math.abs(p[1] - sub[j - 1][1]) < 0.6);
            if (H_(bx) < 2.5 && W_(bx) > 0.6) out.push(Object.assign(bx, { kind: 'path', seg: 'h' }));
            else if (W_(bx) < 2.5 && H_(bx) > 0.6) out.push(Object.assign(bx, { kind: 'path', seg: 'v' }));
            else if (axis && sub.length >= 4 && sub.length <= 5) out.push(Object.assign(bx, { kind: 'path', rect: true, fill: true }));
            else rest.push(...sub);
            sub = []; return;
          }
          for (let j = 1; j < sub.length; j++) if (!seg(sub[j - 1], sub[j], false)) rest.push(sub[j - 1], sub[j]); if (sub.length === 1) rest.push(sub[0]); sub = [];
        };
        for (const op of ops) {
          if (op === OPS.rectangle) {
            flush();
            const [x, y, w, h] = args.slice(k, k + 4); k += 4;
            const c = [toVp(x, y), toVp(x + w, y), toVp(x + w, y + h), toVp(x, y + h)];
            const bx = box(Math.min(...c.map(p => p[0])), Math.min(...c.map(p => p[1])), Math.max(...c.map(p => p[0])), Math.max(...c.map(p => p[1])));
            if (H_(bx) < 2.5 && W_(bx) > 0.6) out.push(Object.assign(bx, { kind: 'path', seg: 'h' }));        // a line drawn as a thin bar
            else if (W_(bx) < 2.5 && H_(bx) > 0.6) out.push(Object.assign(bx, { kind: 'path', seg: 'v' }));
            else if (fillOnly) out.push(Object.assign(bx, { kind: 'path', rect: true, fill: true }));                 // shading: no border lines
            else { out.push(Object.assign(bx, { kind: 'path', rect: true })); for (let j = 0; j < 4; j++) seg(c[j], c[(j + 1) % 4], true); }   // a cell box: its sides are borders too
          }
          else if (op === OPS.moveTo) { flush(); sub.push(toVp(args[k], args[k + 1])); k += 2; }
          else if (op === OPS.lineTo) { sub.push(toVp(args[k], args[k + 1])); k += 2; }
          else if (op === OPS.curveTo) { rest.push(...sub, toVp(args[k], args[k + 1]), toVp(args[k + 2], args[k + 3]), toVp(args[k + 4], args[k + 5])); sub = [toVp(args[k + 4], args[k + 5])]; k += 6; }
          else if (op === OPS.curveTo2 || op === OPS.curveTo3) { rest.push(...sub, toVp(args[k], args[k + 1]), toVp(args[k + 2], args[k + 3])); sub = [toVp(args[k + 2], args[k + 3])]; k += 4; }
          else if (op === OPS.closePath) { if (sub.length > 2) sub.push(sub[0]); }
        }
        flush();
        if (rest.length > 1) { const xs = rest.map(p => p[0]), ys = rest.map(p => p[1]); out.push(Object.assign(box(Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)), { kind: 'path' })); }
      }
    }
    return out.length > 6000 ? out.filter(b => !b.edge).slice(0, 6000) : out;
  }

  /* ---------- text lines in content-stream (reading) order ---------- */
  function textLines(pdfjs, tc, vp) {
    const U = pdfjs.Util, items = [];
    tc.items.forEach(it => {
      if (!it.str || !it.str.trim()) { if (it.str && items.length) items[items.length - 1].sp = true; return; }
      const t = U.transform(vp.transform, it.transform), h = Math.hypot(t[2], t[3]) || Math.abs(it.height) || 10;
      const x = t[4], base = t[5], w = Math.abs(it.width) * vp.scale || it.str.length * h * 0.5;
      items.push({ str: it.str, b: box(x, base - h * 0.86, x + w, base + h * 0.2), h, base });
    });
    const lines = []; let L = null;
    items.forEach(it => {
      const same = L && Math.abs(it.base - L.base) < Math.min(it.h, L.h) * 0.5 && it.b.x0 > L.b.x1 - L.h * 0.5;
      if (!same) { L = { items: [], b: it.b, base: it.base, h: it.h }; lines.push(L); }
      L.items.push(it); L.b = union(L.b, it.b); L.h = Math.max(L.h, it.h);
    });
    lines.forEach((l, i) => {
      l.i = i; let txt = '', big = 0, nums = 0; const cut = [0];   // cut: where a wide gap (a new cell) starts in txt
      l.items.forEach((it, j) => {
        if (j) { const gap = it.b.x0 - l.items[j - 1].b.x1; if (gap > l.h * 1.1) { big++; cut.push(txt.length); } if (!/\s$/.test(txt) && !/^\s/.test(it.str) && (gap > l.h * 0.15 || l.items[j - 1].sp)) txt += ' '; }
        txt += it.str; if (/^[\s\d.,±%()+\-−–*/<>=]+$/.test(it.str.trim())) nums++;
      });
      l.text = txt.replace(/\s+/g, ' ').trim(); l.cells = big + 1; l.nums = nums;
      l.runs = cut.map((c, k) => txt.slice(c, cut[k + 1]).replace(/\s+/g, ' ').trim());   // the text of each cell-like run
      const f = l.items[0]; l.cw = W_(f.b) / Math.max(1, f.str.trim().length);            // width of the first character
      l.lw = leadW(l.items) || l.cw;                                                     // … and of its first piece that a break cannot split
    });
    return lines;
  }

  /* ---------- one page: find regions ---------- */
  function regions(lines, gfx, vp, pageNo) {
    const PW = vp.width, PH = vp.height, pageArea = PW * PH;
    const fH = median(lines.filter(l => l.text.length > 20).map(l => l.h)) || median(lines.map(l => l.h)) || 10;
    const colW = median(lines.filter(l => l.text.length > 50).map(l => W_(l.b))) || PW * 0.75;
    const tabular = l => l.cells >= 3 || (l.cells >= 2 && (l.nums >= 1 || W_(l.b) < colW * 0.7));
    const bodyLine = l => !tabular(l) && W_(l.b) >= colW * 0.75 && l.h > fH * 0.85 && l.h < fH * 1.2 && l.text.length > 35;
    const capKind = l => TAB_CAP.test(l.text) ? 'table' : FIG_CAP.test(l.text) ? 'figure' : null;
    const nWords = l => l.text.split(/\s+/).filter(Boolean).length;
    // reads like running prose: never part of a figure or a table
    const sentenceLike = l => bodyLine(l) || (!tabular(l) && nWords(l) >= 7 && l.h > fH * 0.88);
    // footnote under a table ("Note.", "*p < .05", "† …", "a …", "주:", "출처:")
    const noteLine = l => l.h < fH * 0.97 && /^(Note|Notes|Source|Sources|\*|†|‡|§|[a-e][\s.)]|주[:)\s]|자료[:\s]|출처[:\s])/.test(l.text);
    const used = new Set(), reserved = new Set(), out = [];   // used: text taken into a figure or table; reserved: body text with a fixed place (table captions, notes)
    const g = gfx.filter(b => area(b) < pageArea * 0.85 && b.x1 > 0 && b.y1 > 0 && b.x0 < PW && b.y0 < PH);
    const rules = g.filter(b => b.kind === 'path' && H_(b) < 2.5 && W_(b) > 25);
    const take = l => used.add(l.i);

    // caption block: the caption line and the lines that continue it (tight spacing, same column)
    function captionBlock(l) {
      const blk = [l]; let last = l;
      for (let k = l.i + 1; k < lines.length && blk.length < 8; k++) {
        const n = lines[k]; if (used.has(n.i) || reserved.has(n.i) || capKind(n) || tabular(n)) break;
        const gap = n.b.y0 - last.b.y1;
        if (gap < -fH * 0.3 || gap > fH * 0.75 || xOverlap(n.b, l.b) < Math.min(W_(n.b), W_(l.b)) * 0.5) break;
        if (Math.abs(n.h - l.h) > l.h * 0.08) break;                           // caption type size ends → body text resumes
        if (ENDS.test(last.text) && n.b.x0 > l.b.x0 + fH * 0.8) break;          // an indented new paragraph after a finished caption
        if (ENDS.test(last.text) && l.h > fH * 0.95) break;                     // caption set in body type: after its sentence ends, it's body text again
        blk.push(n); last = n;
      }
      return blk;
    }
    // the lines of one block (a caption, a note) as one text; a line that ends where the next character no longer
    // fitted gets a mark instead of a space (see Joiner)
    const joinLines = ls => { const edge = Math.max(...ls.map(l => l.b.x1)); return ls.map((l, k) => (k ? (cutAt(ls[k - 1].text, l.text) && edge - ls[k - 1].b.x1 < l.lw + 0.5 && Math.abs(ls[k - 1].h - l.h) < Math.min(ls[k - 1].h, l.h) * 0.15 ? J_CELL : ' ') : '') + l.text).join('').replace(/(\w)- (\w)/g, '$1$2'); };
    const capInfo = blk => ({ b: blk.reduce((a, x) => union(a, x.b), blk[0].b), text: joinLines(blk), lines: blk });
    /* rebuild a table's grid from the positions of its words:
       rows = shared baselines; columns = x ranges where text sits in most rows (gutters are where it never does);
       a cell crossing a gutter spans columns; a row that only continues cells of the row above is merged into it;
       rows above the rule under the header are header rows; footnote lines become the table note. */
    function buildTable(tl, b) {
      let body = tl.slice().sort((a, c) => a.b.y0 - c.b.y0);
      const notes = []; while (body.length > 1 && noteLine(body[body.length - 1]) && !tabular(body[body.length - 1])) notes.unshift(body.pop());
      const its = body.flatMap(l => l.items).filter(i => i.str.trim()).sort((a, c) => a.base - c.base || a.b.x0 - c.b.x0);
      if (its.length < 4) return null;
      const rows = [];
      its.forEach(it => { const r = rows.find(r => Math.abs(r.base - it.base) < Math.min(r.h, it.h) * 0.45); if (r) { r.items.push(it); r.h = Math.max(r.h, it.h); } else rows.push({ base: it.base, h: it.h, items: [it] }); });
      rows.sort((a, c) => a.base - c.base);
      rows.forEach(r => {
        // (a chunk keeps its height and its last item: a file that sets each syllable apart — "고","전"," ","정" — still
        //  gives one chunk per cell, spaced where the file has a space or a gap)
        r.items.sort((a, c) => a.b.x0 - c.b.x0); r.chunks = []; let ch = null;
        r.items.forEach(it => {
          const gap = ch ? it.b.x0 - ch.x1 : Infinity;
          if (ch && gap < Math.max(it.h, ch.h) * 0.8) { ch.t += ((gap > it.h * 0.12 || ch.last.sp) && !/\s$/.test(ch.t) && !/^\s/.test(it.str) ? ' ' : '') + it.str; ch.x1 = Math.max(ch.x1, it.b.x1); ch.h = Math.max(ch.h, it.h); ch.last = it; }
          else { ch = { x0: it.b.x0, x1: it.b.x1, t: it.str, h: it.h, last: it }; r.chunks.push(ch); }
        });
        r.chunks.forEach(c => { c.t = c.t.replace(/\s+/g, ' ').trim(); });
      });
      const counts = rows.map(r => r.chunks.length), maxC = Math.max(...counts);
      if (maxC < 2 || rows.length < 2) return null;
      // column coverage from the rows with the usual number of cells (spanning headers would hide the gutters)
      const ref = rows.filter(r => r.chunks.length >= Math.max(2, median(counts)));
      const X0 = Math.floor(Math.min(...rows.flatMap(r => r.chunks.map(c => c.x0)))), X1 = Math.ceil(Math.max(...rows.flatMap(r => r.chunks.map(c => c.x1))));
      const cov = new Array(X1 - X0 + 1).fill(0);
      ref.forEach(r => r.chunks.forEach(c => { for (let x = Math.floor(c.x0) - X0; x <= Math.ceil(c.x1) - X0; x++) cov[x]++; }));
      const need = Math.max(1, Math.floor(ref.length * 0.15)), cols = [];
      for (let x = 0; x < cov.length; x++) { if (cov[x] >= need) { const last = cols[cols.length - 1]; if (last && x - last[1] <= Math.max(2, fH * 0.25)) last[1] = x; else cols.push([x, x]); } }
      const C = cols.map(([a, c]) => [a + X0, c + X0]);
      if (C.length < 2) return null;
      const colsOf = c => { const hit = C.map((k, i) => [i, Math.min(c.x1, k[1]) - Math.max(c.x0, k[0])]).filter(([, o]) => o > -1).map(([i]) => i); if (hit.length) return [hit[0], hit[hit.length - 1]]; const mid = (c.x0 + c.x1) / 2; let best = 0; C.forEach((k, i) => { if (Math.abs((k[0] + k[1]) / 2 - mid) < Math.abs((C[best][0] + C[best][1]) / 2 - mid)) best = i; }); return [best, best]; };
      let grid = rows.map(r => {
        const cells = new Array(C.length).fill(null);
        r.chunks.forEach(c => {
          const [a, z] = colsOf(c), cur = cells[a];
          if (cur && !cur.cov) { cur.t += ' ' + c.t; return; }                  // two pieces in one cell
          if (cur && cur.cov) { for (let k = a - 1; k >= 0; k--) if (cells[k] && !cells[k].cov) { cells[k].span = a - k; break; } }   // shrink a span it ran into
          cells[a] = { t: c.t, span: z - a + 1, x1: c.x1 };
          for (let k = a + 1; k <= z; k++) cells[k] = cells[k] || { cov: true };
        });
        return { base: r.base, h: r.h, cells };
      });
      // wrapped cells: a row with an empty first column and fewer filled cells continues the row above
      const inRules = rules.filter(r => hits(grow(b, 2), r));
      const ruleYs = inRules.map(r => r.y0).sort((a, c) => a - c);
      const wideYs = inRules.filter(r => W_(r) >= W_(b) * 0.75).map(r => r.y0).sort((a, c) => a - c);
      // a short rule right under a header cell ("Accuracy" over Dev / Test) says which columns that cell spans
      grid.forEach((r, ri) => r.cells.forEach((c, k) => {
        if (!c || c.cov) return;
        const under = inRules.find(q => W_(q) < W_(b) * 0.75 && q.y0 > r.base && q.y0 - r.base < r.h * 1.3 && q.x0 <= C[k][1] && q.x1 >= C[k][0]);
        if (!under) return;
        const ks = C.map((x, i) => i).filter(i => C[i][0] >= under.x0 - 3 && C[i][1] <= under.x1 + 3);
        if (ks.length > 1 && ks[0] <= k && ks.every(i => i === k || !r.cells[i] || r.cells[i].cov)) {
          const a = ks[0]; if (a !== k) { r.cells[a] = c; r.cells[k] = { cov: true }; }
          c.span = ks.length; ks.slice(1).forEach(i => { r.cells[i] = { cov: true }; });
        }
      }));
      const ruleBetween = (y1, y2) => ruleYs.some(y => y > y1 && y < y2);
      const merged = [];
      grid.forEach(r => {
        const filled = r.cells.filter(c => c && !c.cov).length, prev = merged[merged.length - 1];
        if (prev && !r.cells[0] && filled < C.length && r.base - prev.base < prev.h * 1.6 && !ruleBetween(prev.base, r.base)) {
          r.cells.forEach((c, k) => { if (!c || c.cov) return; if (prev.cells[k] && !prev.cells[k].cov) { const p = prev.cells[k]; p.t += (cutAt(p.t, c.t) && C[k][1] - p.x1 < r.h * 0.9 ? J_CELL : ' ') + c.t; p.x1 = c.x1; } else prev.cells[k] = c; });
          prev.base = r.base; return;
        }
        merged.push(r);
      });
      grid = merged;
      // header rows: above the first rule that sits between rows; otherwise a first row of words over rows of numbers
      const NUMRE = /^[\s(]*[-−–+±]?\s*[\d.,]+\s*%?\s*(?:[±]\s*[\d.,]+)?\s*[)*†‡a-c]*$/;
      let head = 0;
      const mid = wideYs.find(y => y > grid[0].base && y < grid[grid.length - 1].base);   // the full-width rule under the header
      if (mid != null) head = grid.filter(r => r.base < mid).length;
      else if (grid.length > 2 && !grid[0].cells.some(c => c && !c.cov && NUMRE.test(c.t)) && grid.slice(1).some(r => r.cells.some(c => c && !c.cov && NUMRE.test(c.t)))) head = 1;
      if (head >= grid.length) head = 1;
      // header lines that fill different columns (a label set lower to centre it) are one header row
      for (let i = 1; i < head; i++) {
        const a = grid[i - 1], z = grid[i];
        if (!ruleBetween(a.base, z.base) && a.cells.every((c, k) => !c || !z.cells[k])) { z.cells = z.cells.map((c, k) => c || a.cells[k]); grid.splice(i - 1, 1); head--; i--; }
      }
      // a label in the last header row with nothing above it spans the header rows (rowspan)
      if (head > 1) grid[head - 1].cells.forEach((c, k) => { if (c && !c.cov && grid.slice(0, head - 1).every(r => !r.cells[k])) { c.rows = head; grid.slice(0, head - 1).forEach(r => { r.cells[k] = { cov: true }; }); grid[head - 1].cells[k] = c; } });
      if (head > 1) grid.forEach((r, ri) => { if (ri < head - 1) return; r.cells.forEach((c, k) => { if (c && c.rows) { grid[0].cells[k] = c; r.cells[k] = { cov: true }; } }); });
      const out = grid.map(r => r.cells.map(c => c && c.cov ? 0 : c ? { t: c.t, span: c.span > 1 ? c.span : undefined, rows: c.rows > 1 ? c.rows : undefined, num: NUMRE.test(c.t) || undefined } : null));
      return { cols: C.length, head, rows: out, note: notes.length ? joinLines(notes) : '' };
    }
    /* grid tables: cells come from the border lines. A border piece that is missing between two cells joins them
       (merged cell → colspan / rowspan). The words in each cell are read in order. */
    const NUMC = /^[\s(]*[-−–+±]?\s*[\d.,]+\s*%?\s*(?:[±]\s*[\d.,]+)?\s*[)*†‡a-c]*$/;
    function gridTable(tl, H, V, b) {
      const tol = 2.5, uniq = vals => { const o = []; vals.sort((a, c) => a - c).forEach(v => { if (!o.length || v - o[o.length - 1] > tol) o.push(v); }); return o; };
      const thin = arr => arr.filter((v, i) => i === 0 || v - arr[i - 1] >= 4);            // double rules → one boundary
      let xs = thin(uniq(V.map(s => (s.x0 + s.x1) / 2))), ys = thin(uniq(H.map(s => (s.y0 + s.y1) / 2)));
      if (xs[0] - b.x0 > 4) xs.unshift(b.x0); if (b.x1 - xs[xs.length - 1] > 4) xs.push(b.x1);
      if (ys[0] - b.y0 > 4) ys.unshift(b.y0); if (b.y1 - ys[ys.length - 1] > 4) ys.push(b.y1);
      const R = ys.length - 1, Cn = xs.length - 1;
      if (R < 2 || Cn < 2 || R * Cn > 2500) return null;
      const vAt = (x, a, z) => V.some(s => Math.abs((s.x0 + s.x1) / 2 - x) <= tol && Math.min(s.y1, z) - Math.max(s.y0, a) >= (z - a) * 0.6);
      const hAt = (y, a, z) => H.some(s => Math.abs((s.y0 + s.y1) / 2 - y) <= tol && Math.min(s.x1, z) - Math.max(s.x0, a) >= (z - a) * 0.6);
      const par = Array.from({ length: R * Cn }, (_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i])), join = (a, c) => { par[find(a)] = find(c); };
      for (let r = 0; r < R; r++) for (let c = 0; c < Cn; c++) {
        if (c > 0 && !vAt(xs[c], ys[r], ys[r + 1])) join(r * Cn + c - 1, r * Cn + c);
        if (r > 0 && !hAt(ys[r], xs[c], xs[c + 1])) join((r - 1) * Cn + c, r * Cn + c);
      }
      const grp = new Map();
      for (let r = 0; r < R; r++) for (let c = 0; c < Cn; c++) { const k = find(r * Cn + c), g0 = grp.get(k) || { r0: r, r1: r, c0: c, c1: c, n: 0, items: [] }; g0.r0 = Math.min(g0.r0, r); g0.r1 = Math.max(g0.r1, r); g0.c0 = Math.min(g0.c0, c); g0.c1 = Math.max(g0.c1, c); g0.n++; grp.set(k, g0); }
      // a merged area that is not a rectangle can't be drawn as one cell: keep its cells apart
      const cellOf = (r, c) => { const g0 = grp.get(find(r * Cn + c)); return g0.n === (g0.r1 - g0.r0 + 1) * (g0.c1 - g0.c0 + 1) ? g0 : (g0.split = g0.split || {}, g0.split[r * Cn + c] = g0.split[r * Cn + c] || { r0: r, r1: r, c0: c, c1: c, items: [] }); };
      const idx = (arr, v) => { for (let i = 0; i < arr.length - 1; i++) if (v < arr[i + 1]) return i; return arr.length - 2; };
      tl.flatMap(l => l.items).forEach(it => { const cx = (it.b.x0 + it.b.x1) / 2, cy = it.base - it.h * 0.35; if (cx < xs[0] - 2 || cx > xs[Cn] + 2 || cy < ys[0] - 2 || cy > ys[R] + 2) return; cellOf(Math.max(0, idx(ys, cy)), Math.max(0, idx(xs, cx))).items.push(it); });
      // edge: how far right the text of the cell's column reaches. A line in the cell that ends where the next character
      // no longer fitted gets a mark instead of a space (see Joiner).
      const textOf = (its, edge) => { its.sort((a, c) => Math.abs(a.base - c.base) < Math.min(a.h, c.h) * 0.5 ? a.b.x0 - c.b.x0 : a.base - c.base); let t = '', p = null; its.forEach(it => { if (p) { const newLine = Math.abs(it.base - p.base) >= Math.min(it.h, p.h) * 0.5; const gap = it.b.x0 - p.b.x1; if (newLine && cutAt(t, it.str) && edge - p.b.x1 < leadW(its.slice(its.indexOf(it)).filter(q => Math.abs(q.base - it.base) < it.h * 0.5)) + 0.5) t += J_CELL; else if ((newLine || gap > it.h * 0.12 || p.sp) && !/\s$/.test(t) && !/^\s/.test(it.str) && !(newLine && /-$/.test(t))) t += ' '; if (newLine && /[A-Za-z]-$/.test(t)) t = t.slice(0, -1); } t += it.str; p = it; }); return t.replace(/\s+/g, ' ').trim(); };
      const colR = new Array(Cn).fill(-Infinity);
      for (let r = 0; r < R; r++) for (let c = 0; c < Cn; c++) { const g0 = cellOf(r, c); if (g0.c0 === g0.c1) g0.items.forEach(it => { if (it.b.x1 > colR[g0.c0]) colR[g0.c0] = it.b.x1; }); }
      let rows = [];
      for (let r = 0; r < R; r++) { const row = []; for (let c = 0; c < Cn; c++) { const g0 = cellOf(r, c); if (g0.r0 !== r || g0.c0 !== c) { row.push(0); continue; } const t = textOf(g0.items, g0.c0 === g0.c1 ? colR[g0.c0] : Math.max(...g0.items.map(it => it.b.x1))); row.push(t || g0.r1 > g0.r0 || g0.c1 > g0.c0 ? { t, span: g0.c1 > g0.c0 ? g0.c1 - g0.c0 + 1 : undefined, rows: g0.r1 > g0.r0 ? g0.r1 - g0.r0 + 1 : undefined, num: NUMC.test(t) || undefined } : null); } rows.push(row); }
      // drop empty spacer rows (no text, no merged cells) — also the empty strip where a page cuts a framed table off: one
      // empty cell across the row
      rows = rows.filter(row => row.some(c => c === 0 || (c && (c.t || c.rows))) && !row.every((c, k) => c === null || (c && !c.t && !c.rows) || (c === 0 && row.slice(0, k).some(x => x && !x.t && x.span > 1))));
      const filled = rows.flat().filter(c => c && c.t).length;
      if (!filled || rows.length < 2) return null;
      const r0 = rows[0], head = r0.some(c => c && c.t && !c.num) ? Math.max(1, ...r0.map(c => (c && c.rows) || 1)) : 0;
      return { cols: Cn, head: Math.min(head, rows.length - 1), rows, note: '', grid: true };
    }

    /* ---------- tables: only what a drawn frame encloses ----------
       A table is found from its lines alone — never from a caption, and never from text that merely lines up:
         1) a frame of crossing lines: a box or grid whose top and bottom lines run its whole width;
         2) the frame of a ruled table without side lines: equally long horizontal rules, from the top one to the bottom one.
       Only the text inside that rectangle belongs to the table. Everything outside it — the caption, notes, the lines
       around it — is body text. */
    const proseIn = ref => l => (!tabular(l) && nWords(l) >= 6 && l.h > fH * 0.88 && W_(l.b) >= Math.min(W_(ref), colW) * 0.72) || bodyLine(l);
    // a border drawn round a table as one path (a rounded box), its sides running along the table's own lines
    const frameOf = (b, bb) => b.kind === 'path' && !b.seg && !b.rect && Math.abs(b.x0 - bb.x0) <= 4 && Math.abs(b.x1 - bb.x1) <= 4 && b.y0 <= bb.y0 + 4 && b.y1 >= bb.y1 - 4;
    // pictures and curves inside a frame: a chart or diagram, not a table (the table's own border is not one)
    const artIn = bb => g.filter(b => (b.kind === 'img' || (b.kind === 'path' && !b.seg && !b.rect && !frameOf(b, bb))) && inter(b, bb) > area(b) * 0.5).reduce((a, b) => a + inter(b, bb), 0);
    const realRows = t => t.rows.filter(r => r.filter(c => c && c.t).length >= 2).length;
    const capLineNear = (bb, kind, up, down) => lines.some(l => capKind(l) === kind && xOverlap(l.b, bb) > 0 && ((bb.y0 - l.b.y1 > -2 && bb.y0 - l.b.y1 < fH * up) || (l.b.y0 - bb.y1 > -2 && l.b.y0 - bb.y1 < fH * down)));
    // a frame captioned as a figure (and not as a table) is that figure
    const isFigure = bb => capLineNear(bb, 'figure', 3, 3) && !capLineNear(bb, 'table', 8, 3.5);

    /* 1) frames of crossing lines */
    {
      const S = g.filter(s => s.seg && (s.seg === 'h' ? W_(s) > 5 : H_(s) > 5)).slice(0, 3000);
      const par = S.map((_, i) => i), find = i => par[i] === i ? i : (par[i] = find(par[i]));
      for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) if (hits(grow(S[i], 2), S[j])) par[find(i)] = find(j);
      const cl = new Map(); S.forEach((s, i) => { const k = find(i); (cl.get(k) || cl.set(k, []).get(k)).push(s); });
      // smallest frames first: a border drawn around a page or section must not take the tables inside it
      const bbOf = set => set.reduce((a, s) => union(a, s), box(set[0].x0, set[0].y0, set[0].x1, set[0].y1));
      [...cl.values()].map(set => ({ set, bb: bbOf(set) })).sort((a, c) => area(a.bb) - area(c.bb)).forEach(({ set, bb: full }) => {
        let H = set.filter(s => s.seg === 'h'), bb = full; const V = set.filter(s => s.seg === 'v');
        // lines drawn only between rows and columns, the outside a rounded border (often with a shaded header row): the
        // border gives the top and bottom edges — without it the header and the last row fall out of the table
        const F = g.find(b => frameOf(b, full));
        if (F) { H = H.concat([F.y0, F.y1].map(y => ({ seg: 'h', x0: F.x0, x1: F.x1, y0: y - 0.4, y1: y + 0.4 }))); full = union(full, F); bb = full; }
        if (H.length < 2 || !V.length) return;
        if (W_(bb) < 40 || H_(bb) < 14 || area(bb) > pageArea * 0.9) return;
        // the frame's top and bottom edges must be drawn along (nearly) its whole width
        const yc = s => (s.y0 + s.y1) / 2, at = y => H.filter(s => Math.abs(yc(s) - y) <= 2.5);
        const cover = y => { let len = 0, end = -Infinity; at(y).map(s => [s.x0, s.x1]).sort((a, c) => a[0] - c[0]).forEach(([a, z]) => { if (z > end) { len += z - Math.max(a, end); end = z; } }); return len / W_(full); };
        if (cover(bb.y0) < 0.85 || cover(bb.y1) < 0.85) {
          // Side lines that run on past the first or last full-width line, over an empty strip, are the stub of a row the
          // page end cut off (the row itself is on the neighbouring page): the frame is what the full-width lines close.
          const ys = [...new Set(H.map(s => Math.round(yc(s))))].sort((a, c) => a - c).filter(y => cover(y) >= 0.85);
          if (ys.length < 2) return;
          bb = box(full.x0, Math.min(...at(ys[0]).map(s => s.y0)), full.x1, Math.max(...at(ys[ys.length - 1]).map(s => s.y1)));
          if (H_(bb) < 14 || lines.some(l => inter(l.b, full) > area(l.b) * 0.6 && inter(l.b, grow(bb, 1)) < area(l.b) * 0.4)) return;
          H = H.filter(s => s.y0 >= bb.y0 - 2 && s.y1 <= bb.y1 + 2);
        }
        if (out.some(o => inter(o.b, bb) > area(o.b) * 0.5)) return;                    // a frame around other tables is not a table
        const inside = lines.filter(l => !used.has(l.i) && inter(l.b, grow(bb, 1)) > area(l.b) * 0.6);
        if (inside.length < 2 || artIn(bb) > area(bb) * 0.2 || isFigure(bb)) return;
        let t = gridTable(inside, H, V, bb);
        if (t) {   // a grid whose cells are mostly empty is a chart's grid or a form, not a table
          const cells = t.rows.flat().filter(c => c !== 0), filled = cells.filter(c => c && c.t).length;
          if (filled < 2 || filled < cells.length * 0.3) return;
        } else {   // a box without column lines: a table only if its text stands in columns (a framed paragraph is body text)
          if (inside.some(proseIn(bb))) return;
          t = buildTable(inside, bb);
          if (!t || realRows(t) < 2) return;
        }
        inside.forEach(take);
        out.push({ kind: 'table', b: bb, ext: full, caption: '', label: '', lines: inside, table: t });
      });
    }

    /* 2) ruled tables without side lines: the rectangle between equally long horizontal rules */
    {
      const mr = [];   // rules, with pieces drawn end to end (cell by cell) joined into one line
      rules.filter(r => !out.some(o => hits(grow(o.ext || o.b, 2), r))).sort((a, c) => a.x0 - c.x0).forEach(r => {
        const yc = (r.y0 + r.y1) / 2, m = mr.find(m => Math.abs(m.yc - yc) <= 1.2 && r.x0 <= m.x1 + 3);
        if (m) { m.x1 = Math.max(m.x1, r.x1); m.y0 = Math.min(m.y0, r.y0); m.y1 = Math.max(m.y1, r.y1); } else mr.push({ x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1, yc });
      });
      const wide = mr.filter(r => W_(r) > 40).sort((a, c) => a.yc - c.yc);
      const same = (a, c) => Math.abs(a.x0 - c.x0) <= 4 && Math.abs(a.x1 - c.x1) <= 4;
      const mid = l => (l.b.y0 + l.b.y1) / 2, done = new Set();
      wide.forEach((top, i) => {
        if (done.has(i)) return;
        const prose = proseIn(top), inX = l => !used.has(l.i) && xOverlap(l.b, top) > W_(l.b) * 0.6;
        const grp = [i];
        for (let j = i + 1; j < wide.length; j++) {
          const r = wide[j]; if (done.has(j) || !same(top, r)) continue;
          const last = wide[grp[grp.length - 1]];
          const between = lines.filter(l => inX(l) && mid(l) > last.yc && mid(l) < r.yc);
          if (!between.length) { if (r.yc - last.yc > fH * 1.5) break; grp.push(j); continue; }   // a double rule
          if (between.some(l => prose(l) || capKind(l))) break;                                    // running text or a caption: outside any table
          grp.push(j);
        }
        if (grp.length < 2) return;
        const bot = wide[grp[grp.length - 1]], bb = box(top.x0, top.y0, top.x1, bot.y1);
        const inside = lines.filter(l => inX(l) && mid(l) > top.yc && mid(l) < bot.yc);
        if (inside.length < 2 || H_(bb) < 14 || artIn(bb) > area(bb) * 0.2 || isFigure(bb)) return;
        const t = buildTable(inside, bb);
        if (!t || realRows(t) < 2) return;                                                         // text between the rules must stand in columns
        grp.forEach(k => done.add(k)); inside.forEach(take);
        out.push({ kind: 'table', b: bb, caption: '', label: '', lines: inside, table: t });
      });
    }

    /* what stands next to a table stays body text, as paragraphs of its own: the caption (it also gives the table
       its number) and the notes right under the frame */
    const solo = (ls, text) => ls.forEach((l, k) => { reserved.add(l.i); if (k) l.soloSkip = true; else l.solo = text; });
    const joinText = joinLines;
    out.filter(r => r.kind === 'table').forEach(r => {
      const bb = r.b;
      // right next to a real frame, "Table 8 Scores by group" (no punctuation after the number) is a caption too
      const cap = lines.filter(l => !used.has(l.i) && !reserved.has(l.i) && (capKind(l) === 'table' || TAB_LOOSE.test(l.text)) && xOverlap(l.b, bb) > 0 && l.b.y1 > bb.y0 - fH * 12 && l.b.y0 < bb.y1 + fH * 3.5)
        .map(l => { const blk = capInfo(captionBlock(l)); return { blk, d: blk.b.y1 <= bb.y0 + 2 ? bb.y0 - blk.b.y1 : blk.b.y0 >= bb.y1 - 2 ? blk.b.y0 - bb.y1 : -99 }; })
        .filter(x => x.d > -3 && x.d < fH * 3.5).sort((a, c) => a.d - c.d)[0];
      if (cap) { r.label = labelOf(cap.blk.text, 'table'); solo(cap.blk.lines, cap.blk.text); }
      const below = lines.filter(l => !used.has(l.i) && !reserved.has(l.i) && l.b.y0 >= bb.y1 - 1 && l.b.y0 - bb.y1 < fH * 8 && xOverlap(l.b, bb) > W_(l.b) * 0.5).sort((a, c) => a.b.y0 - c.b.y0);
      const notes = []; let y = bb.y1, cur = null;
      for (const l of below) {
        const gap = l.b.y0 - y;
        if (noteLine(l) && !capKind(l) && gap < fH * 1.6) { cur = [l]; notes.push(cur); }
        else if (cur && gap < fH * 0.75 && Math.abs(l.h - cur[0].h) < cur[0].h * 0.08 && l.h < fH * 0.97 && !capKind(l)) cur.push(l);
        else break;
        y = l.b.y1;
      }
      notes.forEach(ls => solo(ls, joinText(ls)));
    });

    /* figures: cluster the remaining graphics */
    // A backdrop is not a drawing: a filled rectangle that tints a large part of the page (many PDFs lay one under the
    // whole text area) or lies under running text, and a border box around most of the page.
    const isBackdrop = b => b.rect && (area(b) > pageArea * (b.fill ? 0.2 : 0.5) || (b.fill && lines.filter(l => sentenceLike(l) && inter(l.b, b) > area(l.b) * 0.6).length >= 2));
    let cl = g.filter(b => !b.edge && !isBackdrop(b) && !out.some(o => inter(o.ext || o.b, b) > area(b) * 0.5) && !(H_(b) < 2.5 && W_(b) > PW * 0.6 && (b.y0 < PH * 0.1 || b.y0 > PH * 0.9)))
      .map(b => ({ b: box(b.x0, b.y0, b.x1, b.y1), n: 1, img: b.kind === 'img' && area(b) > 600 ? 1 : 0, shape: b.rect ? 0 : 1 }));   // shape: anything that is not a plain rectangle
    const near = Math.max(6, fH * 0.7);
    // two pieces of drawing belong together only if no running text sits between them
    const prosebetween = (a, b) => { const u = union(a, b); return lines.some(l => !used.has(l.i) && sentenceLike(l) && inter(l.b, u) > area(l.b) * 0.6 && inter(l.b, a) < area(l.b) * 0.3 && inter(l.b, b) < area(l.b) * 0.3); };
    for (let changed = true; changed;) {
      changed = false;
      for (let i = 0; i < cl.length && !changed; i++) for (let j = i + 1; j < cl.length; j++) {
        if (hits(grow(cl[i].b, near), cl[j].b) && !prosebetween(cl[i].b, cl[j].b)) { cl[i] = { b: union(cl[i].b, cl[j].b), n: cl[i].n + cl[j].n, img: cl[i].img + cl[j].img, shape: cl[i].shape + cl[j].shape }; cl.splice(j, 1); changed = true; break; }
      }
    }
    // (a region that holds a whole table is not one figure: it is page furniture around tables and text)
    cl = cl.filter(c => W_(c.b) > 30 && H_(c.b) > 18 && (c.img || c.n >= 4 || area(c.b) > 6000) && area(c.b) < pageArea * 0.9
      && !out.some(o => o.kind === 'table' && inter(o.b, c.b) > area(o.b) * 0.5));
    cl.forEach(c => {
      // only the figure's own labels: short, non-prose lines inside the drawing, or axis/legend labels right at its edge
      const g0 = c.b;
      for (let pass = 0; pass < 2; pass++) lines.forEach(l => {
        if (used.has(l.i) || reserved.has(l.i) || capKind(l) || sentenceLike(l)) return;
        const inside = inter(l.b, grow(c.b, fH * 0.3)) > area(l.b) * 0.7;
        const label = nWords(l) <= 5 || l.h < fH * 0.92 || l.cells >= 3;
        const edge = hits(l.b, grow(g0, fH * 0.9)) && label && W_(l.b) <= W_(g0) * 1.1;
        if ((inside && label) || edge) { c.b = union(c.b, l.b); (c.lines = c.lines || []).push(l); take(l); }
      });
      // a "figure" that is mostly running text (a shaded box, an algorithm frame) is not a figure
      const prose = lines.filter(l => !used.has(l.i) && sentenceLike(l) && inter(l.b, c.b) > area(l.b) * 0.6);
      // caption below (most common) or above
      const capL = lines.filter(l => !used.has(l.i) && capKind(l) === 'figure' && xOverlap(l.b, c.b) > 0)
        .map(l => ({ l, d: l.b.y0 >= c.b.y1 - fH ? l.b.y0 - c.b.y1 : c.b.y0 - l.b.y1 })).filter(x => x.d > -fH && x.d < fH * 4).sort((a, b) => a.d - b.d)[0];
      if (capL) { const cap = capInfo(captionBlock(capL.l)); cap.lines.forEach(take); c.cap = cap; }
      const drop = () => { (c.lines || []).forEach(l => used.delete(l.i)); if (c.cap) c.cap.lines.forEach(l => used.delete(l.i)); };
      if (!c.cap && (area(c.b) < pageArea * 0.05 || c.b.y1 < PH * 0.1 || c.b.y0 > PH * 0.92)) return drop();
      if (!c.cap && !c.shape) return drop();                                   // nothing but plain rectangles and no caption: a shaded or framed text box
      if (prose.length >= 2 && prose.length >= (c.lines || []).length) return drop();
      if (!c.cap && !c.img && c.n <= 3 && prose.length && prose.length >= (c.lines || []).length) return drop();   // one or two shapes around a line of text: a box (rounded, tinted) holding text or a formula
      // prose that still overlaps the picture stays in the body and is blanked out of the picture
      out.push({ kind: 'figure', b: c.b, caption: c.cap ? c.cap.text : '', label: c.cap ? labelOf(c.cap.text, 'figure') : '', lines: [...(c.cap ? c.cap.lines : []), ...(c.lines || [])], blank: prose.map(l => l.b) });
    });
    // every caption still in the body ("표 4-3. …" whose table only starts on the next page, a caption with no frame)
    // is a paragraph of its own
    const freeCaps = [];
    lines.forEach(l => {
      if (used.has(l.i) || reserved.has(l.i)) return;
      const kind = capKind(l); if (!kind) return;
      const blk = capInfo(captionBlock(l)); solo(blk.lines, blk.text);
      freeCaps.push({ kind, label: labelOf(blk.text, kind), bottom: blk.b.y1 });
    });
    out.forEach((r, k) => { r.page = pageNo; r.id = `f${pageNo}-${k + 1}`; r.b = box(Math.max(0, r.b.x0 - 4), Math.max(0, r.b.y0 - 4), Math.min(PW, r.b.x1 + 4), Math.min(PH, r.b.y1 + 4)); });
    return { regions: out, used, fH, freeCaps, colW };
  }

  /* ---------- crop regions out of the rendered page ---------- */
  async function crops(page, vp, regs) {
    if (!regs.length) return;
    const s = Math.min(2.5, 2000 / vp.width), v2 = page.getViewport({ scale: s });
    const cv = document.createElement('canvas'); cv.width = Math.ceil(v2.width); cv.height = Math.ceil(v2.height);
    const ctx = cv.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, cv.width, cv.height);
    await page.render({ canvasContext: ctx, viewport: v2 }).promise;
    regs.forEach(r => {
      const sx = Math.floor(r.b.x0 * s), sy = Math.floor(r.b.y0 * s), sw = Math.ceil(W_(r.b) * s), sh = Math.ceil(H_(r.b) * s);
      const k = Math.min(1, 1600 / sw), o = document.createElement('canvas'); o.width = Math.max(1, Math.round(sw * k)); o.height = Math.max(1, Math.round(sh * k));
      const c = o.getContext('2d'); c.fillStyle = '#fff'; c.fillRect(0, 0, o.width, o.height); c.drawImage(cv, sx, sy, sw, sh, 0, 0, o.width, o.height);
      // body text that overlaps the picture stays in the body only: blank it out of the picture
      c.fillStyle = '#fff'; (r.blank || []).forEach(q => c.fillRect((q.x0 - r.b.x0 - 1) * s * k, (q.y0 - r.b.y0 - 1) * s * k, (W_(q) + 2) * s * k, (H_(q) + 2) * s * k));
      // a rebuilt table keeps only a small copy of the original, for checking
      r.src = r.table ? (() => { const m = Math.min(1, 900 / o.width), t = document.createElement('canvas'); t.width = Math.round(o.width * m); t.height = Math.round(o.height * m); t.getContext('2d').drawImage(o, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.72); })() : o.toDataURL('image/jpeg', 0.86);
    });
    cv.width = cv.height = 0;
  }

  /* ---------- a table cut by a page end ---------- */
  // the text of a table's header rows, spaces and line-end marks aside: a continuation repeats it
  const headSig = t => t.rows.slice(0, t.head).map(r => r.map(c => c === 0 ? '^' : c ? (c.t || '').replace(/[\s]/g, '') : '').join('|')).join('/');
  // the small copies of the original kept for "원본 보기": the parts one under the other, a dashed line where the page turned
  async function stackImages(a, b) {
    try {
      const [A, B] = await Promise.all([a, b].map(u => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; })));
      const w = Math.max(A.width, B.width), gap = 14, c = document.createElement('canvas');
      c.width = w; c.height = A.height + gap + B.height;
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.drawImage(A, 0, 0); x.drawImage(B, 0, A.height + gap);
      x.strokeStyle = '#9aa1a9'; x.setLineDash([6, 5]); x.beginPath(); x.moveTo(0, A.height + gap / 2); x.lineTo(w, A.height + gap / 2); x.stroke();
      const out = c.toDataURL('image/jpeg', 0.72); c.width = c.height = 0; return out;
    } catch (e) { return a; }
  }

  /* ---------- whole document ---------- */
  async function read(bytes, opts = {}) {
    const pdfjs = await lib(), prog = opts.progress || (() => {});
    const pdf = await pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise;
    const figs = {}, flow = [], joiner = Joiner();   // flow: {t, b, h, page} lines and {fig} markers, in reading order
    let nFig = 0, nTab = 0, carry = null;
    for (let n = 1; n <= pdf.numPages; n++) {
      prog(n, pdf.numPages, nFig, nTab);
      const page = await pdf.getPage(n), vp = page.getViewport({ scale: 1 });
      const [tc, gfx] = await Promise.all([page.getTextContent(), graphics(pdfjs, page, vp).catch(() => [])]);
      const lines = textLines(pdfjs, tc, vp);
      const { regions: regs, used, fH, freeCaps, colW } = regions(lines, gfx, vp, n);
      try { await crops(page, vp, regs); } catch (e) { regs.length = 0; used.clear(); }
      const margin = l => l.b.y0 > vp.height * 0.92 || l.b.y1 < vp.height * 0.07;
      const folio = l => /^\d{1,4}$/.test(l.text) || (margin(l) && FOLIO.test(l.text));      // page numbers: "12", "Page 12 of 74", "- 12 -"
      const text = lines.filter(l => !used.has(l.i) && !folio(l) && !margin(l));               // body lines, in the order they are stored
      lines.forEach(l => { if (!margin(l)) l.runs.forEach(t => joiner.learn(t)); });                 // how this document writes its words (see Joiner)
      const mid = l => (l.b.y0 + l.b.y1) / 2;

      // list items: a line that opens with a list mark ("• 각 장은 …", "1. …"), or one with a small dot or square drawn just
      // left of it — many PDFs draw the bullet as a shape, so the text has no mark; it gets one ("• "). Each item becomes a
      // paragraph of its own (see the paragraph loop below). ix = where the mark is: a line left of it ends the list.
      const dots = gfx.filter(s => !s.seg && W_(s) >= 1.5 && W_(s) <= 8 && H_(s) >= 1.5 && H_(s) <= 8 && W_(s) / H_(s) > 0.6 && W_(s) / H_(s) < 1.7);
      text.forEach(l => {
        if (BULLET.test(l.text)) { l.item = 'mark'; l.ix = l.b.x0; return; }
        if (NUMBERED.test(l.text)) { l.item = 'weak'; l.ix = l.b.x0; return; }
        const d = dots.find(s => { const c = (s.y0 + s.y1) / 2; return c > l.b.y0 && c < l.b.y1 && l.b.x0 - s.x1 > 2 && l.b.x0 - s.x1 < l.h * 1.6; });
        if (d) { l.item = 'mark'; l.ix = d.x0; l.text = '• ' + l.text; }
      });

      // what the previous page handed over: a table caption whose table opens this page, or a table the page end cut in two.
      // The rest of a cut table — the first table of this page, nothing above it, no caption of its own, the same columns
      // in the same place — joins the table it continues, as one table; its repeated header rows are dropped. A table with
      // no caption continues only if it repeats that header (or has none), so two tables that merely look alike stay apart.
      const tabs = regs.filter(r => r.kind === 'table').sort((a, c) => a.b.y0 - c.b.y0), first = tabs[0], lastTab = tabs[tabs.length - 1];
      let into = null;
      if (carry && first && first.src && !first.label && !text.some(l => mid(l) < first.b.y0)) {
        if (carry.cap) first.label = carry.cap;
        else if (carry.cols === first.table.cols && Math.abs(carry.x0 - first.b.x0) < 6 && Math.abs(carry.x1 - first.b.x1) < 6) {
          const T = figs[carry.id] && figs[carry.id].table, U = first.table;
          const sameHead = !!T && U.head > 0 && U.head === T.head && headSig(U) === headSig(T);
          if (T && (sameHead || (carry.label && !U.head) || (!U.head && T.head > 0))) {
            const F = figs[carry.id];
            U.rows.slice(sameHead ? U.head : 0).forEach(r => T.rows.push(r));
            if (U.note) T.note = T.note ? T.note + ' ' + U.note : U.note;
            F.h += Math.round(H_(first.b)); F.w = Math.max(F.w, Math.round(W_(first.b))); F.pageEnd = n;
            F.src = await stackImages(F.src, first.src);
            into = F.id;
          } else if (carry.label) first.label = carry.label + ' (이어짐)';
        }
      }
      carry = null;
      const lastCap = freeCaps.filter(c => c.kind === 'table').pop();
      if (lastCap && !text.some(l => l.b.y0 > lastCap.bottom + 1) && !regs.some(r => r.b.y0 > lastCap.bottom)) carry = { cap: lastCap.label };
      else if (lastTab && !text.some(l => mid(l) > lastTab.b.y1) && !regs.some(r => r !== lastTab && r.b.y0 > lastTab.b.y1)) carry = { label: (lastTab.label || '').replace(/ \(이어짐\)$/, ''), cols: lastTab.table.cols, x0: lastTab.b.x0, x1: lastTab.b.x1, id: into && lastTab === first ? into : lastTab.id };

      /* Where a figure or table enters the text is read off the page, not off the order in which the file stores its
         text (many PDFs store all table text after the body text of the page): it goes before the nearest body line
         below it in its column; with nothing below, after the nearest line above it. */
      const placed = new Set(into ? [first.id] : []), before = new Map(), after = new Map(), head = [];   // (a merged table is not placed again)
      const add = (m, k, r) => (m.get(k) || m.set(k, []).get(k)).push(r);
      const put = r => { if (placed.has(r.id) || !r.src) return; placed.add(r.id); figs[r.id] = { id: r.id, kind: r.kind, label: r.label, caption: r.caption, src: r.src, table: r.table || undefined, w: Math.round(W_(r.b)), h: Math.round(H_(r.b)), page: n }; flow.push({ fig: r.id, page: n }); r.kind === 'table' ? nTab++ : nFig++; };
      regs.slice().sort((a, c) => a.b.y0 - c.b.y0 || a.b.x0 - c.b.x0).forEach(r => {
        const col = text.filter(l => xOverlap(l.b, r.b) > 0);
        const below = col.filter(l => mid(l) > r.b.y1 - 2);
        if (below.length) { const y = Math.min(...below.map(l => l.b.y0)); return add(before, below.filter(l => l.b.y0 < y + fH * 3).sort((p, q) => p.i - q.i)[0].i, r); }
        const above = col.filter(l => mid(l) < r.b.y0 + 2);
        if (above.length) { const y = Math.max(...above.map(l => l.b.y1)); return add(after, above.filter(l => l.b.y1 > y - fH * 3).sort((p, q) => q.i - p.i)[0].i, r); }
        head.push(r);                                                             // a page of figures and tables only
      });
      head.forEach(put);
      lines.forEach(l => {
        (before.get(l.i) || []).forEach(put);
        if (used.has(l.i)) { if (flow.length && flow[flow.length - 1].t) flow[flow.length - 1].skip = true; return; }
        if (!folio(l) && !l.soloSkip) flow.push(l.solo ? { solo: l.solo, page: n } : { t: l.text, b: l.b, h: l.h, page: n, short: W_(l.b) < colW * 0.6, full: W_(l.b) > colW - l.cw * 2, cw: l.cw, lw: l.lw, item: l.item, ix: l.ix });   // solo: a caption or table note, a paragraph of its own
        (after.get(l.i) || []).forEach(put);
      });
      regs.forEach(put);
      page.cleanup();
    }
    prog(pdf.numPages, pdf.numPages, nFig, nTab);

    // lines → paragraphs; markers wait for the next paragraph break so they never split a sentence
    const parts = []; let pend = [], prev = null, para = [], cuts = [], listX = null;
    const block = x => x.fig ? `[[fig:${x.fig}]]` : x.solo;
    const flush = () => { if (pend.length) { parts.push(pend.map(x => `\n\n${block(x)}\n\n`).join('')); pend = []; } };
    // A paragraph is complete: a line of it that reaches the right edge of its lines so nearly that the next line's first
    // piece would not have fitted ended because it was full — the place may be inside a word (see Joiner). The piece is
    // the first character with what a break cannot part from it ("다." · "화'를"), so a line one syllable short counts too.
    // Lines of different sizes (a title over its date line) do not continue each other's words.
    const close = () => {
      cuts.forEach(({ a, b, i }) => {
        const edge = Math.max(...para.filter(m => m.page === a.page && xOverlap(m.b, a.b) >= Math.min(W_(m.b), W_(a.b)) * 0.5).map(m => m.b.x1));
        if (cutAt(a.t, b.t) && edge - a.b.x1 < (b.lw || b.cw) + 0.5 && Math.abs(a.h - b.h) < Math.min(a.h, b.h) * 0.15) parts[i] = J_BODY;
      });
      para = []; cuts = [];
    };
    flow.forEach(x => {
      // figures, tables and the captions / notes of tables keep their order and wait together; text continues across them
      if (x.fig || x.solo) { if (!prev) { parts.push(block(x) + '\n\n'); return; } pend.push(x); prev.skip = true; return; }
      if (!prev) { parts.push(x.t); para.push(x); prev = x; listX = x.item ? x.ix : null; return; }
      const gap = (x.b.y0 - prev.b.y1) / (prev.h || 10);
      const jumped = x.page !== prev.page || gap < -0.5;              // new column or page: break only after a finished sentence
      let brk;
      // (a line that stops well short of the column and does not hang on a comma or hyphen ended its paragraph —
      //  a heading or list item right before a table, or at the foot of a page — unless the text goes on in lower case)
      // (a full line that ends on a bare syllable — "…따라 다" at the foot of a page — has not finished its sentence, though
      //  Korean sentences end in 다: the word goes on at the top of the next page or column, "르게 쓰인다.")
      const done = ENDS.test(prev.t) && !(prev.full && /[가-힣]$/.test(prev.t) && /^[가-힣]/.test(x.t));
      if (prev.skip || jumped) brk = (done && (/^[A-Z가-힣\d"“(]/.test(x.t) || gap > 1.2)) || (prev.short && !/[,;:·\-–—]$/.test(prev.t) && !/^[a-z]/.test(x.t));
      else brk = gap > 0.9 || (ENDS.test(prev.t) && W_(prev.b) < W_(x.b) * 0.75 && /^[A-Z가-힣\d]/.test(x.t));
      // A list item is a paragraph of its own: the PDF sets each on its own line, though the space between items is often
      // smaller than a paragraph's (0.68 line against 0.9 in "읽는 방법"), and the engine would run them together. A bullet
      // always opens one; a dash or number only after a finished sentence, a colon, a short line or inside a list. A line
      // that starts left of the list's marks (same page and column) is back in the body: the list has ended.
      const item = x.item === 'mark' || (x.item === 'weak' && (ENDS.test(prev.t) || /[:：]$/.test(prev.t) || prev.short || listX != null));
      if (item || (listX != null && !jumped && x.b.x0 < listX - 3)) brk = true;
      if (brk) listX = item ? x.ix : null;
      if (brk) { close(); parts.push('\n\n'); flush(); parts.push(x.t); }
      else { cuts.push({ a: prev, b: x, i: parts.length }); parts.push('\n', x.t); }   // the engine joins lines and spots headings on first lines
      para.push(x); prev = x;
    });
    close(); flush();
    let text = parts.join('').replace(/\n{3,}/g, '\n\n').trim();

    /* Line ends that may fall inside a word (the marks left in the body text, captions and table cells) are settled now
       that the whole document is known. A document whose lines only ever end between words is left as it is: there
       most marks would get a space anyway. With only a few line ends to go by, a join needs the same characters seen
       written together in the document. */
    const ctx = (s, i) => [s.slice(Math.max(0, i - 20), i), s.slice(i + 1, i + 21)];
    const each = fn => {
      text = fn(text);
      Object.values(figs).forEach(f => {
        if (f.caption) f.caption = fn(f.caption);
        if (f.table) { f.table.rows.forEach(r => r.forEach(c => { if (c && c.t) c.t = fn(c.t); })); if (f.table.note) f.table.note = fn(f.table.note); }
      });
    };
    let ends = 0, votes = 0, joins = 0;
    each(s => { if (J_ONE.test(s)) s.replace(J_ANY, (m, i) => { ends++; if (joiner.joined(...ctx(s, i))) votes++; return m; }); return s; });
    const most = ends >= 12 ? (votes / ends >= 0.45 ? 4 : 0) : 2;
    each(s => J_ONE.test(s) ? s.replace(J_ANY, (m, i) => {
      const c = ctx(s, i), how = most && joiner.joined(c[0], c[1]), join = !!how && how <= most;
      if (opts.log) opts.log.push([c[0].slice(-10), c[1].slice(0, 10), how, m === J_BODY ? 'body' : 'cell']);   // (for checking the decisions)
      if (join) { joins++; return ''; }
      return m === J_BODY ? '\n' : ' ';
    }) : s);
    glued = 0; each(glueLatin);   // "AI 를" → "AI를" (see P_LAT)
    return { text, figs, counts: { figures: nFig, tables: nTab, pages: pdf.numPages, lineEnds: ends, wordJoins: joins, particleJoins: glued } };
  }

  G.LVPdfIn = { read, _test: { FIG_CAP, TAB_CAP, lib, graphics, textLines, regions, Joiner, glueLatin } };
});
