/* LinguaVec Web — frontend/insight.js
 * What the analysis pane says about the unit chosen on the toolbar, and the four 구문(syntax) views.
 *  - pane(ctx): each unit is read through the unit one level down — 글 → 문단들, 문단 → 문장들, 문장 → 절과 구,
 *    절 → 구, 구 → 단어, 단어 → 형태소, 형태소 → 그 형태소의 기능 — with notes on 형태론·통사론·의미론·화용론.
 *  - coord / chunks / tree / attention: 병렬 구조, 성분, 성분 계층, 어텐션 관계 of one sentence.
 *  - decorate(): marks the reader's words for the chosen syntax view; syntaxCard(): the same view in the pane.
 * Everything is computed from the engine's analysis (rule based); nothing here calls a server.
 */
LV_FILE('frontend/insight.js', function (G) {
  'use strict';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const PUNCT = w => !w || w.pos === 'PUNCT' || w.pos === '부호';
  const ROLE = { subject: '주어', predicate: '서술어', object: '목적어', complement: '보어', adverbial: '부사어', modifier: '수식어' };
  const CL = { main: '주절', subordinate: '종속절', relative: '관계·관형절', coordinate: '대등절', noun: '명사절', adverbial: '부사절', quote: '인용절' };
  const PH = { NP: '명사구', VP: '동사구', PP: '전치사구', ADJP: '형용사구', ADVP: '부사구', clause: '절' };
  const PH_KO = { NP: '체언구', VP: '용언구', PP: '부사격 체언구', ADJP: '관형어구', ADVP: '부사구' };
  const phName = (s, t) => (s.lang === 'ko' ? PH_KO[t] : PH[t]) || t;
  const memo = new WeakMap();
  const cached = (s, key, f) => { let m = memo.get(s.words); if (!m) memo.set(s.words, m = {}); return m[key] || (m[key] = f()); };
  const isKo = s => s.lang === 'ko';
  const join = (s, a, b) => { let t = ''; for (let k = a; k < b; k++) { const w = s.words[k]; if (!w) break; t += (k > a && (typeof w.sp === 'boolean' ? w.sp : !PUNCT(w) || /^[(“‘]/.test(w.t)) ? ' ' : '') + w.t; } return t; };
  const trimP = (s, a, b) => { while (b > a && PUNCT(s.words[b - 1])) b--; while (a < b && PUNCT(s.words[a])) a++; return [a, b]; };

  /* ---------- discourse vocabulary (화용론) ---------- */
  const MARK = {
    en: { 대조: ['however', 'but', 'yet', 'although', 'though', 'whereas', 'nevertheless', 'nonetheless', 'in contrast', 'on the other hand', 'instead', 'conversely'],
      인과: ['therefore', 'thus', 'hence', 'consequently', 'because', 'as a result', 'accordingly', 'so that'],
      첨가: ['also', 'moreover', 'furthermore', 'in addition', 'additionally', 'besides', 'likewise', 'similarly'],
      예시: ['for example', 'for instance', 'such as', 'e.g.', 'namely', 'in particular'],
      요약: ['in conclusion', 'in sum', 'in summary', 'to summarize', 'overall', 'in short', 'to conclude'],
      순서: ['first', 'firstly', 'second', 'secondly', 'third', 'next', 'then', 'finally', 'lastly'] },
    ko: { 대조: ['그러나', '하지만', '반면', '그런데', '그렇지만', '오히려', '다만', '한편'],
      인과: ['따라서', '그러므로', '그래서', '왜냐하면', '그리하여', '결국', '그 결과'],
      첨가: ['또한', '게다가', '더구나', '아울러', '나아가', '뿐만 아니라'],
      예시: ['예를 들어', '예컨대', '가령', '이를테면', '예를 들면'],
      요약: ['요컨대', '결론적으로', '요약하면', '정리하면', '종합하면', '즉'],
      순서: ['첫째', '둘째', '셋째', '먼저', '우선', '다음으로', '마지막으로'] },
  };
  const HEDGE = { en: ['may', 'might', 'could', 'possibly', 'perhaps', 'likely', 'suggest', 'suggests', 'appear', 'appears', 'seem', 'seems', 'tend to', 'tends to', 'somewhat', 'relatively', 'potentially', 'arguably', 'probably'],
    ko: ['수 있', '것으로 보', '듯하', '것 같', '추정', '가능성', '아마', '다소', '어느 정도', '경향이'] };
  const BOOST = { en: ['clearly', 'certainly', 'must', 'demonstrate', 'demonstrates', 'prove', 'proves', 'indeed', 'undoubtedly', 'definitely', 'always', 'never'],
    ko: ['분명', '반드시', '확실', '명백', '틀림없', '결코', '당연'] };
  const SELF = { en: /\b(i|we|my|our|us|me)\b/i, ko: /(^|\s)(나는|내가|저는|제가|우리|필자|본 연구)/ };
  const hasW = (text, w) => new RegExp('(^|[^a-z])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z])', 'i').test(text);
  const findMarks = (text, lang, list) => (lang === 'ko' ? list.ko : list.en).filter(w => lang === 'ko' ? text.includes(w) : hasW(text, w));
  function markers(text, lang) {
    const out = []; const L = MARK[lang === 'ko' ? 'ko' : 'en'];
    for (const f in L) L[f].forEach(w => { if (lang === 'ko' ? text.includes(w) : hasW(text, w)) out.push({ f, w }); });
    return out;
  }
  const opener = (s) => { const t = s.text.trim(); const L = MARK[isKo(s) ? 'ko' : 'en']; for (const f in L) for (const w of L[f]) if (isKo(s) ? t.startsWith(w) : new RegExp('^' + w.replace(/\./g, '\\.') + '\\b', 'i').test(t)) return { f, w }; return null; };

  /* ---------- sentence-level facts ---------- */
  function sentType(s) {
    const t = s.text.trim(), w0 = s.words.find(w => !PUNCT(w));
    if (/[?？]$/.test(t) || (isKo(s) && /(까|니|나요|는가|ㄴ가)\s*[.?]?$/.test(t))) return { k: '의문문', act: '질문' };
    if (/!$/.test(t)) return { k: '감탄문', act: '감탄·강조' };
    if (isKo(s) ? /(라|세요|십시오|시오|자|하라)\.?$/.test(t) : (w0 && (w0.pos === 'VERB' && (w0.lemma || '') === w0.t.toLowerCase() && !/ing$/i.test(w0.t)) || /^please\b/i.test(t))) return { k: isKo(s) && /자\.?$/.test(t) ? '청유문' : '명령문', act: '요청·지시' };
    return { k: '평서문', act: '진술' };
  }
  function complexity(s) {
    const t = s.clauses.map(c => c.type);
    const coord = t.includes('coordinate'), emb = t.some(x => /^(subordinate|relative|noun|adverbial|quote)$/.test(x));
    return s.clauses.length < 2 ? '단문' : coord && emb ? '혼성문 (대등 + 종속)' : coord ? '중문 (대등하게 이어진 문장)' : '복문 (안은·이어진 문장)';
  }
  function voice(s) {
    if (isKo(s)) return s.words.some(w => w.role === 'predicate' && /(되|된|됐|되었|받았|받는|당하|어지|아지|여지)/.test(w.t)) ? '피동' : '능동';
    for (const p of s.phrases) if (p.type === 'VP') {
      const ws = s.words.slice(p.from, p.to);
      if (ws.some(w => /^(is|am|are|was|were|be|been|being|get|gets|got)$/i.test(w.t)) && ws.some(w => w.pos === 'VERB' && /(ed|en|wn|ght|ung|ade|ilt|ept|ound)$/i.test(w.t))) return '수동태';
    }
    return '능동태';
  }
  function tenseMood(s) {
    const out = [];
    if (isKo(s)) {
      const p = s.words.filter(w => w.role === 'predicate').map(w => w.t).join(' ');
      if (/(었|았|였|했|됐)/.test(p)) out.push('과거'); else out.push('현재');
      if (/겠/.test(p)) out.push('추측·의지(-겠-)');
      if (/수 있|수 없/.test(s.text)) out.push('가능(-ㄹ 수 있다)');
      if (/야 한|야 할|야만/.test(s.text)) out.push('당위(-어야 하다)');
      if (/(않|못|없|아니|안 )/.test(s.text)) out.push('부정');
      return out;
    }
    const low = s.words.map(w => w.t.toLowerCase());
    const MOD = { will: '미래·의지', shall: '미래', would: '가정·공손', can: '능력·가능', could: '가능·추측', may: '추측·허가', might: '약한 추측', must: '의무·확신', should: '당위' };
    const has = x => low.includes(x);
    if (has('will') || has('shall')) out.push('미래');
    else if (s.words.some(w => /^(was|were|did|had)$/i.test(w.t)) || s.words.some(w => w.role === 'predicate' && w.pos === 'VERB' && /ed$/i.test(w.t) && !s.words.slice(0, w.i).some(x => x.pos === 'AUX'))) out.push('과거');
    else out.push('현재');
    if (low.some((x, i) => /^(have|has|had)$/.test(x) && s.words[i + 1] && /(ed|en|wn)$/i.test(s.words[i + 1].t))) out.push('완료');
    if (low.some((x, i) => /^(am|is|are|was|were)$/.test(x) && s.words[i + 1] && /ing$/i.test(s.words[i + 1].t))) out.push('진행');
    for (const m in MOD) if (has(m)) out.push(m + ' — ' + MOD[m]);
    if (low.some(x => /^(not|n't|never|no)$/.test(x))) out.push('부정');
    return out;
  }
  const CONN_KO = { 면: '조건', 으면: '조건', 아서: '이유·원인', 어서: '이유·원인', 여서: '이유·원인', 니까: '이유', 으니까: '이유', 므로: '이유', 으므로: '이유', 기에: '이유', 고: '나열·순차', 며: '나열', 으며: '나열', 지만: '대조', 나: '대조', 으나: '대조', 는데: '배경·대조', 은데: '배경·대조', ㄴ데: '배경·대조', 도록: '목적·결과', 게: '결과', 려고: '의도', 으려고: '의도', 러: '목적', 다가: '전환', 거나: '선택', 든지: '선택', 어도: '양보', 아도: '양보', 더라도: '양보' };
  const CONN_EN = { if: '조건', unless: '조건(부정)', provided: '조건', because: '이유', since: '이유·시간', as: '이유·시간·비교', when: '시간', whenever: '시간', while: '시간·대조', after: '시간', before: '시간', until: '시간', till: '시간', once: '시간·조건', although: '양보', though: '양보', whereas: '대조', whether: '간접의문', that: '내용(명사절)', who: '앞 명사 수식', whom: '앞 명사 수식', whose: '앞 명사 수식', which: '앞 명사 수식', where: '장소', and: '나열', or: '선택', but: '대조', so: '결과', yet: '대조', nor: '부정 나열' };
  function clauseLink(s, c) {
    if (isKo(s)) {
      let k = c.to - 1; while (k > c.from && PUNCT(s.words[k])) k--;
      const w = s.words[k];
      if (c.type === 'relative') return { by: w && w.t, f: '뒤 명사를 꾸밈(관형절)' };
      if (c.type === 'noun') return { by: w && w.t, f: '문장에서 명사처럼 쓰임(명사절)' };
      if (c.type === 'quote') return { by: w && w.conn ? '-' + w.conn : null, f: '말·생각의 내용(인용절)' };
      if (c.type === 'adverbial') return { by: w && (w.conn ? '-' + w.conn : w.t), f: '서술어를 꾸밈(부사절)' };
      if (w && w.conn) return { by: '-' + w.conn, f: CONN_KO[w.conn] || '연결' };
      return { by: null, f: c.type === 'main' ? '문장의 중심' : '' };
    }
    let k = c.from; while (k < c.to && PUNCT(s.words[k])) k++;
    const w = s.words[k], l = w ? w.t.toLowerCase() : '';
    if (c.type === 'main') return { by: null, f: '문장의 중심' };
    if (c.type === 'noun') return { by: w && /^(that|whether|if|what|how|why|who|where|when|which)$/i.test(l) ? w.t : null, f: '문장에서 명사처럼 쓰임(명사절)' };
    if (CONN_EN[l]) return { by: w.t, f: c.type === 'relative' && l === 'that' ? '앞 명사 수식' : CONN_EN[l] };
    return { by: null, f: c.type === 'relative' ? '앞 명사 수식' : c.type === 'coordinate' ? '대등 연결' : '' };
  }
  const SEM_ADP = { in: '장소·시간·범위', at: '장소·시점', on: '대상·장소', by: '행위자·수단', with: '도구·동반', to: '목표·방향', for: '목적·수혜자', from: '출발점·근거', of: '소속·부분', about: '주제', through: '경로·수단', into: '방향·변화' };
  const SEM_JOSA = { 에서: '장소·출발점', 에게: '목표·수혜자', 께: '목표·수혜자', 에: '장소·시간·목표', 로: '도구·방향·자격', 으로: '도구·방향·자격', 와: '동반·비교', 과: '동반·비교', 처럼: '비유', 보다: '비교', 부터: '출발점', 까지: '도착점·범위', 로서: '자격', 으로서: '자격', 로써: '수단', 으로써: '수단' };
  function semRole(s, ch) {
    const w0 = s.words[ch.from], last = s.words[ch.to - 1], v = voice(s);
    if (ch.role === 'subject') return /피동|수동/.test(v) ? '피동작주(당하는 대상)' : isKo(s) && last && last.jk === 't' ? '주제·행위주' : '행위주·경험주';
    if (ch.role === 'object') return '대상(동작이 미치는 것)';
    if (ch.role === 'complement') return '속성·상태';
    if (ch.role === 'predicate') return '사건·상태';
    if (ch.role === 'adverbial') {
      if (isKo(s)) { const j = last && last.josa; return (j && SEM_JOSA[j]) || '상황(때·곳·방법)'; }
      return SEM_ADP[(w0.t || '').toLowerCase()] || '상황(때·곳·방법)';
    }
    if (ch.role === 'modifier') return '한정·수식';
    return '';
  }

  /* ---------- constituents (성분): runs of words with one role, per clause ---------- */
  function chunks(s) {
    return cached(s, 'chunks', () => {
      const out = [];
      s.clauses.forEach((c, ci) => {
        let cur = null;
        for (let k = c.from; k < c.to; k++) {
          const w = s.words[k];
          if (PUNCT(w)) { cur = null; continue; }
          if (cur && cur.role === (w.role || null) && w.pos !== 'CCONJ' && w.pos !== '접속사') { cur.to = k + 1; continue; }
          cur = { role: w.role || null, from: k, to: k + 1, cl: ci }; out.push(cur);
        }
      });
      return out;
    });
  }

  /* ---------- 병렬 구조 ---------- */
  const SEP_EN = w => w && (w.t === ',' || w.pos === 'CCONJ');
  const LIST_KO = new Set('및 또는 혹은 그리고 내지 또 이나 겸'.split(' '));
  function coord(s) {
    return cached(s, 'coord', () => {
      const W = s.words, groups = [];
      let ph = s.phrases.slice().sort((a, b) => a.from - b.from);
      const clsOf = k => W[k] ? W[k].cls : -1;
      if (isKo(s)) {
        // 형태론과 통사론, 의미론: 와/과 · 쉼표 · 및 으로 이어진 체언들
        // a one-syllable noun + 와/과 that the analyser left whole (배와, 빵과: 와 after a vowel, 과 after a consonant) joins
        // the list only when a list is already running before it, so 결과 · 성과 · 학과 stay nouns
        const strict = w => !!w && (w.jk === 'c' || /^(와|과|이나|나|랑|이랑|하고)$/.test(w.josa || ''));
        const loose = w => !!w && !w.josa && w.pos === '명사' && w.t.length === 2 && /[와과]$/.test(w.t) && /[가-힣]/.test(w.t[0]) && (((w.t.charCodeAt(0) - 0xAC00) % 28 === 0) === (w.t[1] === '와'));
        const link = k => strict(W[k]) || (loose(W[k]) && k > 0 && link(k - 1));
        // a noun phrase that runs over such a link is two items: "배와 포도를"
        ph = ph.flatMap(p => { if (p.type !== 'NP') return [p]; const out = []; let a = p.from; for (let k = p.from; k < p.to - 1; k++) if (link(k)) { out.push(Object.assign({}, p, { from: a, to: k + 1 })); a = k + 1; } out.push(a === p.from ? p : Object.assign({}, p, { from: a })); return out; });
        const linkable = p => { const h = W[p.to - 1]; if (!h) return false; if (link(p.to - 1)) return true; const nx = W[p.to]; return !h.josa && /^(명사|수사|대명사)$/.test(h.pos) && !!nx && (nx.t === ',' || nx.t === '·' || (nx.pos === '접속사' && LIST_KO.has(nx.t))); };
        let cur = null;
        for (let x = 0; x < ph.length; x++) {
          const p = ph[x], q = ph[x + 1];
          if (cur) { cur.items.push([p.from, p.to]); if (!linkable(p) || !q || q.type !== 'NP') { cur.role = p.role; cur = null; } else for (let k = p.to; k < q.from; k++) cur.conj.push(k); continue; }
          if (linkable(p) && q && p.type === 'NP' && q.type === 'NP' && clsOf(p.from) === clsOf(q.from)) {
            cur = { kind: 'NP', items: [[p.from, p.to]], conj: [], role: null }; groups.push(cur);
            for (let k = p.to; k < q.from; k++) cur.conj.push(k);
          }
        }
        groups.forEach(g => { if (!g.role) { const it = g.items[g.items.length - 1]; g.role = W[it[0]].role; } });
        // 절: a -고 · -며 · -지만 clause and the clause after it at the same level, each with whatever it holds
        // ("[내가 산 사과와 배는 달고] [맛있었다]", "[학생들이 문제를 풀고] [답을 비교하도록]")
        const xs = clauseSpans(s), done = new Set();
        const lastW = u => { let k = u.to - 1; while (k > u.from && PUNCT(W[k])) k--; return k; };
        const at = x => { let e = x; while (e < W.length && (PUNCT(W[e]) || W[e].pos === '접속사')) e++; return e; };   // past the comma after a clause
        xs.filter(u => u.type === 'coordinate').sort((a, b) => a.from - b.from).forEach(a => {
          if (done.has(a)) return;
          const g = { kind: 'clause', items: [trimP(s, a.from, a.to)], conj: [], role: null };
          for (let cj = a; cj && cj.type === 'coordinate';) {
            done.add(cj); g.conj.push(lastW(cj));
            const par = xs.filter(v => v !== cj && v.from <= cj.from && v.to >= cj.to && v.to - v.from > cj.to - cj.from).sort((x, y) => (x.to - x.from) - (y.to - y.from))[0];
            const b0 = at(cj.to);
            let v = xs.find(x => x.from === b0 && (!par || x.to <= par.to)), end = v ? v.to : par ? par.to : W.length;
            while (v && !/^(main|coordinate)$/.test(v.type)) { const nx = xs.find(x => x.from === at(v.to) && (!par || x.to <= par.to)); if (!nx) break; v = nx; end = v.to; }
            if (end <= b0) break;
            g.items.push(trimP(s, b0, end));
            cj = v && v.type === 'coordinate' && v.from >= b0 ? v : null;
          }
          if (g.items.length > 1) groups.push(g);
        });
      } else {
        const gapOf = (a, b) => { if (b <= a) return null; const seps = []; let conj = false; for (let k = a; k < b; k++) { if (!SEP_EN(W[k]) && !(W[k].pos === 'ADV' && /^(also|then)$/i.test(W[k].t))) return null; seps.push(k); if (W[k].pos === 'CCONJ') conj = true; } return { seps, conj }; };
        const compat = (p, q) => p.type === q.type || (p.type === 'PP' && q.type === 'NP') || (p.type === 'ADJP' && q.type === 'NP') || (p.type === 'NP' && q.type === 'ADJP');
        const itemOf = p => { let a = p.from; if (p.type === 'PP') a++; return [a, p.to]; };
        // noun, adjective and prepositional phrases: "surveys, interviews, and diaries"
        let cur = null;
        for (let x = 0; x + 1 < ph.length; x++) {
          const p = ph[x], q = ph[x + 1];
          if (p.type === 'VP' || q.type === 'VP') { cur = null; continue; }
          const gap = gapOf(p.to, q.from);
          if (gap && gap.seps.length && compat(p, q) && clsOf(p.from) === clsOf(q.from)) {
            if (!cur) { cur = { kind: p.type === 'PP' ? 'NP' : p.type, items: [itemOf(p)], conj: [], role: q.role || p.role, any: false }; groups.push(cur); }
            cur.items.push([q.from, q.to]); cur.conj.push(...gap.seps); if (gap.conj) cur.any = true;
          } else cur = null;
        }
        // inside one phrase: "Teachers and parents", "the long and difficult exams", "from Europe and Asia", "engineers, designers, and marketers"
        ph.forEach(p => {
          if (!/^(NP|PP|ADJP)$/.test(p.type)) return;
          for (let c = p.from + 1; c < p.to - 1; c++) {
            if (W[c].pos !== 'CCONJ' || !/^(and|or)$/i.test(W[c].t)) continue;
            const L = W[c - 1].t === ',' ? c - 2 : c - 1;
            // (an adverb may stand before the last adjective: "faster and more comfortable", "clean, and surprisingly quiet")
            const adj = W[L].pos === 'ADJ' && (W[c + 1].pos === 'ADJ' || (W[c + 1].pos === 'ADV' && c + 2 < p.to && W[c + 2].pos === 'ADJ')), noun = /^(NOUN|PROPN)$/.test(W[L].pos) && /^(NOUN|PROPN)$/.test(W[c + 1].pos);
            if (!adj && !noun) continue;
            const ok = adj ? (k => W[k].pos === 'ADJ') : (k => /^(NOUN|PROPN)$/.test(W[k].pos));
            const sep = k => W[k] && (W[k].t === ',' || (W[k].pos === 'CCONJ' && /^(and|or)$/i.test(W[k].t)));
            const items = [], conj = [];
            let a = L; while (a - 1 >= p.from && ok(a - 1) && !adj) a--;
            items.push([a, L + 1]); if (L < c - 1) conj.push(c - 1); conj.push(c);
            // back over earlier items: ", designers"
            for (let k = a - 1; k > p.from && W[k].t === ',' && ok(k - 1); ) { let b = k - 1; while (b - 1 >= p.from && ok(b - 1) && !adj) b--; items.unshift([b, k]); conj.unshift(k); k = b - 1; }
            let e = c + 1; if (adj && W[e].pos === 'ADV') e++; while (e + 1 < p.to && ok(e + 1) && !adj) e++;
            items.push([c + 1, e + 1]);
            if (groups.some(g => g.items.some(it => it[0] === items[0][0]))) break;
            groups.push({ kind: adj ? 'ADJP' : 'NP', items, conj, role: p.role, any: true });
            break;
          }
        });
        // verbs that share a subject: "read, annotate, and summarize articles", "process sequences and capture dependencies"
        s.clauses.forEach(c => {
          const vps = ph.filter(p => p.type === 'VP' && p.from >= c.from && p.to <= c.to);
          let g = null;
          for (let x = 0; x + 1 < vps.length; x++) {
            const v = vps[x], u = vps[x + 1];
            let k = u.from - 1; while (k > v.to && W[k].pos === 'ADV') k--;
            const end = k; while (k >= v.to && SEP_EN(W[k])) k--;
            if (end < v.to || k === end) { g = null; continue; }          // nothing joins them
            const seps = []; let conj = false; for (let z = k + 1; z <= end; z++) { seps.push(z); if (W[z].pos === 'CCONJ') conj = true; }
            if (!g) { g = { kind: 'VP', items: [[v.from, k + 1]], conj: [], role: 'predicate', any: false }; groups.push(g); }
            else g.items[g.items.length - 1][1] = k + 1;
            g.items.push([end + 1, u.to]); g.conj.push(...seps); if (conj) g.any = true;
            if (W[u.from] && /^to$/i.test(W[u.from].t) && g.items.length === 2) { for (let z = g.items[0][0]; z < g.items[0][1]; z++) if (/^to$/i.test(W[z].t) && W[z].pos === 'PART') { g.items[0][0] = z; break; } }
            const nxt = vps[x + 2]; let stop = c.to; if (nxt) stop = nxt.from;
            let e = stop; while (e > u.to && (PUNCT(W[e - 1]) || SEP_EN(W[e - 1]) || W[e - 1].pos === 'ADV')) e--;
            g.items[g.items.length - 1][1] = Math.max(u.to, e);
          }
        });
        // bare verbs in a row, one of them read as a noun by the tagger: "annotate, compare, and summarize articles" —
        // when the first item is a lone verb, each one-word piece between its commas is an item of its own
        groups.forEach(g => {
          if (g.kind !== 'VP') return;
          const [a, b] = g.items[0]; if (W[a].pos !== 'VERB' || !W[a + 1] || W[a + 1].t !== ',') return;
          const out = [[a, a + 1]];
          for (let k = a + 1; k < b; k += 2) { if (W[k].t !== ',' || !W[k + 1] || k + 1 >= b || (W[k + 2] && k + 2 < b && W[k + 2].t !== ',')) return; g.conj.push(k); out.push([k + 1, k + 2]); }
          g.items.splice(0, 1, ...out);
        });
        for (let i = groups.length - 1; i >= 0; i--) if (!groups[i].any) groups.splice(i, 1);
        // both … and, either … or, neither … nor, not only … but also
        groups.forEach(g => { const a = g.items[0][0], b = W[a - 1], d = W[a]; [b, d].forEach(x => { if (x && /^(both|either|neither)$/i.test(x.t) && !g.conj.includes(x.i)) { g.conj.push(x.i); g.corr = x.t.toLowerCase(); if (x === d) g.items[0][0]++; } }); });
        s.clauses.forEach((c, i) => {
          if (c.type !== 'coordinate' || !i) return;
          // the first conjunct is the nearest main or coordinate clause before it, with any relative or subordinate clause inside it
          let k = i - 1; while (k > 0 && !/^(main|coordinate)$/.test(s.clauses[k].type)) k--;
          const prev = !/^(main|coordinate)$/.test(s.clauses[k].type) ? s.clauses[i - 1] : s.clauses[k];
          let a = c.from; const conj = [];
          while (a < c.to && (SEP_EN(W[a]) || PUNCT(W[a]))) { if (!PUNCT(W[a]) || W[a].t === ',') conj.push(a); a++; }
          const last = groups[groups.length - 1];
          let m = i; while (s.clauses[m + 1] && /relative|subordinate|noun|quote|adverbial/.test(s.clauses[m + 1].type)) m++;   // and the clauses that hang off it: "they argue | that …"
          const end = s.clauses[m].to;
          if (last && last.kind === 'clause' && last.items[last.items.length - 1][1] >= prev.to - 1) { last.items.push(trimP(s, a, end)); last.conj.push(...conj); return; }
          groups.push({ kind: 'clause', items: [trimP(s, prev.from, c.from), trimP(s, a, end)], conj, role: null });
        });
        groups.forEach(g => { if (g.kind !== 'clause') return; const a = g.items[0][0]; if (W[a] && /^(either|neither|both|whether)$/i.test(W[a].t) && g.items[0][1] > a + 1) { g.conj.push(a); g.corr = W[a].t.toLowerCase(); g.items[0][0]++; } });
        clauseSpans(s).forEach(u => {
          if (!/^(noun|relative|subordinate)$/.test(u.type)) return;
          const v = clauseSpans(s).find(x => x !== u && x.type === u.type && x.from >= u.to && x.from <= u.to + 2 && W.slice(u.to, x.from).some(w => w.pos === 'CCONJ') && W.slice(u.to, x.from).every(w => w.pos === 'CCONJ' || PUNCT(w)));
          if (!v) return;
          let k = u.to; while (k < v.from && W[k].pos !== 'CCONJ') k++;
          const last = groups[groups.length - 1];
          if (last && last.kind === 'clause' && last.items[last.items.length - 1][0] === u.from) { last.items.push(trimP(s, v.from, v.to)); last.conj.push(k); return; }
          groups.push({ kind: 'clause', items: [trimP(s, u.from, u.to), trimP(s, v.from, v.to)], conj: [k], role: null });
        });
      }
      groups.forEach((g, i) => { g.n = i; });
      return groups;
    });
  }
  const KIND = { NP: '명사(구)', VP: '서술어', ADJP: '형용사(구)', PP: '전치사구', ADVP: '부사(구)', clause: '절' };
  // a 병렬 item's mark: the kind's first syllable and its place (절1 · 명2 · 서1 · 형1 · 부1 · 전1 — user, 2026-12-26)
  const AB = k => ({ clause: '절', NP: '명', VP: '서', ADJP: '형', ADVP: '부', PP: '전' })[k] || (KIND[k] || k || '병')[0];

  /* ---------- 병렬: every 절 · 성분 · 구 joined as equals ----------
     성분 · 구: words and phrases joined inside one 성분 ("사과와 배를", "read, annotate, and summarize"); 절: clauses joined
     as equals. On the page each item gets its number in a filled circle coloured by the height of its 병렬 in the 구문 트리
     (PL: the highest the sentence shows red, the next orange, down to the fifth and lower, violet — lineScale), so groups
     nested in one another never share a colour;
     tint names what an item is ({ name, on }). No highlight, no frame — the colours of the 보기 underneath stay as they are. */
  function parallels(s, level) { return level === 'all' ? coord(s) : coord(s).filter(g => (level === 'clause') === (g.kind === 'clause')); }
  const parWant = g => g.kind === 'NP' || g.kind === 'ADJP' ? 'n' : 'v';
  const PL = d => `var(--pl${Math.max(1, Math.min(5, d || 1))})`, PL0 = PL;
  // the shape of a 병렬's numbers tells its kind: ● 절 · ■ 명사(구) · ◆ 서술어, hollow for the 구 that modify — □ 형용사(구) ·
  // ◇ 부사(구) · ○ 전치사구 (style.js draws them on the page from data-k; treeSVG draws the same in the tree)
  const PSH = { clause: 'o', NP: 's', VP: 'd', ADJP: 's', ADVP: 'd', PP: 'o' }, HOLLOW = k => /^(ADJP|ADVP|PP)$/.test(k);
  const SKEY = `<span class="psk" aria-hidden="true">${['clause', 'NP', 'VP', 'ADJP', 'ADVP', 'PP'].map(k => `<i class="pn" data-k="${k}" data-n="${AB(k)}1"></i>${KIND[k]}`).join(' ')}</span>`;
  const PKEY = `<span class="plk" aria-hidden="true">위${[1, 2, 3, 4, 5].map(d => `<i style="background:${PL(d)}"></i>`).join('')}아래</span>`;
  // the height of each 병렬 in the 구문 트리 (X as for treeSVG): 1 right under the sentence; one the tree leaves out (it
  // crosses another span) stands one below the smallest node that holds it
  function parDepth(s, X) {
    return cached(s, 'pd' + (X.std || ''), () => {
      const { R } = stree(s, X), m = new Map();
      const walk = (n, d) => n.kids.forEach(c => { if (c.k === 'par') m.set(c.g, d + 1); walk(c, d + 1); });
      walk(R, 0);
      coord(s).forEach(g => { if (m.has(g)) return; const A = g.items[0][0], B = g.items[g.items.length - 1][1]; let n = R, d = 0;
        for (let c; (c = n.kids.find(c => c.a <= A && c.b >= B));) { n = c; d++; } m.set(g, d + 1); });
      return m;
    });
  }
  // wrap the nodes from a to b (a first; b may lie inside a) in spans made by mk(): one where they are siblings, else one
  // for each level between them and the node that holds both, so nothing before a or after b is taken in.
  // The nodes are moved by hand, not with a Range: every Range stays alive until it is collected, and while it lives each
  // change to the page updates it, so the thousands a long text made slowed every later repaint (the tree line up to 1 s)
  function wrapRun(a, b, mk) {
    const up = new Set(); for (let x = b; x; x = x.parentElement) up.add(x);
    let L = a; while (L && !up.has(L)) L = L.parentElement;
    if (!L) return;
    const runs = [], wrap = ([x, y]) => { const w = mk(); x.before(w); for (let n = x, nx; n; n = nx) { nx = n === y ? null : n.nextSibling; w.append(n); } };
    if (L === a || L === b) return wrap([L, L]);
    let s = a, e = b;
    while (s.parentElement !== L) {
      if (!s.previousSibling) { s = s.parentElement; continue; }
      const P = s.parentElement; runs.push([s, P.lastChild]);
      let n = P; while (n.parentElement !== L && !n.nextSibling) n = n.parentElement;
      s = n.nextSibling;
    }
    while (e.parentElement !== L) {
      if (!e.nextSibling) { e = e.parentElement; continue; }
      const P = e.parentElement; runs.push([P.firstChild, e]);
      let n = P; while (n.parentElement !== L && !n.previousSibling) n = n.parentElement;
      e = n.previousSibling;
    }
    if (s && e && (s === e || s.compareDocumentPosition(e) & Node.DOCUMENT_POSITION_FOLLOWING)) runs.push([s, e]);
    runs.forEach(wrap);
  }
  function paintPar(root, doc, level, tint, X) {
    root.querySelectorAll('.pnw').forEach(b => { b.querySelectorAll(':scope > .pn').forEach(n => n.remove()); b.replaceWith(...b.childNodes); });
    root.querySelectorAll('.pi').forEach(p => p.replaceWith(...p.childNodes));
    root.querySelectorAll('.s[data-sid]').forEach(se => { se.lvPar = null; });
    if (!doc || !level) return;
    const byId = {}; doc.sentences.forEach(s => byId[s.id] = s);
    root.querySelectorAll('.s[data-sid]').forEach(se => {
      const s = byId[se.dataset.sid]; if (!s) return;
      const gs = parallels(s, level), D = gs.length && X ? parDepth(s, X) : null;
      // the groups drawn (a group every category of which is switched off in the 보기 menu is left out), first all of them:
      // their colours go by every height the sentence shows (lineScale)
      const on = gs.map(g => ({ g, cs: g.items.map(([a, b]) => tint && tint(s, spanHead(s, a, b, parWant(g)), g)), d: D && D.get(g) || 1 })).filter(o => !tint || o.cs.some(c => c && c.on));
      if (!on.length) return;
      se.lvPar = on.map(({ g, d }) => ({ a: g.items[0][0], b: g.items[g.items.length - 1][1], h: d }));   // for paintTreeLine
      const PL = X ? lineScale(s, X, se.lvPar).pl : PL0;
      on.forEach(({ g, cs, d }) => {
        g.items.forEach(([a, b], i) => {
          let k = a, z = b - 1; while (k < b && PUNCT(s.words[k])) k++; while (z > k && PUNCT(s.words[z])) z--;
          const e = se.querySelector(`.w[data-i="${k}"]`), f = se.querySelector(`.w[data-i="${z}"]`) || e; if (!e) return;
          // the label is drawn by CSS (no text: copying and the page's reading position stay as they were); it sits over the
          // item's first word in one box with it (.pnw); marks of items that start on the same word stand side by side
          const c = cs[i], n = document.createElement('span'), no = String(i + 1);
          n.className = 'pn'; n.dataset.n = AB(g.kind) + no; n.dataset.k = g.kind; n.setAttribute('aria-hidden', 'true');
          n.style.setProperty('--pnc', PL(d)); n.dataset.mw = ((PSH[g.kind] === 'd' ? 2.33 : 1.73) + .52 * no.length).toFixed(2);
          n.dataset.tip = `${AB(g.kind)}${no} (${no} / ${g.items.length}) · ${KIND[g.kind] || g.kind} 병렬 · 높이 ${d || 1}${c ? ' · ' + c.name : ''}${g.corr ? ' · ' + g.corr : ''}`;
          // a pill or pointed mark starts a little left of the word, so the line (which starts at the word) is hidden under
          // its rounded or cut lower left corner and comes out only at its lower right
          // on a shared first word the longer item's mark comes first, so each line leaves the mark next to it
          let box = e.closest('.pnw'); n.dataset.len = z - k;
          if (box && se.contains(box) && box.querySelector('.w') === e) box.insertBefore(n, box.firstChild);
          // (a word that may be longer than a line — a contents line's run of dots — may wrap: style.js)
          else { box = document.createElement('span'); box.className = e.classList.contains('wl') ? 'pnw pnw-l' : 'pnw'; e.before(box); box.append(n, e); }
          if (g.kind === 'clause') box.classList.add('pnw-c');   // holds a 절 mark, drawn 1.3× (style.js)
          let x = 0; [...box.querySelectorAll(':scope > .pn')].sort((p, q) => q.dataset.len - p.dataset.len).forEach((p, j) => {
            // x counts in a plain mark's em; a 절 mark is 1.3× (style.js), so its own em is larger
            const z = p.dataset.k === 'clause' ? 1.3 : 1;
            x = j ? x + .3 : (({ o: -.25, d: -.55 })[PSH[p.dataset.k]] || 0) * z; p.style.left = x ? (x / z).toFixed(2) + 'em' : ''; x += p.dataset.mw * z;
          });
          // the item's thin line, in the mark's colour from the mark's lower right corner to the item's end (user, 2026-12-26):
          // spans around the item's words and nothing else — one where they share a parent, else one per level, so a 구 that
          // starts before the item ("aims [to reduce waste]") keeps its first words out of the line
          try { wrapRun(box, f, () => { const pi = document.createElement('span'); pi.className = 'pi'; pi.style.setProperty('--plc', PL(d)); return pi; }); } catch (er) { /* the line is left out */ }
        });
      });
    });
    // the line is the item's underline raised to the marks' lower edge: measured once, from a mark and its line's baseline.
    // The baseline comes from an empty box put just before the mark's word; where that word starts a line the box may stay
    // at the end of the line before (the line then fell under the words), so a mark counts only if the box sits on its word
    const t = document.createElement('i'); t.style.cssText = 'display:inline-block;width:0;height:0;vertical-align:baseline';
    for (const n of [...root.querySelectorAll('.pnw > .pn')].slice(0, 40)) {
      const w = n.parentElement, e = w.querySelector('.w'); if (!e || !n.getClientRects().length) continue;
      w.before(t); const tb = t.getBoundingClientRect(), wb = e.getClientRects()[0], fs = parseFloat(getComputedStyle(w).fontSize); t.remove();
      if (!wb || !fs || Math.abs(tb.left - wb.left) > 2 || tb.bottom < wb.top || tb.bottom > wb.bottom) continue;
      const r = n.getBoundingClientRect(), k = r.height / (n.offsetHeight || r.height) || 1;   // undoes a zoom or scale on the page
      root.style.setProperty('--plo', (((r.bottom - tb.bottom) / k - 1) / fs).toFixed(3) + 'em');
      break;
    }
  }

  /* ---------- 구문 트리 선 (보기, L): the height in the 구문 트리 as one 5 px line over each sentence ----------
     Over each word, in the 병렬 lines' track (style.js), a band in the colour of the height of the smallest node of the tree that holds it — under a 병렬 drawn on the page, that 병렬's own (lineScale, as the 병렬
     marks: the highest the sentence shows red, the next orange, down to the fifth and lower, violet; a word only the
     sentence itself holds, grey).
     Where the height changes from one word to the next the colour passes over in a gradient, from the middle of the one
     word over the space to the middle of the next (user, 2026-12-26). The spaces carry the line too (.tlsp), so it runs
     unbroken through a sentence; a punctuation mark takes the colour between its neighbours, and the marks after the
     sentence's last word (its full stop, ? or !, a closing quote) carry none (user, 2026-12-27). A line, not a highlight:
     the colours of the 보기 underneath stay as they are (style.js draws it as a background just over the letters).
     물결 (트리 선 › 물결, ⇧L; user, 2026-12-27): its thickness follows the height as well — in each sentence the highest it
     shows 100% (7.5 px, 1.5× the plain line), the lowest it shows 10% (.75 px), the heights between evenly apart (first .5×
     – 1.5× for each height, then, "더 다이나믹하게", 10% – 100% across the sentence's own); a word only the sentence holds
     100% (it hangs from the top of the tree). Each word and space gets its band's colours (--tlL · --tlC · --tlR: at its left
     edge, middle, right edge) and thicknesses (--ta · --tm · --tz, × 7.5 px); style.js draws the band of them. */
  function wordDepth(s, X) {
    return cached(s, 'wd' + (X.std || ''), () => {
      const { R } = stree(s, X), d = s.words.map(() => 0);
      const walk = (n, h) => { for (let k = n.a; k < n.b; k++) d[k] = h; n.kids.forEach(c => walk(c, h + 1)); };
      R.kids.forEach(c => walk(c, 1));
      return d;
    });
  }
  // the colours of one sentence's heights (user, 2026-12-27: filled from the top): the heights its line and its 병렬 marks
  // show (gs: the 병렬 drawn, { a, b, h }) take the colours from the top in turn, so a height nothing stands at leaves no
  // colour out — {2, 3, 4} is red · orange · green, not orange · green · blue. D: each word's height on the line, under a
  // 병렬 drawn that 병렬's own (where one stands in another, the inner one's), so the two in one track never disagree
  function lineScale(s, X, gs) {
    const D = wordDepth(s, X).slice();
    gs.slice().sort((x, y) => (y.b - y.a) - (x.b - x.a) || x.h - y.h).forEach(g => { for (let k = g.a; k < g.b; k++) D[k] = g.h; });
    const H = [...new Set(D.filter((h, k) => h && !PUNCT(s.words[k])).concat(gs.map(g => g.h)))].sort((a, b) => a - b), R = new Map(H.map((h, i) => [h, i + 1]));
    return { D, pl: h => PL(R.get(h) || h), rk: h => R.get(h) || h, n: H.length };
  }
  const TLV = ['--tlL', '--tlC', '--tlR', '--ta', '--tm', '--tz'];
  function paintTreeLine(root, doc, X) {
    root.querySelectorAll('.tlsp').forEach(g => g.replaceWith(...g.childNodes));
    root.querySelectorAll('.w[data-tl]').forEach(e => { TLV.forEach(v => e.style.removeProperty(v)); e.removeAttribute('data-tl'); e.removeAttribute('data-tlh'); e.removeAttribute('data-tw'); });
    if (!doc || !X) return;
    const byId = {}; doc.sentences.forEach(s => byId[s.id] = s);
    const mid = (a, b) => a === b ? a : `color-mix(in oklab, ${a}, ${b})`, avg = (a, b) => +((a + b) / 2).toFixed(4);
    const put = (n, ...v) => v.forEach((x, i) => n.style.setProperty(TLV[i], x));   // colours left · middle · right, then thicknesses
    const F = NodeFilter, pick = n => n.nodeType === 1 ? (n.matches('.w[data-i]') ? F.FILTER_ACCEPT : F.FILTER_SKIP) : (!n.data.trim() && !n.parentElement.closest('.w') ? F.FILTER_ACCEPT : F.FILTER_REJECT);
    root.querySelectorAll('.s[data-sid]').forEach(se => {
      const s = byId[se.dataset.sid]; if (!s) return;
      // where 병렬 is drawn (paintPar runs first and keeps its groups in se.lvPar) every word of a 병렬 — its items and the
      // and · 와 · commas between them — takes the 병렬's height, the colour of its marks and of their lines (user, 2026-12-26)
      const { D, pl, rk, n: N } = lineScale(s, X, se.lvPar || []);
      const col = k => D[k] ? pl(D[k]) : 'color-mix(in srgb, var(--mute) 40%, #0000)', tf = k => D[k] && N > 1 ? +(1 - .9 * (rk(D[k]) - 1) / (N - 1)).toFixed(4) : 1;
      // the words in their order and the spaces between them (never the text inside a word)
      const seq = [], tw = document.createTreeWalker(se, F.SHOW_ELEMENT | F.SHOW_TEXT, { acceptNode: pick });
      for (let n; (n = tw.nextNode());) seq.push(n);
      const real = seq.map(n => n.nodeType === 1 && s.words[+n.dataset.i] && !PUNCT(s.words[+n.dataset.i]) ? +n.dataset.i : null);
      const prev = [], next = []; let p = null;
      seq.forEach((n, i) => { prev[i] = p; if (real[i] != null) p = real[i]; });
      p = null; for (let i = seq.length - 1; i >= 0; i--) { next[i] = p; if (real[i] != null) p = real[i]; }
      seq.forEach((n, i) => {
        const a = prev[i], b = next[i], k = real[i];
        if (k != null) {
          const c = col(k), t = tf(k), ta = a != null ? avg(tf(a), t) : t, tz = b != null ? avg(t, tf(b)) : t, tw = (ta !== t ? 'l' : '') + (tz !== t ? 'r' : '');
          n.dataset.tl = ''; n.dataset.tlh = D[k] || 0; if (tw) n.dataset.tw = tw;   // tw: the halves whose thickness changes (style.js draws them as a curve)
          put(n, a != null ? mid(col(a), c) : c, c, b != null ? mid(c, col(b)) : c, ta, t, tz);
          return;
        }
        if (a == null && b == null) return;
        // a space before the first word or after the last carries no line, nor a mark after the last word (the full stop:
        // user, 2026-12-27); a mark before the first takes its word's colour and thickness
        if (b == null) return;
        if (a == null) { if (n.nodeType === 1) { const c = col(b), t = tf(b); n.dataset.tl = ''; put(n, c, c, c, t, t, t); } return; }
        const c = mid(col(a), col(b)), t = avg(tf(a), tf(b));
        let g = n; if (n.nodeType === 1) n.dataset.tl = ''; else { g = document.createElement('span'); g.className = 'tlsp'; n.before(g); g.append(n); }
        put(g, c, c, c, t, t, t);
      });
    });
  }

  /* ---------- the 구 and 절 that 보기 > 문장성분 draws (app.js sentHTML) ----------
     phrases(s): the 구 the reader shows — the analysis's own, and in Korean a 관형어 joined to the noun after it ("새로운
     기술을", "사람의 숙련을") and a 부사 to the 부사 after it ("더 빨리"), never across a clause.
     clauseSpans(s): in a sentence of two clauses or more, every clause with its whole extent [from, to). The pieces of one
     clause that an embedded clause cuts apart ("The model | that learns from data | improves", "연구진은 | … | 지도하였다")
     are one span, and an embedded clause widens the clause it stands in — 관형절 · 명사절 · 부사절 · 인용절, and in English
     an adverbial clause too (Korean 이어진 문장: the 앞 절 stands beside the 뒤 절). A Korean embedded clause without a
     subject of its own also takes the -고/-면 clauses just before it ("[학생들이 문제를 풀고 답을 비교하도록] 지도하였다").
     h: how many levels are nested inside it (its line stands that much farther from the words); dir: the side its noun or
     host lies on (r/l), drawn as an arrow; seg: the clause segments it is made of. */
  function phrases(s) {
    if (s.lang !== 'ko' || s.px) return s.phrases;
    return cached(s, 'ph', () => {
      const W = s.words, out = [];
      const clEnd = k => W[k].pos === '관형형' && (s.clauses.some(c => c.type === 'relative' && c.to - 1 === k) || (!W[k].aj && W[k - 1] && W[k - 1].cls === W[k].cls && (!!W[k - 1].josa || W[k - 1].pos === '부사')));
      const mod = p => (p.type === 'ADJP' && !clEnd(p.to - 1)) || (p.type === 'NP' && (W[p.to - 1].jk === 'g' || !!W[p.to - 1].gen));
      // 사과와 배는, 교사와 학생, 학부모가: a list of nouns is one 구
      const list = (l, p) => l.type === 'NP' && /^(NP|PP)$/.test(p.type) && (W[l.to - 1].jk === 'c' || (W[l.to] && W[l.to].t === ',' && W[l.to - 1].bare && p.from === l.to + 1));
      const cop = p => p.type === 'VP' && p.to - p.from === 1 && W[p.from].pos === '서술격';   // 내 동생이다: a 명사구 with 이다
      s.phrases.slice().sort((a, b) => a.from - b.from).forEach(p => {
        const l = out[out.length - 1];
        if (l && (l.to === p.from || list(l, p)) && W[l.from].cls === W[p.from].cls && ((l.mod && (/^(NP|PP|ADJP)$/.test(p.type) || cop(p))) || list(l, p) || (l.type === 'ADVP' && p.type === 'ADVP'))) Object.assign(l, { to: p.to, type: cop(p) ? 'NP' : p.type, mod: mod(p) });
        else out.push(Object.assign({}, p, { mod: mod(p) }));
      });
      return out;
    });
  }
  const EMB_KO = /^(relative|noun|adverbial|quote)$/, EMB_EN = /^(relative|noun|subordinate)$/;
  const COORD_KO = /^(고|며|거나|든지|지만|는데|은데|나)$/;
  function clauseSpans(s) {
    return cached(s, 'xc', () => {
      const C = s.clauses, W = s.words, ko = isKo(s), emb = ko ? EMB_KO : EMB_EN;
      if (C.length < 2) return [];
      const pred = c => { if (c.frag) return false; for (let k = c.from; k < c.to; k++) { const w = W[k]; if (ko ? w.final || w.conn || /^(동사|형용사|서술격|관형형)$/.test(w.pos) : /^(VERB|AUX)$/.test(w.pos)) return true; } return false; };
      const U = [], of = [];
      C.forEach((c, i) => {
        if (of[i]) return;
        const u = { type: c.type, seg: [i], from: c.from, to: c.to }; U.push(u); of[i] = u;
        // a piece with no predicate (a topic or subject the next clause cut off) goes on in the next piece of its type
        if (!pred(c)) for (let j = i + 1; j < C.length; j++) if (!of[j] && C[j].type === c.type) { u.seg.push(j); of[j] = u; u.to = C[j].to; if (pred(C[j])) break; }
      });
      // its own subject: not the clause's last word, whose 조사 tells what the clause is to the sentence (보호하기가)
      const last = u => { const c = C[u.seg[u.seg.length - 1]]; let k = c.to - 1; while (k > c.from && /^(부호|PUNCT)$/.test(W[k].pos)) k--; return k; };
      const subj = u => { const e = last(u); return u.seg.some(i => { for (let k = C[i].from; k < C[i].to; k++) if (k !== e && W[k].jk === 's' && !(W[k + 1] && /^(되|된|될|됐|아니|아닌)/.test(W[k + 1].t))) return true; return false; }); };
      const coordA = u => u.type === 'coordinate' && COORD_KO.test(W[last(u)].conn || '');
      // Korean: [A-고 B-어서], [비가 그치면 … 하겠다고], [늘리고 … 낮추는] 정책: B takes in the clause right before it
      const takes = (b, a) => {
        if (a.type === 'main' || b.type === 'main' || a === b) return false;
        if (b.type === 'relative' || b.type === 'noun') return coordA(a) && (!subj(b) || (subj(a) && subj(b)));
        if (b.type === 'quote' || b.type === 'adverbial') return (coordA(a) || a.type === 'subordinate') && (!subj(b) || (coordA(a) && subj(a) && subj(b)));
        return (b.type === 'subordinate' && coordA(a) && !subj(b)) || (a.type === 'subordinate' && subj(a));
      };
      for (let pass = 0, moved = true; moved && pass < 8; pass++) {
        moved = false;
        U.forEach(u => {
          if (emb.test(u.type)) {
            // the clause it stands in: Korean, the one after it; English, the one before it (or after, at the start)
            const a = u.seg[0], b = u.seg[u.seg.length - 1];
            let h = of[ko || a === 0 ? b + 1 : a - 1] || of[b + 1];
            if (!ko) while (h && h.type === u.type && h.to === u.from && h.seg[0] > 0 && /^(CCONJ|PUNCT)$/.test((W[C[h.seg[h.seg.length - 1]].to - 1] || {}).pos)) h = of[h.seg[0] - 1];
            if (h && h !== u) {
              if (u.from < h.from) { h.from = u.from; moved = true; }
              if (u.to > h.to) { h.to = u.to; moved = true; }
            }
          }
          if (ko) {
            const a = U.find(v => v !== u && v.to === u.from && v.from < u.from);
            if (a && takes(u, a)) { u.from = a.from; moved = true; }
          }
        });
      }
      U.forEach(u => { let e = u.to; while (e - 1 > u.from && W[e - 1] && (W[e - 1].pos === 'CCONJ' || W[e - 1].t === ',' || W[e - 1].t === '그리고')) e--; if (e < u.to && !U.some(v => v !== u && v.from >= u.from && v.to === u.to)) u.to = e; });
      U.forEach(u => {
        u.inner = U.filter(v => v !== u && v.from >= u.from && v.to <= u.to && v.to - v.from < u.to - u.from);
        if (ko) u.dir = u.type === 'main' || u.type === 'coordinate' ? '' : 'r';
        else u.dir = u.type === 'relative' ? 'l' : emb.test(u.type) ? (u.seg[0] === 0 ? 'r' : 'l') : '';
      });
      const height = u => u.h != null ? u.h : (u.h = u.inner.length ? 1 + Math.max(...u.inner.map(height)) : 0);
      U.forEach(height);
      return U;
    });
  }

  /* ---------- 구문 트리: 절 · 성분 · 구 · 병렬 as one tree over the words ----------
     Every span hangs under the smallest one that holds it, the longest first: the sentence, a 주절, the 성분 (grown over
     what modifies them: in Korean a 관형절 or 관형어 joins the word after it, in English a relative clause the word before),
     병렬 groups and their items, the other 절, then the 구 of two words or more. A span with the same words as the one above
     it gives that one its name or number instead (주어 · 명사구, ②); one that runs across another is left out. Words no
     smaller span takes hang from the span itself, so the bottom row reads as the sentence.
     X says what shows and in what colour: role(s, k) · ph(s, p) · cl(type) → { n, k, fg, bg } or null, par,
     folded(s, a, b), font, fit (the width to fit in) */
  function stree(s, X) {
    const W = s.words, ko = isKo(s), N = [], num = {}, nx = k => { while (k < W.length && PUNCT(W[k])) k++; return k; };
    const add = (o, a, b) => { [a, b] = trimP(s, a, b); if (b > a) N.push(Object.assign(o, { a, b, kids: [] })); };
    const [ra, rb] = trimP(s, 0, W.length), R = { k: 'root', a: ra, b: rb, kids: [] };
    // a clause's own words, without the and · but before it: that word joins the clauses (it hangs from their 병렬), so
    // the second of two clauses joined as equals stands as high as the first (user, 2026-12-27: heights checked)
    const us = clauseSpans(s).map(u => { let [a, b] = trimP(s, u.from, u.to); while (b - a > 1 && /^(CCONJ|접속사)$/.test(W[a].pos)) [a, b] = trimP(s, a + 1, b); return { type: u.type, a, b }; });
    let cs = chunks(s).filter(c => c.role).map(c => ({ role: c.role, h: spanHead(s, c.from, c.to, c.role === 'predicate' ? 'v' : 'n'), a: c.from, b: c.to }));
    const gs = coord(s);
    // one 성분 that a list runs across: "from Europe | and Asia"
    gs.forEach(g => { const A = g.items[0][0], B = g.items[g.items.length - 1][1], hit = cs.filter(c => c.a < B && c.b > A);
      if (hit.length > 1 && hit.every(c => c.role === hit[0].role)) cs = cs.filter(c => !hit.includes(c)).concat({ role: hit[0].role, h: hit[0].h, a: Math.min(...hit.map(c => c.a)), b: Math.max(...hit.map(c => c.b)) }); });
    for (let go = 1; go;) { go = 0; cs.forEach(c => {
      const m = ko ? c.role !== 'modifier' && (us.find(u => u.b === c.a && u.type === 'relative') || cs.find(x => x.b === c.a && x.role === 'modifier')) : us.find(u => u.a === nx(c.b) && u.type === 'relative');
      if (m) { if (ko) c.a = m.a; else c.b = m.b; go = 1; } }); }
    us.forEach(u => { const c = X.cl(u.type); c && add({ k: 'cl', type: u.type, c }, u.a, u.b); });
    cs.forEach(x => { const c = X.role(s, x.h); c && add({ k: 'ch', c, role: x.role }, x.a, x.b); });
    if (X.par) gs.forEach(g => { add({ k: 'par', g }, g.items[0][0], g.items[g.items.length - 1][1]); g.items.forEach(([a, b], i) => add({ k: 'it', g, no: i + 1 }, a, b)); });
    phrases(s).forEach(p => { const c = X.ph(s, p); c && add({ k: 'ph', c }, p.from, p.to); });
    const RK = { ch: 2, par: 3, cl: 4, it: 5, ph: 6 }, rk = x => x.k === 'cl' && x.type === 'main' ? 1 : RK[x.k];
    const put = (p, x) => {
      for (const c of p.kids) {
        if (x.k === 'it' && c.a === x.a && c.b === x.b) { c.num = x; return; }   // the number goes on the outermost of the same words
        if (c.a <= x.a && c.b >= x.b) return put(c, x); if (c.a < x.b && c.b > x.a) return;
      }
      if (x.a === p.a && x.b === p.b) {
        if (x.k === 'it') { p.num = x; return; }
        // (a 절 of the same words as a 병렬 is one node with it, named for both: no level of the same words twice)
        if (x.k === 'ph' || x.k === p.k || (x.k === 'cl' && (p.k === 'root' || p.k === 'par'))) { if (x.k === 'ph' && p.k === 'ch') p.sub = p.sub || x; if (x.k === 'cl' && p.k !== 'cl') p.cl = x; return; }
      }
      if (x.k === 'it' && x.b - x.a === 1) { num[x.a] = x; return; }
      p.kids.push(x);
    };
    N.filter(x => x.k !== 'ph' || x.b - x.a > 1).sort((x, y) => (y.b - y.a) - (x.b - x.a) || rk(x) - rk(y) || x.a - y.a).forEach(x => put(R, x));
    return { R, num };
  }
  // the line of each kind, as on the page: 구 under the words, 절 over them
  const DASH = { VP: '6 3.5', PP: '8 2.5 2 2.5', ADJP: '2 2.5', ADVP: '14 4', subordinate: '7 4', relative: '2 2.5', noun: '8 2.5 2 2.5', adverbial: '15 4', quote: '8 2.5 2 2.5 2 2.5' };

  const TKEY = `<div class="st-lg" aria-hidden="true"><i style="--c:var(--x-clause)">절</i><i class="ch">성분</i><i style="--c:var(--x-phrase)">구</i><i class="pa" style="--c:var(--ink)">‖ 병렬</i>${PKEY}</div>`;
  function treeSVG(s, X) {
    const { R, num } = stree(s, X), W = s.words, cv = treeSVG.cv || (treeSVG.cv = document.createElement('canvas').getContext('2d'));
    const tw = (t, f) => { cv.font = f; return cv.measureText(t).width; }, f = v => Math.round(v * 10) / 10;
    // a mark's width + 4 px gap
    const LF = `15px ${X.font || 'serif'}`, NF = '600 12px system-ui,sans-serif', G = 10, RH = 42, BH = 22, PD = 6, BW = o => o ? 18 + 4.8 * String(o.no).length + (PSH[o.g.kind] === 'd' ? 3 : 0) : 0;
    // 병렬 and its items take the colour of the group's height; an item's number shows on it, or on the node of the same words
    // (in the colours the text gives them: every 병렬 of the sentence drawn, lineScale)
    const DP = parDepth(s, X), dg = g => DP.get(g) || 1, hc = lineScale(s, X, coord(s).map(g => ({ a: g.items[0][0], b: g.items[g.items.length - 1][1], h: dg(g) }))).pl;
    const pc = n => hc(dg(n.g)), own = n => n.k === 'it' ? n : n.num;
    const col = n => ({ root: 'var(--ink)', cl: 'var(--x-clause)', ph: 'var(--x-phrase)', w: 'var(--mute)', roof: 'var(--mute)' })[n.k] || (n.k === 'ch' ? n.c.fg : pc(n));
    // the sentence's pattern, from the 성분 right under it: S-O-V
    const LET = { subject: 'S', object: 'O', predicate: 'V', complement: 'C', adverbial: 'A' }, P0 = R.kids.filter(n => n.k === 'ch').sort((x, y) => x.a - y.a).map(n => LET[n.role]).filter((l, i, a) => l && l !== a[i - 1]), pat = P0.length < 5 ? P0.join('-') : '';
    const name = n => n.k === 'root' ? '문장' + (pat ? ' ' + pat : '') : n.k === 'ch' ? n.c.n + (n.sub ? ' · ' + n.sub.c.n : '') : n.k === 'par' ? '‖ ' + (KIND[n.g.kind] || n.g.kind) + ' 병렬' + (n.cl ? ' · ' + n.cl.c.n : '') : n.k === 'it' ? KIND[n.g.kind] || '' : n.c ? n.c.n : n.t;
    let L = 0;
    const prep = (n, d) => {
      n.d = d; n.v = [];
      if (n.k === 'w' || n.k === 'roof') n.bw = tw(n.t, LF) + BW(n.num);
      else {
        if (d && X.folded && X.folded(s, n.a, n.b)) n.v = [{ k: 'roof', a: n.a, b: n.b, t: join(s, n.a, n.b) }];
        else { let k = n.a; const lf = () => { if (!PUNCT(W[k])) n.v.push({ k: 'w', a: k, b: k + 1, t: W[k].t, num: num[k] }); };
          n.kids.sort((x, y) => x.a - y.a).forEach(c => { for (; k < c.a; k++) lf(); n.v.push(c); k = c.b; }); for (; k < n.b; k++) lf(); }
        n.bw = tw(name(n), NF) + 20 + BW(own(n));
      }
      n.v.forEach(c => prep(c, d + 1)); if (n.v.length) L = Math.max(L, d + 1);
      n.rw = Math.max(n.bw, n.v.reduce((t, c) => t + c.rw, 0) + G * Math.max(0, n.v.length - 1));
    };
    const place = (n, x0) => {
      n.x0 = x0; let x = x0 + (n.rw - (n.v.reduce((t, c) => t + c.rw, 0) + G * Math.max(0, n.v.length - 1))) / 2;
      n.v.forEach(c => { place(c, x); x += c.rw + G; });
      const m = n.v.length ? (n.v[0].cx + n.v[n.v.length - 1].cx) / 2 : x0 + n.rw / 2;
      n.cx = Math.min(Math.max(m, x0 + n.bw / 2), x0 + n.rw - n.bw / 2);
    };
    prep(R, 0); if (!R.v.length) return ''; place(R, PD);
    const Y = n => PD + (n.k === 'w' || n.k === 'roof' ? L : n.d) * RH, badge = (o, x, cy, at = '') => {
      const k = o.g.kind, c = pc(o), h = HOLLOW(k), sh = PSH[k] || 'o', w = BW(o) - 4, m = x + w / 2;
      const st = `style="fill:${h ? 'var(--paper)' : c};stroke:${h ? c : 'none'};stroke-width:1.3"`;
      return `<g class="pb"${at}>${sh === 'd' ? `<path d="M${f(x + .6)} ${f(cy)}l3.6 -5.6h${f(w - 8.4)}l3.6 5.6l-3.6 5.6h${f(8.4 - w)}z" ${st}/>` : `<rect x="${f(x + .6)}" y="${f(cy - 5)}" width="${f(w - 1.2)}" height="10" rx="${sh === 's' ? 1.8 : 5}" ${st}/>`}<text x="${f(m)}" y="${f(cy + 2.9)}" style="fill:${h ? `color-mix(in srgb,${c} 45%,var(--ink))` : 'var(--plt)'}">${AB(k)}${o.no}</text></g>`;
    };
    let E = '', B = '';
    const draw = n => {
      const y = Y(n), c = col(n), at = `data-a="${n.a}" data-b="${n.b}"`;
      const o = own(n);
      if (n.k === 'w' || n.k === 'roof') { const lf = n.k === 'w' ? ' data-lf' : ''; if (o) B += badge(o, n.cx - n.bw / 2, y + 11, ` ${at}${lf}`); B += `<text class="lf" ${at}${lf} x="${f(n.cx + BW(o) / 2)}" y="${y + 16}">${esc(n.t)}</text>`; return; }
      const x = n.cx - n.bw / 2, dbl = n.k === 'par' || n.type === 'coordinate', da = n.k === 'ph' ? DASH[n.c.k] : n.k === 'cl' ? DASH[n.type] : '';
      B += `<g class="nd k-${n.k}" ${at} style="--c:${c}${n.k === 'ch' ? ';--f:' + n.c.bg : ''}"><title>${esc(name(n) + ' — ' + join(s, n.a, n.b))}</title><rect x="${f(x)}" y="${y}" width="${f(n.bw)}" height="${BH}" rx="${BH / 2}"${da ? ` stroke-dasharray="${da}"` : ''}/>${dbl ? `<rect class="in" x="${f(x + 2.5)}" y="${y + 2.5}" width="${f(n.bw - 5)}" height="${BH - 5}" rx="${BH / 2 - 2.5}"/>` : ''}${o ? badge(o, n.cx - (n.bw - 20) / 2, y + BH / 2) : ''}<text x="${f(n.cx + BW(o) / 2)}" y="${y + 15.5}">${esc(name(n))}</text></g>`;
      if (!n.v.length) return;
      const yb = y + BH, ym = yb + (RH - BH) / 2 - 3, r = n.v[0];
      if (r.k === 'roof') E += `<path class="ef" ${at} style="stroke:${c}" d="M${f(n.cx)} ${yb}L${f(r.x0)} ${Y(r)}H${f(r.x0 + r.bw)}Z"/>`;
      else {
        const xs = n.v.map(k => k.cx).concat(n.cx);
        E += `<path class="eb" d="M${f(n.cx)} ${yb}V${ym}M${f(Math.min(...xs))} ${ym}H${f(Math.max(...xs))}"/>`;
        n.v.forEach(k => { E += `<path class="e" data-a="${k.a}" data-b="${k.b}" style="stroke:${col(k)}" d="M${f(k.cx)} ${ym}V${Y(k) + (k.k === 'w' ? 1 : 0)}"/>`; });
      }
      n.v.forEach(draw);
    };
    draw(R);
    const Wd = R.rw + 2 * PD, H = PD + L * RH + 22, sc = X.fit ? Math.max(0.8, Math.min(1, X.fit / Wd)) : 1;
    return `<svg class="stv" viewBox="0 0 ${f(Wd)} ${H}" width="${f(Wd * sc)}" height="${f(H * sc)}" style="font-family:${esc(X.font || '')}" role="img" aria-label="구문 트리">${E}${B}</svg>`;
  }

  /* ---------- 어텐션 관계 (rule-based estimate) ----------
     Which other words a word "looks at": its head and dependents, the same word again, what a pronoun refers to,
     its partners in a list, its phrase and clause, all weighed down with distance and turned into shares of 1
     (softmax), like one attention head. It is an estimate from the analysis, not a neural network's weights. */
  function heads(s) {
    return cached(s, 'heads', () => {
      const W = s.words, n = W.length, h = new Array(n).fill(-1), ko = isKo(s);
      const clauseOf = k => s.clauses[W[k].cls] || s.clauses[0];
      const predOf = c => { let best = -1; for (let k = c.from; k < c.to; k++) if (W[k].role === 'predicate' && !PUNCT(W[k])) { if (ko || W[k].pos === 'VERB' || best < 0) best = k; } return best; };
      const preds = s.clauses.map(predOf);
      // "The researcher [who …] explains": the piece of a main clause before an inner clause takes the main verb that comes after it
      preds.forEach((p, i) => { if (p < 0 && s.clauses[i].type === 'main') { const j = s.clauses.findIndex((c, k) => k !== i && c.type === 'main' && preds[k] >= 0); if (j >= 0) preds[i] = preds[j]; } });
      const mainPred = (() => { const i = s.clauses.findIndex(c => c.type === 'main'); return preds[i >= 0 ? i : 0]; })();
      s.phrases.forEach(p => {
        let head = p.to - 1;
        if (!ko) { if (p.type === 'NP' || p.type === 'PP') { while (head > p.from && !/^(NOUN|PROPN|PRON|NUM)$/.test(W[head].pos)) head--; } if (p.type === 'VP') { head = p.from; for (let k = p.from; k < p.to; k++) if (W[k].pos === 'VERB') head = k; } }
        for (let k = p.from; k < p.to; k++) if (k !== head && !PUNCT(W[k])) h[k] = head;
        const ci = W[head] ? W[head].cls : 0, pr = preds[ci];
        if (p.type !== 'VP' && pr >= 0 && pr !== head) h[head] = pr;
        if (p.type === 'VP' && W[head] && W[head].cls >= 0 && head !== mainPred && head === preds[W[head].cls] && mainPred >= 0) h[head] = mainPred;
      });
      if (ko) W.forEach((w, k) => { if ((w.role === 'modifier' || w.pos === '관형사' || w.pos === '관형형') && h[k] < 0) { for (let j = k + 1; j < n; j++) if (/명사|대명사|수사/.test(W[j].pos)) { h[k] = j; break; } } });
      W.forEach((w, k) => { if (h[k] < 0 && !PUNCT(w) && k !== mainPred) { const c = clauseOf(k), p = preds[s.clauses.indexOf(c)]; if (p >= 0 && p !== k) h[k] = p; } });
      return h;
    });
  }
  const PRON_EN = /^(it|its|they|them|their|this|these|those|he|she|him|her|his|which|who|that)$/i;
  function attention(s) {
    return cached(s, 'attn', () => {
      const W = s.words, toks = W.map((w, k) => k).filter(k => !PUNCT(W[k])), h = heads(s), groups = coord(s), ko = isKo(s);
      const grp = {}; groups.forEach(g => g.items.forEach(([a, b]) => { for (let k = a; k < b; k++) (grp[k] = grp[k] || []).push(g.n); }));
      const phOf = {}; s.phrases.forEach((p, i) => { for (let k = p.from; k < p.to; k++) phOf[k] = i; });
      const content = w => ko ? /명사|동사|형용사|서술격/.test(w.pos) : /^(NOUN|PROPN|VERB|ADJ|ADV|NUM)$/.test(w.pos);
      const lem = w => (w.lemma || w.t).toLowerCase();
      const ck = w => (s.clauses[w.cls] && s.clauses[w.cls].type === 'main' ? 'm' : w.cls);   // a main clause cut by an inner clause is still one clause
      const M = toks.map(i => {
        const wi = W[i];
        const sc = toks.map(j => {
          const wj = W[j]; let x = 0;
          if (i === j) x += 1.1;
          if (h[i] === j) x += 3; if (h[j] === i) x += 2.2;
          if (i !== j && content(wi) && lem(wi) === lem(wj)) x += 2.2;
          if (!ko && PRON_EN.test(wi.t) && j < i && /^(NOUN|PROPN)$/.test(wj.pos)) x += Math.max(0, 1.8 - (i - j) * 0.15);
          if (grp[i] && grp[j] && i !== j && grp[i].some(g => grp[j].includes(g))) x += 1.4;
          if (phOf[i] != null && phOf[i] === phOf[j] && i !== j) x += 0.9;
          if (ck(wi) === ck(wj)) x += 0.5;
          if (content(wj)) x += 0.35;
          x -= 0.07 * Math.abs(i - j);
          return x;
        });
        // a soft spread (temperature 1.4), so a few related words show, not one
        const mx = Math.max(...sc), ex = sc.map(v => Math.exp((v - mx) / 1.4)), sum = ex.reduce((a, b) => a + b, 0);
        return ex.map(v => v / sum);
      });
      return { toks, M };
    });
  }

  /* the word a stretch of words leans on (its head). Korean is head-final; in English a verb heads a clause or
     a verb phrase, a noun heads a noun phrase. want: 'n' (noun-like) or 'v' (verb-like) */
  function spanHead(s, a, b, want) {
    const W = s.words; let last = -1;
    for (let k = a; k < b; k++) if (W[k] && !PUNCT(W[k])) last = k;
    if (last < 0) return a;
    if (isKo(s)) {
      if (want === 'v') for (let k = b - 1; k >= a; k--) if (W[k] && W[k].role === 'predicate') return k;
      return last;
    }
    // a verb heads a predicate; in "is perfect" / "are illustrative" the adjective does
    const verb = () => { for (let k = a; k < b; k++) if (W[k] && W[k].pos === 'VERB') return k; for (let k = a; k < b; k++) if (W[k] && W[k].pos === 'ADJ' && /predicate|complement/.test(W[k].role || '')) return k; for (let k = a; k < b; k++) if (W[k] && W[k].role === 'predicate' && !PUNCT(W[k])) return k; return -1; };
    const noun = () => { let n = -1; for (let k = a; k < b; k++) { const p = W[k] && W[k].pos; if (/^(NOUN|PROPN|PRON|NUM)$/.test(p)) n = k; else if (n >= 0 && /^(ADP|SCONJ|CCONJ|VERB|AUX|PUNCT)$/.test(p)) break; } return n; };
    const first = want === 'v' ? verb() : noun(); if (first >= 0) return first;
    const second = want === 'v' ? noun() : verb(); if (second >= 0) return second;
    for (let k = a; k < b; k++) if (W[k] && /^(ADJ|ADV)$/.test(W[k].pos)) return k;
    return last;
  }

  /* ---------- reader decoration for the syntax views ----------
     tint(s, k) → { fg, bg } gives the colour of the category word k belongs to in the chosen view (품사 · 문장성분 ·
     절 유형), so a list of nouns is framed in the noun colour, a pair of clauses in their clause colours. Without a
     tint (보기 없음) each view keeps its own palette. */
  const VARS = ['--sgc', '--sgb', '--pt', '--pc', '--rc', '--rb'];
  function clear(root) {
    root.querySelectorAll('.sgap').forEach(sp => sp.replaceWith(...sp.childNodes));
    root.querySelectorAll('.w[data-sg],.w[data-cr],.w[data-px],.w[data-aw],[data-syc]').forEach(e => { delete e.dataset.sg; delete e.dataset.sb; delete e.dataset.sl; delete e.dataset.cr; delete e.dataset.px; delete e.dataset.aw; delete e.dataset.syc; VARS.forEach(v => e.style.removeProperty(v)); e.style.background = ''; e.removeAttribute('title'); });
    root.querySelectorAll('.aw-on').forEach(e => e.classList.remove('aw-on'));
  }
  const paintVar = (e, fg, bg, col) => { if (!e || !col) return; e.style.setProperty(fg, col.fg); e.style.setProperty(bg, col.bg); e.dataset.syc = '1'; };
  function decorate(root, doc, mode, tint) {
    clear(root);
    if (!doc || !mode || mode === 'attn') return;
    const byId = {}; doc.sentences.forEach(s => byId[s.id] = s);
    root.querySelectorAll('.s[data-sid]').forEach(se => {
      const s = byId[se.dataset.sid]; if (!s) return;
      const el = {}; se.querySelectorAll('.w[data-i]').forEach(e => el[e.dataset.i] = e);
      const at = k => el[k], col = (a, b, want) => tint ? tint(s, spanHead(s, a, b, want)) : null;
      if (mode === 'phrase') {
        s.phrases.forEach(p => {
          const c = tint ? tint(s, headWord(s, p)) : null;
          if (s.lang === 'en' || s.px) { const e = at(p.from); const box = e && e.closest('.ph'); if (box && box.contains(at(p.to - 1) || e)) paintVar(box, '--pt', '--pc', c); return; }
          for (let k = p.from; k < p.to; k++) { const e = at(k); if (e && !PUNCT(s.words[k])) { e.dataset.px = p.type; e.dataset.sb = (k === p.from ? 's' : '') + (k === p.to - 1 ? 'e' : ''); paintVar(e, '--pt', '--pc', c); } }
        });
      }
      else if (mode === 'tree') chunks(s).forEach(c => { const t = col(c.from, c.to, c.role === 'predicate' ? 'v' : 'n'); for (let k = c.from; k < c.to; k++) { const e = at(k); if (!e) continue; e.dataset.cr = c.role || 'none'; if (k === c.from) e.dataset.sl = c.role ? ROLE[c.role] : '·'; e.dataset.sb = (k === c.from ? 's' : '') + (k === c.to - 1 ? 'e' : ''); paintVar(e, '--rc', '--rb', t); } });
    });
  }
  /* attention of one word over its sentence, painted on the reader in the colours of the words it looks at */
  function paintAttn(se, s, qi, tint) {
    se.classList.remove('aw-on');
    se.querySelectorAll('.w[data-i]').forEach(e => { e.style.background = ''; delete e.dataset.aw; });
    if (qi == null) return;
    const A = attention(s), r = A.toks.indexOf(qi); if (r < 0) return;
    const row = A.M[r], mx = Math.max(...row.filter((v, j) => A.toks[j] !== qi)) || 1;
    se.classList.add('aw-on');
    A.toks.forEach((k, j) => {
      const e = se.querySelector(`.w[data-i="${k}"]`); if (!e) return;
      if (k === qi) { e.dataset.aw = 'q'; return; }
      const v = row[j] / mx; e.dataset.aw = v > 0.5 ? 'hi' : v > 0.22 ? 'mid' : 'lo';
      const c = tint && tint(s, k);
      e.style.background = `color-mix(in srgb, ${c ? c.fg : 'var(--lv-red)'} ${Math.round(Math.pow(v, 0.8) * (c ? 48 : 62))}%, transparent)`;
    });
  }

  /* ---------- 문장 사이 · 문단 사이 어텐션 (글 · 문단 단위) ----------
     How much each sentence of a paragraph (or each paragraph of the text) leans on each other one: the content words
     they share, a word at its start that points back ("This", "이러한"), a connective or summary marker, being next to
     it — weighed and turned into shares of 1 (softmax), like one attention head over sentences instead of words. */
  const REF_EN = /^(this|these|that|those|it|its|they|their|such|here)\b/i;
  const REF_KO = /^(이|그|이러한|그러한|이런|그런|이와|그와|이는|이것|그것|이들|그들|이를|이에|이처럼|그처럼|이로써|이 같은|그 같은)(?=\s|$|[은는이가을를의에도])/;
  const unitMemo = new WeakMap();
  function sectionOf(doc, X) {
    let sec = '';
    return doc.paragraphs.map(p => { if (p.fig) return sec; if (p.heading) { const s = X.sentById(p.sids[0]); const m = s && SECTION.find(([re]) => re.test(s.text)); sec = m ? m[1] : ''; } return sec; });
  }
  function unitAttn(X, level) {
    const doc = X.doc; let m = unitMemo.get(doc); if (!m) unitMemo.set(doc, m = {});
    let items, pid = null, key;
    if (level === 'doc') {
      key = 'doc';
      if (m[key]) return m[key];
      const sec = sectionOf(doc, X);
      items = doc.paragraphs.map((p, pi) => ({ p, pi })).filter(x => !x.p.fig && !x.p.heading).map(x => ({ id: x.pi, sents: x.p.sids.map(X.sentById).filter(s => s && !s.frag), sec: sec[x.pi] })).filter(x => x.sents.length);
      items.forEach((it, i) => { it.label = '¶' + (i + 1); it.fn = it.sec || (i === 0 ? '도입' : i === items.length - 1 ? '마무리' : '전개'); });
    } else {
      pid = X.cur.pid != null ? X.cur.pid : 0; key = 'p' + pid;
      if (m[key]) return m[key];
      const P = doc.paragraphs[pid]; if (!P || P.fig) return null;
      items = P.sids.map(X.sentById).filter(Boolean).map((s, i) => ({ id: s.id, sents: [s], label: String(i + 1) }));
    }
    const n = items.length;
    items.forEach(it => {
      it.v = vecOf(it.sents); it.keys = new Set(it.sents.flatMap(s => s.keys || []));
      const f = it.sents[0], t = f.text.trim();
      it.text = it.sents.map(s => s.text).join(' ');
      it.ref = (isKo(f) ? REF_KO : REF_EN).exec(t); it.op = opener(f);
    });
    const idf = k => Math.log(1 + (doc.sentences.length || 1) / ((doc.df && doc.df[k]) || 1));
    const word = level === 'doc' ? '문단' : '문장';
    const why = items.map(() => new Array(n).fill(null)), M = items.map((a, i) => {
      const sc = items.map((b, j) => {
        if (i === j) return -Infinity;
        let x = 0; const r = [];
        const v = cos(a.v, b.v); x += 3.2 * v;
        const shared = [...a.keys].filter(k => b.keys.has(k)).sort((p, q) => idf(q) - idf(p));
        if (shared.length) { x += 0.55 * Math.min(3, shared.length); r.push({ k: 'w', t: shared.slice(0, 3).join(' · ') }); }
        if (j === i - 1 && a.ref) { x += 1.6; r.push({ k: 'r', t: `‘${a.ref[1]}’ — 앞 ${word}을 가리킴` }); }
        if (j === i - 1 && a.op && a.op.f !== '요약') { x += 1.0; r.push({ k: 'c', t: `‘${a.op.w}’ — 앞 ${word}과 ${a.op.f}` }); }
        if (j < i && a.op && a.op.f === '요약') { x += 0.7; r.push({ k: 'c', t: `‘${a.op.w}’ — 앞 내용을 모음` }); }
        if (j === i - 1) { x += 0.45; if (!r.length) r.push({ k: 'n', t: `바로 앞 ${word}` }); }
        if (j === i + 1) { x += 0.25; if (!r.length) r.push({ k: 'n', t: `바로 다음 ${word}` }); }
        if (!r.length && v > 0.12) r.push({ k: 'n', t: '어휘가 비슷함' });
        x -= 0.06 * Math.abs(i - j);
        why[i][j] = r;
        return x;
      });
      if (n < 2) return sc.map(() => 0);
      const mx = Math.max(...sc), ex = sc.map(v => v === -Infinity ? 0 : Math.exp((v - mx) / 0.9)), sum = ex.reduce((p, q) => p + q, 0) || 1;
      return ex.map(v => v / sum);
    });
    const recv = items.map((x, j) => M.reduce((t, row) => t + row[j], 0));
    const hub = n > 1 ? recv.indexOf(Math.max(...recv)) : 0;
    return (m[key] = { level, pid, items, M, why, recv, hub, word });
  }
  /* the same attention on the reading page: the chosen sentence (or paragraph) is ringed, the others are tinted by
     how much it looks at them, with the share on a small badge */
  function paintUnits(root, X, level, q) {
    root.querySelectorAll('[data-ua]').forEach(e => { delete e.dataset.ua; delete e.dataset.up; e.style.removeProperty('--uac'); e.style.removeProperty('--uab'); e.style.removeProperty('--ua'); });
    root.querySelectorAll('.ua-p').forEach(e => e.classList.remove('ua-p'));
    root.classList.remove('ua-on', 'ua-doc', 'ua-para');
    if (!level || q == null || !X.doc) return;
    if (level === 'para') { const s = X.sentById(q); if (!s) return; X = Object.assign({}, X, { cur: Object.assign({}, X.cur, { pid: s.p }) }); }
    const A = unitAttn(X, level); if (!A || A.items.length < 2) return;
    const qi = A.items.findIndex(it => it.id === q); if (qi < 0) return;
    const row = A.M[qi], mx = Math.max(...row) || 1;
    root.classList.add('ua-on', 'ua-' + level);
    if (level === 'para') { const pe = root.querySelector(`.para[data-pid="${A.pid}"]`); pe && pe.classList.add('ua-p'); }
    A.items.forEach((it, j) => {
      const e = level === 'doc' ? root.querySelector(`.para[data-pid="${it.id}"]`) : root.querySelector(`.s[data-sid="${it.id}"]`);
      if (!e) return;
      if (j === qi) { e.dataset.ua = 'q'; e.dataset.up = level === 'doc' ? '고른 문단' : '고른 문장'; return; }
      const v = row[j] / mx;
      e.dataset.ua = v > 0.5 ? 'hi' : 'lo'; e.dataset.up = Math.round(row[j] * 100) + '%';
      e.style.setProperty('--ua', v.toFixed(2));
      e.style.setProperty('--uac', `color-mix(in srgb, var(--lv-red) ${Math.round(5 + Math.pow(v, 0.9) * (level === 'doc' ? 16 : 24))}%, transparent)`);
      e.style.setProperty('--uab', `color-mix(in srgb, var(--lv-red) ${Math.round(30 + v * 70)}%, transparent)`);
    });
  }

  /* ---------- pane pieces ---------- */
  const lxRow = (k, cls, body) => body ? `<div class="lx-i"><span class="lx-t ${cls}">${k}</span><div class="lx-b">${body}</div></div>` : '';
  const lx = (m, sy, se, pr) => `<div class="lx">${lxRow('형태론', 'mo', m)}${lxRow('통사론', 'sy', sy)}${lxRow('의미론', 'se', se)}${lxRow('화용론', 'pr', pr)}</div>`;
  const head = (u, title, sub) => `<header class="ins-h"><span class="ins-u">${u}</span><div><b>${title}</b>${sub ? `<small>${sub}</small>` : ''}</div></header>`;
  const meter = (v, max) => `<i class="meter"><i style="width:${Math.max(3, Math.min(100, Math.round(v / (max || 1) * 100)))}%"></i></i>`;
  const content = (s, w) => isKo(s) ? /명사|동사|형용사|서술격|부사/.test(w.pos) : /^(NOUN|PROPN|VERB|ADJ|ADV|NUM)$/.test(w.pos);
  const realWords = s => s.words.filter(w => !PUNCT(w));
  function morphCount(s) {
    let n = 0, gram = 0, infl = 0, der = 0;
    s.words.forEach(w => { if (PUNCT(w)) return; const m = w.m && w.m.length ? w.m : [{ p: '' }]; n += m.length; m.forEach(x => { if (/조사|어미|굴절/.test(x.p || '')) gram++; if (/굴절/.test(x.p || '')) infl++; if (/접미|접두/.test(x.p || '')) der++; }); });
    return { n, gram, infl, der };
  }
  const keysOf = (doc, sents, n) => {
    const tf = new Map(); sents.forEach(s => (s.keys || []).forEach(k => tf.set(k, (tf.get(k) || 0) + 1)));
    const N = doc.sentences.length || 1;
    return [...tf.entries()].map(([k, c]) => [k, c * Math.log(1 + N / ((doc.df && doc.df[k]) || 1))]).sort((a, b) => b[1] - a[1]).slice(0, n).map(x => x[0]);
  };
  const vecOf = sents => { const v = {}; sents.forEach(s => { for (const k in s.vec) v[k] = (v[k] || 0) + s.vec[k]; }); let nn = 0; for (const k in v) nn += v[k] * v[k]; return { vec: v, norm: Math.sqrt(nn) || 1 }; };
  const cos = (a, b) => { let d = 0; for (const k in a.vec) if (b.vec[k]) d += a.vec[k] * b.vec[k]; return d / (a.norm * b.norm); };
  const SECTION = [[/introduction|서론|들어가며|머리말|배경|background/i, '도입'], [/method|방법|자료|data|design|절차/i, '방법'], [/result|결과|finding/i, '결과'], [/discussion|논의|고찰/i, '논의'], [/conclusion|결론|맺음말|나가며|summary|요약/i, '결론'], [/abstract|초록|요지/i, '초록'], [/literature|선행|이론|related/i, '이론·선행 연구']];
  function stance(text, lang) { return { hedge: findMarks(text, lang, HEDGE), boost: findMarks(text, lang, BOOST), self: (lang === 'ko' ? SELF.ko : SELF.en).test(text) }; }
  const attnLink = (X, w) => X.syn === 'attn' ? '' : `<button class="attn-go" data-do="syn" data-v="attn"><i></i><span><b>${w} 사이 어텐션 보기</b><small>어느 ${w}이 어느 ${w}을 되돌아보는지 선과 색으로</small></span><em>›</em></button>`;
  const chipList = arr => arr.length ? arr.map(x => `<span class="tag">${esc(x)}</span>`).join(' ') : '<span class="muted">없음</span>';

  /* 글: 문단 단위로 */
  function paneDoc(X) {
    const doc = X.doc, paras = doc.paragraphs.map((p, pi) => ({ p, pi, sents: p.sids.map(X.sentById).filter(Boolean) })).filter(x => !x.p.fig && x.sents.length);
    const body = paras.filter(x => !x.p.heading), st = X.stats;
    let section = '';
    const rows = [];
    paras.forEach((x, i) => {
      if (x.p.heading) { const t = x.sents[0].text; const m = SECTION.find(([re]) => re.test(t)); section = m ? m[1] : ''; rows.push(`<div class="flow-h">${esc(t.slice(0, 60))}</div>`); return; }
      const bi = body.indexOf(x), text = x.sents.map(s => s.text).join(' '), lang = x.sents[0].lang;
      const mk = markers(text, lang).map(m => m.f);
      let fn = section || (bi === 0 ? '도입' : bi === body.length - 1 ? '마무리' : '전개');
      if (!section && mk.includes('요약') && bi > 0) fn = '마무리·요약'; else if (!section && mk.includes('예시') && bi > 0 && bi < body.length - 1) fn = '전개·예시'; else if (!section && mk.includes('대조') && bi > 0 && bi < body.length - 1) fn = '전개·대조';
      const nx = body[bi + 1]; let link = '';
      if (nx) { const v = cos(vecOf(x.sents), vecOf(nx.sents)); link = `<span class="link ${v >= 0.22 ? 'hi' : v >= 0.08 ? 'mid' : 'lo'}" title="다음 문단과의 어휘 유사도 ${v.toFixed(2)}">${v >= 0.22 ? '긴밀히 이어짐' : v >= 0.08 ? '이어짐' : '화제 전환'}</span>`; }
      rows.push(`<button class="flow" data-do="goPara" data-p="${x.pi}"><span class="fn">${esc(fn)}</span><span class="pn">¶${bi + 1}</span><span class="ft">${esc(x.sents[0].text.slice(0, 64))}${x.sents[0].text.length > 64 ? '…' : ''}</span><span class="fk">${keysOf(doc, x.sents, 3).map(k => `<em>${esc(k)}</em>`).join('')}</span><span class="fs">문장 ${x.sents.length}</span>${meter(x.sents.length, Math.max(...body.map(b => b.sents.length)))}</button>${link}`);
    });
    // where the key words of the text appear, paragraph by paragraph
    const top = (st.top || []).slice(0, 6).map(x => x[0]);
    const grid = top.length && body.length > 1 ? `<div class="kgrid" style="--n:${body.length}">${top.map(k => `<span class="kg-k">${esc(k)}</span>${body.map(b => { const c = b.sents.reduce((a, s) => a + (s.keys || []).filter(x => x === k).length, 0); return `<i class="kg-c${c ? '' : ' z'}" style="--v:${Math.min(1, c / 3)}" title="¶${body.indexOf(b) + 1}: ${c}번"></i>`; }).join('')}`).join('')}</div>` : '';
    const all = doc.sentences.filter(s => !s.frag && !s.heading), text = all.map(s => s.text).join(' '), lang = doc.lang;
    const sc = stance(text, lang), mk = markers(text, lang), byF = {}; mk.forEach(m => byF[m.f] = (byF[m.f] || 0) + 1);
    const pas = all.filter(s => /수동|피동/.test(voice(s))).length, q = all.filter(s => sentType(s).k === '의문문').length;
    const avgLink = (() => { if (body.length < 2) return null; let t = 0; for (let i = 0; i + 1 < body.length; i++) t += cos(vecOf(body[i].sents), vecOf(body[i + 1].sents)); return t / (body.length - 1); })();
    const cls = {}; all.forEach(s => s.clauses.forEach(c => cls[c.type] = (cls[c.type] || 0) + 1));
    const pats = {}; all.forEach(s => { const p = (s.pattern || []).filter(Boolean)[0]; if (p) pats[p] = (pats[p] || 0) + 1; });
    const posTop = Object.entries(st.posCount || {}).filter(([p]) => !/PUNCT|부호/.test(p)).sort((a, b) => b[1] - a[1]).slice(0, 5);
    const genre = [sc.self ? (lang === 'ko' ? '필자·연구자가 드러나는' : '1인칭(we/I)으로 필자가 드러나는') : '필자를 드러내지 않는', sc.hedge.length > sc.boost.length ? '신중한(헤지가 많은) 주장' : sc.boost.length ? '단정적인 주장' : '중립적 서술', pas / (all.length || 1) > 0.25 ? '수동 표현이 잦은 학술 문체' : ''].filter(Boolean).join(' · ');
    return head('글', '문단으로 나눠 읽기', `문단 ${body.length} · 문장 ${st.sentences} · 단어 ${st.words}`) + attnLink(X, '문단') +
      `<div class="ins-b"><h4>문단 흐름 <small>눌러서 그 문단으로</small></h4><div class="flows">${rows.join('')}</div>${grid ? `<h4>핵심어가 나오는 문단</h4>${grid}` : ''}</div>` +
      lx(`어휘 다양도(서로 다른 단어 ÷ 전체) <b>${st.words ? (st.unique / st.words).toFixed(2) : '—'}</b> · 많이 쓰인 품사 ${posTop.map(([p, c]) => `${esc(X.posName(p))} ${c}`).join(', ')}`,
        `평균 문장 길이 <b>${st.avgLen.toFixed(1)}</b>단어 · 가장 긴 문장 ${st.longest}단어 · 절이 셋 이상인 문장 ${st.complex}개<br>절 유형 ${Object.entries(cls).map(([k, v]) => `${CL[k] || k} ${v}`).join(' · ')}${Object.keys(pats).length ? `<br>많이 쓰인 문형 ${Object.entries(pats).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([p, c]) => `<span class="tag">${esc(p)}</span>${c}`).join(' ')}` : ''}`,
        `핵심어 ${chipList(top)}${avgLink != null ? `<br>이웃 문단 사이 어휘 연결 평균 <b>${avgLink.toFixed(2)}</b> — ${avgLink >= 0.2 ? '한 화제를 꾸준히 이어 감' : avgLink >= 0.08 ? '화제가 단계적으로 옮겨 감' : '문단마다 화제가 크게 바뀜'}` : ''}`,
        `담화 표지 ${Object.keys(byF).length ? Object.entries(byF).map(([f, c]) => `${f} ${c}`).join(' · ') : '거의 없음'}<br>헤지 ${sc.hedge.length} · 확신 표현 ${sc.boost.length} · 의문문 ${q} · 수동 ${pas}문장<br><b>글의 성격</b> ${esc(genre)}`);
  }

  /* 문단: 문장 단위로 */
  function paneParagraph(X) {
    const doc = X.doc, pid = X.cur.pid != null ? X.cur.pid : 0, P = doc.paragraphs[pid];
    if (!P) return '';
    const sents = P.sids.map(X.sentById).filter(Boolean); if (!sents.length) return '';
    const body = doc.paragraphs.filter(p => !p.fig && !p.heading), no = body.indexOf(P) + 1;
    const n = sents.length, sim = sents.map((a, i) => n < 2 ? 0 : sents.reduce((t, b, j) => t + (i === j ? 0 : X.similarity(a, b)), 0) / (n - 1));
    const central = n < 2 ? 0 : sim.indexOf(Math.max(...sim));
    const shape = n < 3 ? '' : central === 0 ? '두괄식 — 중심 문장이 앞에' : central === n - 1 ? '미괄식 — 중심 문장이 끝에' : '중괄식 — 중심 문장이 가운데';
    const text = sents.map(s => s.text).join(' '), lang = sents[0].lang;
    const rows = sents.map((s, i) => {
      const op = opener(s), t = sentType(s);
      const role = i === central && n > 1 ? '중심 문장' : i === 0 ? '여는 문장' : i === n - 1 ? '맺는 문장' : '뒷받침';
      return `<button class="srow${s.id === X.cur.sid ? ' on' : ''}" data-do="goSent" data-sid="${esc(s.id)}"><span class="sn">${i + 1}</span><span class="st">${esc(s.text.slice(0, 90))}${s.text.length > 90 ? '…' : ''}</span><span class="sm"><em class="${i === central && n > 1 ? 'key' : ''}">${role}</em>${t.k !== '평서문' ? `<em>${t.k}</em>` : ''}${op ? `<em class="mk">${esc(op.w)} · ${op.f}</em>` : ''}<em>${complexity(s).split(' ')[0]}</em><em>${esc((s.pattern || []).filter(Boolean)[0] || '—')}</em></span>${meter(realWords(s).length, Math.max(...sents.map(x => realWords(x).length)))}</button>`;
    }).join('');
    // lexical chains: content words carried from sentence to sentence (응집성)
    const chains = {}; sents.forEach((s, i) => new Set(s.keys || []).forEach(k => (chains[k] = chains[k] || []).push(i + 1)));
    const ch = Object.entries(chains).filter(([, v]) => v.length > 1).sort((a, b) => b[1].length - a[1].length).slice(0, 6);
    const refs = sents.slice(1).filter(s => lang === 'ko' ? /^(이|그|이러한|그러한|이는|이것|그것|이들|이와)\s?/.test(s.text) : /^(this|these|that|those|it|they|such)\b/i.test(s.text)).length;
    const words = sents.flatMap(realWords), posC = {}; words.forEach(w => posC[w.pos] = (posC[w.pos] || 0) + 1);
    const sc = stance(text, lang), mk = markers(text, lang);
    return head('문단', `¶${no || pid + 1} — 문장으로 나눠 읽기`, `문장 ${n}${shape ? ' · ' + shape : ''}`) + (n > 1 ? attnLink(X, '문장') : '') +
      `<div class="ins-b"><div class="srows">${rows}</div>${ch.length ? `<h4>문장을 잇는 어휘 사슬 <small>같은 낱말이 이어지는 문장</small></h4><div class="chains">${ch.map(([k, v]) => `<span><b>${esc(k)}</b>${v.map(x => `<i>${x}</i>`).join('→')}</span>`).join('')}</div>` : ''}</div>` +
      lx(`내용어 비율 <b>${words.length ? Math.round(words.filter(w => content(sents[0], w)).length / words.length * 100) : 0}%</b> · ${Object.entries(posC).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([p, c]) => `${esc(X.posName(p))} ${c}`).join(', ')}`,
        `평균 ${(words.length / n).toFixed(1)}단어 · ${Object.entries(sents.map(s => complexity(s).split(' ')[0]).reduce((a, k) => (a[k] = (a[k] || 0) + 1, a), {})).map(([k, v]) => `${k} ${v}`).join(' · ')}`,
        `문단 핵심어 ${chipList(keysOf(doc, sents, 5))}<br>중심 문장 ${central + 1}번 — 다른 문장들과 어휘를 가장 많이 나눔`,
        `연결 표지 ${mk.length ? mk.map(m => `<span class="tag">${esc(m.w)}</span>${m.f}`).join(' ') : '없음'} · 앞 문장을 가리키는 지시어로 시작 ${refs}문장<br>헤지 ${chipList(sc.hedge)} · 확신 ${chipList(sc.boost)}`);
  }

  /* 문장: 절과 구로 */
  function paneSentence(X, s) {
    const ch = chunks(s), t = sentType(s), mc = morphCount(s), sc = stance(s.text, s.lang), groups = coord(s);
    // a main clause cut in two by a clause inside it ("The researcher [who …] explains …") is one row: "The researcher … explains …"
    const rows = []; s.clauses.forEach((c, i) => {
      const k = rows.length - 1;
      let back = k; while (back >= 0 && rows[back].c.type === 'relative') back--;
      if (c.type === 'main' && back >= 0 && back < k && rows[back].c.type === 'main') { rows[back].parts.push([c.from, c.to]); rows[back].pat.push(s.pattern && s.pattern[i]); return; }
      rows.push({ c, i, parts: [[c.from, c.to]], pat: [s.pattern && s.pattern[i]] });
    });
    const cls = rows.map(({ c, parts, pat }) => { const l = clauseLink(s, c); return `<div class="clrow" style="--k:var(--k-${c.type})"><b>${CL[c.type] || c.type}</b><span>${esc(parts.map(([a, b]) => join(s, a, b)).join(' … '))}</span><small>${l.by ? `<em>${esc(l.by)}</em> ` : ''}${esc(l.f || '')}${pat.filter(Boolean).length ? ` · ${esc(pat.filter(Boolean).join('-'))}` : ''}</small></div>`; }).join('');
    const phs = s.phrases.slice().sort((a, b) => a.from - b.from).map(p => `<span class="phc" data-k="${esc(p.type)}"><small>${esc(p.type)}${p.role ? ' · ' + ROLE[p.role] : ''}</small>${esc(join(s, p.from, p.to))}</span>`).join('');
    const args = ch.filter(c => c.role && c.role !== 'modifier').map(c => `<span class="tag" style="background:var(--r-${c.role})">${ROLE[c.role]}</span> ${esc(join(s, c.from, c.to))} <small class="muted">${esc(semRole(s, c))}</small>`).join('<br>');
    const topic = isKo(s) ? s.words.find(w => w.jk === 't') : ch.find(c => c.role === 'subject');
    const last = [...ch].reverse().find(c => c.role && c.role !== 'predicate' && c.role !== 'modifier');
    const op = opener(s);
    return head('문장', '절과 구로 나눠 읽기', `${t.k} · ${complexity(s)} · 문형 ${esc((s.pattern || []).filter(Boolean).join(' / ') || '—')}`) +
      `<div class="ins-b"><h4>절 구성</h4><div class="cllist">${cls}</div><h4>구 구성</h4><div class="phlist">${phs || '<span class="muted">—</span>'}</div></div>` +
      lx(`형태소 ${mc.n}개 · ${isKo(s) ? `조사·어미 ${mc.gram}개` : `굴절 ${mc.infl} · 파생 ${mc.der}`} · 실질 ${mc.n - mc.gram} : 형식 ${mc.gram}`,
        `${voice(s)} · ${tenseMood(s).map(esc).join(' · ')}${groups.length ? `<br>병렬 ${groups.map(g => `${KIND[g.kind]} ${g.items.length}개`).join(', ')}` : ''}`,
        args || '<span class="muted">성분을 찾지 못했습니다</span>',
        `화행 <b>${t.act}</b>${topic ? ` · 주제 <b>${esc(isKo(s) ? topic.t : join(s, topic.from, topic.to))}</b>` : ''}${last ? ` · 끝 초점(새 정보) <b>${esc(join(s, last.from, last.to))}</b>` : ''}${op ? `<br>여는 표지 <span class="tag">${esc(op.w)}</span> ${op.f}` : ''}${sc.hedge.length || sc.boost.length ? `<br>헤지 ${chipList(sc.hedge)} · 확신 ${chipList(sc.boost)}` : ''}`);
  }

  /* 절: 구로 */
  function paneClause(X, s) {
    const wi = X.cur.wi, ci = wi != null && s.words[wi] && s.words[wi].cls >= 0 ? s.words[wi].cls : Math.max(0, s.clauses.findIndex(c => c.type === 'main'));
    const c = s.clauses[ci]; if (!c) return '';
    const l = clauseLink(s, c), phs = s.phrases.filter(p => p.from >= c.from && p.to <= c.to).sort((a, b) => a.from - b.from);
    const ch = chunks(s).filter(x => x.cl === ci), pred = ch.find(x => x.role === 'predicate');
    const rows = phs.map(p => { const hd = headWord(s, p); return `<div class="phrow"><span class="phc" data-k="${esc(p.type)}"><small>${esc(phName(s, p.type))}</small>${esc(join(s, p.from, p.to))}</span><span class="muted">${p.role ? ROLE[p.role] : ''}${hd != null ? ` · 핵 <b>${esc(s.words[hd].t)}</b>` : ''}</span></div>`; }).join('');
    const mc = morphCount({ words: s.words.slice(c.from, c.to), lang: s.lang });
    return head('절', `${CL[c.type]} — 구로 나눠 읽기`, `${ci + 1}/${s.clauses.length}번째 절${l.by ? ' · 이음말 ' + esc(l.by) : ''}`) +
      `<div class="ins-b"><p class="quote sm">${esc(join(s, c.from, c.to))}</p><div class="phrows">${rows || '<span class="muted">—</span>'}</div></div>` +
      lx(`형태소 ${mc.n}개 · ${isKo(s) ? `조사·어미 ${mc.gram}` : `굴절 ${mc.infl}`}`,
        `${s.pattern && s.pattern[ci] ? `문형 <b>${esc(s.pattern[ci])}</b> · ` : ''}${pred ? `서술어 <b>${esc(join(s, pred.from, pred.to))}</b>가 ${ch.filter(x => x.role && x.role !== 'predicate' && x.role !== 'modifier').map(x => ROLE[x.role]).join('·') || '다른 성분 없이'}를 거느림` : '서술어 없음(명사구 조각)'}`,
        ch.filter(x => x.role && x.role !== 'modifier' && x.role !== 'predicate').map(x => `${esc(join(s, x.from, x.to))} → ${esc(semRole(s, x))}`).join('<br>') || '—',
        `이 절의 기능: <b>${esc(l.f || CL[c.type])}</b>${c.type !== 'main' ? ' — 주절의 내용을 ' + (c.type === 'relative' ? '한정함' : c.type === 'coordinate' ? '대등하게 보탬' : '조건·때·이유 등으로 둘러쌈') : ''}`);
  }
  function headWord(s, p) {
    const W = s.words; let h = p.to - 1;
    if (isKo(s)) return h;
    if (p.type === 'NP' || p.type === 'PP') { while (h > p.from && !/^(NOUN|PROPN|PRON|NUM)$/.test(W[h].pos)) h--; return h; }
    if (p.type === 'VP') { let v = null; for (let k = p.from; k < p.to; k++) if (W[k].pos === 'VERB') v = k; return v != null ? v : p.from; }
    return h;
  }

  /* 구: 단어로 */
  function panePhrase(X, s) {
    const wi = X.cur.wi, ph = s.phrases.slice().sort((a, b) => a.from - b.from);
    const p = (wi != null && ph.find(x => wi >= x.from && wi < x.to)) || ph[0]; if (!p) return '';
    const hd = headWord(s, p), W = s.words;
    const fn = k => { const w = W[k]; if (k === hd) return '핵(head)'; if (isKo(s)) return w.jk === 'g' || /관형/.test(w.pos) ? '수식(관형어)' : '앞 체언'; if (/^(DET)$/.test(w.pos)) return '한정사'; if (/^(ADJ|NUM)$/.test(w.pos)) return '수식어'; if (w.pos === 'ADP') return '전치사(관계 표시)'; if (w.pos === 'AUX') return '조동사(시제·양태)'; if (w.pos === 'PART') return '불변화사'; if (w.pos === 'ADV') return '부사(수식)'; if (/^(NOUN|PROPN)$/.test(w.pos) && k < hd) return '명사 수식어'; return k > hd ? '보충어' : '수식어'; };
    const rows = []; for (let k = p.from; k < p.to; k++) { const w = W[k]; if (PUNCT(w)) continue; rows.push(`<div class="wrow${k === hd ? ' hd' : ''}"><b>${esc(w.t)}</b><span class="tag">${esc(X.posName(w.pos))}</span><span class="muted">${fn(k)}</span>${w.m && w.m.length > 1 ? `<small>${w.m.map(m => esc(m.t)).join('+')}</small>` : ''}</div>`); }
    const g = coord(s).find(x => x.items.some(([a, b]) => p.from < b && p.to > a));
    const dict = !isKo(s) && hd != null ? X.dictOf(s, W[hd]) : [];
    return head('구', `${phName(s, p.type)} — 단어로 나눠 읽기`, `${p.role ? ROLE[p.role] + ' 자리' : ''}${hd != null ? ' · 핵 ' + esc(W[hd].t) : ''}`) +
      `<div class="ins-b"><p class="quote sm">${esc(join(s, p.from, p.to))}</p><div class="wrows">${rows.join('')}</div></div>` +
      lx(`단어 ${rows.length}개 · 형태소 ${morphCount({ words: W.slice(p.from, p.to), lang: s.lang }).n}개`,
        `${phName(s, p.type)}의 핵은 ${hd != null ? `<b>${esc(W[hd].t)}</b>(${esc(X.posName(W[hd].pos))})` : '—'} — 구 전체가 ${p.role ? `<b>${ROLE[p.role]}</b> 구실` : '문장 안에서 한 덩어리'}${g ? `<br>병렬: ${g.items.length}개 항목 가운데 하나` : ''}`,
        dict.length ? `핵의 뜻 ${dict.slice(0, 3).map(d => `<small>${esc(d.pos)}</small> ${esc(d.ko)}`).join(' · ')}` : p.role ? semRole(s, { role: p.role, from: p.from, to: p.to }) : '',
        '');
  }

  /* 단어: 형태소로 · 형태소: 기능으로 */
  const MKIND = p => /조사/.test(p) ? ['의존', '형식', '문법 관계 표시'] : /어미/.test(p) ? ['의존', '형식', '활용(시제·연결·종결)'] : /굴절/.test(p) ? ['의존', '형식', '수·시제 등 굴절'] : /접미|접두/.test(p) ? ['의존', '형식(파생)', '새 단어를 만듦'] : /어근/.test(p) ? ['자립/의존', '실질', '단어의 중심 뜻'] : /동사|형용사/.test(p) ? ['의존(어간)', '실질', '동작·상태'] : ['자립', '실질', '사물·개념'];
  const MFUNC = { 주격조사: '앞말이 주어임을 표시', 목적격조사: '앞말이 목적어임을 표시', 관형격조사: '뒤 명사를 꾸밈(소유·소속)', 부사격조사: '때·곳·방향·도구 등 부사어로 만듦', 보조사: '대조·첨가·한정 등 뜻을 더함', 접속조사: '두 말을 대등하게 이음', 보격조사: '앞말이 보어임을 표시', 서술격조사: '체언을 서술어로 만듦(이다)', 선어말어미: '시제·높임·추측(-었-, -시-, -겠-)', 종결어미: '문장을 끝맺고 문장 유형을 정함', 연결어미: '절과 절을 이음', 명사형어미: '용언을 명사처럼 쓰게 함', 관형사형어미: '용언을 관형어로 만듦', 굴절: '복수·시제·3인칭 등 문법 정보', 어근: '단어의 핵심 의미', 접두: '앞에 붙어 뜻을 더함', 접미: '뒤에 붙어 품사·뜻을 바꿈' };
  function morphRows(w, X) {
    const m = w.m && w.m.length ? w.m : [{ t: w.t, p: X.posName(w.pos) }];
    return m.map(x => { const lab = x.l || x.p || '', k = MKIND(lab); const f = MFUNC[lab] || Object.keys(MFUNC).filter(n => lab.includes(n)).map(n => MFUNC[n])[0] || k[2]; return `<div class="mrow"><b>${esc(x.t)}</b><span class="tag">${esc(lab)}</span><small>${k[0]} · ${k[1]}</small><span class="muted">${esc(f)}</span></div>`; }).join('');
  }
  function paneWord(X, s, unit) {
    const wi = X.cur.wi; if (wi == null || !s.words[wi]) return head(unit === 'morph' ? '형태소' : '단어', '본문에서 단어를 누르세요', '단어를 고르면 그 짜임을 보여 줍니다');
    const w = s.words[wi], m = w.m && w.m.length ? w.m : [];
    const ph = s.phrases.find(p => wi >= p.from && wi < p.to), c = s.clauses[w.cls];
    const deix = isKo(s) ? /^(이|그|저|여기|거기|저기|지금|오늘|어제|내일|우리|나|너)/.test(w.t) && /대명사|관형사/.test(w.pos) : /^(this|that|these|those|here|there|now|then|today|we|i|you)$/i.test(w.t);
    const lw = (w.t || '').toLowerCase(), disc = Object.entries(MARK[isKo(s) ? 'ko' : 'en']).find(([, l]) => l.includes(lw) || l.includes(w.t));
    const hedge = (isKo(s) ? HEDGE.ko : HEDGE.en).some(h => h === lw), boost = (isKo(s) ? BOOST.ko : BOOST.en).some(h => h === lw);
    const prag = [deix ? '직시 표현 — 말하는 이·때·곳에 기대어 뜻이 정해짐' : '', disc ? `담화 표지(${disc[0]})` : '', hedge ? '헤지 — 주장을 누그러뜨림' : '', boost ? '확신 표현 — 주장을 강하게 함' : ''].filter(Boolean).join('<br>');
    if (unit === 'morph') return head('형태소', `“${esc(w.t)}” — 형태소별 기능`, `${m.length || 1}개 형태소 · ${esc(X.posName(w.pos))}`) +
      `<div class="ins-b"><div class="mrows">${morphRows(w, X)}</div></div>` +
      lx(`${m.length > 1 ? `${m.map(x => esc(x.t)).join(' + ')} — ${isKo(s) ? '어간·체언에 조사·어미가 붙은 교착' : '어근에 접사·굴절이 붙음'}` : '더 나누지 않는 한 형태소'}`,
        `${w.role ? `이 형태가 만드는 성분: <b>${ROLE[w.role]}</b>` : ''}${isKo(s) && w.josa ? ` · 조사 <b>${esc(w.josa)}</b>` : ''}`, '', '');
    const dict = X.dictOf(s, w);
    return head('단어', `“${esc(w.t)}” — 형태소로 나눠 읽기`, `${esc(X.posName(w.pos))}${w.role ? ' · ' + ROLE[w.role] : ''}${w.lemma && w.lemma !== lw ? ' · 기본형 ' + esc(w.lemma) : ''}`) +
      `<div class="ins-b"><div class="mrows">${morphRows(w, X)}</div></div>` +
      lx(m.length > 1 ? `${m.length}개 형태소: ${m.map(x => `${esc(x.t)}<small>(${esc(x.l || x.p)})</small>`).join(' + ')}` : '단일 형태소 단어',
        `${ph ? `${esc(phName(s, ph.type))} <b>${esc(join(s, ph.from, ph.to))}</b> 안에서 ${headWord(s, ph) === wi ? '핵' : '딸린 말'}` : ''}${c ? ` · ${CL[c.type]}에 속함` : ''}`,
        dict.length ? dict.slice(0, 4).map(d => `<small>${esc(d.pos)}</small> ${esc(d.ko)}`).join(' · ') : '<span class="muted">기본 사전에 없음 — 아래 ‘문맥 속 뜻 보기’</span>',
        prag);
  }

  function pane(X) {
    if (!X.doc) return '';
    if (X.unit === 'doc') return `<section class="ins">${paneDoc(X)}</section>`;
    if (X.unit === 'para') return `<section class="ins">${paneParagraph(X)}</section>`;
    const s = X.s; if (!s) return '';
    const f = { sent: paneSentence, clause: paneClause, phrase: panePhrase }[X.unit];
    return `<section class="ins">${f ? f(X, s) : paneWord(X, s, X.unit)}</section>`;
  }

  /* ---------- the syntax card (pane) ---------- */
  const SYN = [['coord', '병렬 구조'], ['phrase', '구 구조'], ['tree', '구문 트리'], ['attn', '어텐션']];   // the pane's tabs
  const LAYERS = SYN.filter(x => x[0] !== 'coord').map(x => x[0] === 'tree' ? ['tree', '성분 계층'] : x);   // what can be laid over the page (the 성분 frames); 병렬 is a part of 문장성분
  const PAR_NONE = { role: '나란히 이어진 같은 성분 · 구', phrase: '나란히 이어진 구', clause: '대등하게 이어진 절', all: '나란히 이어진 성분 · 구 · 절' };
  const tintStyle = (c, fg, bg) => c ? `${fg}:${c.fg};${bg}:${c.bg}` : '';
  const tintTag = c => c && c.name ? `<span class="tag ct" style="--cc:${c.fg};--cb:${c.bg}">${esc(c.name)}</span>` : '';
  function synSeg(mode) { return `<div class="segm" role="radiogroup" aria-label="구문 겹쳐 보기">${SYN.map(([k, n]) => `<button role="radio" data-do="syn" data-v="${k}" aria-checked="${k === mode}">${n}</button>`).join('')}</div>`; }
  function syntaxCard(X) {
    // the card last chosen (a layer, or 병렬 under 문장성분); 글 · 문단 with 어텐션 on read attention between units
    const mode = (X.unit === 'doc' || X.unit === 'para') && X.syn === 'attn' ? 'attn' : (X.synCard || 'coord');
    if (mode === 'attn' && (X.unit === 'doc' || X.unit === 'para')) return attnUnitCard(X);
    const s = X.s; if (!s) return '';
    const tint = X.tint ? (k => X.tint(s, k)) : null;
    let body = '';
    if (mode === 'coord') {
      const lv = X.parLevel || 'role', gs = parallels(s, lv), DP = gs.length && X.tree ? parDepth(s, X.tree) : null;
      const C = gs.map(g => g.items.map(([a, b]) => X.parTint ? X.parTint(s, spanHead(s, a, b, parWant(g)), g) : tint && tint(spanHead(s, a, b, parWant(g)))));
      // the colours of the text's marks: by the heights of the groups it draws (lineScale)
      const PL = DP ? lineScale(s, X.tree, gs.filter((g, j) => !X.parTint || C[j].some(c => c && c.on)).map(g => ({ a: g.items[0][0], b: g.items[g.items.length - 1][1], h: DP.get(g) || 1 }))).pl : PL0;
      body = gs.length ? gs.map((g, j) => {
        const cols = C[j];
        const names = [...new Set(cols.filter(Boolean).map(c => c.name))], d = DP && DP.get(g);
        // the card and its numbers in the colour of the group's height (as in the text); each item on its own 성분 colour
        return `<div class="cg${d ? ' pl' : ''}" data-g="${g.n % 6}"${d ? ` style="--sgc:${PL(d)}"` : cols[0] ? ` style="${tintStyle(cols[0], '--sgc', '--sgb')}"` : ''}><div class="cg-h"><b>${KIND[g.kind] || g.kind} 병렬</b>${d ? `<span class="tag" style="background:${PL(d)};color:var(--plt)">높이 ${d}</span>` : ''}${cols[0] ? names.map(n => tintTag(cols.find(c => c && c.name === n))).join('') : g.role ? `<span class="tag" style="background:var(--r-${g.role})">${ROLE[g.role]}</span>` : ''}<small>${g.items.length}개${g.corr ? ' · 상관 접속 ' + esc(g.corr) : ''}</small></div><div class="cg-i">${g.items.map(([a, b], i) => `<span${cols[i] ? ` style="${d ? '--sgb:' + cols[i].bg : tintStyle(cols[i], '--sgc', '--sgb')}"` : ''}><i>${AB(g.kind)}${i + 1}</i>${esc(join(s, a, b))}</span>`).join(`<em>${esc(g.conj.map(k => s.words[k] && s.words[k].t).filter(t => t && t !== ',').slice(0, 1)[0] || ',')}</em>`)}</div></div>`;
      }).join('')
        : `<p class="muted">이 문장에서는 ${PAR_NONE[lv]}을 찾지 못했습니다. ${lv === 'clause' ? '-고 · -며 · -지만, and · but · or로 대등하게 이어진 절' : '쉼표나 and · or, 와 · 과 · 및으로 이어진 말'}이 병렬 구조입니다.${lv === 'all' ? '' : ` 보기 메뉴의 문장성분에서 ${lv === 'clause' ? '성분이나 구' : '절'}도 켜 보세요.`}</p>`;
    } else if (mode === 'phrase') {
      const br = (c, ci) => { const phs = s.phrases.filter(p => p.from >= c.from && p.to <= c.to).sort((a, b) => a.from - b.from); let h = '', k = c.from; phs.forEach(p => { if (p.from > k) h += `<span class="bw">${esc(join(s, k, p.from))}</span>`; const t = tint && tint(headWord(s, p)); h += `<span class="bk" data-k="${esc(p.type)}"${t ? ` style="${tintStyle(t, '--pt', '--pc')}"` : ''}><sub>${esc(p.type)}</sub>${esc(join(s, p.from, p.to))}</span>`; k = p.to; }); if (k < c.to) h += `<span class="bw">${esc(join(s, k, c.to))}</span>`; return `<span class="bk cl" data-t="${c.type}"><sub>${c.type === 'main' ? 'S' : "S'"} ${CL[c.type]}</sub>${h}</span>`; };
      body = `<div class="brk">${s.clauses.map(br).join(' ')}</div><p class="muted">NP 명사구 · VP 동사구 · PP 전치사(부사격)구 · ADJP 형용사(관형)구 · ADVP 부사구. 바깥 괄호는 절(S)입니다.${tint ? ' 괄호 색은 지금 보기의 색을 따릅니다.' : ''}</p>`;
    } else if (mode === 'tree') {
      // 구문 트리: the same tree the text unfolds under the chosen sentence (분석 › 문장 › 구문 트리)
      const t = X.tree && treeSVG(s, X.tree);
      body = t ? `${TKEY}<div class="st-b" data-sid="${esc(s.id)}">${t}</div><p class="muted">마디에 마우스를 올리면 본문의 그 범위가 밝아지고, 마디를 누르면 접고 펼칩니다. 맨 아래 낱말을 누르면 그 낱말을 고릅니다.</p>` : '<p class="muted">이 문장에서 그릴 절 · 성분 · 구를 찾지 못했습니다.</p>';
    } else {
      const A = attention(s), qi = X.cur.wi != null && A.toks.includes(X.cur.wi) ? X.cur.wi : null, r = qi != null ? A.toks.indexOf(qi) : -1;
      const row = r >= 0 ? A.M[r] : null, mx = row ? Math.max(...row.filter((v, j) => A.toks[j] !== qi)) : 1;
      const paint = (k, v) => { const c = tint && tint(k); return `background:color-mix(in srgb, ${c ? c.fg : 'var(--lv-red)'} ${Math.round(Math.pow(v, 0.8) * (c ? 48 : 62))}%, transparent)`; };
      const chips = A.toks.map((k, j) => `<button class="aw${k === qi ? ' q' : ''}" data-do="attnQ" data-i="${k}" style="${row && k !== qi ? paint(k, row[j] / mx) : ''}" title="${row ? (row[j] * 100).toFixed(1) + '%' : ''}">${esc(s.words[k].t)}</button>`).join('');
      const top = row ? A.toks.map((k, j) => [k, row[j]]).filter(([k]) => k !== qi).sort((a, b) => b[1] - a[1]).slice(0, 5) : [];
      const N = A.toks.length, cell = Math.max(8, Math.min(18, Math.floor(300 / Math.max(N, 1))));
      const matrix = N <= 40 ? `<div class="amx" style="--n:${N};--c:${cell}px">${A.M.map((rw, i) => { const m = Math.max(...rw); return rw.map((v, j) => `<i data-do="attnQ" data-i="${A.toks[i]}" class="${A.toks[i] === qi ? 'q' : ''}" style="opacity:${(0.08 + 0.92 * v / m).toFixed(2)}" title="${esc(s.words[A.toks[i]].t)} → ${esc(s.words[A.toks[j]].t)} ${(v * 100).toFixed(1)}%"></i>`).join(''); }).join('')}</div>` : '';
      body = `<p class="muted">${qi == null ? '단어를 누르면 그 단어가 문장의 어느 단어에 주의를 두는지 진하기로 보여 줍니다.' : `<b>${esc(s.words[qi].t)}</b>가 주의를 두는 곳`}${tint ? ' 색은 지금 보기(품사·문장성분·절 유형)의 색입니다.' : ''}</p><div class="aws">${chips}</div>${top.length ? `<div class="atop">${top.map(([k, v]) => `<span><b>${esc(s.words[k].t)}</b>${meter(v, top[0][1])}<small>${(v * 100).toFixed(0)}%</small></span>`).join('')}</div>` : ''}${matrix ? `<details class="adet"><summary>셀프 어텐션 행렬 <small>행: 보는 단어 · 열: 보이는 단어</small></summary>${matrix}</details>` : ''}<p class="muted fine">규칙 기반 추정입니다 — 문장 구조(핵과 딸린 말), 같은 낱말의 반복, 대명사의 지시, 병렬 관계, 거리를 점수로 매긴 뒤 소프트맥스로 나눈 값으로, 실제 신경망 모델의 어텐션 가중치는 아닙니다.</p>`;
    }
    const where = X.unit === 'doc' || X.unit === 'para' ? '고른 문장 · ' : '';
    return `<section class="ins syn"><header class="ins-h"><span class="ins-u">구문</span><div><b>Syntax${X.colorName ? ` <small class="on">${esc(X.colorName)} 색으로</small>` : ''}</b><small>${where}${esc(s.text.slice(0, 60))}${s.text.length > 60 ? '…' : ''}</small></div></header>${synSeg(mode)}<div class="ins-b">${body}</div></section>`;
  }

  /* 글 · 문단의 어텐션 카드: an arc map (who looks at whom), the chosen one's shares with reasons, the hub, the matrix */
  function arcMap(A, qi) {
    const n = A.items.length, pad = 16, gap = Math.max(26, Math.min(56, (300 - 2 * pad) / Math.max(1, n - 1))), W = pad * 2 + gap * (n - 1), base = 74, H = A.level === 'doc' ? 104 : 92;
    const x = i => pad + gap * i, rmax = Math.max(...A.recv) || 1;
    const arc = (i, j) => { const a = x(i), b = x(j), h = Math.min(base - 10, 10 + Math.abs(b - a) * 0.42); return `M${a} ${base} Q${(a + b) / 2} ${base - h * 2} ${b} ${base}`; };
    let bg = '', fg = '', lab = '';
    // faint arcs: where each one looks most
    A.M.forEach((row, i) => { if (i === qi) return; const j = row.indexOf(Math.max(...row)); if (j >= 0 && j !== qi) bg += `<path d="${arc(i, j)}" class="ab0"/>`; });
    if (qi >= 0) { const row = A.M[qi], mx = Math.max(...row) || 1; row.forEach((v, j) => { if (j === qi || v < 0.02) return; const t = v / mx; fg += `<path d="${arc(qi, j)}" class="ab1" style="stroke-width:${(1 + 6 * t).toFixed(1)};opacity:${(0.3 + 0.7 * t).toFixed(2)}"/>`; if (t > 0.55) { const a = x(qi), b = x(j), h = Math.min(base - 10, 10 + Math.abs(b - a) * 0.42); lab += `<text x="${(a + b) / 2}" y="${base - h - 4}" class="apct">${Math.round(v * 100)}%</text>`; } }); }
    const nodes = A.items.map((it, i) => { const r = 7 + 5 * (A.recv[i] / rmax); return `<g class="an${i === qi ? ' q' : ''}${i === A.hub ? ' hub' : ''}" data-do="attnU" data-id="${esc(it.id)}" tabindex="0" role="button" aria-label="${esc(it.label)}"><circle cx="${x(i)}" cy="${base}" r="${r.toFixed(1)}"/><text x="${x(i)}" y="${base + 4}">${esc(A.level === 'doc' ? i + 1 : it.label)}</text>${A.level === 'doc' ? `<text x="${x(i)}" y="${base + 24}" class="afn">${esc(it.fn.slice(0, 3))}</text>` : ''}<title>${esc(it.label)} — ${esc(it.text.slice(0, 80))}</title></g>`; }).join('');
    return `<div class="arcs"><svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="어텐션 지도">${bg}${fg}${lab}${nodes}</svg></div>`;
  }
  const paraNo = X => { const pid = X.cur.pid != null ? X.cur.pid : 0, P = X.doc.paragraphs[pid]; const no = X.doc.paragraphs.filter(p => !p.fig && !p.heading).indexOf(P) + 1; return no || pid + 1; };
  function attnUnitCard(X) {
    const level = X.unit === 'doc' ? 'doc' : 'para', A = unitAttn(X, level);
    const w = level === 'doc' ? '문단' : '문장';
    const hd = `<header class="ins-h"><span class="ins-u">어텐션</span><div><b>${w}끼리 주고받는 주의</b><small>${level === 'doc' ? `글 전체 · 문단 ${A ? A.items.length : 0}개` : `¶${paraNo(X)} · 문장 ${A ? A.items.length : 0}개`}</small></div></header>`;
    if (!A || A.items.length < 2) return `<section class="ins syn attn-u">${hd}${synSeg('attn')}<div class="ins-b"><p class="muted">${w}이 하나뿐이라 서로 주고받는 주의가 없습니다. ${level === 'doc' ? '문단이 둘 이상인 글에서' : '문장이 둘 이상인 문단을 고르면'} 보입니다.</p></div></section>`;
    let qi = A.items.findIndex(it => it.id === (X.attnQ !== undefined ? X.attnQ : level === 'doc' ? X.cur.pid : X.cur.sid));
    const picked = qi >= 0; if (!picked) qi = A.hub;
    const q = A.items[qi], row = A.M[qi], mx = Math.max(...row) || 1;
    const order = A.items.map((it, j) => j).filter(j => j !== qi).sort((a, b) => row[b] - row[a]);
    const tagOf = r => `<em class="ar-${r.k}">${r.k === 'w' ? '같은 말 ' : ''}${esc(r.t)}</em>`;
    const rows = order.map(j => { const it = A.items[j], v = row[j]; return `<button class="arow${v / mx > 0.5 ? ' hi' : ''}" data-do="attnU" data-id="${esc(it.id)}"><span class="anum">${esc(level === 'doc' ? it.label : it.label)}</span><span class="atx">${level === 'doc' ? `<small>${esc(it.fn)}</small> ` : ''}${esc(it.text.slice(0, 72))}${it.text.length > 72 ? '…' : ''}</span><span class="abar"><i style="width:${Math.max(4, Math.round(v / mx * 100))}%"></i></span><b class="apc">${Math.round(v * 100)}%</b><span class="arsn">${(A.why[qi][j] || []).map(tagOf).join('')}</span></button>`; }).join('');
    const hub = A.items[A.hub], N = A.items.length, cell = Math.max(10, Math.min(22, Math.floor(260 / N)));
    const matrix = N <= 40 ? `<div class="umx" style="--n:${N};--c:${cell}px"><span></span>${A.items.map((it, j) => `<b>${level === 'doc' ? j + 1 : esc(it.label)}</b>`).join('')}${A.M.map((rw, i) => { const m = Math.max(...rw) || 1; return `<b>${level === 'doc' ? i + 1 : esc(A.items[i].label)}</b>` + rw.map((v, j) => `<i data-do="attnU" data-id="${esc(A.items[i].id)}" class="${i === j ? 'self' : ''}${i === qi ? ' q' : ''}" style="opacity:${i === j ? 1 : (0.08 + 0.92 * v / m).toFixed(2)}" title="${esc(A.items[i].label)} → ${esc(A.items[j].label)} ${(v * 100).toFixed(1)}%"></i>`).join(''); }).join('')}</div>` : '';
    const lead = `${w}을 하나 고르면, 그 ${w}을 읽을 때 <b>함께 봐야 할 ${w}</b>일수록 굵은 선과 진한 색으로 이어집니다. 본문에서 ${w}에 마우스를 올리거나 눌러도 됩니다.`;
    return `<section class="ins syn attn-u">${hd}${synSeg('attn')}<div class="ins-b"><p class="lead">${lead}</p>${arcMap(A, qi)}
      <div class="aqq"><span class="anum q">${esc(level === 'doc' ? q.label : q.label)}</span><div><small>${picked ? `고른 ${w}` : `가장 주목받는 ${w} (다른 ${w}을 누르면 바뀝니다)`}${level === 'doc' ? ' · ' + esc(q.fn) : ''}</small><p>${esc(q.text.slice(0, 150))}${q.text.length > 150 ? '…' : ''}</p></div></div>
      <h4>이 ${w}이 주의를 두는 곳 <small>많이 보는 순서</small></h4><div class="arows">${rows}</div>
      <p class="ahub"><span class="anum">${esc(hub.label)}</span><span>${level === 'doc' ? `<b>${esc(hub.label)} 문단</b>이 다른 문단들의 주의를 가장 많이 받습니다 — 글의 줄기가 모이는 문단입니다.` : `<b>${esc(hub.label)}번 문장</b>이 다른 문장들의 주의를 가장 많이 받습니다 — 문단의 중심 문장일 가능성이 큽니다.`}</span></p>
      ${matrix ? `<details class="adet"><summary>전체 어텐션 지도 <small>행: 보는 ${w} · 열: 보이는 ${w}</small></summary>${matrix}</details>` : ''}
      <p class="muted fine">규칙 기반 추정입니다 — 같은 낱말(어휘 사슬), 앞을 가리키는 지시어, 연결어·요약 표지, 거리를 점수로 매긴 뒤 소프트맥스로 나눈 값으로, 언어 모델의 실제 어텐션 가중치는 아닙니다. 각 ${w}이 다른 ${w}들에 나눠 준 주의를 합하면 100%입니다.</p></div></section>`;
  }

  G.LVInsight = { coord, parallels, phrases, clauseSpans, paintPar, paintTreeLine, wordDepth, chunks, treeSVG, TKEY, PKEY, SKEY, attention, decorate, paintAttn, paintUnits, unitAttn, spanHead, pane, syntaxCard, SYN, LAYERS };
});
