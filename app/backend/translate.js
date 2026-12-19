/* LinguaVec Web — backend/translate.js
 * The rule-based basic translation: English → Korean, in the browser, with no AI and no network.
 *
 * What it is: a transfer translator. It reads an English sentence into clauses (subject, verb group, objects,
 * complements, prepositional phrases, subordinate and relative clauses), puts the pieces in Korean order
 * (subject – adverbials – object – predicate, modifiers before their noun), looks the words up in
 * backend/lexicon.js, conjugates the predicate and picks the particles by the 받침.
 * What it is not: a fluent translation. It is a literal first draft for reading along. A word that is not in
 * the lexicon stays in English, and a sentence it cannot read is glossed phrase by phrase in the English order.
 *
 *   LVTranslate.sentence(text, hint)  → Korean text
 *   LVTranslate.detail(text, hint)    → { ko, unknown: [words left in English], rough: true when it fell back to glossing }
 *   LVTranslate.gloss(word)           → [{ pos, lemma, ko }]   dictionary lines for one word
 * hint: the engine's tokens of the sentence (LVEngine words); used only to guess the class of an unknown word.
 *
 * Order of the file: 1 Hangul (particles, conjugation) · 2 word lists · 3 tokens and word classes · 4 parsing ·
 * 5 Korean rendering · 6 the public functions.
 */
LV_FILE('backend/translate.js', function (G) {
  'use strict';
  const LX = G.LVLexicon || { N: '', V: '', A: '', D: '', IRR: '' };
  const sp = s => String(s).replace(/_/g, ' ');
  const set = s => new Set(String(s).split(/\s+/).filter(Boolean));

  /* ---------- 1. Hangul: syllables, particles, conjugation ---------- */
  const HB = 0xac00;
  const isH = ch => { const c = (ch || '').charCodeAt(0); return c >= HB && c < HB + 11172; };
  const dec = ch => { const c = ch.charCodeAt(0) - HB; return [Math.floor(c / 588), Math.floor((c % 588) / 28), c % 28]; };   // 초성, 중성, 종성
  const com = (a, b, c) => String.fromCharCode(HB + a * 588 + b * 28 + (c || 0));
  const lastCh = s => s.charAt(s.length - 1);
  const DIGJ = { 0: 21, 1: 8, 3: 16, 6: 1, 7: 8, 8: 8 };                    // 영 일 삼 육 칠 팔 end in a consonant
  /* the 받침 a word ends in: 0 none, 8 ㄹ, other numbers another consonant. English words and digits are read as they sound. */
  function endJong(s) {
    s = String(s || '').replace(/\s*[(\[][^()\[\]]*[)\]]\s*$/, '').replace(/[^0-9A-Za-z가-힣%]+$/, '');
    if (!s) return 0;
    const ch = lastCh(s);
    if (isH(ch)) return dec(ch)[2];
    if (ch === '%') return 0;
    if (/\d/.test(ch)) return DIGJ[ch] || 0;
    const w = (s.match(/[A-Za-z]+$/) || [''])[0];
    if (!w) return 0;
    if (w.length <= 5 && w === w.toUpperCase()) { const c = w.slice(-1); return c === 'L' || c === 'R' ? 8 : c === 'M' ? 16 : c === 'N' ? 4 : 0; }
    const l = w.toLowerCase();
    if (/(l|le)$/.test(l)) return 8;
    if (/(m|me|mb)$/.test(l)) return 16;
    if (/(n|ne|ng)$/.test(l)) return 4;
    if (/[aeiou](p|b|k|ck|t|c)$/.test(l) && !/(ea|ee|oa|ai|ou|oo|ui)[pkt]$/.test(l)) return 1;
    return 0;
  }
  const J = (s, k) => {
    const j = endJong(s);
    switch (k) {
      case '는': return j ? '은' : '는';
      case '가': return j ? '이' : '가';
      case '를': return j ? '을' : '를';
      case '와': return j ? '과' : '와';
      case '로': return j && j !== 8 ? '으로' : '로';
      case '라': return j ? '이라' : '라';
      case '란': return j ? '이란' : '란';
      case '나': return j ? '이나' : '나';
      default: return k;
    }
  };
  const fillJ = (noun, tpl) => tpl.replace(/\{(.)\}/g, (m, k) => J(noun, k));        // "{를} 위해" after 문서 → "를 위해"
  const PJ = { 을: '를', 를: '를', 이: '가', 가: '가', 와: '와', 과: '와', 로: '로', 으로: '로', 은: '는', 는: '는' };
  /* a noun with the particle a verb asks for: {을} {이} {와} {로} follow the 받침, anything else is written as it is */
  function mark(noun, spec) {
    spec = sp(spec == null || spec === '' ? '을' : spec);
    if (PJ[spec]) return noun + J(noun, PJ[spec]);
    if (spec.length > 1 && spec.charAt(0) === '로') return noun + J(noun, '로') + spec.slice(1);     // 로부터, 로서
    return noun + (/^[에의와과을를이가도만께]/.test(spec) ? '' : ' ') + spec;
  }

  /* Conjugation works on a stem (the dictionary form without 다). kind: v vowel, l ㄹ, c consonant, and the
     irregular b (ㅂ: 쉽다 → 쉬워), d (ㄷ: 듣다 → 들어), s (ㅅ: 짓다 → 지어), h (ㅎ: 그렇다 → 그래). */
  const B_REG = /[좁입잡뽑씹접집업꼽]$/, D_IRR = /(듣|묻|걷|싣|깨닫|일컫)$/, S_IRR = /[짓잇낫붓긋젓]$/, H_IRR = /(그렇|이렇|저렇|어떻|[랗맣얗갛])$/;
  const RU_REG = /(따르|치르|들르|다다르)$/, RU_REO = /^(이르|푸르)$/;
  function kind(stem) {
    const ch = lastCh(stem); if (!isH(ch)) return 'v';
    const j = dec(ch)[2];
    if (j === 17 && !B_REG.test(stem)) return 'b';
    if (j === 7 && D_IRR.test(stem)) return 'd';
    if (j === 19 && S_IRR.test(stem)) return 's';
    if (j === 27 && H_IRR.test(stem)) return 'h';
    return j === 8 ? 'l' : j === 0 ? 'v' : 'c';
  }
  const yang = v => v === 0 || v === 8 || v === 2;                              // ㅏ ㅗ ㅑ take 아
  /* stem + 아/어: 하 → 해, 되 → 되어, 가 → 가, 오 → 와, 보이 → 보여, 쓰 → 써, 다르 → 달라, 쉽 → 쉬워, 듣 → 들어 */
  function eo(stem) {
    const ch = lastCh(stem), head = stem.slice(0, -1);
    if (!isH(ch)) return stem + '어';
    const d = dec(ch), c = d[0], v = d[1], j = d[2], k = kind(stem);
    if (k === 'b') return head + com(c, v, 0) + (/(돕|곱)$/.test(stem) ? '와' : '워');
    if (k === 'd') return head + com(c, v, 8) + (yang(v) ? '아' : '어');
    if (k === 's') return head + com(c, v, 0) + (yang(v) ? '아' : '어');
    if (k === 'h') return head + com(c, 1, 0);
    if (j) return stem + (yang(v) ? '아' : '어');
    if (ch === '하') return head + '해';
    if (/아니$/.test(stem)) return stem + '어';
    if (v === 0 || v === 4 || v === 1 || v === 5 || v === 6) return stem;        // 가 서 내 세 펴: nothing is added
    if (v === 8) return c === 11 ? head + '와' : stem + '아';
    if (v === 13) return c === 11 ? head + '워' : stem + '어';
    if (v === 20) return head + com(c, 6, 0);
    if (v === 18) {
      if (c === 5 && head) {
        if (RU_REO.test(stem)) return stem + '러';
        const p = lastCh(head);
        if (!RU_REG.test(stem) && isH(p) && dec(p)[2] === 0) { const pd = dec(p); return head.slice(0, -1) + com(pd[0], pd[1], 8) + (yang(pd[1]) ? '라' : '러'); }
      }
      const p = head ? lastCh(head) : '', pv = p && isH(p) ? dec(p)[1] : 4;
      return head + com(c, yang(pv) ? 0 : 4, 0);
    }
    return stem + '어';
  }
  /* the stem as it stands before an ending that begins with 으: 먹으, 하, 알, 도우, 들으, 지으, 그러 */
  function uStem(stem) {
    const ch = lastCh(stem), head = stem.slice(0, -1);
    if (!isH(ch)) return stem;
    const d = dec(ch), k = kind(stem);
    if (k === 'v' || k === 'l') return stem;
    if (k === 'b') return head + com(d[0], d[1], 0) + '우';
    if (k === 'd') return head + com(d[0], d[1], 8) + '으';
    if (k === 's') return head + com(d[0], d[1], 0) + '으';
    if (k === 'h') return head + com(d[0], d[1], 0);
    return stem + '으';
  }
  /* ㄴ (4), ㄹ (8) or ㅁ (16) under the stem: 한 할 함 · 먹은 먹을 먹음 · 안 알 앎 · 도운 도울 도움 */
  function under(stem, j) {
    const u = uStem(stem), ch = lastCh(u), head = u.slice(0, -1);
    if (!isH(ch)) return u;
    const d = dec(ch);
    if (d[2] === 8) return j === 4 ? head + com(d[0], d[1], 4) : j === 8 ? u : head + com(d[0], d[1], 10);
    return head + com(d[0], d[1], j);
  }
  const eu = (stem, ending) => uStem(stem) + ending;                             // 하면, 먹으면, 알면, 쉬우면
  const nStem = stem => (kind(stem) === 'l' ? stem.slice(0, -1) + com(dec(lastCh(stem))[0], dec(lastCh(stem))[1], 0) : stem);   // 알 → 아(는)

  /* A predicate: { pre: the words before the conjugated word, stem, cls: v verb · a adjective · x 있다/없다 · c 이다, past }.
     pred('주석을 달다') → { pre: '주석을 ', stem: '달', cls: 'v' } */
  function pred(dict, cls) {
    dict = sp(dict).trim();
    if (!/다$/.test(dict)) return { pre: dict.replace(/의$/, ''), stem: '이', cls: 'c' };       // 학술적 → 학술적이다
    const body = dict.slice(0, -1), at = body.lastIndexOf(' ');
    const p = { pre: at < 0 ? '' : body.slice(0, at + 1), stem: at < 0 ? body : body.slice(at + 1), cls: cls || 'v' };
    if (/(있|없)$/.test(p.stem)) p.cls = 'x'; else if (/아니$/.test(p.stem)) p.cls = 'a';
    return p;
  }
  const E = p => (p.cls === 'c' ? (endJong(p.pre) ? '이어' : '여') : eo(p.stem));           // 아/어 form of the conjugated word
  const P = p => { const e = E(p); return e.slice(0, -1) + com(dec(lastCh(e))[0], dec(lastCh(e))[1], 20); };   // past stem: 했, 되었, 였
  const Ts = p => (p.past ? P(p) : p.stem);                                      // the stem with its tense, before 고 · 지만 · 기
  const Ef = p => (p.past ? P(p) + '어' : E(p));
  const Lf = p => (p.past ? P(p) + '을' : under(p.stem, 8));                     // 할 · 했을
  const verbal = p => p.cls === 'v' || p.cls === 'x';
  const ani = p => /아니$/.test(p.stem) && !p.past;                             // 아니다 in a quotation: 아니라고
  const F = {
    fin: p => p.pre + (p.past ? P(p) + '다' : p.cls === 'v' ? (/[vl]/.test(kind(p.stem)) ? under(p.stem, 4) + '다' : p.stem + '는다') : p.stem + '다'),
    adn: p => p.pre + (p.past ? (p.cls === 'v' ? under(p.stem, 4) : P(p) + '던') : verbal(p) ? nStem(p.stem) + '는' : under(p.stem, 4)),
    adnP: p => p.pre + (p.cls === 'x' ? p.stem + '는' : under(p.stem, 4)),       // a finished state: 제안된, 기반한
    adnF: p => p.pre + Lf(p),
    go: p => p.pre + Ts(p) + '고',
    myeo: p => p.pre + (p.past ? P(p) + '으며' : eu(p.stem, '며')),
    jiman: p => p.pre + Ts(p) + '지만',
    geona: p => p.pre + Ts(p) + '거나',
    meuro: p => p.pre + (p.past ? P(p) + '으므로' : eu(p.stem, '므로')),
    cause: p => p.pre + Ts(p) + '기 때문에',
    if: p => p.pre + (p.past ? P(p) + '으면' : eu(p.stem, '면')),
    evenif: p => p.pre + Ts(p) + '더라도',
    when: p => p.pre + Lf(p) + ' 때',
    once: p => '일단 ' + F.if(p),
    until: p => p.pre + under(p.stem, 8) + ' 때까지',
    before: p => p.pre + p.stem + '기 전에',
    after: p => p.pre + under(p.stem, 4) + ' 후에',
    dorok: p => p.pre + p.stem + '도록',
    aslong: p => F.adn(p) + ' 한',
    assoon: p => p.pre + p.stem + '자마자',
    given: p => F.fin(p) + '는 점을 고려하면',
    inthat: p => F.adn(p) + ' 점에서',
    asif: p => F.adn(p) + ' 것처럼',
    incase: p => p.pre + Lf(p) + ' 경우에',
    where: p => F.adn(p) + ' 경우',
    while: p => F.adn(p) + ' 반면',
    during: p => F.adn(p) + ' 동안',
    asman: p => F.adn(p) + ' 바와 같이',
    asprop: p => p.pre + under(p.stem, 16) + '에 따라',
    neunji: p => p.pre + (verbal(p) || p.past ? (p.past ? P(p) : nStem(p.stem)) + '는지' : under(p.stem, 4) + '지'),
    lji: p => p.pre + under(p.stem, 8) + '지',
    quote: p => (p.cls === 'c' && !p.past ? p.pre + J(p.pre, '라') + '는 것' : ani(p) ? p.pre + p.stem + '라는 것' : F.fin(p) + '는 것'),
    quoteGo: p => (p.cls === 'c' && !p.past ? p.pre + J(p.pre, '라') + '고' : ani(p) ? p.pre + p.stem + '라고' : F.fin(p) + '고'),
    quoteAdn: p => (p.cls === 'c' && !p.past ? p.pre + J(p.pre, '라') + '는' : ani(p) ? p.pre + p.stem + '라는' : F.fin(p) + '는'),
    nom: p => F.adn(p) + ' 것',
    gi: p => p.pre + p.stem + '기',
    purpose: p => p.pre + p.stem + '기 위해',
    by: p => p.pre + under(p.stem, 16) + '으로써',
    without: p => p.pre + p.stem + '지 않고',
    instead: p => F.adn(p) + ' 대신',
    rather: p => p.pre + p.stem + '기보다는',
    besides: p => F.adn(p) + ' 것 외에도',
    since: p => p.pre + under(p.stem, 4) + ' 이후로',
    de: p => F.adn(p) + ' 데',
    yeo: p => p.pre + (/하$/.test(p.stem) ? p.stem + '여' : E(p)),
    myeonseo: p => p.pre + eu(p.stem, '면서'),
    imp: p => p.pre + (p.stem === '않' ? '마십시오' : (kind(p.stem) === 'l' ? nStem(p.stem) : uStem(p.stem)) + '십시오'),   // 여십시오 · 읽으십시오 · 닫지 마십시오
    impP: p => p.pre + (p.stem === '않' ? '말아' : E(p)) + ' 주십시오',                                  // Please open … → 열어 주십시오
    q: p => p.pre + (verbal(p) || p.past ? (p.past ? P(p) : nStem(p.stem)) + '는가' : under(p.stem, 4) + '가')
  };
  F.despite = p => F.adn(p) + '데도 불구하고';
  /* auxiliaries: each takes a predicate and gives the predicate that carries it */
  const AUX = {
    neg: p => {
      if (p.cls === 'c') return { pre: p.pre + J(p.pre, '가') + ' ', stem: '아니', cls: 'a', past: p.past };
      if (p.cls === 'v' && p.stem === '알') return { pre: p.pre, stem: '모르', cls: 'v', past: p.past };                     // 알지 않다 → 모르다
      if (p.cls === 'x' && /있$/.test(p.stem)) return { pre: p.pre, stem: p.stem.slice(0, -1) + '없', cls: 'x', past: p.past };
      return { pre: p.pre + p.stem + '지 ', stem: '않', cls: p.cls === 'x' ? 'a' : p.cls, past: p.past };
    },
    prog: p => ({ pre: p.pre + p.stem + '고 ', stem: '있', cls: 'x', past: p.past }),
    can: p => ({ pre: p.pre + Lf(p) + ' 수 ', stem: '있', cls: 'x' }),
    cannot: p => ({ pre: p.pre + Lf(p) + ' 수 ', stem: '없', cls: 'x' }),
    must: p => ({ pre: p.pre + Ef(p) + '야 ', stem: '하', cls: 'v' }),
    will: p => ({ pre: p.pre + Lf(p) + ' 것', stem: '이', cls: 'c' }),
    need: p => ({ pre: p.pre + Lf(p) + ' 필요가 ', stem: '있', cls: 'x' })
  };

  /* ---------- 2. word lists ---------- */
  const table = src => { const m = new Map(); String(src || '').split(/\s+/).forEach(e => { const at = e.indexOf(':'); if (at > 0) m.set(e.slice(0, at), e.slice(at + 1)); }); return m; };
  const NL = table(LX.N), VL = table(LX.V), AL = table(LX.A), DL = table(LX.D);
  const IRR = new Map();
  String(LX.IRR || '').split(/\s+/).forEach(e => { const a = e.split(':'); if (a.length === 3) { if (!IRR.has(a[0])) IRR.set(a[0], []); IRR.get(a[0]).push({ lemma: a[1], kind: a[2] }); } });
  const vcache = new Map();
  /* a verb of the lexicon: { tr, intr, pass, obj (particle of its object), adj, frames: { preposition: particle } } */
  function verb(key) {
    if (vcache.has(key)) return vcache.get(key);
    const raw = VL.get(key); let e = null;
    if (raw) {
      const seg = raw.split(';'); let m = seg[0]; e = { key, obj: '을', frames: {} };
      const o = m.match(/^\{([^}]*)\}/); if (o) { e.obj = o[1]; m = m.slice(o[0].length); }
      if (m.charAt(0) === '*') { e.adj = true; m = m.slice(1); }
      const it = m.split('~'), ps = (it.length > 1 ? it[1] : it[0]).split('/');
      e.tr = sp(ps[0].replace(/^\*/, '')); e.pass = ps[1] ? sp(ps[1]) : ''; e.intr = it.length > 1 ? sp(it[0].split('/')[0].replace(/^\*/, '')) : e.tr;
      seg.slice(1).forEach(f => { const a = f.split('='); if (a.length === 2) e.frames[a[0]] = a[1].replace(/[{}]/g, ''); });
    }
    vcache.set(key, e); return e;
  }
  /* the passive of a dictionary form when the lexicon gives none: 사용하다 → 사용되다, 만들다 → 만들어지다 */
  function passiveOf(dict) {
    if (/하다$/.test(dict)) return dict.slice(0, -2) + '되다';
    if (/시키다$/.test(dict)) return dict.slice(0, -3) + '되다';
    const p = pred(dict);
    return p.pre + eo(p.stem) + '지다';
  }

  const DETS = { a: '', an: '', the: '', this: '이', that: '그', these: '이', those: '그', each: '각', every: '모든', all: '모든', some: '일부', any: '어떤', no: '어떤', both: '두', many: '많은', much: '많은',
    several: '여러', few: '소수의', most: '대부분의', such: '그러한', another: '또 다른', either: '어느', neither: '어느', enough: '충분한', more: '더 많은', less: '더 적은', fewer: '더 적은',
    what: '어떤', which: '어떤', whose: '누구의', whatever: '어떤', whichever: '어느', half: '절반의', numerous: '수많은' };
  const QDET = { a_number_of: '여러', a_lot_of: '많은', lots_of: '많은', a_variety_of: '다양한', a_range_of: '다양한', a_wide_range_of: '광범위한', a_series_of: '일련의', a_set_of: '일련의',
    a_kind_of: '일종의', a_sort_of: '일종의', a_type_of: '일종의', a_form_of: '일종의', a_pair_of: '한 쌍의', a_couple_of: '두어', a_few: '몇몇', a_little: '약간의', a_great_deal_of: '많은',
    a_large_number_of: '많은', a_small_number_of: '소수의', a_handful_of: '소수의', plenty_of: '많은', a_bit_of: '약간의', all_of: '모든', each_of: '각', both_of: '두', most_of: '대부분의',
    many_of: '많은', some_of: '일부', any_of: '어떤', several_of: '여러', a_majority_of: '대다수의', the_majority_of: '대다수의', a_minority_of: '소수의', a_total_of: '총', none_of: '어떤', a_great_many: '아주 많은' };
  const POSS = { my: '나의', your: '당신의', his: '그의', her: '그녀의', its: '그', our: '우리의', their: '그' };
  const PRON = { i: '나', we: '우리', you: '당신', he: '그', she: '그녀', it: '그것', they: '그들', me: '나', us: '우리', him: '그', them: '그들',
    this: '이것', that: '그것', these: '이것들', those: '그것들', one: '하나', ones: '것들', itself: '그 자체', themselves: '그들 자신', ourselves: '우리 자신', himself: '그 자신', herself: '그녀 자신',
    myself: '나 자신', yourself: '당신 자신', oneself: '자기 자신', something: '무언가', anything: '어떤 것', everything: '모든 것', nothing: '아무것', someone: '누군가', somebody: '누군가',
    anyone: '누구든', anybody: '누구든', everyone: '모든 사람', everybody: '모든 사람', nobody: '아무', no_one: '아무', each_other: '서로', one_another: '서로', others: '다른 것들',
    both: '둘 다', all: '모두', some: '일부', many: '다수', most: '대부분', none: '아무것', few: '소수', much: '많은 것', more: '더 많은 것', less: '더 적은 것', another: '또 다른 것', either: '어느 쪽',
    neither: '어느 쪽', each: '각각', several: '여럿', any: '어느 것', what: '무엇', who: '누구', whom: '누구', which: '어느 것', here: '여기', there: '거기', such: '그러한 것', enough: '충분한 것', half: '절반' };
  const SUBJP = set('i we you he she it they');
  const NEGP = set('nothing nobody no_one none neither');
  const OFP = { one: ' 중 하나', some: ' 중 일부', most: '의 대부분', all: ' 모두', each: ' 각각', many: ' 중 다수', none: ' 중 어느 것', both: ' 둘 다', several: ' 중 여럿', any: ' 중 어느 것', few: ' 중 소수', half: '의 절반', much: '의 많은 부분', either: ' 중 어느 쪽', neither: ' 중 어느 쪽', those: ' 중 그것들', another: ' 중 또 하나' };

  /* prepositions: [as an adverbial, before a noun]. "{를}" is the particle that follows the 받침; a leading space is part of the form. */
  const PREPS = {
    of: ['의', '의'], in: ['에서', '의'], on: ['에', '에 대한'], at: ['에서', '에서의'], to: ['에', '에 대한'], for: ['{를} 위해', '{를} 위한'], with: ['{로}', '{를} 가진'], by: ['에 의해', '에 의한'],
    from: ['{로}부터', '{로}부터의'], about: ['에 대해', '에 대한'], into: ['{로}', '{로}의'], onto: [' 위로', ' 위로의'], through: ['{를} 통해', '{를} 통한'], via: ['{를} 통해', '{를} 통한'],
    across: [' 전반에 걸쳐', ' 전반의'], over: ['에 걸쳐', '에 걸친'], under: [' 아래에서', ' 아래의'], between: [' 사이에', ' 사이의'], among: [' 사이에서', ' 사이의'], amongst: [' 사이에서', ' 사이의'],
    during: [' 동안', ' 동안의'], after: [' 후에', ' 후의'], before: [' 전에', ' 전의'], since: [' 이후로', ' 이후의'], until: ['까지', '까지의'], till: ['까지', '까지의'], within: [' 내에서', ' 내의'],
    inside: [' 안에', ' 안의'], outside: [' 밖에서', ' 밖의'], without: [' 없이', ' 없는'], as: ['{로}서', '{로}서의'], than: ['보다', '보다'], like: ['처럼', '{와} 같은'], unlike: ['{와} 달리', '{와} 다른'],
    against: ['에 맞서', '에 반하는'], along: ['{를} 따라', '{를} 따른'], around: [' 주위에', ' 주위의'], behind: [' 뒤에', ' 뒤의'], beyond: ['{를} 넘어', '{를} 넘어선'], besides: [' 외에', ' 외의'],
    beside: [' 옆에', ' 옆의'], except: ['{를} 제외하고', '{를} 제외한'], despite: ['에도 불구하고', '에도 불구한'], per: ['당', '당'], toward: ['{를} 향해', '{를} 향한'], towards: ['{를} 향해', '{를} 향한'],
    upon: ['에', '에 대한'], throughout: [' 전체에 걸쳐', ' 전체의'], near: [' 근처에', ' 근처의'], above: [' 위에', ' 위의'], below: [' 아래에', ' 아래의'], beneath: [' 아래에', ' 아래의'],
    concerning: ['에 관해', '에 관한'], regarding: ['에 관해', '에 관한'], including: ['{를} 포함하여', '{를} 포함한'], given: ['{를} 고려하면', '{를} 고려한'], following: [' 이후에', ' 이후의'],
    versus: [' 대', ' 대'], amid: [' 속에서', ' 속의'], alongside: ['{와} 함께', '{와} 나란한'], considering: ['{를} 고려하면', '{를} 고려한'], excluding: ['{를} 제외하고', '{를} 제외한'], plus: ['에 더해', '에 더한'], minus: ['{를} 뺀', '{를} 뺀'],
    according_to: ['에 따르면', '에 따른'], because_of: [' 때문에', '{로} 인한'], due_to: ['{로} 인해', '{로} 인한'], owing_to: ['{로} 인해', '{로} 인한'], in_terms_of: ['의 측면에서', '의 측면에서의'],
    instead_of: [' 대신', ' 대신의'], rather_than: ['보다는', '{가} 아닌'], such_as: ['{와} 같이', '{와} 같은'], in_addition_to: [' 외에도', ' 외의'], with_respect_to: ['에 관하여', '에 관한'],
    with_regard_to: ['에 관하여', '에 관한'], compared_to: ['{와} 비교하여', '{와} 비교한'], compared_with: ['{와} 비교하여', '{와} 비교한'], in_comparison_with: ['{와} 비교하여', '{와} 비교한'],
    in_comparison_to: ['{와} 비교하여', '{와} 비교한'], based_on: ['에 기반하여', '에 기반한'], depending_on: ['에 따라', '에 따른'], regardless_of: ['{와} 관계없이', '{와} 무관한'], irrespective_of: ['{와} 관계없이', '{와} 무관한'],
    prior_to: [' 이전에', ' 이전의'], in_front_of: [' 앞에', ' 앞의'], in_spite_of: ['에도 불구하고', '에도 불구한'], out_of: [' 중에서', ' 중의'], up_to: ['까지', '까지의'], as_for: ['에 관해서는', '에 관한'],
    as_to: ['에 관해', '에 관한'], along_with: ['{와} 함께', '{와} 함께하는'], together_with: ['{와} 함께', '{와} 함께하는'], in_response_to: ['에 대한 응답으로', '에 대한 응답인'],
    in_relation_to: ['{와} 관련하여', '{와} 관련된'], in_contrast_to: ['{와} 대조적으로', '{와} 대조되는'], in_contrast_with: ['{와} 대조적으로', '{와} 대조되는'], in_line_with: ['{와} 일치하여', '{와} 일치하는'],
    in_light_of: ['{를} 고려하여', '{를} 고려한'], in_view_of: ['{를} 고려하여', '{를} 고려한'], by_means_of: ['{를} 통해', '{를} 통한'], as_part_of: ['의 일부로', '의 일부인'],
    in_the_context_of: ['의 맥락에서', '의 맥락에서의'], in_the_case_of: ['의 경우', '의 경우의'], in_case_of: ['의 경우', '의 경우의'], in_the_form_of: ['의 형태로', '의 형태의'],
    at_the_level_of: ['의 수준에서', '의 수준의'], on_the_basis_of: ['에 기반하여', '에 기반한'], for_the_purpose_of: ['{를} 위해', '{를} 위한'], for_the_sake_of: ['{를} 위해', '{를} 위한'],
    with_the_help_of: ['의 도움으로', '의 도움을 받은'], in_favor_of: ['{를} 지지하여', '{를} 지지하는'], as_a_result_of: ['의 결과로', '의 결과인'], thanks_to: [' 덕분에', ' 덕분인'],
    next_to: [' 옆에', ' 옆의'], close_to: ['에 가까이', '에 가까운'], apart_from: ['{를} 제외하고', '{를} 제외한'], aside_from: ['{를} 제외하고', '{를} 제외한'], ahead_of: ['보다 앞서', '보다 앞선'],
    relative_to: ['에 비해', '에 비한'], other_than: [' 외에', ' 외의'], more_than: [' 이상', ' 이상의'], less_than: [' 미만', ' 미만의'], as_opposed_to: ['{와} 반대로', '{와} 반대되는'],
    in_accordance_with: ['에 따라', '에 따른'], in_conjunction_with: ['{와} 함께', '{와} 결합된'], in_place_of: [' 대신', ' 대신의'], on_behalf_of: ['{를} 대신하여', '{를} 대신한'],
    by_way_of: ['{를} 통해', '{를} 통한'], at_the_end_of: ['의 끝에', '의 끝의'], at_the_beginning_of: ['의 시작에', '의 시작의'], in_the_middle_of: ['의 중간에', '의 중간의'],
    at_the_heart_of: ['의 핵심에', '의 핵심에 있는'], at_the_core_of: ['의 핵심에', '의 핵심에 있는'], at_the_expense_of: ['{를} 희생하여', '{를} 희생한'], on_top_of: [' 위에', ' 위의'],
    in_need_of: ['{를} 필요로 하여', '{를} 필요로 하는'], in_the_absence_of: ['{가} 없을 때', '{가} 없는'], in_the_presence_of: ['{가} 있을 때', '{가} 있는'], in_the_course_of: [' 과정에서', ' 과정의'],
    in_the_process_of: [' 과정에서', ' 과정의'], at_the_time_of: [' 당시에', ' 당시의'], with_the_exception_of: ['{를} 제외하고', '{를} 제외한'], in_support_of: ['{를} 뒷받침하여', '{를} 뒷받침하는'],
    in_pursuit_of: ['{를} 추구하여', '{를} 추구하는'], in_the_face_of: ['에 직면하여', '에 직면한'], by_virtue_of: [' 덕분에', ' 덕분인'], on_account_of: [' 때문에', '{로} 인한'], from_within: [' 내부에서', ' 내부의']
  };
  /* conjunctions that open a subordinate clause → the ending it is written with (see F) */
  const SCS = { because: 'cause', since: 'cause', as: 'as', although: 'jiman', though: 'jiman', even_though: 'jiman', whereas: 'while', while: 'while', whilst: 'while', if: 'if', unless: 'unless',
    even_if: 'evenif', when: 'when', whenever: 'when', once: 'once', until: 'until', till: 'until', before: 'before', after: 'after', so_that: 'dorok', in_order_that: 'dorok', such_that: 'dorok',
    as_long_as: 'aslong', so_long_as: 'aslong', as_soon_as: 'assoon', provided_that: 'if', providing_that: 'if', given_that: 'given', now_that: 'cause', in_that: 'inthat', as_if: 'asif', as_though: 'asif',
    in_case: 'incase', where: 'where', wherever: 'where', except_that: 'jiman', insofar_as: 'aslong', inasmuch_as: 'cause', even_when: 'when', only_if: 'if', only_when: 'when', as_far_as: 'aslong' };
  const MODALS = { can: 'can', could: 'can', may: 'may', might: 'may', must: 'must', should: 'must', shall: 'will', will: 'will', would: 'will', ought: 'must' };
  const BEF = { be: 'base', am: 'pres', is: 'pres', are: 'pres', was: 'past', were: 'past', been: 'pp', being: 'ing' };
  const HAVEF = { have: 'pres', has: 'pres', had: 'past', having: 'ing' };
  const DOF = { do: 'pres', does: 'pres', did: 'past', doing: 'ing', done: 'pp' };
  const CCS = { and: '와', or: '또는', but: '그러나', nor: '또는', as_well_as: '와', '&': '와' };
  const NUMW = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17,
    eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100, thousand: 1000, million: 1000000, billion: 1000000000, dozen: 12 };
  const NATIVE = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const ORD = { first: '첫 번째', second: '두 번째', third: '세 번째', fourth: '네 번째', fifth: '다섯 번째', sixth: '여섯 번째', seventh: '일곱 번째', eighth: '여덟 번째', ninth: '아홉 번째', tenth: '열 번째', last: '마지막', next: '다음' };
  const UNIT = { year: '년', month: '개월', week: '주', day: '일', hour: '시간', minute: '분', second: '초', percent: '퍼센트', time: '번', fold: '배', century: '세기', decade: '십 년', degree: '도' };
  const PERSON = set('reader student teacher researcher author writer user participant people person child learner speaker listener audience expert scholar scientist colleague man woman human individual adult annotator reviewer editor linguist translator developer engineer novice professional practitioner respondent subject instructor educator observer critic');
  /* adjectives and other small words the lexicon need not carry */
  const XA = { following: '다음', above: '위의', below: '아래의', latter: '후자의', former: '전자의', own: '자신의', given: '주어진', so_called: '이른바', 'so-called': '이른바', such: '그러한', other: '다른', only: '유일한', very: '바로 그', certain: '특정', whole: '전체', entire: '전체', mere: '단순한', sole: '유일한', main: '주요', chief: '주요', upper: '상위', lower: '하위', inner: '내부', outer: '외부', overall: '전반적', underlying: '기저의', remaining: '나머지', existing: '기존', resulting: '결과로 나온', corresponding: '해당하는', ongoing: '진행 중인', promising: '유망한', interesting: '흥미로운', challenging: '어려운', missing: '누락된', surprising: '놀라운', leading: '선도적인', emerging: '새롭게 떠오르는', growing: '증가하는', increasing: '증가하는', decreasing: '감소하는', competing: '경쟁하는', surrounding: '주변의', varying: '다양한', differing: '서로 다른', preceding: '앞선', subsequent: '이후의', neighboring: '인접한', upcoming: '다가오는', striking: '두드러진', convincing: '설득력 있는', compelling: '설득력 있는', demanding: '까다로운', misleading: '오해의 소지가 있는', overwhelming: '압도적인', outstanding: '뛰어난', long_term: '장기', 'long-term': '장기', short_term: '단기', 'short-term': '단기', 'large-scale': '대규모', 'small-scale': '소규모', 'real-world': '실제', 'high-level': '상위 수준의', 'low-level': '하위 수준의', 'well-known': '잘 알려진', 'fine-grained': '세밀한', 'rule-based': '규칙 기반', 'data-driven': '데이터 기반', 'state-of-the-art': '최신', 'pre-trained': '사전 학습된', 'well-defined': '잘 정의된', 'high-quality': '고품질', 'first-order': '일차', 'second-order': '이차', 'open-ended': '개방형', 'so-far': '지금까지의' };
  const NOMA = { following: '다음', latter: '후자', former: '전자', above: '위', below: '아래', same: '같은 것', other: '다른 것', whole: '전체', remaining: '나머지', rest: '나머지', overall: '전체', only: '유일한 것' };
  const CMP = { better: ['good', 'c'], best: ['good', 's'], worse: ['bad', 'c'], worst: ['bad', 's'], further: ['far', 'c'], farther: ['far', 'c'], elder: ['old', 'c'] };
  const ATTR_ING = set('existing following remaining underlying resulting corresponding increasing decreasing growing emerging competing leading surrounding missing varying differing ongoing working operating developing living moving rising falling lasting preceding succeeding overlapping conflicting contrasting converging prevailing intervening accompanying opposing neighboring forthcoming coming incoming outgoing upcoming recurring alternating repeating functioning participating contributing promising interesting challenging surprising striking convincing compelling demanding misleading overwhelming outstanding changing evolving expanding shrinking declining improving');
  const DEGREE = set('very more most highly quite rather too so fairly relatively extremely increasingly particularly especially widely closely commonly newly recently well much far less least largely fully purely truly deeply strongly equally entirely completely nearly almost slightly somewhat significantly substantially potentially seemingly previously currently frequently generally typically carefully clearly even still as how pretty really genuinely remarkably surprisingly sufficiently partially partly mostly mainly directly explicitly implicitly strictly tightly loosely poorly richly heavily densely');
  /* verb sets */
  const THATV = set('show suggest indicate find argue claim believe assume note demonstrate conclude report state propose hypothesize mean imply ensure know think say reveal confirm predict expect observe recognize realize explain mention emphasize stress acknowledge agree establish prove suppose learn discover see hold maintain contend posit estimate require guarantee notice feel doubt hope fear understand remember illustrate highlight verify determine decide tell remind warn signify entail presuppose stipulate clarify add write hear consider imagine infer deduce point_out find_out assert suspect announce reply respond admit deny insist recommend request demand');
  const QUOTEGO = set('think believe assume suppose say argue claim state report conclude propose hypothesize contend maintain hold expect predict estimate feel note mention write tell explain add assert suspect announce reply respond admit insist posit');
  const WHV = set('know ask wonder determine examine investigate explain understand show see decide test explore consider question describe discuss identify learn tell reveal demonstrate illustrate clarify specify define predict assess analyze study check find remember indicate affect influence shape address measure evaluate compare observe track note outline summarize report document establish capture reflect model control govern constrain guide inform concern matter');
  const QV = set('ask wonder know determine decide investigate examine check test tell predict');
  const LINK = set('become remain seem appear look stay get prove feel sound grow turn');
  const DITR = set('give show offer tell teach send bring grant award hand lend pay promise assign ask');
  const CALLV = set('call name label term');
  const ASV = set('consider deem find make render keep leave think prove');
  const BARE = set('help make let have see watch hear');
  const GERV = set('love like hate prefer start begin keep continue stop avoid involve require include enjoy consider suggest mean risk practice finish propose recommend imagine entail facilitate prevent finish');
  const SAYV = set('show discuss note mention describe see expect state argue suggest explain illustrate demonstrate indicate point_out observe define outline propose report predict');
  const NCOMP = set('fact idea claim hypothesis assumption evidence view notion belief possibility observation finding argument conclusion suggestion impression sense premise proposition principle hope concern fear doubt likelihood probability condition requirement expectation realization recognition understanding knowledge proof indication sign assertion statement theory thesis intuition insight implication prediction guarantee risk chance point');
  const NTO = set('ability way attempt need opportunity tendency effort time right capacity power chance means tool method decision failure desire intention potential freedom aim willingness reluctance inability capability plan strategy approach');
  const WITHREL = set('problem interaction relationship experience connection association correlation conversation discussion engagement collaboration cooperation communication interview compatibility consistency familiarity alignment overlap link conflict dialogue encounter agreement contact issue difficulty trouble comparison');
  const AFF = {
    on: set('research study work effect impact influence focus emphasis constraint perspective view literature data information report paper book article chapter debate discussion comment commentary note reliance dependence restriction limit limitation pressure agreement consensus insight experiment lecture course demand'),
    for: set('need reason evidence support basis method framework tool model approach implication room space demand request search case argument explanation account requirement condition potential opportunity capacity responsibility respect concern preference desire rationale motivation foundation ground justification strategy plan proposal recommendation guideline criterion metric measure benchmark baseline'),
    in: set('change increase decrease difference interest role variation improvement reduction growth rise decline drop shift gain loss trend progress advance development experience expertise confidence belief trust participation involvement investment gap'),
    to: set('approach access response solution answer contribution attention relation alternative key sensitivity exposure reference commitment connection link similarity resistance threat challenge barrier obstacle addition extension introduction guide path route return transition reaction objection exception damage harm'),
    with: WITHREL,
    between: set('difference relation relationship connection link gap distinction interaction similarity correlation comparison boundary balance tension conflict contrast agreement association distance overlap mapping correspondence trade-off tradeoff communication collaboration dialogue line border'),
    about: set('information knowledge question idea assumption belief claim concern doubt uncertainty discussion debate story theory hypothesis fact detail insight thing something anything nothing everything book paper article report data evidence view opinion intuition understanding awareness decision judgment conclusion inference prediction statement point'),
    from: set('result evidence data lesson example excerpt quote passage sample departure difference distance protection freedom feedback input finding'),
    over: set('control advantage improvement preference power authority concern dispute'),
    behind: set('idea reason reasoning logic motivation intuition rationale principle mechanism theory assumption concept thinking story'),
    against: set('argument case evidence protection defense attack bias'),
    as: set('role status use function position reputation'),
    toward: set('attitude step progress move shift trend tendency bias'),
    within: set('variation difference position role place structure'),
    among: null, towards: null
  };
  AFF.among = AFF.between; AFF.towards = AFF.toward;
  const ADNP = set('such_as including other_than regarding concerning');
  /* the verbs that are more often nouns, and the other way round, when a word could be either */
  const NPRI = set('model study text word term document paper research evidence process form question test table figure time state place means subject object sample value function experience effect interest field case list line type group order stage step pattern structure data language sentence machine learning network system method approach purpose reason sense task rule name number point view position range base source standard feature issue matter practice program plan shape sign signal target trend volume weight experiment result layer label note mark part');
  const VPRI = set('show use need make find see give take help allow provide suggest indicate require include remain seem become mean lead play try call keep let begin start continue change increase decrease improve reduce affect depend differ vary exist occur appear tend aim focus rely describe explain define consider propose present discuss examine explore argue claim assume believe think know understand learn read write say tell ask add apply compare connect contain create develop express follow hold involve move offer produce reflect relate represent reveal support treat');

  /* ---------- 3. tokens and word classes ---------- */
  const MW = new Map();                                   // expressions of several words: in_terms_of → { k: 'PREP' }
  let MWMAX = 1;
  const addMW = (key, v) => { if (key.indexOf('_') < 0 || MW.has(key)) return; MW.set(key, v); MWMAX = Math.max(MWMAX, key.split('_').length); };
  Object.keys(PREPS).forEach(k => addMW(k, { k: 'PREP' }));
  Object.keys(SCS).forEach(k => { if (k !== 'in_that') addMW(k, { k: 'SC', sc: SCS[k] }); });
  Object.keys(QDET).forEach(k => addMW(k, { k: 'DET', ko: QDET[k], neg: k === 'none_of' }));
  addMW('as_well_as', { k: 'CC' }); addMW('in_order_to', { k: 'TO' }); addMW('so_as_to', { k: 'TO' });
  addMW('each_other', { k: 'PRON', ko: '서로' }); addMW('one_another', { k: 'PRON', ko: '서로' }); addMW('no_one', { k: 'PRON', ko: '아무', neg: true });
  DL.forEach((v, k) => addMW(k, { k: 'D', ko: sp(v) }));
  NL.forEach((v, k) => addMW(k, { k: 'N', ko: sp(v), lemma: k }));
  AL.forEach((v, k) => addMW(k, { k: 'A', ko: sp(v), lemma: k }));
  const PARTP = set('based_on compared_to compared_with depending_on close_to');     // these stay two words after "be": is based on
  const ABBR = { 'fig.': ['N', '그림'], 'figs.': ['N', '그림'], 'eq.': ['N', '식'], 'eqs.': ['N', '식'], 'sec.': ['N', '절'], 'no.': ['N', '번호'], 'cf.': ['D', '참조:'], 'vs.': ['PREP', 'versus'] };

  const CONTR = { "can't": ['can', 'not'], cannot: ['can', 'not'], "won't": ['will', 'not'], "shan't": ['shall', 'not'], "let's": ['let', 'us'], "i'm": ['I', 'am'], "it's": ['it', 'is'], "that's": ['that', 'is'],
    "there's": ['there', 'is'], "here's": ['here', 'is'], "what's": ['what', 'is'], "who's": ['who', 'is'], "he's": ['he', 'is'], "she's": ['she', 'is'] };
  function words(w) {
    const l = w.toLowerCase(); let m;
    if (CONTR[l]) return CONTR[l].map(t => ({ t }));
    if ((m = /^(.+)n't$/i.exec(w))) return [{ t: m[1] }, { t: 'not' }];
    if ((m = /^(.+)'(re|ve|ll|d|m)$/i.exec(w))) return [{ t: m[1] }, { t: { re: 'are', ve: 'have', ll: 'will', d: 'would', m: 'am' }[m[2].toLowerCase()] }];
    if ((m = /^(.+)'s$/i.exec(w))) return [{ t: m[1] }, { t: "'s", k: 'GEN' }];
    if ((m = /^(.+s)'$/i.exec(w))) return [{ t: m[1] }, { t: "'s", k: 'GEN' }];
    if (/'$/.test(w)) return [{ t: w.slice(0, -1) }];
    return [{ t: w }];
  }
  function tokenize(text) {
    let s = String(text || '').replace(/[‘’ʼ]/g, "'").replace(/[“”«»]/g, '"').replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
    s = s.replace(/(^|[\s(])'(?=[A-Za-z])([^']*?[A-Za-z.,!?])'(?=[\s.,;:!?)]|$)/g, '$1"$2"');      // 'quoted words' → "quoted words"
    const out = []; let open = false, pend = false, m;
    const re = /\([^()]*\)|\[[^\[\]]*\]|(?:e\.g\.|i\.e\.|etc\.|et al\.|vs\.|cf\.|Figs?\.|Eqs?\.|Sec\.|No\.)|[A-Za-z]+(?:['\-][A-Za-z0-9]+)*'?|\d+(?:[.,]\d+)*(?:[–\-]\d+(?:[.,]\d+)*)?(?:%|st|nd|rd|th|s)?|\S/g;
    while ((m = re.exec(s))) {
      const w = m[0], spb = m.index === 0 || s.charAt(m.index - 1) === ' ';
      if (/^[(\[]/.test(w) && w.length > 1) { if (out.length) { const p = out[out.length - 1]; p.paren = (p.paren || '') + w; } else out.push({ t: w, l: w, k: 'PAREN', sp: spb }); continue; }
      if (w === '"') { if (!open) { open = true; pend = true; } else { open = false; pend = false; if (out.length) out[out.length - 1].qc = true; } continue; }
      if (/^[A-Za-z]/.test(w)) {
        words(w).forEach((x, n) => { const t = { t: x.t, l: x.t.toLowerCase().replace(/ /g, '_'), sp: n === 0 ? spb : false }; if (x.k) t.k = x.k; if (pend) { t.qo = true; pend = false; } out.push(t); });
        continue;
      }
      if (/^\d/.test(w)) { const t = { t: w, l: w.toLowerCase(), k: 'NUM', sp: spb }; if (pend) { t.qo = true; pend = false; } out.push(t); continue; }
      out.push({ t: w, l: w, k: 'PUNCT', sp: spb });
    }
    return out;
  }
  const plural = l => { const o = []; if (/ies$/.test(l)) o.push(l.slice(0, -3) + 'y'); if (/(ch|sh|s|x|z|o)es$/.test(l)) o.push(l.slice(0, -2)); if (/ves$/.test(l)) o.push(l.slice(0, -3) + 'f', l.slice(0, -3) + 'fe'); if (/s$/.test(l) && !/ss$/.test(l)) o.push(l.slice(0, -1)); return o; };
  function merge(toks) {
    const out = [];
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i]; let done = false;
      if (!t.k) for (let n = Math.min(MWMAX, toks.length - i); n > 1 && !done; n--) {
        const part = toks.slice(i, i + n);
        if (part.some((x, j) => x.k || (j > 0 && x.qo) || (j < n - 1 && (x.qc || x.paren)))) continue;
        const key = part.map(x => x.l).join('_'); let hit = MW.get(key);
        if (!hit) { const head = part.slice(0, -1).map(x => x.l).join('_'); for (const c of plural(part[n - 1].l)) { const h = MW.get(head + '_' + c); if (h && h.k === 'N') { hit = Object.assign({ pl: true }, h); break; } } }
        if (hit && PARTP.has(key) && [toks[i - 1], toks[i - 2]].some(x => x && BEF[x.l])) hit = null;
        if (!hit) continue;
        const nt = Object.assign({ t: part.map(x => x.t).join(' '), l: key, sp: t.sp, mw: true }, hit), last = part[n - 1];
        if (t.qo) nt.qo = true; if (last.qc) nt.qc = true; if (last.paren) nt.paren = last.paren;
        out.push(nt); i += n - 1; done = true;
      }
      if (!done) out.push(t);
    }
    return out;
  }

  /* what a word can be, by the lexicon and its endings */
  function nounOf(l) {
    if (NL.has(l)) return { lemma: l, ko: sp(NL.get(l)) };
    const ir = (IRR.get(l) || []).find(x => x.kind === 'p');
    if (ir && NL.has(ir.lemma)) return { lemma: ir.lemma, ko: sp(NL.get(ir.lemma)), pl: true };
    for (const c of plural(l)) if (NL.has(c)) return { lemma: c, ko: sp(NL.get(c)), pl: true };
    return null;
  }
  function verbOf(l) {
    const out = [], add = (lemma, form) => { if (!out.some(x => x.lemma === lemma && x.form === form)) out.push({ lemma, form }); };
    (IRR.get(l) || []).forEach(x => { if ('dnbsg'.indexOf(x.kind) >= 0 && (VL.has(x.lemma) || x.lemma === 'be')) add(x.lemma, x.kind === 'd' ? 'past' : x.kind === 'n' ? 'pp' : x.kind === 'b' ? 'ed' : x.kind === 's' ? 's' : 'ing'); });
    if (VL.has(l)) add(l, 'base');
    const tryL = (c, form) => { if (c && VL.has(c)) add(c, form); };
    plural(l).forEach(c => tryL(c, 's'));
    if (/ed$/.test(l)) { const b = l.slice(0, -2); tryL(b, 'ed'); tryL(b + 'e', 'ed'); if (/ied$/.test(l)) tryL(l.slice(0, -3) + 'y', 'ed'); if (/(.)\1$/.test(b)) tryL(b.slice(0, -1), 'ed'); }
    if (/ing$/.test(l)) { const b = l.slice(0, -3); tryL(b, 'ing'); tryL(b + 'e', 'ing'); if (/(.)\1$/.test(b)) tryL(b.slice(0, -1), 'ing'); if (/y$/.test(b)) tryL(b.slice(0, -1) + 'ie', 'ing'); }
    return out;
  }
  function adjOf(l) {
    if (XA[l]) return { lemma: l, ko: XA[l], fixed: true };
    if (AL.has(l)) return { lemma: l, ko: sp(AL.get(l)) };
    if (ORD[l]) return { lemma: l, ko: ORD[l], fixed: true };
    const tr = (c, deg) => (c && AL.has(c) ? { lemma: c, ko: sp(AL.get(c)), deg } : null);
    if (CMP[l]) return tr(CMP[l][0], CMP[l][1]);
    for (const e of [['er', 'c'], ['est', 's']]) {
      if (!l.endsWith(e[0]) || l.length < e[0].length + 3) continue;
      const b = l.slice(0, -e[0].length);
      const m = tr(b, e[1]) || tr(b + 'e', e[1]) || (/i$/.test(b) ? tr(b.slice(0, -1) + 'y', e[1]) : null) || (/(.)\1$/.test(b) ? tr(b.slice(0, -1), e[1]) : null);
      if (m) return m;
    }
    return null;
  }
  const advFrom = g => { g = sp(g); if (/다$/.test(g)) { const p = pred(g, 'a'); return p.pre + p.stem + '게'; } if (/적$/.test(g)) return g + '으로'; if (/의$/.test(g)) return g.slice(0, -1) + '적으로'; return g + J(g, '로'); };
  function advOf(l) {
    if (DL.has(l)) return { lemma: l, ko: sp(DL.get(l)) };
    if (/ly$/.test(l) && l.length > 4) {
      const cs = [l.slice(0, -2), l.slice(0, -1), l.slice(0, -1) + 'e', /ily$/.test(l) ? l.slice(0, -3) + 'y' : '', /ically$/.test(l) ? l.slice(0, -4) : ''];
      for (const c of cs) if (c && AL.has(c)) return { lemma: c, ko: advFrom(AL.get(c)) };
    }
    return null;
  }
  /* a noun made from a verb or an adjective when the sentence uses it as one: 연구하다 → 연구, 읽다 → 읽기 */
  function nounFrom(t) {
    const c = t.c || {};
    if (c.V && c.V.length) { const e = verb(c.V[0].lemma); if (e) { const d = e.intr || e.tr; if (/하다$/.test(d) && d.indexOf(' ') < 0) return d.slice(0, -2); if (/되다$/.test(d) && d.indexOf(' ') < 0) return d.slice(0, -2); const p = pred(d); return p.pre + p.stem + '기'; } }
    if (c.A && c.A.ko) return NOMA[t.l] || (/다$/.test(c.A.ko) ? F.adn(pred(c.A.ko, 'a')) + ' 것' : c.A.ko.replace(/의$/, ''));
    return null;
  }
  const SPECIAL = set('to that this these those there one as since before after until till once while like so yet than if whether when where why how what who whom whose which her his no both either neither all each some any many much more most less few several enough another such given following including concerning regarding considering about around above below inside outside near up down out off past');
  const MIDADV = set('also often always still just only even already then now well further first thus therefore however again here later together instead too hence otherwise indeed rather back');
  const TOPREP = set('due according prior addition respect regard contrast relation response compared similar related linked connected close access approach attention contribution exposure sensitivity alternative solution answer key subject limited restricted equal identical equivalent relative opposed devoted dedicated committed reference commitment resistance threat barrier obstacle extension introduction guide transition reaction objection exception prone susceptible superior inferior vulnerable central relevant integral specific unique peculiar analogous parallel comparable proportional adjacent next owing thanks back up');
  const TIMEN = set('time moment period year day case situation point stage era age century decade instance occasion week month season');
  const WHENV = set('know ask wonder determine decide tell specify predict explain understand learn see show identify describe');
  const IFV = set('ask wonder determine test check see know examine investigate decide');
  const EXV = /^(exist|remain|seem|appear|arise|emerge|follow)$/;

  function cand(t, h, first, unknown) {
    const l = t.l; t.c = {};
    if (t.k === 'NUM') { const m = /^(\d+(?:[.,]\d+)*)(.*)$/.exec(t.t); t.num = m ? parseFloat(m[1].replace(/,/g, '')) : null; return; }
    if (t.k) return;
    if (ABBR[l]) { const a = ABBR[l]; t.k = a[0]; if (a[0] === 'PREP') t.l = a[1]; else { t.ko = a[1]; t.lemma = l; } return; }
    if (l === 'not') { t.k = 'NEG'; return; }
    if (l === 'never') { t.k = 'NEG'; t.ko = '결코'; return; }
    if (BEF[l]) { t.k = 'BE'; t.form = BEF[l]; t.lemma = 'be'; return; }
    if (HAVEF[l]) { t.k = 'HAVE'; t.form = HAVEF[l]; t.lemma = 'have'; return; }
    if (DOF[l]) { t.k = 'DO'; t.form = DOF[l]; t.lemma = 'do'; return; }
    if (MODALS[l]) { t.k = 'MODAL'; t.modal = MODALS[l]; return; }
    if (CCS[l] !== undefined) { t.k = 'CC'; return; }
    if (SPECIAL.has(l)) t.cl = 'X';
    else if (POSS[l]) { t.k = 'POSS'; t.ko = POSS[l]; return; }
    else if (PRON[l] && !DETS.hasOwnProperty(l)) { t.k = 'PRON'; t.ko = PRON[l]; if (NEGP.has(l)) t.neg = true; return; }
    else if (DETS.hasOwnProperty(l)) { t.k = 'DET'; t.ko = DETS[l]; return; }
    else if (PREPS[l]) { t.k = 'PREP'; return; }
    else if (SCS[l]) { t.k = 'SC'; t.sc = SCS[l]; return; }
    else if (NUMW[l] !== undefined) { t.k = 'NUM'; t.num = NUMW[l]; t.word = true; return; }
    const n = nounOf(l), v = verbOf(l), a = adjOf(l), d = advOf(l);
    if (n) t.c.N = n; if (v.length) t.c.V = v; if (a) t.c.A = a; if (d) t.c.D = d;
    if (n || v.length || a || d || t.cl) return;
    /* a word the lexicon does not have: guess its class, keep the English */
    const cap = /^[A-Z]/.test(t.t) && !first, acr = /^[A-Z0-9\-]{2,}$/.test(t.t);
    let pos = h && h.pos ? h.pos : '';
    if (cap || acr) pos = 'PROPN';
    if (!pos || pos === 'X' || pos === 'PUNCT' || pos === 'SYM') pos = /ly$/.test(l) ? 'ADV' : /(ing|ed)$/.test(l) && l.length > 5 ? 'VERB' : /(ize|ise|ify)$/.test(l) ? 'VERB' : /(ous|ive|al|ic|able|ible|ful|less|ary)$/.test(l) || l.indexOf('-') > 0 ? 'ADJ' : 'NOUN';
    if (!cap && !acr && unknown && unknown.indexOf(l) < 0) unknown.push(l);
    if (pos === 'VERB' || pos === 'AUX') {
      const form = /ing$/.test(l) ? 'ing' : /ed$/.test(l) ? 'ed' : /[^s]s$/.test(l) ? 's' : 'base';
      let lemma = h && h.lemma && h.lemma !== l && /^[a-z\-]+$/.test(h.lemma) ? h.lemma : l;
      if (lemma === l && form !== 'base') { let b = l.replace(/(ing|ed|s)$/, ''); if (/(.)\1$/.test(b) && !/(ll|ss|ff)$/.test(b)) b = b.slice(0, -1); else if (form !== 's' && /[^aeiou][aeiou][^aeiouwxy]$/.test(b) && b.length > 4) b += 'e'; lemma = b; }
      t.c.V = [{ lemma, form, unk: true }];
    } else if (pos === 'ADJ') t.c.A = { lemma: l, ko: null, unk: true };
    else if (pos === 'ADV') t.c.D = { lemma: l, ko: t.t, unk: true };
    else t.c.N = { lemma: l, ko: null, unk: true, pl: !cap && /[^s]s$/.test(l) };
  }

  /* Give every token one class (t.k): DET POSS GEN PRON PREP CC SC REL COMP WH MODAL BE HAVE DO NEG TO V VA N NUM A D EX PUNCT.
     A word that could be a noun or a verb is first taken as a noun and marked amb; a clause that then has no
     finite verb gets its most verb-like amb word (score). */
  const CATV = l => !!l && Object.prototype.hasOwnProperty.call(CAT, l);     // want, try, tend, need …: verbs followed by "to + verb"
  function resolve(T) {
    const n = T.length;
    const can = (t, c) => !!(t && t.c && t.c[c]);
    const vf = (t, f) => !!(t && t.c && t.c.V && t.c.V.some(x => x.form === f || (x.form === 'ed' && (f === 'pp' || f === 'past'))));
    const baseV = t => !!t && ((t.k === 'BE' && t.l === 'be') || (t.k === 'HAVE' && t.l === 'have') || (t.k === 'DO' && t.l === 'do') || (!t.k && vf(t, 'base')));
    const nounish = t => !!t && (t.k === 'N' || t.k === 'NUM' || t.k === 'A' || t.k === 'VA' || (!t.k && (can(t, 'N') || can(t, 'A') || vf(t, 'ing') || vf(t, 'pp'))));
    const XDET = /^(this|that|these|those|her|his|no|both|either|all|each|some|any|many|much|more|most|less|few|several|enough|another|such|what|which|one)$/;
    const npAhead = t => !!t && (nounish(t) || t.k === 'DET' || t.k === 'POSS' || t.k === 'PRON' || (t.cl === 'X' && XDET.test(t.l)) || (!t.k && can(t, 'D') && DEGREE.has(t.l)));
    const advLike = t => !!t && (t.k === 'NEG' || t.k === 'D' || (!t.k && !t.cl && can(t, 'D') && ((!can(t, 'N') && !can(t, 'V') && !can(t, 'A')) || MIDADV.has(t.l))));
    const nx = i => { let j = i + 1; while (j < n && advLike(T[j])) j++; return j; };
    const setV = (t, form, o) => { const vs = (t.c && t.c.V) || []; const r = vs.find(x => x.form === form) || vs.find(x => x.form === 'ed' && (form === 'pp' || form === 'past')) || vs[0]; t.k = 'V'; t.lemma = r ? r.lemma : t.l; t.form = form; t.unk = !!(r && r.unk); t.amb = false; Object.assign(t, o || {}); };
    const finForm = t => { const vs = (t.c && t.c.V) || []; const r = vs.find(x => x.form === 's') || vs.find(x => x.form === 'base') || vs.find(x => x.form === 'past') || vs.find(x => x.form === 'ed'); return r ? r.form : ''; };
    const setN = t => { const c = t.c && t.c.N; t.k = 'N'; if (c) { t.lemma = c.lemma; t.ko = c.ko; t.pl = c.pl; t.unk = !!c.unk; } else { t.lemma = t.l; t.ko = nounFrom(t); } };
    const setA = t => { const c = t.c.A; t.k = 'A'; t.lemma = c.lemma; t.ko = c.ko; t.deg = c.deg; t.unk = !!c.unk; t.fixed = c.fixed; };
    const setD = t => { const c = t.c && t.c.D; t.k = 'D'; if (c) { t.ko = c.ko; t.unk = !!c.unk; } else if (t.ko == null) t.ko = t.t; };
    const setVA = (t, r) => { t.k = 'VA'; t.lemma = r.lemma; t.form = r.form === 'ing' ? 'ing' : 'pp'; t.unk = !!r.unk; };
    const advsBetween = (a, b) => { for (let k = a + 1; k < b; k++) if (!T[k].k) setD(T[k]); };
    const defFin = t => !!t && ((BEF[t.l] && /pres|past/.test(BEF[t.l])) || (HAVEF[t.l] && /pres|past/.test(HAVEF[t.l])) || (DOF[t.l] && /pres|past/.test(DOF[t.l])) || !!MODALS[t.l] || (t.k === 'V' && !t.nf) || (!t.k && !t.cl && can(t, 'V') && !can(t, 'N') && !can(t, 'A') && !!finForm(t)));
    /* is there a finite verb between here and the next comma? (does "as", "since", "before" … open a clause) */
    const finAhead = i => { for (let j = i; j < n; j++) { const u = T[j]; if (u.k === 'PUNCT' && /[,;:.?!]/.test(u.t)) return false; if (defFin(u)) return true; if (u.k === 'PRON' && SUBJP.has(u.l) && T[j + 1] && (can(T[j + 1], 'V') || defFin(T[j + 1]))) return true; } return false; };
    let asOpen = false, listV = false;

    const special = i => {
      const t = T[i], l = t.l, p = T[i - 1], q = T[i + 1], pk = p ? p.k : '';
      const det = () => { t.k = 'DET'; t.ko = DETS[l]; }, pron = () => { t.k = 'PRON'; t.ko = PRON[l]; }, prep = () => { t.k = 'PREP'; }, adv = ko => { t.k = 'D'; t.ko = ko; };
      const start = !p || pk === 'PUNCT' || pk === 'CC';
      switch (l) {
        case 'to': {
          const j = nx(i), u = T[j], pw = p ? p.l : '';
          /* tend to overfit: after a verb that takes "to + verb", an unknown word is that verb */
          if (u && !u.k && u.c && !u.c.V && ((u.c.N && u.c.N.unk) || (u.c.A && u.c.A.unk)) && p && ((p.lemma && CATV(p.lemma)) || (p.c && p.c.V && p.c.V.some(x => CATV(x.lemma))))) u.c = { V: [{ lemma: u.l, form: 'base', unk: true }] };
          const vOnly = !!u && baseV(u) && (!!u.k || (!can(u, 'N') && !can(u, 'A')));
          const prepPrev = !!p && (TOPREP.has(pw) || (p.c && p.c.V && p.c.V.some(x => VL.has(x.lemma + '_to'))) || (p.lemma && VL.has(p.lemma + '_to')) || (VL.has('be_' + pw + '_to') && !vOnly));
          if (u && baseV(u) && !prepPrev) { t.k = 'TO'; advsBetween(i, j); if (!u.k) setV(u, 'base', { nf: true }); else u.nf = true; } else prep();
          return;
        }
        case 'that': {
          const u = T[nx(i)];
          if (pk === 'PUNCT' && p.t === ',') {                  // This suggests, at least in part, that …
            let v = null; for (let k = i - 1; k >= 0; k--) { if (T[k].k === 'COMP') break; if (T[k].k === 'V' && THATV.has(T[k].lemma)) { v = T[k]; break; } }
            if (v && finAhead(i + 1)) { t.k = 'COMP'; return; }
          }
          if (start || pk === 'SC' || pk === 'PREP' || pk === 'COMP') { if (q && nounish(q)) det(); else pron(); return; }
          const pv = p.c && p.c.V ? p.c.V.filter(x => THATV.has(x.lemma)) : [];
          if (pv.length && (p.amb || pk === 'V')) { if (p.amb) setV(p, finForm(p) || 'base'); t.k = 'COMP'; return; }
          if (pk === 'V' || pk === 'A' || pk === 'D' || pk === 'BE' || pk === 'NEG' || pk === 'VA') { t.k = 'COMP'; return; }
          if (pk === 'N' || pk === 'PRON' || pk === 'NUM') {
            if (u && (u.k === 'BE' || u.k === 'MODAL' || u.k === 'HAVE' || u.k === 'DO' || u.k === 'NEG' || (!u.k && !can(u, 'N') && !can(u, 'A') && !!finForm(u)))) { t.k = 'REL'; return; }
            if (NCOMP.has(p.lemma || p.l)) { t.k = 'COMP'; t.ncomp = true; return; }
            t.k = 'REL'; return;
          }
          t.k = 'COMP'; return;
        }
        case 'this': case 'these': case 'those': {
          const verbNext = q && ((l === 'this' && can(q, 'N') && q.c.N.pl && vf(q, 's')) || (q.l === 'means' && !(T[i + 2] && T[i + 2].l === 'of')));
          if (q && nounish(q) && !verbNext) det(); else pron(); return;
        }
        case 'there': { const u = T[nx(i)]; if ((u && (u.k === 'BE' || u.k === 'MODAL' || (u.c && u.c.V && u.c.V.some(x => EXV.test(x.lemma))))) || (i === 1 && (pk === 'BE' || pk === 'MODAL'))) t.k = 'EX'; else adv('거기서'); return; }
        case 'one': if (q && q.l === 'of') pron(); else if (q && nounish(q)) { t.k = 'NUM'; t.num = 1; t.word = true; } else { t.k = 'PRON'; t.ko = pk === 'DET' || pk === 'A' ? '것' : '하나'; } return;
        case 'her': if (q && nounish(q)) { t.k = 'POSS'; t.ko = POSS.her; } else { t.k = 'PRON'; t.ko = '그녀'; } return;
        case 'his': t.k = 'POSS'; t.ko = POSS.his; return;
        case 'no': det(); t.neg = true; return;
        case 'both': if (T.slice(i + 1, i + 8).some(x => x.l === 'and')) t.k = 'SKIP'; else if (q && npAhead(q)) det(); else pron(); return;
        case 'either': case 'neither': if (T.slice(i + 1, i + 9).some(x => x.l === 'or' || x.l === 'nor')) t.k = 'SKIP'; else if (q && nounish(q)) { det(); if (l === 'neither') t.neg = true; } else { pron(); if (l === 'neither') t.neg = true; } return;
        case 'all': case 'each': case 'some': case 'any': case 'many': case 'few': case 'several': case 'another':
          if (q && (nounish(q) || q.k === 'DET' || q.k === 'POSS' || (q.cl === 'X' && /^(the|this|that|these|those|her|his)$/.test(q.l)))) det(); else pron(); return;
        case 'such': if (q && (nounish(q) || q.k === 'DET')) det(); else pron(); return;
        case 'enough': if (q && nounish(q) && pk !== 'A') det(); else adv('충분히'); return;
        case 'much': if (q && can(q, 'N') && !can(q, 'A') && !can(q, 'D')) det(); else if (q && (can(q, 'A') || can(q, 'D') || /^(more|less)$/.test(q.l))) adv('훨씬'); else adv('많이'); return;
        case 'more': if (q && can(q, 'N') && !can(q, 'A') && !can(q, 'D')) det(); else adv('더'); return;
        case 'most': if (q && can(q, 'N') && !can(q, 'A') && !can(q, 'D') && !(p && p.l === 'the')) det(); else if (q && (can(q, 'A') || can(q, 'D') || vf(q, 'pp'))) adv('가장'); else if (q && nounish(q)) det(); else pron(); return;
        case 'less': if (q && can(q, 'N') && !can(q, 'A') && !can(q, 'D')) det(); else adv('덜'); return;
        case 'as': {
          if (asOpen && pk !== 'PUNCT') { asOpen = false; t.k = 'PREP'; t.l = 'as_as'; return; }
          if (q && (can(q, 'A') || can(q, 'D') || /^(many|much|few|little)$/.test(q.l)) && T.slice(i + 2, i + 7).some(x => x.l === 'as')) { asOpen = true; adv(''); return; }
          if (q && !q.k && vf(q, 'pp') && !can(q, 'N')) { t.k = 'SC'; t.sc = 'as'; setV(q, 'pp', { nf: true, pass: true }); return; }
          if (finAhead(i + 1)) { t.k = 'SC'; t.sc = 'as'; } else prep();
          return;
        }
        case 'since': case 'before': case 'after': case 'until': case 'till': case 'once': case 'while': {
          if (q && !q.k && vf(q, 'ing') && !can(q, 'N')) { if (l === 'while' || l === 'once') { t.k = 'SC'; t.sc = SCS[l]; } else prep(); return; }
          if (finAhead(i + 1)) { t.k = 'SC'; t.sc = SCS[l]; } else if (l === 'once') adv('한 번'); else if (l === 'while') { t.k = 'N'; t.ko = '동안'; t.lemma = l; } else prep();
          return;
        }
        case 'like': if (p && (pk === 'TO' || pk === 'MODAL' || pk === 'NEG' || pk === 'DO' || (pk === 'PRON' && SUBJP.has(p.l)))) setV(t, pk === 'PRON' ? 'base' : 'base', { nf: pk !== 'PRON' }); else prep(); return;
        case 'so': if (q && (can(q, 'A') || can(q, 'D') || /^(many|much|few)$/.test(q.l)) && !start) adv('매우'); else if (pk === 'PUNCT' && finAhead(i + 1)) { t.k = 'CC'; } else adv(start ? '그래서' : '그렇게'); return;
        case 'yet': if (start && finAhead(i + 1)) { t.k = 'CC'; t.l = 'but'; } else adv('아직'); return;
        case 'than': prep(); return;
        case 'if': if (p && p.c && p.c.V && p.c.V.some(x => IFV.has(x.lemma)) && (pk === 'V' || p.amb)) { if (p.amb) setV(p, finForm(p) || 'base'); t.k = 'WH'; t.l = 'whether'; } else { t.k = 'SC'; t.sc = 'if'; } return;
        case 'whether': t.k = 'WH'; return;
        case 'when': case 'where': {
          if (pk === 'N' && (l === 'where' || TIMEN.has(p.lemma || p.l)) && !p.amb) { t.k = 'REL'; return; }
          if (p && (pk === 'V' || p.amb) && p.c && p.c.V && p.c.V.some(x => WHENV.has(x.lemma))) { if (p.amb) setV(p, finForm(p) || 'base'); t.k = 'WH'; return; }
          if (pk === 'PREP' || pk === 'BE') { t.k = 'WH'; return; }
          t.k = 'SC'; t.sc = SCS[l]; return;
        }
        case 'why': case 'how': t.k = 'WH'; if (p && p.amb && p.c.V && p.c.V.some(x => WHV.has(x.lemma))) setV(p, finForm(p) || 'base'); return;
        case 'what': t.k = 'WH'; if (q && can(q, 'N') && !can(q, 'V') && !q.k) t.whdet = true;
          if (q && !q.k && vf(q, 's') && T[i + 2] && (T[i + 2].k === 'BE' || T[i + 2].k === 'MODAL')) setV(q, 's');        // What matters is … if (p && p.amb && p.c.V && p.c.V.some(x => WHV.has(x.lemma))) setV(p, finForm(p) || 'base'); return;
        case 'which':
          if (pk === 'PREP') { t.k = 'REL'; t.pied = p.l; p.k = 'SKIP'; return; }
          if (pk === 'N' || pk === 'NUM' || (pk === 'PUNCT' && p.t === ',') || (p && p.paren)) { t.k = 'REL'; return; }
          t.k = 'WH'; if (q && can(q, 'N') && !q.k) t.whdet = true; return;
        case 'who': case 'whom': if (pk === 'N' || pk === 'PRON' || (pk === 'PUNCT' && p.t === ',')) t.k = 'REL'; else t.k = 'WH'; return;
        case 'whose': t.k = 'REL'; t.whose = true; return;
        case 'given': if (start && q && npAhead(q)) prep(); else if ((pk === 'DET' || pk === 'POSS') && q && nounish(q)) { t.c.A = { lemma: l, ko: XA.given, fixed: true }; setA(t); } return;
        case 'following': if (pk === 'DET' || pk === 'POSS') { t.c.A = { lemma: l, ko: XA.following, fixed: true }; setA(t); } else if (start && q && npAhead(q) && T.slice(i + 1).some(x => x.k === 'PUNCT' && x.t === ',')) prep(); return;
        case 'including': if (pk !== 'BE') prep(); return;
        case 'concerning': case 'regarding': case 'considering': if (pk !== 'BE' && q && npAhead(q)) prep(); return;
        case 'about': case 'around': if (q && q.k === 'NUM') adv('약'); else prep(); return;
        case 'above': case 'below': case 'inside': case 'outside': case 'near':
          if ((pk === 'DET' || pk === 'POSS') && XA[l]) { t.c.A = { lemma: l, ko: XA[l], fixed: true }; setA(t); } else if (q && npAhead(q)) prep(); else adv({ above: '위에서', below: '아래에서', inside: '안에서', outside: '밖에서', near: '가까이' }[l]);
          return;
        case 'up': case 'down': case 'out': case 'off': adv(''); t.part = true; return;
        case 'past': if (pk === 'DET' || pk === 'POSS' || pk === 'PREP') { if (q && nounish(q) && can(t, 'A')) setA(t); else if (can(t, 'N')) setN(t); else prep(); } else prep(); return;
      }
    };

    const open = i => {
      const t = T[i], c = t.c, l = t.l, p = T[i - 1], q = T[i + 1], pk = p ? p.k : '';
      const vs = c.V || [], hasN = !!c.N, hasA = !!c.A, hasD = !!c.D;
      const vB = vs.find(x => x.form === 'base'), vS = vs.find(x => x.form === 's'), vE = vs.find(x => x.form === 'ed' || x.form === 'past' || x.form === 'pp'), vI = vs.find(x => x.form === 'ing');
      const nn = nounish(q);
      if (!hasN && !hasA && !hasD && !vs.length) { setN(t); return; }
      if (hasD && !hasN && !hasA && !vs.length) { setD(t); return; }
      if (hasN && !hasA && !hasD && !vs.length) { setN(t); return; }
      /* is better · was late · is right: after "be", with no noun or adjective following, the word is the adjective */
      if (hasA && pk === 'BE' && (hasD || hasN) && !(q && (q.k === 'A' || q.k === 'N' || q.k === 'V' || q.k === 'DET' || (!q.k && (can(q, 'A') || can(q, 'N') || vf(q, 'pp') || vf(q, 'ing')))))) { setA(t); return; }
      /* Open the file · Please open the window: the first word before "a / the / it" is a command */
      if (vB && (i === 0 || (i === 1 && p.l === 'please')) && q && (q.k === 'DET' || q.k === 'POSS' || (q.k === 'PRON' && /^(it|them|us|him|me)$/.test(q.l)) || (q.cl === 'X' && /^(this|that|these|those|her|his)$/.test(q.l))) && !T.some((u, k) => defFin(u) && u !== t && !can(u, 'N') && !(T[k - 1] && T[k - 1].k === 'CC'))) { setV(t, 'base'); return; }
      const afterDet = pk === 'DET' || pk === 'POSS' || pk === 'GEN' || pk === 'NUM' || pk === 'A' || pk === 'VA';
      if (l === 'means' && hasN && vS) { if (afterDet || pk === 'PREP' || (q && q.l === 'of')) setN(t); else setV(t, 's'); return; }
      if (afterDet || (pk === 'D' && p.deg && T[i - 2] && /^(DET|POSS)$/.test(T[i - 2].k))) {
        if (hasD && !hasN && (DEGREE.has(l) || !hasA) && q && (can(q, 'A') || vf(q, 'pp') || vf(q, 'ing'))) { setD(t); t.deg = true; return; }
        if (hasA && nn && (q.k !== 'NUM')) { setA(t); return; }
        if (hasN) { setN(t); return; }
        if (hasA) { setA(t); return; }
        if ((vI || vE) && nn) { setVA(t, vE && !vI ? vE : vI); return; }
        if (hasD) { setD(t); return; }
        setN(t); return;
      }
      if (pk === 'PREP') {
        const objNext = q && (q.k === 'DET' || q.k === 'POSS' || q.k === 'PRON' || (q.cl === 'X' && XDET.test(q.l)));
        if (vI && !hasA && (!hasN ? !(ATTR_ING.has(l) && nn) : objNext)) { setV(t, 'ing', { nf: true, ger: true }); return; }
        if (hasA && nn) { setA(t); return; }
        if (hasN) { setN(t); return; }
        if (hasA) { setA(t); return; }
        if (vI && nn) { setVA(t, vI); return; }
        if (vE && nn && !vB) { setVA(t, vE); return; }
        if (vI) { setV(t, 'ing', { nf: true, ger: true }); return; }
        if (hasD) { setD(t); return; }
        setN(t); return;
      }
      if (hasD && (DEGREE.has(l) || MIDADV.has(l)) && q && (q.k === 'A' || (!q.k && (can(q, 'A') || vf(q, 'pp')) && !can(q, 'N'))) && !hasN) { setD(t); t.deg = true; return; }
      if (vI) {
        if (hasA) { setA(t); return; }
        const objNext = q && (q.k === 'DET' || q.k === 'POSS' || q.k === 'PRON' || (q.cl === 'X' && XDET.test(q.l)));
        if (hasN && p && p.k === 'V' && /^(love|like|hate|enjoy|prefer|start|begin|stop|keep|continue|finish|avoid|practice)$/.test(p.lemma) && nn) { setV(t, 'ing', { nf: true }); return; }   // love reading books
        if (hasN) { if ((pk === 'N' || pk === 'A' || pk === 'VA') && !objNext) setN(t); else if (objNext) setV(t, 'ing', { nf: true }); else if (nn && ATTR_ING.has(l)) setVA(t, vI); else setN(t); return; }
        if (nn && ATTR_ING.has(l) && pk !== 'N' && pk !== 'PRON') { setVA(t, vI); return; }
        setV(t, 'ing', { nf: true }); return;
      }
      if (vE && !vB && !vS) {
        if (hasA && nn && pk !== 'N' && pk !== 'PRON') { setA(t); return; }
        if (pk === 'N' || pk === 'PRON' || pk === 'REL' || pk === 'NUM' || pk === 'EX' || (p && p.paren)) { setV(t, vE.form); return; }
        if (pk === 'CC') { const L = T[i - 2] && T[i - 2].k === 'PUNCT' ? T[i - 3] : T[i - 2]; if (L && L.k === 'V') { setV(t, L.form === 'pp' || L.form === 'past' ? L.form : vE.form, { nf: L.nf, pass: L.pass, perf: L.perf, red: L.red }); return; } if (L && L.k === 'VA' && nn) { setVA(t, vE); return; } }
        if (nn && pk !== 'TO' && pk !== 'MODAL') { setVA(t, vE); return; }
        if (hasA) { setA(t); return; }
        if (hasN && (pk === 'D' || !p)) { setN(t); return; }
        setV(t, vE.form); return;
      }
      /* base and -s forms */
      const fin = vS ? 's' : vB ? 'base' : vE ? vE.form : '';
      if (fin && ((pk === 'PRON' && SUBJP.has(p.l)) || pk === 'REL' || pk === 'EX')) { setV(t, fin); return; }
      /* read a document, mark a sentence, and return to it: after a comma or "and", a word right before "a / the / it" is a verb */
      if (fin && hasN && (pk === 'CC' || (pk === 'PUNCT' && p.t === ',') || (pk === 'D' && p.l === 'then'))) {
        const objQ = !!q && (q.k === 'DET' || q.k === 'POSS' || (q.k === 'PRON' && /^(it|them|us|him|me)$/.test(q.l)) || (q.cl === 'X' && /^(this|that|these|those|her|his)$/.test(q.l)));
        let pv = null; for (let k = i - 1; k >= 0 && !pv; k--) { if (T[k].k === 'V') pv = T[k]; else if (/^(SC|REL|COMP|WH)$/.test(T[k].k)) break; }
        if (pv && (objQ || (listV && pk === 'CC'))) { if (pv.nf && vB && pv.form === 'base') setV(t, 'base', { nf: true }); else setV(t, fin); listV = true; return; }
      }
      if (pk === 'CC' && i >= 2) {
        const L = T[i - 2].k === 'PUNCT' ? T[i - 3] : T[i - 2];
        if (L && L.k === 'V' && fin) { if (L.nf && (vB || vE)) setV(t, L.form === 'pp' && vE ? 'pp' : vB ? 'base' : fin, { nf: true, pass: L.pass, perf: L.perf }); else setV(t, fin); return; }
        if (L && L.k === 'N' && hasN) { setN(t); return; }
        if (L && L.k === 'A' && hasA) { setA(t); return; }
        if (L && L.k === 'D' && hasD) { setD(t); return; }
      }
      if (hasD && (MIDADV.has(l) || (!hasN && !vs.length && !nn))) { if (hasA && nn) setA(t); else setD(t); return; }
      if (!vs.length) { if (hasA && (nn ? (q.k === 'N' || can(q, 'N') || can(q, 'A')) : !hasN)) setA(t); else if (hasN) setN(t); else if (hasA) setA(t); else setD(t); return; }
      if (!hasN && !hasA) { setV(t, fin || 'base'); return; }
      if (!hasN && hasA) { if (nn || pk === 'BE' || pk === 'D' || !fin) setA(t); else if ((pk === 'N' || pk === 'PRON') && q && npAhead(q)) setV(t, fin); else setA(t); return; }
      if (hasA && nn && pk !== 'N' && pk !== 'PRON') { setA(t); return; }
      setN(t); t.amb = !!fin;
    };

    for (let i = 0; i < n; i++) {
      const t = T[i];
      if (t.k === 'MODAL') { const j = nx(i), u = T[j]; if (u && baseV(u)) { advsBetween(i, j); if (!u.k) setV(u, 'base', { nf: true }); else u.nf = true; } continue; }
      if (t.k === 'DO') { const j = nx(i), u = T[j]; if (/pres|past/.test(t.form) && u && !u.k && vf(u, 'base') && (j > i + 1 || !can(u, 'N'))) { t.aux = true; advsBetween(i, j); setV(u, 'base', { nf: true }); } continue; }
      if (t.k === 'HAVE') {
        const j = nx(i), u = T[j], q = T[i + 1];
        if (q && q.l === 'to' && baseV(T[i + 2])) { t.k = 'MODAL'; t.modal = 'must'; t.mpast = t.form === 'past'; q.k = 'SKIP'; const v = T[i + 2]; if (!v.k) setV(v, 'base', { nf: true }); else v.nf = true; continue; }
        if (u && u.k === 'BE' && u.form === 'pp') { t.aux = true; continue; }
        if (u && !u.k && vf(u, 'pp') && !(can(u, 'A') && nounish(T[j + 1]))) { t.aux = true; advsBetween(i, j); setV(u, 'pp', { nf: true, perf: true }); }
        continue;
      }
      if (t.k === 'BE') {
        const j = nx(i), u = T[j], u1 = T[j + 1], u2 = T[j + 2];
        if (!u) continue;
        if (u.l === 'going' && u1 && u1.l === 'to' && baseV(u2)) { t.k = 'MODAL'; t.modal = 'will'; u.k = 'SKIP'; u1.k = 'SKIP'; if (!u2.k) setV(u2, 'base', { nf: true }); else u2.nf = true; continue; }
        if (/^(able|unable|supposed)$/.test(u.l) && u1 && u1.l === 'to' && baseV(u2)) { t.modal = u.l === 'able' ? 'can' : u.l === 'unable' ? 'cannot' : 'must'; t.mpast = t.form === 'past'; t.k = 'MODAL'; u.k = 'SKIP'; u1.k = 'SKIP'; if (!u2.k) setV(u2, 'base', { nf: true }); else u2.nf = true; continue; }
        if (u.k) continue;
        if (vf(u, 'ing') && !can(u, 'A') && !(can(u, 'N') && nounish(u1) && !npObj(u1))) { advsBetween(i, j); setV(u, 'ing', { nf: true, prog: true }); continue; }
        if (vf(u, 'pp')) {
          const frame = u1 && (VL.has('be_' + u.l + '_' + u1.l) || (u2 && VL.has('be_' + u.l + '_' + u1.l + '_' + u2.l)));
          if (frame || !can(u, 'A') || !/다$/.test(u.c.A.ko || '')) { advsBetween(i, j); setV(u, 'pp', { nf: true, pass: true }); }      // "related" (관련된) after be: read the verb, 관련된다
        }
        continue;
      }
      if (t.k === 'TO') { const j = nx(i), u = T[j]; if (u && baseV(u)) { advsBetween(i, j); if (!u.k) setV(u, 'base', { nf: true }); else u.nf = true; } continue; }   // in order to test
      if (t.k) continue;
      if (t.cl === 'X') { special(i); if (t.k) continue; }
      open(i);
    }
    function npObj(t) { return !!t && (t.k === 'DET' || t.k === 'POSS' || t.k === 'PRON'); }
    /* read, put, set, cut: the same word is the past. It is the past after a singular subject, or when another verb of the sentence is. */
    T.forEach((t, i) => {
      if (t.k !== 'V' || t.nf || t.form !== 'base' || !t.c || !t.c.V || !t.c.V.some(x => x.form === 'ed' && x.lemma === t.lemma)) return;
      const other = T.some(u => u !== t && ((u.k === 'V' && !u.nf && (u.form === 'past' || u.form === 'ed')) || ((u.k === 'BE' || u.k === 'DO' || u.k === 'HAVE') && u.form === 'past')));
      let s = T[i - 1]; if (s && (s.k === 'REL' || s.k === 'D')) s = T[i - 2];
      const sing = !!s && s.k === 'N' && !s.pl && !/[^s]s$/.test(s.l) && !/^(people|data|children|men|women)$/.test(s.l);
      if (other || sing) t.form = 'past';
    });

    /* how much an amb word looks like the finite verb of its clause */
    const score = i => {
      const t = T[i], p = T[i - 1], q = T[i + 1], f = finForm(t), r = t.c.V.find(x => x.form === f) || t.c.V[0]; let s = 0;
      if (!p) s -= 1;
      else if (/^(DET|POSS|GEN|PREP|A|NUM|VA)$/.test(p.k)) s -= 6;
      else if (p.k === 'N' || p.k === 'PRON') { const pl = !!p.pl || (/[^s]s$/.test(p.l) && !(p.c && p.c.N && !p.c.N.pl)) || /^(we|they|you|i|these|those|people)$/.test(p.l); if (f === 's') s += pl ? -2 : 2; else if (f === 'base') s += pl ? 2 : -2; }
      else if (p.k === 'D') s += 1; else if (p.k === 'REL') s += 3;
      if (q) { if (/^(DET|POSS|PRON|TO|COMP|WH|PREP|NUM|NEG|SC|D|A|VA)$/.test(q.k)) s += 2; else if (/^(BE|MODAL|HAVE|DO)$/.test(q.k)) s -= 4; else if (q.k === 'N') s += 1; }
      s += VPRI.has(r.lemma) ? 2 : NPRI.has(r.lemma) ? -2 : 0;
      return s;
    };
    const bound = t => /^(SC|REL|COMP|WH|CC)$/.test(t.k) || (t.k === 'PUNCT' && /[,;:—–]/.test(t.t));
    const isFin = t => t.k === 'MODAL' || ((t.k === 'BE' || t.k === 'HAVE' || t.k === 'DO') && /pres|past/.test(t.form) && !t.nf) || (t.k === 'V' && !t.nf && /^(s|base|past|ed)$/.test(t.form));
    const promote = (a, b, min) => { let best = -1, bs = -99; for (let k = a; k < b; k++) if (T[k].amb) { const s = score(k); if (s > bs) { bs = s; best = k; } } if (best >= 0 && bs >= min) { setV(T[best], finForm(T[best])); return true; } return false; };
    let a = 0, any = false;
    for (let i = 0; i <= n; i++) {
      if (i === n || bound(T[i])) {
        const seg = T.slice(a, i), has = seg.some(isFin), need = a > 0 && /^(COMP|SC|WH)$/.test(T[a - 1].k);
        if (!has && promote(a, i, need ? -3 : 1)) any = true;
        else if (has) {
          any = true;
          /* show the model works: after a verb of saying, a noun that can be a verb and ends the object is the verb of a that-clause */
          const v = seg.findIndex(t => t.k === 'V' && !t.nf && THATV.has(t.lemma));
          if (v >= 0 && !seg.slice(v + 1).some(isFin)) for (let k = a + v + 2; k < i; k++) if (T[k].amb && T[k - 1].k === 'N' && score(k) >= 2) { setV(T[k], finForm(T[k])); break; }
        }
        a = i + 1;
      }   // a clause opened by that / if / because must have a verb
    }
    const whole = n > 7 || (n > 0 && T[n - 1].k === 'PUNCT' && /[.?!]/.test(T[n - 1].t));          // a short line with no full stop is a heading: "Experiment Results" has no verb
    if (!any && whole) promote(0, n, -1);
    roles(T);
    const strict = t => t.k === 'MODAL' || ((t.k === 'BE' || t.k === 'HAVE' || t.k === 'DO') && /pres|past/.test(t.form) && !t.nf) || (t.k === 'V' && !t.nf && /^(s|base|past)$/.test(t.form));
    if (whole && !T.some(strict) && T.some(t => t.amb) && promote(0, n, -1)) roles(T);          // the -ed words turned out to be participles: the method proposed by … works
    return T.filter(t => t.k !== 'SKIP');
  }
  /* -ed and -ing words that follow a noun: the finite verb of the clause, or a reduced relative clause (t.red) */
  function roles(T) {
    const n = T.length; let fin = false;
    const isFin = t => t.k === 'MODAL' || ((t.k === 'BE' || t.k === 'HAVE' || t.k === 'DO') && /pres|past/.test(t.form) && !t.nf) || (t.k === 'V' && !t.nf && /^(s|base|past)$/.test(t.form));
    const later = i => { for (let j = i; j < n; j++) { const u = T[j]; if (u.k === 'PUNCT' && /[;:]/.test(u.t)) return false; if (/^(SC|COMP|WH|REL)$/.test(u.k)) return false; if ((isFin(u) || (u.k === 'V' && u.form === 'ed' && !u.nf)) && !(T[j - 1] && T[j - 1].k === 'CC')) return true; } return false; };
    for (let i = 0; i < n; i++) {
      const t = T[i], p = T[i - 1], q = T[i + 1];
      if (/^(SC|REL|COMP|WH)$/.test(t.k) || (t.k === 'PUNCT' && /[;:]/.test(t.t)) || (t.k === 'CC' && !(q && q.k === 'V' && /^(ed|pp)$/.test(q.form) && T[i + 2] && T[i + 2].l === 'by'))) { if (t.k !== 'CC' || (q && q.k !== 'V')) fin = false; }
      if (t.k !== 'V') { if (isFin(t)) fin = true; continue; }
      const p2 = p && p.k === 'PUNCT' && p.t === ',' ? T[i - 2] : null;                                    // "The model, trained on …, achieves …"
      const afterN = p && (p.k === 'N' || p.k === 'PRON' || p.k === 'NUM' || !!p.paren || (!!p2 && p2.k === 'N' && t.form === 'ed' && !fin));
      if (t.red !== undefined && t.co) continue;
      const subjPron = !!p && p.k === 'PRON' && SUBJP.has(p.l);                                             // he said: after I / we / he … the -ed word is the verb
      if (t.form === 'ed' && !t.nf && p && p.k === 'CC') {                                                   // words used in … and conveyed by …
        let pv = null; for (let k = i - 2; k >= 0 && !pv; k--) { if (T[k].k === 'V') pv = T[k]; else if (/^(SC|REL|COMP|WH)$/.test(T[k].k) || (T[k].k === 'PUNCT' && /[;:]/.test(T[k].t))) break; }
        if (pv && pv.red && pv.form === 'pp' && !(q && (q.k === 'DET' || q.k === 'POSS' || q.k === 'PRON'))) { t.form = 'pp'; t.nf = true; t.pass = true; t.red = true; t.co = true; continue; }
      }
      if (t.form === 'ed' && !t.nf && subjPron) { t.form = 'past'; fin = true; continue; }
      if (t.form === 'ed' && !t.nf) {
        const objNext = q && (q.k === 'DET' || q.k === 'POSS' || q.k === 'PRON');
        const byNext = q && q.k === 'PREP' && q.l === 'by' && !(T[i + 2] && T[i + 2].k === 'NUM');
        const loose = !q || q.k === 'PREP' || q.k === 'D' || q.k === 'TO' || q.k === 'PUNCT' || q.k === 'CC' || q.k === 'SC';
        if (afterN && !objNext && (byNext || (fin && loose) || (!fin && loose && later(i + 1)))) { t.form = 'pp'; t.nf = true; t.red = true; t.pass = true; }
        else { t.form = 'past'; fin = true; }
      } else if (t.form === 'pp' && !t.perf && !t.pass && !t.nf) { t.nf = true; t.pass = true; if (afterN) t.red = true; }
      else if (t.form === 'pp' && t.nf && !t.perf && !t.pass) { t.pass = true; if (afterN) t.red = true; }
      else if (t.form === 'ing' && t.nf && !t.prog && !t.ger) { if (afterN && p.k !== 'PRON') t.red = true; }
      else if (isFin(t)) fin = true;
    }
  }

  /* ---------- 4. parsing ----------
     parser(T) reads classed tokens into nodes:
       np  { det, poss, num, mods, nouns, post: [of | pp | rel | red | inf | that], conj, pron, owner }
       cl  { lead, subs, subj, vg, objs, pps, advs, comp, infs, that, wh, coord, … }
       vg  { v, tense, modal, neg, perf, prog, pass, cop, advs }
     Every function takes a start index and gives { node, end } or null. */
  function parser(T) {
    const n = T.length;
    const K = i => (T[i] ? T[i].k : '');
    const L = i => (T[i] ? T[i].l : '');
    const isP = (i, ch) => K(i) === 'PUNCT' && T[i].t === ch;
    const finV = i => { const t = T[i]; if (!t) return false; if (t.k === 'MODAL') return true; if (t.k === 'BE' || t.k === 'HAVE' || t.k === 'DO') return (t.form === 'pres' || t.form === 'past') && !t.nf; return t.k === 'V' && !t.nf && /^(s|base|past)$/.test(t.form); };
    const skipD = i => { while (K(i) === 'D' || K(i) === 'NEG') i++; return i; };
    const startsVP = i => finV(skipD(i));
    const modK = k => k === 'A' || k === 'VA';
    const npStart = i => { const k = K(i); return k === 'DET' || k === 'POSS' || k === 'PRON' || k === 'N' || k === 'NUM' || modK(k) || (k === 'D' && modK(K(i + 1))); };
    const apOnly = i => { let j = i; while (K(j) === 'D' || modK(K(j)) || (K(j) === 'CC' && (modK(K(j + 1)) || K(j + 1) === 'D'))) j++; return K(j) !== 'N' && K(j) !== 'NUM' && K(j) !== 'GEN'; };
    const commaBeforeFinite = i => { for (let j = i; j < n; j++) { if (isP(j, ',')) return true; if (finV(j)) return false; } return false; };
    const headOf = np => (np.nouns && np.nouns.length ? np.nouns[np.nouns.length - 1] : null);
    let preferObj = false;             // on while a subject is read a second time: a noun before the outer verb is an object, not the start of a that-clause

    function listAhead(j) {            // ", B, and C" after a noun phrase
      let k = j, cnt = 0;
      while (isP(k, ',') && npStart(k + 1) && cnt < 6) {
        const r = parseNP(k + 1, { noConj: true }); if (!r) return false;
        k = r.end; cnt++;
        if (K(k) === 'CC' && npStart(k + 1)) return true;
        if (isP(k, ',') && K(k + 1) === 'CC' && npStart(k + 2)) return true;
      }
      return false;
    }
    function parseNP(i, o) {
      o = o || {};
      const np = { t: 'np', det: '', mods: [], nouns: [], post: [], conj: [] };
      if (K(i) === 'PRON') {
        np.pron = T[i]; i++;
        if (K(i) === 'PREP' && L(i) === 'of' && OFP[np.pron.l]) { const r = parseNP(i + 1, { inner: true, subj: o.subj }); if (r) { np.of = r.np; i = r.end; } }
        if (K(i) === 'REL' && !isP(i - 1, ',')) { const r = parseRel(i); if (r) { np.post.push({ t: 'rel', cl: r.cl }); i = r.end; } }
        else if (K(i) === 'A' && /(thing|one|body)$/.test(np.pron.l)) { np.mods.push({ tok: T[i] }); i++; }
      } else {
        let adv = null, any = false;
        for (;;) {
          const t = T[i], k = K(i);
          if (!t) break;
          if (k === 'DET' && !np.nouns.length && !np.mods.length && !np.num) { if (t.neg) np.negdo = true; if (t.ko) np.det = np.det ? np.det + ' ' + t.ko : t.ko; i++; any = true; continue; }
          if (k === 'POSS' && !np.nouns.length) { np.poss = t.ko; i++; any = true; continue; }
          if (k === 'NUM' && !np.nouns.length && !np.num) { np.num = t; i++; any = true; continue; }
          if (k === 'D' && modK(K(i + 1)) && !np.nouns.length) { adv = t; i++; continue; }
          if (modK(k) && !np.nouns.length) {
            const m = { tok: t, adv }; adv = null; np.mods.push(m); i++; any = true;
            if (K(i) === 'CC' && modK(K(i + 1)) && (K(i + 2) === 'N' || modK(K(i + 2)))) { m.cc = L(i); i++; }
            else if (isP(i, ',') && modK(K(i + 1)) && (K(i + 2) === 'N' || modK(K(i + 2)) || K(i + 2) === 'CC')) i++;
            continue;
          }
          if (k === 'NUM' && np.nouns.length && !t.word && !np.label && LABELN.has(headOf(np).lemma || headOf(np).l)) { np.label = t; i++; break; }      // Table 2, Section 4.1
          if (k === 'N' && !(o.maxN && np.nouns.length >= o.maxN)) { np.nouns.push(t); i++; any = true; continue; }
          if (k === 'PRON' && t.l === 'one' && any && !np.nouns.length) { np.nouns.push(t); i++; continue; }                 // the previous one → 이전의 것
          break;
        }
        if (!any) return null;
        if (K(i) === 'GEN') { const r = parseNP(i + 1, o); if (r) { r.np.owner = np; return r; } i++; }
        /* what follows the noun and belongs to it */
        for (let g = 0; g < 8 && np.nouns.length; g++) {
          const k = K(i), l = L(i), head = headOf(np);
          if (k === 'PREP') {
            if (l === 'of') {
              if (K(i + 1) === 'V' && T[i + 1].form === 'ing') { const r = parsePart(i + 1, { stop: true, stopFin: true }); if (r) { np.post.push({ t: 'ofv', cl: r.cl }); i = r.end; continue; } }
              if (K(i + 1) === 'WH') { const r = parseWh(i + 1, { stop: true }); if (r) { np.post.push({ t: 'ofwh', wh: r.node }); i = r.end; continue; } }      // the question of whether …
              const r = parseNP(i + 1, { inner: true, ofOuter: true, subj: o.subj }); if (!r) break;
              np.post.push({ t: 'of', np: r.np }); i = r.end; continue;
            }
            const aff = AFF[l] && AFF[l].has(head.lemma || head.l);
            if (l === 'for' && K(i + 1) === 'NUM' && [2, 3].some(d => K(i + d) === 'N' && DUR.has(T[i + d].lemma || T[i + d].l))) break;   // a model for three days: the time belongs to the verb
            if (o.subj || aff || ADNP.has(l) || l === 'based_on') {
              if (K(i + 1) === 'REL') break;
              const r = parsePP(i, { subj: o.subj }); if (!r) break;
              np.post.push({ t: 'pp', pp: r.pp }); i = r.end; continue;
            }
            break;
          }
          if (k === 'REL' && !isP(i - 1, ',')) { const r = parseRel(i); if (!r) break; np.post.push({ t: 'rel', cl: r.cl }); i = r.end; continue; }
          if (k === 'COMP' && T[i].ncomp) { const r = parseClause(i + 1, { emb: true, stop: true }); if (!r) break; np.post.push({ t: 'that', cl: r.cl }); i = r.end; continue; }
          if (k === 'V' && T[i].red) { const r = parsePart(i, { stop: true, stopFin: true }); if (!r) break; np.post.push({ t: 'red', cl: r.cl, ing: T[i].form === 'ing' }); i = r.end; continue; }
          if (k === 'TO' && NTO.has(head.lemma || head.l)) { const r = parseInf(i, { stop: true }); if (!r) break; np.post.push({ t: 'inf', cl: r.cl }); i = r.end; continue; }
          if (o.subj && k === 'PRON' && SUBJP.has(l) && startsVP(i + 1)) {                          // the method we use
            const r = parseClause(i, { emb: true, stop: true }); if (!r || !startsVP(r.end)) break;
            r.cl.gap = 'obj'; np.post.push({ t: 'rel', cl: r.cl }); i = r.end; continue;
          }
          break;
        }
      }
      /* A and B · A, B, and C */
      if (!o.noConj) for (let g = 0; g < 8; g++) {
        let j = i, cc = '';
        if (isP(j, ',') && K(j + 1) === 'CC') j++;
        if (K(j) === 'CC' && L(j) !== 'but' && L(j) !== 'so') { cc = L(j); j++; }
        else if (isP(j, ',') && listAhead(j)) { cc = ','; j++; }
        else break;
        if (K(j) === 'D' && npStart(j + 1) && !modK(K(j + 1))) j++;
        if (!npStart(j) || (K(j) === 'PRON' && SUBJP.has(L(j)) && L(j) !== 'it' && L(j) !== 'you')) break;
        const r = parseNP(j, Object.assign({}, o, { noConj: true })); if (!r) break;
        if (!o.subj && startsVP(r.end)) break;                                           // "…, and their meanings are related": a new clause begins
        if (o.ofOuter && cc !== ',' && r.np.post.some(x => x.t === 'of')) break;           // the meaning of A and the intent of B
        np.conj.push({ cc, np: r.np }); i = r.end; if (cc === 'nor') np.negdo = true;                 // neither A nor B → A도 B도 … 않다
      }
      return { np, end: i };
    }
    function parsePP(i, o) {
      o = o || {};
      const prep = L(i), j = i + 1;
      if (K(j) === 'V' && T[j].nf && (T[j].form === 'ing' || (T[j].form === 'base' && /^(rather_than|instead_of|than|except)$/.test(prep)))) { const r = parsePart(j, { stop: true, stopFin: true }); if (r) return { pp: { t: 'pp', prep, ger: r.cl }, end: r.end }; }
      if (K(j) === 'WH') { const r = parseWh(j, { stop: true }); if (r) return { pp: { t: 'pp', prep, wh: r.node }, end: r.end }; }
      if (K(j) === 'D' && !npStart(j)) return { pp: { t: 'pp', prep, adv: T[j] }, end: j + 1 };
      if (prep === 'than' && npStart(j)) { const s = parseNP(j, { subj: true }); if (s && startsVP(s.end)) { const c = parseClause(j, { emb: true, stop: true }); if (c) return { pp: { t: 'pp', prep, cl: c.cl }, end: c.end }; } }   // than we had expected
      let r = parseNP(j, { inner: true, subj: o.subj }); if (!r) return null;
      if (o.lead && !isP(r.end, ',') && startsVP(r.end) && r.np.nouns.length > 1 && !r.np.post.length && !r.np.conj.length) { const r2 = parseNP(j, { inner: true, maxN: r.np.nouns.length - 1, noConj: true }); if (r2) r = r2; }   // "In practice readers annotate": the last noun is the subject
      return { pp: { t: 'pp', prep, np: r.np }, end: r.end };
    }
    function parseRel(i) {
      const t = T[i], j = i + 1; let r, gap;
      if (t.whose) { r = parseClause(j, { emb: true, stop: true, takeObj: true }); gap = 'whose'; }
      else if (startsVP(j)) { r = parseClause(j, { emb: true, stop: true, noSubj: true, takeObj: true }); gap = 'subj'; }
      else { r = parseClause(j, { emb: true, stop: true, takeObj: true }); gap = t.pied || t.l === 'where' || t.l === 'when' ? 'none' : 'obj'; }
      if (!r) return null;
      r.cl.gap = gap; return { cl: r.cl, end: r.end };
    }
    const parsePart = (i, o) => { const r = parseClause(i, Object.assign({ noSubj: true, part: true, emb: true }, o || {})); return r ? { cl: r.cl, end: r.end } : null; };
    const parseInf = (i, o) => { const r = parseClause(i + 1, Object.assign({ noSubj: true, inf: true, emb: true }, o || {})); return r ? { cl: r.cl, end: r.end } : null; };
    function parseWh(i, o) {
      const t = T[i], w = t.l, node = { t: 'wh', w }; let j = i + 1, r;
      if (K(j) === 'TO') { r = parseInf(j, { stop: true }); if (!r) return null; node.cl = r.cl; node.inf = true; return { node, end: r.end }; }
      if (w === 'how' && (K(j) === 'A' || K(j) === 'D' || (K(j) === 'DET' && /^(many|much|few)$/.test(L(j)))) && !startsVP(j)) { node.deg = T[j]; j++; }
      if (t.whdet || (node.deg && K(j) === 'N')) { const q = parseNP(j, { noConj: true }); if (q) { node.np = q.np; j = q.end; } }
      const opt = Object.assign({ emb: true }, o || {});
      if (startsVP(j) && (w === 'what' || w === 'who' || w === 'which' || node.np)) { r = parseClause(j, Object.assign({ noSubj: true }, opt)); node.gap = 'subj'; }
      else { r = parseClause(j, opt); node.gap = w === 'what' || w === 'who' || w === 'whom' || w === 'which' || node.np ? 'obj' : 'none'; }
      if (!r) return null;
      node.cl = r.cl; return { node, end: r.end };
    }
    function parseSub(i) {
      const sc = T[i], j = i + 1; let r;
      if (K(j) === 'V' && T[j].nf && (T[j].form === 'ing' || T[j].form === 'pp')) r = parseClause(j, { noSubj: true, part: true, stop: true, emb: true });
      else if (K(j) === 'A' && !npStart(j + 1) && apOnly(j)) r = { cl: { t: 'cl', lead: [], subs: [], subj: null, vg: { cop: true, v: { lemma: 'be' }, tense: 'pres', advs: [] }, objs: [], pps: [], advs: [], comp: { t: 'ap', a: T[j] }, infs: [], coord: [] }, end: j + 1 };   // if necessary
      else r = parseClause(j, { emb: true, stop: true });
      if (!r) return null;
      return { node: { t: 'sub', sc: sc.sc, w: sc.l, cl: r.cl }, end: r.end };
    }
    function parseVG(i, o) {
      o = o || {};
      let j = i, seen = false; const vg = { advs: [], neg: false, tense: 'pres' };
      const adv = stopA => { while (K(j) === 'D' || K(j) === 'NEG') { if (stopA && K(j) === 'D' && K(j + 1) === 'A') break; if (K(j) === 'NEG') { vg.neg = true; if (T[j].ko) vg.advs.push(T[j]); } else vg.advs.push(T[j]); j++; } };
      adv();
      if (K(j) === 'MODAL') { vg.modal = T[j].modal; if (T[j].mpast) vg.mpast = true; j++; adv(); seen = true; }
      if (K(j) === 'HAVE' && T[j].aux) { vg.perf = true; vg.tense = 'past'; j++; adv(); seen = true; }
      if (K(j) === 'DO' && T[j].aux) { if (T[j].form === 'past') vg.tense = 'past'; j++; adv(); seen = true; }
      const t = T[j]; if (!t) return null;
      if (t.k === 'BE') {
        if (!seen && !o.inf && !o.part && !(t.form === 'pres' || t.form === 'past')) return null;
        if (o.part && !seen && t.form !== 'ing') return null;
        if (!seen && t.form === 'past') vg.tense = 'past';
        j++; adv(true);                      // "is more efficient": the adverb stays with its adjective
        if (K(j) === 'BE' && T[j].form === 'ing') { vg.prog = true; j++; adv(); }
        if (K(j) === 'V' && T[j].form === 'ing' && T[j].prog) { vg.prog = true; vg.v = T[j]; j++; }
        else if (K(j) === 'V' && T[j].form === 'pp' && T[j].pass) { vg.pass = true; vg.v = T[j]; j++; }
        else { vg.cop = true; vg.v = t; }
        return { vg, end: j };
      }
      if (t.k === 'V' || t.k === 'HAVE' || t.k === 'DO') {
        if (o.part) { if (!t.nf && t.k === 'V') return null; if (t.form === 'pp' && !vg.perf) vg.pass = true; vg.nonfin = vg.perf ? 'ing' : t.form; }
        else if (o.inf || seen) { if (t.k === 'V' && !/^(base|pp)$/.test(t.form) && !seen) return null; }
        else if (!finV(j)) return null;
        if (!seen && !o.inf && !o.part && t.form === 'past') vg.tense = 'past';
        vg.v = t; j++;
        return { vg, end: j };
      }
      return null;
    }
    /* "depend on", "carry out", "be based on": the verb and the words that belong to it are one lexicon entry */
    function frame(cl, i) {
      const vg = cl.vg, v = vg.v; if (!v || vg.cop || !v.l) return i;
      const w1 = T[i], w2 = T[i + 1], tries = [];
      if (w1 && w2) tries.push([w1.l + '_' + w2.l, 2]); if (w1) tries.push([w1.l, 1]);
      for (const tr of tries) {
        if (!/^[a-z_]+$/.test(tr[0])) continue;
        const key = vg.pass ? 'be_' + v.l + '_' + tr[0] : (v.lemma || v.l) + '_' + tr[0];
        if (VL.has(key)) { cl.frame = verb(key); if (vg.pass) { vg.pass = false; vg.stative = true; } for (let k = i; k < i + tr[1]; k++) T[k].used = true; return i + tr[1]; }
      }
      return i;
    }
    const lem = cl => (cl.vg.cop ? 'be' : cl.vg.v.lemma || cl.vg.v.l);
    function parseRest(i, cl, o) {
      let padv = null;
      for (let guard = 0; guard < 60 && i < n; guard++) {
        const t = T[i], k = t.k, lm = lem(cl);
        if (k === 'PUNCT') {
          if (t.t === ',') {
            const nk = K(i + 1);
            if (nk === 'NEG' && L(i + 1) === 'not' && npStart(i + 2) && cl.vg.cop && cl.comp && cl.comp.t === 'np' && !cl.notNp) { const r = parseNP(i + 2, { subj: true }); if (r) { cl.notNp = r.np; i = r.end; continue; } }
            if (nk === 'CC' && (startsVP(i + 2) || clauseAt(i + 2) || (o.inf && K(i + 2) === 'V') || (o.inf && K(i + 2) === 'TO'))) break;
            if (o.stop) break;
            if (nk === 'REL') {                                   // ", which …": said of the noun before it
              const r = parseRel(i + 1), host = cl.objs.length ? cl.objs[cl.objs.length - 1] : cl.comp && cl.comp.t === 'np' ? cl.comp.np : cl.pps.length && cl.pps[cl.pps.length - 1].np ? cl.pps[cl.pps.length - 1].np : null;
              if (r && host && host.post && r.cl.gap !== 'subj') { host.post.push({ t: 'rel', cl: r.cl }); i = r.end; continue; }
              if (r && r.cl.gap === 'subj') { cl.trail = r.cl; cl.trailRel = true; i = r.end; continue; }
            }
            i++; continue;
          }
          if (/[;:—–]/.test(t.t)) break;
          i++; continue;
        }
        if (k === 'CC') {
          if (L(i) === 'but' && cl.vg.cop && cl.vg.neg && cl.comp && cl.comp.t === 'np' && !cl.notNp && npStart(i + 1)) {      // is not a set of rules but a system of choices
            const r = parseNP(i + 1, { subj: true }); if (r && !startsVP(r.end)) { cl.notNp = cl.comp.np; cl.comp = { t: 'np', np: r.np }; cl.vg.neg = false; i = r.end; continue; }
          }
          if (startsVP(i + 1) || clauseAt(i + 1) || ((o.inf || o.part) && K(skipD(i + 1)) === 'V') || (o.inf && K(i + 1) === 'TO')) break;
          i++; continue;
        }
        if (k === 'NEG') { cl.vg.neg = true; i++; continue; }
        if (k === 'D' && isP(i - 1, ',') && finV(i + 1) && !o.stop) break;                                    // …, then press the button
        if (k === 'D' && K(i + 1) === 'A' && apOnly(i + 1) && !cl.comp && (cl.vg.cop || LINK.has(lm))) { padv = t; i++; continue; }
        if (k === 'D' && !(modK(K(i + 1)) && !apOnly(i))) { cl.advs.push(t); i++; continue; }
        if (k === 'SC') { const r = parseSub(i); if (!r) { i++; continue; } cl.subs.push(r.node); i = r.end; continue; }
        if (k === 'PREP') {
          if (cl.comp && cl.comp.t === 'ap' && !cl.frame && VL.has('be_' + cl.comp.a.l + '_' + t.l)) {      // similar to, different from
            cl.frame = verb('be_' + cl.comp.a.l + '_' + t.l); cl.vg.cop = false; cl.vg.stative = true; cl.comp.a.used = true; cl.comp = null; i++;
            if (K(i) === 'V' && T[i].form === 'ing') { const r = parsePart(i, { stop: o.stop, stopFin: true }); if (r) { cl.objs.push({ t: 'ger', cl: r.cl }); i = r.end; } }
            continue;
          }
          const r = parsePP(i, {}); if (!r) { i++; continue; }
          const pp = r.pp, e = cl.frame || (cl.vg.cop ? null : verb(lm));
          if (e && e.frames[pp.prep] && pp.np) pp.fr = e.frames[pp.prep];
          if (cl.vg.cop && !cl.comp && !cl.exist) cl.comp = { t: 'pp', pp }; else cl.pps.push(pp);
          i = r.end; continue;
        }
        if (k === 'TO') {
          const r = parseInf(i, { stop: o.stop }); if (!r) { i++; continue; }
          if (cl.vg.cop && cl.comp && cl.comp.t === 'ap' && !cl.comp.inf) cl.comp.inf = r.cl;
          else if (cl.vg.cop && !cl.comp) cl.comp = { t: 'inf', cl: r.cl };
          else cl.infs.push(r.cl);
          i = r.end; continue;
        }
        if (k === 'COMP') {
          const r = parseClause(i + 1, { emb: true, stop: o.stop }); if (!r) { i++; continue; }
          if (cl.vg.cop && cl.comp && cl.comp.t === 'ap') cl.comp.that = r.cl;
          else if (cl.vg.cop && !cl.comp) cl.comp = { t: 'that', cl: r.cl };
          else cl.that = r.cl;
          i = r.end; continue;
        }
        if (k === 'WH') {
          const r = parseWh(i, { stop: o.stop }); if (!r) { i++; continue; }
          if (cl.vg.cop && !cl.comp) cl.comp = { t: 'wh', wh: r.node }; else cl.wh = r.node;
          i = r.end; continue;
        }
        if (k === 'A' && apOnly(i)) {
          const ap = { t: 'ap', a: t }; i++; if (padv) { ap.adv = padv; padv = null; }
          while (K(i) === 'CC' && K(i + 1) === 'A' && apOnly(i + 1)) { (ap.more = ap.more || []).push({ cc: L(i), a: T[i + 1] }); i += 2; }
          if (!cl.comp && (cl.vg.cop || LINK.has(lm))) cl.comp = ap; else if (cl.objs.length && !cl.ocomp) cl.ocomp = ap; else if (!cl.comp) cl.comp = ap; else (cl.stray = cl.stray || []).push(t);
          continue;
        }
        if (npStart(i)) {
          const r = parseNP(i, {}); if (!r) { i++; continue; }
          if (startsVP(r.end)) {
            const vi = skipD(r.end);
            if (BARE.has(lm) && K(vi) === 'V' && T[vi].form === 'base') {                                  // help readers connect ideas
              const c = parseClause(r.end, { noSubj: true, inf: true, emb: true, stop: o.stop });
              if (c) { cl.objs.push(r.np); cl.infs.push(c.cl); cl.bare = true; i = c.end; continue; }
            }
            if (!preferObj && !cl.that && !cl.objs.length && (THATV.has(lm) || (cl.vg.cop && !cl.comp))) {   // show (that) the model works
              const c = parseClause(i, { emb: true, stop: o.stop });
              if (c) { if (cl.vg.cop) cl.comp = { t: 'that', cl: c.cl }; else cl.that = c.cl; i = c.end; continue; }
            }
            if (o.takeObj || o.stopFin || preferObj) { if (cl.vg.cop && !cl.comp) cl.comp = { t: 'np', np: r.np }; else cl.objs.push(r.np); i = r.end; }   // who designed the study | explains …: the verb after it belongs outside
            break;
          }
          if (cl.vg.cop && !cl.comp) cl.comp = { t: 'np', np: r.np }; else cl.objs.push(r.np);
          i = r.end; continue;
        }
        if (k === 'V') {
          if (t.form === 'base' && BARE.has(lm) && !cl.infs.length) { const c = parseClause(i, { noSubj: true, inf: true, emb: true, stop: o.stop }); if (c) { cl.infs.push(c.cl); cl.bare = true; i = c.end; continue; } }
          if (finV(i)) break;
          if (t.nf && (t.form === 'ing' || t.form === 'pp')) {
            const r = parsePart(i, { stop: o.stop, stopFin: true }); if (!r) { i++; continue; }
            if (t.form === 'ing' && GERV.has(lm) && !cl.objs.length && !cl.vg.cop) cl.objs.push({ t: 'ger', cl: r.cl });
            else if (cl.vg.cop && !cl.comp && t.form === 'ing') cl.comp = { t: 'inf', cl: r.cl };
            else if (isP(i - 1, ',') && !cl.trail) cl.trail = r.cl;
            else (cl.advcl = cl.advcl || []).push(r.cl);
            i = r.end; continue;
          }
          break;
        }
        if (k === 'BE' || k === 'HAVE' || k === 'DO' || k === 'MODAL') break;
        if (k === 'REL' && o.stop) break;
        (cl.stray = cl.stray || []).push(t); i++;
      }
      return i;
    }
    /* does a clause with its own subject start here? */
    function clauseAt(i) {
      let j = i; while (K(j) === 'D' && !modK(K(j + 1))) j++;
      if (K(j) === 'EX' || K(j) === 'SC') return true;
      if (K(j) === 'PREP') { const r = parsePP(j, { lead: true }); if (!r) return false; j = r.end; if (isP(j, ',')) j++; }
      if (!npStart(j)) return false;
      const r = parseNP(j, { subj: true }); return !!r && startsVP(r.end);
    }
    function parseClause(i, o) {
      o = o || {};
      const cl = { t: 'cl', lead: [], subs: [], subj: null, vg: null, objs: [], pps: [], advs: [], comp: null, infs: [], coord: [] };
      const i0 = i, saved = preferObj;
      if (!o.noSubj) {
        preferObj = saved || !!o.subjObj;
        try { i = subjectOf(cl, i, o); } finally { preferObj = saved; }
        if (i < 0) return null;
      }
      const g = parseVG(i, o);
      /* no verb left for this clause: a clause inside its subject took too much (Understanding a text | requires …). Read the subject again, the short way. */
      if (!g) return !o.noSubj && !o.subjObj ? parseClause(i0, Object.assign({}, o, { subjObj: true })) : null;
      cl.vg = g.vg; i = g.end;
      return afterVerb(cl, i, o);
    }
    /* the words before the verb: leading adverbials, then the subject. Gives the index after them, or -1. */
    function subjectOf(cl, i, o) {
        for (let g = 0; g < 8; g++) {
          const k = K(i);
          if (isP(i, ',')) { i++; continue; }
          if (k === 'CC' && o.top && g === 0) { cl.lead.push({ t: 'adv', ko: { and: '그리고', but: '그러나', or: '또는', so: '그래서', nor: '또한' }[L(i)] || '' }); i++; continue; }
          if (k === 'D' && !modK(K(i + 1)) && !(startsVP(i) && !isP(i + 1, ','))) { cl.lead.push({ t: 'adv', tok: T[i] }); i++; continue; }
          if (k === 'PREP') { const r = parsePP(i, { lead: true }); if (!r) break; cl.lead.push({ t: 'pp', pp: r.pp }); i = r.end; continue; }
          if (k === 'SC') { const r = parseSub(i); if (!r) break; cl.subs.push(r.node); i = r.end; continue; }
          if (k === 'TO' && commaBeforeFinite(i)) { const r = parseInf(i, { stop: true }); if (!r) break; cl.lead.push({ t: 'purpose', cl: r.cl }); i = r.end; continue; }
          if (k === 'V' && T[i].nf && (T[i].form === 'ing' || T[i].form === 'pp') && commaBeforeFinite(i)) { const r = parsePart(i, { stop: true }); if (!r) break; cl.lead.push({ t: 'part', cl: r.cl }); i = r.end; continue; }
          if (k === 'HAVE' && T[i].form === 'ing' && T[i].aux && commaBeforeFinite(i)) { const r = parsePart(i, { stop: true }); if (!r) break; cl.lead.push({ t: 'part', cl: r.cl, after: true }); i = r.end; continue; }   // Having finished …,
          break;
        }
        if (K(i) === 'EX') { cl.ex = true; i++; }
        else if (K(i) === 'V' && T[i].form === 'ing' && T[i].nf) { const r = parsePart(i, { stop: true, stopFin: true }); if (!r) return -1; cl.subj = { t: 'ger', cl: r.cl }; i = r.end; }
        else if (K(i) === 'TO') { const r = parseInf(i, { stop: true }); if (!r) return -1; cl.subj = { t: 'ger', cl: r.cl }; i = r.end; }
        else if (K(i) === 'WH') { const r = parseWh(i, { stop: true }); if (!r) return -1; cl.subj = r.node; i = r.end; }
        else if (K(i) === 'COMP') { const r = parseClause(i + 1, { emb: true, stop: true }); if (!r) return -1; cl.subj = { t: 'that', cl: r.cl }; i = r.end; }
        else if (npStart(i)) { const r = parseNP(i, { subj: true }); if (!r) return -1; cl.subj = r.np; i = r.end; }
        else if (o.top && ((K(skipD(i)) === 'V' && T[skipD(i)].form === 'base' && !T[skipD(i)].nf) || (K(i) === 'DO' && T[i].aux && K(i + 1) === 'NEG'))) cl.imp = true;                 // Open the file · Please open the file
        else return -1;
        if (isP(i, ',') && cl.subj && cl.subj.post) {            // ", which …," and ", trained on …," said of the subject
          if (K(i + 1) === 'REL') { const r = parseRel(i + 1); if (r && isP(r.end, ',')) { cl.subj.post.push({ t: 'rel', cl: r.cl }); i = r.end; } }
          else if (K(i + 1) === 'V' && T[i + 1].nf && (T[i + 1].form === 'pp' || T[i + 1].form === 'ing')) { const r = parsePart(i + 1, { stop: true }); if (r && isP(r.end, ',') && startsVP(r.end + 1)) { cl.subj.post.push({ t: 'red', cl: r.cl, ing: T[i + 1].form === 'ing' }); i = r.end; } }
        }
        if (isP(i, ',')) {                                        // ", however," between the subject and its verb
          let j = i + 1; const tmp = []; while (K(j) === 'D') tmp.push(T[j++]);
          if (isP(j, ',') && tmp.length) { tmp.forEach(x => cl.lead.push({ t: 'adv', tok: x })); i = j + 1; }
          else if (K(j) === 'PREP') { const r = parsePP(j, {}); if (r && isP(r.end, ',')) { cl.lead.push({ t: 'pp', pp: r.pp }); i = r.end + 1; } }
          else if (startsVP(i + 1)) i++;
        }
        return i;
    }
    /* the words after the verb group: what the verb takes, then and / but / or + another verb phrase or clause */
    function afterVerb(cl, i, o) {
      if (cl.ex) { cl.exist = true; if (npStart(i)) { const r = parseNP(i, {}); if (r) { cl.subj = r.np; i = r.end; } } }
      i = frame(cl, i);
      if (cl.frame && K(i) === 'V' && T[i].form === 'ing' && T[i].nf) { const r = parsePart(i, { stop: o.stop, stopFin: true }); if (r) { cl.objs.push({ t: 'ger', cl: r.cl }); i = r.end; } }
      i = parseRest(i, cl, o);
      /* and / but / or + another verb phrase or clause */
      let j = i; if (isP(j, ',')) j++;
      const ccLater = a => { for (let k = a; k < n; k++) { if (K(k) === 'CC' && (startsVP(k + 1) || ((o.inf || o.part) && K(skipD(k + 1)) === 'V'))) return true; if (isP(k, ';') || isP(k, ':')) return false; } return false; };
      const listed = K(j) !== 'CC' && j > 0 && isP(j - 1, ',') && !o.stop && (startsVP(j) || ((o.inf || o.part) && K(j) === 'V' && T[j].nf)) && (ccLater(j + 1) || L(j) === 'then');   // read …, mark …, and return …
      if (K(j) === 'CC' || listed) {
        const cc = listed ? 'and' : L(j); if (!listed) j++; let r = null;
        if (o.inf && K(j) === 'TO') j++;
        if (startsVP(j) || ((o.inf || o.part) && K(skipD(j)) === 'V')) r = parseClause(j, Object.assign({}, o, { noSubj: true, top: false, subjObj: false, chain: !o.noSubj || !!o.chain }));
        else if ((!o.noSubj || o.chain) && clauseAt(j)) r = parseClause(j, Object.assign({}, o, { noSubj: false, top: false, subjObj: false, chain: false }));
        if (r) { cl.coord.push({ cc, cl: r.cl, own: !!(r.cl.subj || r.cl.exist) }); i = r.end; }
      }
      return { cl, end: i };
    }
    return { parseClause, parseNP, parsePP, parsePart, K, L, isP, npStart, finV, startsVP };
  }

  /* ---------- 5. Korean rendering ---------- */
  /* verb + to-infinitive: how the two predicates join. q is the infinitive's predicate, m the main verb's. */
  const WRAP = {
    can: q => AUX.can(q), cannot: q => AUX.cannot(q), must: q => AUX.must(q), will: q => AUX.will(q), need: q => AUX.need(q),
    tend: q => ({ pre: F.adn(q) + ' 경향이 ', stem: '있', cls: 'x' }),
    seem: q => ({ pre: F.adn(q) + ' 것으로 ', stem: '보이', cls: 'v' }),
    fail: q => ({ pre: q.pre + q.stem + '지 ', stem: '못하', cls: 'v' }),
    begin: q => ({ pre: q.pre + q.stem + '기 ', stem: '시작하', cls: 'v' }),
    cont: q => ({ pre: '계속 ' + q.pre, stem: q.stem, cls: q.cls }),
    tryto: q => ({ pre: q.pre + eu(q.stem, '려고') + ' ', stem: '시도하', cls: 'v' }),
    seek: q => ({ pre: q.pre + q.stem + '고자 ', stem: '하', cls: 'v' }),
    want: (q, m) => ({ pre: q.pre + q.stem + '기를 ' + m.pre, stem: m.stem, cls: m.cls }),
    giro: (q, m) => ({ pre: q.pre + q.stem + '기로 ' + m.pre, stem: m.stem, cls: m.cls }),
    likely: q => ({ pre: q.pre + Lf(q) + ' 가능성이 ', stem: '높', cls: 'a' }),
    unlikely: q => ({ pre: q.pre + Lf(q) + ' 가능성이 ', stem: '낮', cls: 'a' }),
    help: q => ({ pre: F.adn(q) + ' 데 도움이 ', stem: '되', cls: 'v' }),
    serve: q => ({ pre: F.adn(q) + ' 역할을 ', stem: '하', cls: 'v' }),
    learn: q => ({ pre: F.adn(q) + ' 법을 ', stem: '배우', cls: 'v' }),
    manage: q => ({ pre: F.adn(q) + ' 데 ', stem: '성공하', cls: 'v' }),
    de: (q, m) => ({ pre: F.adn(q) + ' 데 ' + m.pre, stem: m.stem, cls: m.cls }),
    dorok: (q, m) => ({ pre: q.pre + q.stem + '도록 ' + m.pre, stem: m.stem, cls: m.cls }),
    geot: (q, m) => ({ pre: F.adn(q) + ' 것으로 ' + m.pre, stem: m.stem, cls: m.cls }),
    geotF: (q, m) => ({ pre: q.pre + Lf(q) + ' 것으로 ' + m.pre, stem: m.stem, cls: m.cls }),
    tough: (q, m) => ({ pre: q.pre + q.stem + '기 ' + m.pre, stem: m.stem, cls: m.cls }),
    canmake: q => ({ pre: q.pre + Lf(q) + ' 수 있게 ', stem: '하', cls: 'v' }),
    ge: (q, m) => ({ pre: q.pre + q.stem + '게 ', stem: m && /만들$/.test(m.stem) ? '만들' : '하', cls: 'v' })
  };
  const CAT = { want: 'want', wish: 'want', hope: 'want', desire: 'want', prefer: 'want', refuse: 'want', decide: 'giro', choose: 'giro', plan: 'giro', agree: 'giro', promise: 'giro', try: 'tryto', attempt: 'tryto', strive: 'tryto', struggle: 'tryto',
    seek: 'seek', aim: 'seek', intend: 'seek', need: 'need', tend: 'tend', seem: 'seem', appear: 'seem', fail: 'fail', begin: 'begin', start: 'begin', continue: 'cont', help: 'help', serve: 'serve', learn: 'learn', manage: 'manage', expect: 'geotF', prove: 'geot' };
  const PCAT = { use: 'de', employ: 'de', utilize: 'de', need: 'de', apply: 'de', design: 'dorok', intend: 'dorok', train: 'dorok', ask: 'dorok', tell: 'dorok', encourage: 'dorok', instruct: 'dorok', teach: 'dorok', build: 'dorok', develop: 'dorok',
    create: 'dorok', mean: 'dorok', program: 'dorok', configure: 'dorok', set: 'dorok', optimize: 'dorok', adapt: 'dorok', motivate: 'dorok', prompt: 'dorok', invite: 'dorok', force: 'dorok', lead: 'dorok', make: 'dorok', write: 'dorok', construct: 'dorok',
    expect: 'geotF', predict: 'geotF', project: 'geotF', estimate: 'geotF', anticipate: 'geotF', know: 'geot', show: 'geot', find: 'geot', report: 'geot', believe: 'geot', think: 'geot', say: 'geot', consider: 'geot', assume: 'geot', see: 'geot',
    prove: 'geot', observe: 'geot', suggest: 'geot', understand: 'geot', claim: 'geot', hypothesize: 'geot', presume: 'geot', deem: 'geot', hold: 'geot', take: 'geot', require: 'must', suppose: 'must', oblige: 'must', allow: 'can', enable: 'can', permit: 'can' };
  const OCAT = { allow: 'canmake', enable: 'canmake', permit: 'canmake', help: 'dorok', cause: 'ge', lead: 'ge', force: 'ge', drive: 'ge', prompt: 'ge', get: 'ge', make: 'ge', let: 'ge', want: 'want', wish: 'want', prefer: 'want', expect: 'geotF',
    require: 'dorok', ask: 'dorok', tell: 'dorok', encourage: 'dorok', urge: 'dorok', teach: 'dorok', train: 'dorok', advise: 'dorok', remind: 'dorok', invite: 'dorok', instruct: 'dorok', persuade: 'dorok', motivate: 'dorok', inspire: 'dorok', guide: 'dorok',
    consider: 'geot', believe: 'geot', assume: 'geot', find: 'geot', show: 'geot', know: 'geot', prove: 'geot' };
  const ACAT = { able: 'can', unable: 'cannot', likely: 'likely', unlikely: 'unlikely', free: 'can', bound: 'will', sure: 'will', certain: 'will', supposed: 'must' };
  const TIMEP = set('morning afternoon evening night noon midnight week weekend month year decade century summer winter spring autumn fall future past present moment time day date period era age season semester hour minute beginning end start case stage point');
  const WEATHER = set('rain snow');
  const TELLV = set('ask tell show teach remind inform warn promise convince persuade assure notify advise');
  const LABELN = set('table figure fig section chapter equation step appendix example experiment study phase part group version type level grade page line note item task theorem lemma definition algorithm');
  const DUR = set('year month week day hour minute second decade century period semester term time while moment generation');
  const LOCP = set('in at on inside within among amongst between near under behind beside above below outside around across throughout beneath next_to in_front_of on_top_of at_the_heart_of at_the_core_of at_the_end_of at_the_beginning_of in_the_middle_of out_of amid');
  const GERF = { by: 'by', through: 'by', via: 'by', by_means_of: 'by', without: 'without', before: 'before', prior_to: 'before', after: 'after', following: 'after', for: 'purpose', for_the_purpose_of: 'purpose', instead_of: 'instead', rather_than: 'rather',
    besides: 'besides', in_addition_to: 'besides', despite: 'despite', in_spite_of: 'despite', on: 'when', upon: 'when', since: 'since', until: 'until', with: 'myeonseo', in: 'de', at: 'de', due_to: 'cause', because_of: 'cause' };
  const GERX = { in: ' 있어' };
  const TOPICP = set('on about regarding concerning as_to upon over');
  const CCK = { and: '그리고', or: '또는', but: '그러나', nor: '또한', so: '그래서', as_well_as: '그리고' };
  const SCK = { cause: '왜냐하면', as: '~듯이', jiman: '비록', while: '반면', if: '만약', unless: '~하지 않는 한', evenif: '설령', when: '~할 때', once: '일단', until: '~할 때까지', before: '~하기 전에', after: '~한 후에', dorok: '~하도록', aslong: '~하는 한', assoon: '~하자마자', given: '~을 고려하면', asif: '마치', incase: '~할 경우', where: '~하는 곳에서' };
  const WHK = { how: '어떻게', why: '왜', when: '언제', where: '어디서', whether: '', what: '무엇', who: '누구', whom: '누구', which: '어느 것' };

  function renderer() {
    const headOf = np => (np.nouns && np.nouns.length ? np.nouns[np.nouns.length - 1] : null);
    const deco = (t, s) => { t.used = true; return (t.qo ? '“' : '') + s + (t.qc ? '”' : '') + (t.paren || ''); };
    const advK = t => { t.used = true; return t.ko != null ? t.ko : t.t; };
    const conjA = ko => !!ko && /다$/.test(ko);
    /* a gloss written in its before-the-noun form, read back as a predicate: 관련된 → 관련되(다), 상세한 → 상세하(다), 관심 있는 → 관심 있(다) */
    const unAdn = ko => {
      if (/(있|없)는$/.test(ko)) return { pre: '', stem: ko.slice(0, -1), cls: 'x' };
      if (/[가-힣]은$/.test(ko) && endJong(ko.slice(0, -1))) return { pre: '', stem: ko.slice(0, -1), cls: 'a' };
      if (/[된진]$/.test(ko) || (/한$/.test(ko) && !/(유한|무한|제한|권한|기한)$/.test(ko))) { const d = dec(lastCh(ko)), st = ko.slice(0, -1) + com(d[0], d[1], 0); return { pre: '', stem: st, cls: /하$/.test(st) ? 'a' : 'v' }; }
      return null;
    };
    function attrA(t) {                                   // an adjective before its noun: 중요한, 학술적, 제안된
      if (t.k === 'VA') {
        if (XA[t.l]) return XA[t.l];
        const e = verb(t.lemma);
        if (!e) return (t.lemma || t.t) + (t.form === 'ing' ? '하는' : '된');
        if (t.form === 'ing') return F.adn(pred(e.intr, e.adj ? 'a' : 'v'));
        return F.adnP(pred(e.pass || (e.adj ? e.tr : passiveOf(e.tr)), e.adj ? 'a' : 'v'));
      }
      let s = t.ko == null ? t.t + '한' : t.fixed || !conjA(t.ko) ? t.ko : F.adn(pred(t.ko, 'a'));
      if (t.deg === 'c') s = '더 ' + s; else if (t.deg === 's') s = '가장 ' + s;
      return s;
    }
    const goA = t => (t.k === 'A' && !t.fixed && conjA(t.ko) ? F.go(pred(t.ko, 'a')) : /적$/.test(attrA(t)) ? attrA(t) + '이고' : attrA(t) + ',');
    function apPred(ap) { const r = apPred0(ap), s = ap.adv ? advK(ap.adv) : ''; return s ? Object.assign({}, r, { pre: s + ' ' + r.pre }) : r; }
    function apPred0(ap) {                                // an adjective as the predicate: 중요하다, 학술적이다
      const one = t => { t.used = true; let p; if (t.k === 'VA') { const e = verb(t.lemma); p = e ? pred(e.pass || passiveOf(e.tr)) : { pre: '', stem: t.t + '되', cls: 'v' }; } else p = t.ko == null ? { pre: '', stem: t.t + '하', cls: 'a' } : conjA(t.ko) && !t.fixed ? pred(t.ko, 'a') : unAdn(t.ko) || { pre: t.ko.replace(/의$/, ''), stem: '이', cls: 'c' }; return Object.assign({}, p, { pre: (t.deg === 'c' ? '더 ' : t.deg === 's' ? '가장 ' : '') + p.pre }); };
      if (!ap.more) return one(ap.a);
      const all = [ap.a].concat(ap.more.map(m => m.a)), last = one(all[all.length - 1]);
      const head = all.slice(0, -1).map((t, k) => { const p = one(t), or = ap.more[k].cc === 'or'; return p.cls === 'c' ? p.pre + (or ? '이거나' : '이고') : F[or ? 'geona' : 'go'](p); }).join(' ');
      return Object.assign({}, last, { pre: head + ' ' + last.pre });
    }
    const advA = ap => { const p = apPred(ap); return p.cls === 'c' ? p.pre + J(p.pre, '로') : p.pre + p.stem + '게'; };       // 어렵게, 학술적으로
    function rNum(t, head) {
      const hl = head ? head.lemma || head.l : '';
      if (head && UNIT[hl]) return { s: (t.word && t.num != null ? String(t.num) : t.t) + UNIT[hl], unit: true };
      if (t.word && t.num >= 1 && t.num <= 10) return { s: NATIVE[t.num] };
      if (t.word) return { s: String(t.num) + (head ? (PERSON.has(hl) ? '명의' : '개의') : '') };
      if (/%$/.test(t.t)) return { s: t.t };
      if (/\d(st|nd|rd|th)$/.test(t.t)) return { s: t.t.replace(/(st|nd|rd|th)$/, '번째') };
      if (/^\d{4}s$/.test(t.t)) return { s: t.t.slice(0, -1) + '년대' };
      if (!head) return { s: /^(1[5-9]|20)\d\d$/.test(t.t) ? t.t + '년' : t.t };
      return { s: t.t + (PERSON.has(hl) ? '명의' : '개의') };
    }
    function rNP(np) {
      if (np.t === 'ger') return rCl(np.cl, 'nom');
      if (np.t === 'wh') return rWh(np);
      if (np.t === 'that') return rCl(np.cl, 'quote');
      let s;
      if (np.pron) {
        const t = np.pron; s = t.ko;
        if (np.mods.length) s = attrA(np.mods[0].tok) + ' ' + (/thing$/.test(t.l) ? '것' : '사람');
        if (np.of) s = rNP(np.of) + (OFP[t.l] || '의 ' + s);
        np.post.forEach(x => { if (x.t === 'rel') s = rCl(x.cl, 'adn') + ' ' + (/^(those|anyone|everyone|someone|anybody|everybody|somebody)$/.test(t.l) ? '사람들' : /thing$/.test(t.l) ? '것' : s); });
        s = deco(t, s);
      } else {
        const first = [], pps = [], ofs = [], core = [], head = headOf(np);
        np.post.forEach(x => {
          if (x.t === 'rel') first.push(rCl(x.cl, 'adn'));
          else if (x.t === 'red') first.push(rCl(x.cl, x.ing ? 'adn' : 'adnP'));
          else if (x.t === 'inf') first.push(rCl(x.cl, 'adnF'));
          else if (x.t === 'that') first.push(rCl(x.cl, 'quoteAdn'));
          else if (x.t === 'ofv') first.push(rCl(x.cl, 'adn'));
          else if (x.t === 'ofwh') first.push(rWh(x.wh) + '에 대한');
          else if (x.t === 'pp') pps.unshift(rPP(x.pp, true, np));
          else if (x.t === 'of') ofs.push(rNP(x.np) + '의');
        });
        if (np.owner) core.push(rNP(np.owner) + '의');
        if (np.det) core.push(np.det);
        if (np.poss) core.push(np.poss);
        const num = np.num ? rNum(np.num, head) : null;
        if (num && !num.unit) core.push(deco(np.num, num.s));
        np.mods.forEach((m, k) => {
          const last = k === np.mods.length - 1 && !np.nouns.length;
          let a = last ? (NOMA[m.tok.l] || (m.tok.k === 'A' && conjA(m.tok.ko) && !m.tok.fixed ? attrA(m.tok) + ' 것' : attrA(m.tok).replace(/의$/, ''))) : m.cc ? goA(m.tok) : attrA(m.tok);
          if (m.adv) { const ak = advK(m.adv); if (ak) a = ak + ' ' + a; }
          core.push(deco(m.tok, a));
        });
        np.nouns.forEach((t, k) => {
          if (num && num.unit && t === head) { core.push(deco(t, deco(np.num, num.s))); return; }
          core.push(deco(t, t.ko != null ? t.ko : t.t));
        });
        if (np.label) core.push(deco(np.label, np.label.t));
        s = first.concat(pps, ofs, core).filter(Boolean).join(' ');
      }
      if (np.conj.length) {
        const items = [s].concat(np.conj.map(c => rNP(c.np))), orr = np.conj.some(c => c.cc === 'or' || c.cc === 'nor');
        if (np.conj.some(c => c.cc === 'nor')) s = items.join('도 ');
        else if (items.length === 2) s = orr ? items[0] + ' 또는 ' + items[1] : items[0] + J(items[0], '와') + ' ' + items[1];
        else s = items.slice(0, -1).join(', ') + (orr ? ' 또는 ' : ' 및 ') + items[items.length - 1];
      }
      return s;
    }
    const withJ = (s, tpl) => s + fillJ(s, tpl);
    const withS = (s, k) => (k === '가' && /(^|[^가-힣])나$/.test(s) ? s.slice(0, -1) + '내가' : k === '가' && /(^|[^가-힣])누구$/.test(s) ? s.slice(0, -2) + '누가' : s + J(s, k));        // 나 + 가 → 내가
    function rPP(pp, adn, host) {
      const prep = pp.prep, tp = PREPS[prep];
      if (pp.ger) {
        if (adn) return prep === 'for' ? rCl(pp.ger, 'gi') + ' 위한' : rCl(pp.ger, 'adn');
        if (GERF[prep]) return rCl(pp.ger, GERF[prep]) + (GERX[prep] || '');
        return withJ(rCl(pp.ger, 'nom'), tp ? tp[0] : '');
      }
      if (pp.wh) { const s = rWh(pp.wh); return TOPICP.has(prep) ? s + (adn ? '에 대한' : '에 대해') : withJ(s, tp ? tp[adn ? 1 : 0] : ''); }
      if (pp.cl) return rCl(pp.cl, 'adn', { emb: true }) + ' 것보다';
      if (pp.adv) { const s = advK(pp.adv); return tp && /^(until|till|since|from|up_to)$/.test(prep) ? withJ(s, tp[0]) : s; }
      const np = pp.np, s = rNP(np), head = np.pron || headOf(np), hl = head ? head.lemma || head.l : '';
      const person = !!head && (PERSON.has(hl) || (!!np.pron && /^(me|us|him|her|them|you|we|they|he|she|i|everyone|someone|anyone|others)$/.test(np.pron.l)));
      if (pp.fr && !adn) return mark(s, pp.fr);
      if (prep === 'as_as') return s + '만큼';
      if (prep === 'than' && pp.cl) return rCl(pp.cl, 'adn', { emb: true }) + ' 것보다';                                             // than we had expected
      if (prep === 'at' && !adn && np.num && !np.nouns.length && Number.isInteger(np.num.num) && np.num.num <= 24) { np.num.used = true; return np.num.num + '시에'; }   // at nine → 9시에
      if (/^(in|at|on|during)$/.test(prep) && !adn && TIMEP.has(hl)) return s + '에';                                               // in the morning → 아침에
      if (prep === 'for' && !adn && DUR.has(hl) && (np.num || np.mods.length || np.det)) return s + ' 동안';                    // for three years → 3년 동안
      if (!tp) return s + ' (' + sp(prep) + ')';
      if (prep === 'to' && person && !adn) return s + '에게';
      if (prep === 'with') { if (adn) return withJ(s, host && headOf(host) && WITHREL.has(headOf(host).lemma) ? '{와}의' : '{를} 가진'); return withJ(s, person ? '{와} 함께' : '{로}'); }
      if (prep === 'by' && !adn && !pp.agent) return np.num && !np.nouns.length ? s + (/%$/.test(np.num.t) ? '만큼' : '까지') : withJ(s, '{로}');
      if (/^(in|on|at)$/.test(prep) && !np.nouns.length && np.num && !np.pron && !adn) return s + '에';
      return withJ(s, tp[adn ? 1 : 0]);
    }
    function basePred(cl) {                               // the predicate of the clause's own verb, without tense
      const vg = cl.vg, v = vg.v, hasObj = cl.objs.length > 0 || !!cl.that || !!cl.wh;
      if (v) v.used = true;
      if (cl.frame) { const e = cl.frame; return { p: pred(e.tr, e.adj ? 'a' : 'v'), obj: e.obj, e }; }
      const e = verb(v.lemma || v.l);
      if (!e) return { p: { pre: '', stem: (v.lemma || v.t) + (vg.pass ? '되' : '하'), cls: 'v' }, obj: '을', e: null };
      if (vg.pass) return { p: pred(e.pass || (e.adj ? e.tr : passiveOf(e.tr)), e.adj ? 'a' : 'v'), obj: e.obj, e };
      return { p: pred(hasObj ? e.tr : e.intr, e.adj ? 'a' : 'v'), obj: e.obj, e };
    }
    function applyVG(p, vg) {
      if (vg.prog && p.cls === 'v') p = vg.perf && !vg.modal ? { pre: p.pre + E(p) + ' ', stem: '오', cls: 'v' } : AUX.prog(p);      // has been studying → 연구해 왔다
      const m = vg.modal, inner = q => (vg.perf && m ? Object.assign({}, q, { past: true }) : q);
      if (m === 'can') { p = AUX.can(inner(p)); if (vg.neg) p = AUX.neg(p); }
      else if (m === 'cannot') p = AUX.cannot(inner(p));
      else if (m === 'may') { if (vg.neg) p = AUX.neg(p); p = AUX.can(inner(p)); }
      else { if (vg.neg) p = AUX.neg(p); if (m === 'must') p = AUX.must(inner(p)); else if (m === 'will') p = AUX.will(inner(p)); }
      if ((!m && vg.tense === 'past') || vg.mpast) p = Object.assign({}, p, { past: true });
      return p;
    }
    /* decide the predicate of a clause and what stands right before it */
    function plan(cl) {
      let vg = cl.vg; const R = { before: [], obj: '을', inner: null, innerPlan: null, purposes: cl.infs.slice(), subjFrom: null, octl: false };
      const negArg = x => !!x && (x.negdo || (x.pron && x.pron.neg));
      if (!vg.neg && (negArg(cl.subj) || cl.objs.some(negArg) || (cl.comp && cl.comp.t === 'np' && negArg(cl.comp.np)))) vg = Object.assign({}, vg, { neg: true });
      const lm = vg.cop ? 'be' : vg.v.lemma || vg.v.l, it = !!(cl.subj && cl.subj.pron && cl.subj.pron.l === 'it');
      const useInner = (c, key, m) => { R.inner = c; R.innerPlan = plan(c); return WRAP[key](R.innerPlan.p, m); };
      let p;
      if (vg.cop) {
        const c = cl.comp; if (vg.v) vg.v.used = true;
        if (cl.exist || !c) p = pred('있다');
        else if (c.t === 'ap') {
          p = apPred(c);
          const al = c.a.lemma || c.a.l;
          if (c.inf) { if (ACAT[al]) p = useInner(c.inf, ACAT[al]); else if (it) R.subjFrom = { cl: c.inf, mode: 'nom' }; else p = useInner(c.inf, 'tough', p); }
          else if (c.that && c.adv && c.adv.l === 'so') { c.adv.ko = '너무'; p = apPred(c); R.soThat = c.that; }                    // so boring that … → 너무 지루해서 …
          else if (c.that) { if (it) R.subjFrom = { cl: c.that, mode: 'quote' }; else R.before.push(rCl(c.that, 'quote') + '을'); }
        }
        else if (c.t === 'np' && cl.notNp) { const s2 = rNP(cl.notNp); p = { pre: s2 + J(s2, '가') + ' 아니라 ' + rNP(c.np), stem: '이', cls: 'c' }; }      // a reading aid, not evidence → 증거가 아니라 보조 도구이다
        else if (c.t === 'np') p = { pre: rNP(c.np), stem: '이', cls: 'c' };
        else if (c.t === 'pp') p = LOCP.has(c.pp.prep) && c.pp.np ? { pre: rPP(c.pp, false).replace(/에서$/, '에') + ' ', stem: '있', cls: 'x' } : { pre: rPP(c.pp, true) + ' 것', stem: '이', cls: 'c' };
        else if (c.t === 'inf') p = { pre: rCl(c.cl, 'nom'), stem: '이', cls: 'c' };
        else if (c.t === 'that') p = { pre: rCl(c.cl, 'quote'), stem: '이', cls: 'c' };
        else p = { pre: rWh(c.wh), stem: '이', cls: 'c' };
      } else {
        const b = basePred(cl); p = b.p; R.obj = b.obj;
        const inf0 = cl.infs[0];
        if (it && cl.that && !cl.objs.length && /^(seem|appear)$/.test(lm)) { R.thatDone = true; R.subjNP = cl.that.subj; cl.subj.pron.used = true; p = useInner(cl.that, 'seem'); }   // It seems that S → S인 것으로 보인다
        else if (it && cl.that && !cl.objs.length && (vg.pass || vg.stative || /^(turn_out|follow|happen)$/.test(cl.frame ? cl.frame.key : lm))) { R.subjFrom = { cl: cl.that, mode: 'quote' }; R.thatDone = true; }   // It has been shown that …
        if (inf0 && cl.ocomp && cl.objs.length === 1 && cl.objs[0].pron && cl.objs[0].pron.l === 'it') {                        // makes it easy to see … → … 보기 쉽게 만든다
          R.inner = inf0; R.innerPlan = plan(inf0); R.purposes = cl.infs.slice(1); R.dropObj = true; R.ocompDone = true; cl.objs[0].pron.used = true;
          const q = R.innerPlan.p; p = { pre: q.pre + q.stem + '기 ' + advA(cl.ocomp) + ' ' + p.pre, stem: p.stem, cls: p.cls };
        } else if (inf0) {
          let key = null;
          if (vg.pass || vg.stative) key = PCAT[lm];
          else if (cl.objs.length) { key = cl.bare ? (lm === 'help' ? 'dorok' : 'ge') : OCAT[lm]; if (key) R.octl = true; }
          else key = cl.bare ? 'help' : CAT[lm];
          if (key) { R.purposes = cl.infs.slice(1); p = useInner(inf0, key, p); }
        }
        const ap = cl.comp && cl.comp.t === 'ap' ? cl.comp : null;
        if (ap && !R.inner) {
          const q = apPred(ap);
          if (/^(become|get|grow|turn)$/.test(lm)) p = q.cls === 'c' ? { pre: q.pre + J(q.pre, '가') + ' ', stem: '되', cls: 'v' } : { pre: q.pre + E(q), stem: '지', cls: 'v' };
          else if (/^(seem|appear|look|sound|feel)$/.test(lm)) p = q.cls === 'c' ? { pre: q.pre + J(q.pre, '로') + ' ', stem: '보이', cls: 'v' } : { pre: q.pre + E(q) + ' ', stem: '보이', cls: 'v' };
          else if (/^(remain|stay)$/.test(lm)) p = Object.assign({}, q, { pre: '여전히 ' + q.pre });
          else if (lm === 'prove') p = { pre: F.adn(q) + ' 것으로 ', stem: '드러나', cls: 'v' };
          else R.before.push(advA(ap));
        } else if (cl.comp && cl.comp.t === 'pp') R.before.push(rPP(cl.comp.pp, false));
        if (cl.ocomp && !R.ocompDone) R.before.push(/^(find|consider|deem|think|believe|prove)$/.test(lm) ? F.quoteGo(apPred(cl.ocomp)) : advA(cl.ocomp));
        if (LINK.has(lm) && !ap && cl.objs.length === 1 && cl.objs[0].t === 'np' && /^(remain|stay)$/.test(lm)) R.obj = '로';
      }
      R.p = applyVG(p, vg); R.lm = lm; R.vg = vg;
      return R;
    }
    /* everything between the subject and the predicate, in Korean order */
    function args(cl, R) {
      const out = [], vg = cl.vg, passive = vg.pass || vg.nonfin === 'pp', lm = R.lm;
      vg.advs.forEach(a => { const s = advK(a); if (s) out.push(s); });
      R.purposes.forEach(c => out.push(rCl(c, 'purpose')));
      (cl.advcl || []).forEach(c => out.push(rCl(c, 'myeonseo')));
      if (!R.ppsDone) cl.pps.filter(x => !x.fr).slice().reverse().forEach(x => { if (passive) x.agent = true; out.push(rPP(x, false)); });
      const objs = R.dropObj ? [] : cl.objs.slice();
      if (R.octl && objs.length) { const s = rNP(objs.shift()); out.push(withS(s, '가')); }
      if (R.inner) args(R.inner, R.innerPlan).forEach(s => out.push(s));
      const one = (x, spec) => { const s = rNP(x); return x.negdo || (x.pron && x.pron.neg) ? s + '도' : x.t === 'ger' || x.t === 'wh' ? s + J(s, '를') : mark(s, spec); };
      if (objs.length === 2 && DITR.has(lm)) { out.push(rNP(objs[0]) + '에게'); out.push(one(objs[1], R.obj)); }
      else if (objs.length === 2 && CALLV.has(lm)) { out.push(one(objs[0], '을')); const s = rNP(objs[1]); out.push(s + J(s, '라') + '고'); }
      else if (objs.length === 2 && ASV.has(lm)) { out.push(one(objs[0], '을')); out.push(mark(rNP(objs[1]), '로')); }
      else if (TELLV.has(lm) && (cl.that || cl.wh) && objs.length === 1 && objs[0].t === 'np') out.push(rNP(objs[0]) + '에게');             // asked me whether …
      else objs.forEach(x => out.push(one(x, R.obj)));
      if (cl.that && !R.thatDone) out.push(QUOTEGO.has(lm) ? rCl(cl.that, 'quoteGo') : rCl(cl.that, 'quote') + '을');
      if (cl.wh) { const s = rWh(cl.wh, { q: QV.has(lm) }); out.push(s + J(s, '를')); }
      cl.pps.filter(x => x.fr).forEach(x => out.push(rPP(x, false)));
      cl.advs.forEach(a => { const s = advK(a); if (s) out.push(s); });
      (cl.stray || []).forEach(t => { t.used = true; out.push(t.ko != null ? t.ko : t.t); });
      R.before.forEach(s => out.push(s));
      return out;
    }
    function rSub(x) {
      let m = x.sc, c = x.cl;
      if (m === 'unless') { c = Object.assign({}, c, { vg: Object.assign({}, c.vg, { neg: !c.vg.neg }) }); m = 'if'; }
      if (c.vg.nonfin === 'pp') c.vg.tense = 'past';
      if (m === 'while') m = c.vg.prog || c.vg.nonfin ? 'during' : 'while';
      if (m === 'as') { const lm = c.vg.cop ? 'be' : c.vg.v.lemma || c.vg.v.l; m = SAYV.has(lm) || c.vg.nonfin === 'pp' ? 'asman' : c.vg.cop || lm === 'have' ? 'cause' : 'asprop'; }
      if (!F[m]) m = 'cause';
      return rCl(c, m, { emb: true });
    }
    function rWh(node, o) {
      o = o || {};
      const w = node.w, mode = o.mode || 'neunji';
      if (node.inf) return w === 'how' ? rCl(node.cl, 'adn') + ' 방법' : (WHK[w] ? WHK[w] + (w === 'what' || w === 'who' ? '을 ' : ' ') : '') + rCl(node.cl, 'lji');
      if (w === 'what' && !node.np && !o.q && mode === 'neunji') return rCl(node.cl, 'adn', { emb: true }) + ' 것';            // what the author means → 저자가 의미하는 것
      const x = { emb: true };
      if (w === 'how') x.adv = node.deg ? '얼마나' + (node.deg.k === 'DET' ? ' 많은' : ' ' + (node.deg.k === 'D' ? advK(node.deg) : advA({ a: node.deg }))) + (node.np ? ' ' + rNP(node.np) + J(rNP(node.np), node.gap === 'subj' ? '가' : '를') : '') : '어떻게';
      else if (w === 'why' || w === 'when' || w === 'where') x.adv = WHK[w];
      else if (w !== 'whether') { const s = node.np ? '어떤 ' + rNP(node.np) : WHK[w] || ''; if (node.gap === 'subj') x.subjStr = withS(s, '가'); else x.adv = s + J(s, '를'); }
      return rCl(node.cl, mode, x);
    }
    function rCl(cl, mode, o) {
      o = o || {};
      const R = plan(cl), top = mode === 'fin' && !o.emb, out = [];
      cl.lead.forEach(x => {
        if (x.t === 'adv') { const s = x.tok ? advK(x.tok) : x.ko; if (s) out.push(s); }
        else if (x.t === 'pp') out.push(rPP(x.pp, false));
        else if (x.t === 'purpose') out.push(rCl(x.cl, 'purpose') + ',');
        else if (x.t === 'part') { if (x.cl.vg.nonfin === 'pp' || x.after) x.cl.vg.tense = 'pres'; out.push(rCl(x.cl, x.after ? 'after' : 'yeo') + ','); }
      });
      cl.subs.forEach(x => out.push(rSub(x) + ','));
      if (cl.exist && cl.pps.length) { cl.pps.filter(x => !x.fr).slice().reverse().forEach(x => out.push(LOCP.has(x.prep) ? rPP(x, false).replace(/에서$/, '에') : rPP(x, false))); R.ppsDone = true; }   // there are three layers in a sentence → 문장에 세 층이 있다
      if (o.subjStr != null) { if (o.subjStr) out.push(o.subjStr); }
      else if (R.subjNP) { const s = rNP(R.subjNP); out.push(withS(s, top ? '는' : '가')); }
      else if (R.subjFrom) { const s = rCl(R.subjFrom.cl, R.subjFrom.mode); out.push(s + J(s, top ? '는' : '가')); if (cl.subj && cl.subj.pron) cl.subj.pron.used = true; }
      else if (cl.subj && cl.subj.pron && cl.subj.pron.l === 'it' && WEATHER.has(R.lm)) cl.subj.pron.used = true;                    // it rains → 비가 온다
      else if (cl.subj && cl.gap !== 'subj') { const sj = cl.subj, s = rNP(sj); out.push(sj.negdo || (sj.pron && sj.pron.neg) ? s + '도' : withS(s, cl.exist || !top ? '가' : '는')); }
      if (o.adv) out.push(o.adv);
      args(cl, R).forEach(s => out.push(s));
      if (R.soThat) return out.concat([R.p.pre + E(R.p) + '서']).join(' ') + ' ' + rCl(R.soThat, mode, { emb: o.emb });
      const tail = cl.trail || (cl.coord.length ? cl.coord[0].cl : null);
      if (!tail) return out.concat([F[mode](R.p)]).join(' ');
      if (cl.trail) {
        if (cl.coord.length && !cl.trail.coord.length) { cl.trail.coord = cl.coord; cl.coord = []; }         // …, consisting of …, and it is studied …
        if (cl.trail.vg.nonfin && cl.vg.tense === 'past') cl.trail.vg.tense = 'past';
        return out.concat([F.myeo(R.p)]).join(' ') + ', ' + rCl(cl.trail, mode, { emb: o.emb, subjStr: cl.trailRel ? '이는' : '' });
      }
      const c = cl.coord[0], conn = c.cc === 'but' ? 'jiman' : c.cc === 'or' || c.cc === 'nor' ? 'geona' : c.cc === 'so' ? 'meuro' : c.own ? 'myeo' : 'go';
      const p1 = conn === 'go' && c.cl.vg.tense === cl.vg.tense ? Object.assign({}, R.p, { past: false }) : R.p;      // 읽고 돌아왔다: one tense for both when they agree
      return out.concat([F[conn](p1)]).join(' ') + (c.own || conn === 'jiman' ? ', ' : ' ') + rCl(c.cl, mode, { emb: o.emb });
    }
    return { rCl, rNP, rPP, rWh, attrA, advK, apPred };
  }

  /* ---------- 6. the public functions ---------- */
  /* "not only A but also B" → "A and also B" */
  function rewrite(toks) {
    let out = [], open = false, lead = false;
    for (let i = 0; i < toks.length; i++) {
      const t = toks[i], q = toks[i + 1];
      const two = t.l === 'not' && q && q.l === 'only';
      if ((two || t.l === 'not_only') && toks.slice(i + 1).some(x => x.l === 'but' || x.l === 'but_also')) { open = true; if (!out.length) lead = true; if (two) i++; continue; }
      if ((t.l === 'but' && (open || (q && q.l === 'also'))) || t.l === 'but_also') { out.push(Object.assign({}, t, { t: 'and', l: 'and', k: undefined }), ...(t.l === 'but_also' ? [Object.assign({}, t, { t: 'also', l: 'also', k: undefined })] : [])); open = false; continue; }
      out.push(t);
    }
    if (lead && out.length) out = uninvert(out, 0);          // Not only does the tool highlight … → the tool does highlight …
    return out;
  }
  /* a question: put the auxiliary back before its verb so that the clause reads as a statement */
  function deinvert(toks) {
    const last = toks[toks.length - 1]; if (!last || last.t !== '?') return toks;
    return uninvert(toks, /^(how|why|when|where|what|which|who|whom)$/.test(toks[0].l) ? 1 : 0);
  }
  function uninvert(toks, a) {
    const aux = toks[a];
    if (!aux) return toks;
    const isDo = DOF[aux.l] && /pres|past/.test(DOF[aux.l]), isModal = !!MODALS[aux.l], isBe = BEF[aux.l] && /pres|past/.test(BEF[aux.l]), isHave = HAVEF[aux.l] && /pres|past/.test(HAVEF[aux.l]);
    if (!isDo && !isModal && !isBe && !isHave) return toks;
    const need = isDo || isModal ? ['base'] : isHave ? ['pp', 'ed'] : ['ing', 'pp', 'ed'];
    for (let j = a + 2; j < toks.length; j++) {
      const p = toks[j - 1];
      if (/^(a|an|the|this|that|these|those|of|in|on|for|with|to|its|their|our|his|her|my|your)$/.test(p.l)) continue;
      if (verbOf(toks[j].l).some(x => need.indexOf(x.form) >= 0) || (need[0] === 'base' && (toks[j].l === 'be' || toks[j].l === 'have'))) {
        aux.inv = true;
        return toks.slice(0, a).concat(toks.slice(a + 1, j), [aux], toks.slice(j));
      }
    }
    return toks;
  }
  function translate(text, hint) {
    const unknown = [], res = { ko: '', unknown, rough: false };
    let toks = tokenize(text);
    if (!toks.length) return res;
    toks = deinvert(rewrite(merge(toks)));
    const hm = new Map();
    (hint || []).forEach(w => { if (!w || !w.t) return; const k = String(w.t).toLowerCase(); if (!hm.has(k)) hm.set(k, []); hm.get(k).push(w); });
    toks.forEach((t, i) => { const q = hm.get(t.l); cand(t, q && q.length ? q.shift() : null, i === 0, unknown); });
    toks.forEach(t => { if (t.inv && t.k === 'DO') t.aux = true; });
    const T = resolve(toks);
    const question = T.length && T[T.length - 1].t === '?';
    /* cut at ; : and dashes, translate each piece */
    const segs = []; let cur = [];
    T.forEach(t => { if (t.k === 'PUNCT' && (/[;:]/.test(t.t) || (/[—–\-]/.test(t.t) && t.sp))) { segs.push({ toks: cur, end: t.t }); cur = []; } else cur.push(t); });
    segs.push({ toks: cur, end: '' });
    const R = renderer(), parts = [];
    segs.forEach(seg => {
      let S = seg.toks.slice(), fin = '';
      while (S.length && S[S.length - 1].k === 'PUNCT') { const t = S.pop(); if (/[.?!]/.test(t.t) && !fin) fin = t.t; }
      while (S.length && S[0].k === 'PUNCT') S.shift();
      if (!S.length) { if (seg.end) parts.push(seg.end === ':' || seg.end === ';' ? seg.end : ' ' + seg.end); return; }
      let ko = null;
      try { ko = piece(S, R, question && seg === segs[segs.length - 1]); } catch (e) { ko = null; }
      if (ko == null) { try { ko = glossSeq(S, R); } catch (e) { ko = S.map(t => t.t).join(' '); } res.rough = true; }
      else if (ko.rough) { res.rough = true; ko = ko.s; }
      else {
        /* nothing may be lost without a sign: words the reading left out are glossed after it, and the sentence is marked rough */
        const lost = t => !t.used && (/^(N|V|A|VA|NUM)$/.test(t.k) || (t.k === 'D' && !!t.ko && !t.part));
        if (S.some(lost)) {
          const spans = []; let cur = null;
          S.forEach(t => { const content = /^(N|V|A|VA|NUM|D|PRON)$/.test(t.k); if (lost(t)) { if (!cur) spans.push(cur = []); cur.push(t); } else if (cur && !content && t.k !== 'PUNCT') cur.push(t); else cur = null; });
          let extra = ''; try { extra = spans.map(sp2 => glossSeq(sp2, R)).filter(Boolean).join(', '); } catch (e) { extra = spans.map(sp2 => sp2.map(t => t.t).join(' ')).join(', '); }
          if (extra) { ko += ' [+ ' + extra + ']'; res.rough = true; }
        }
      }
      parts.push(ko + fin + (seg.end ? (seg.end === ':' || seg.end === ';' ? seg.end : ' ' + seg.end) : ''));
    });
    res.ko = parts.join(' ').replace(/\s+([,.;:?!])/g, '$1').replace(/,,+/g, ',').replace(/\s{2,}/g, ' ').replace(/,([.?!])/g, '$1').trim();
    return res;
  }
  /* nouns that an -ing word names the kind of (reading comprehension, learning outcomes): there the -ing word is no verb */
  const HEADN = set('comprehension strategy skill outcome system data process list material group style method level time speed habit task test ability difficulty practice guide tool model set environment experience objective goal rate curve algorithm technique activity session program plan paper assignment aid room machine device disability disorder theory framework approach stage phase step cycle period');
  /* one piece between ; : — as a clause, as a question, or as a heading without a verb */
  function piece(S, R, question) {
    if (S.length > 1 && S[0].k === 'NUM' && !S[0].word && /^\d{1,2}(\.\d+)*$/.test(S[0].t) && /^[A-Z]/.test(S[1].t)) {       // "2 Method": the number of a heading stays a number
      S[0].used = true;
      const r = piece(S.slice(1), R, question), no = S[0].t + ' ';
      return r == null ? { s: no + glossSeq(S.slice(1), R), rough: true } : typeof r === 'string' ? no + r : { s: no + r.s, rough: true };
    }
    if (question && S.length > 2 && /^(BE|MODAL|DO|HAVE)$/.test(S[0].k) && !S[0].moved) {              // Is the model accurate? → the model is accurate + 는가
      const P0 = parser(S); let S2 = null;
      if (S[1].k === 'EX') S2 = [S[1], S[0]].concat(S.slice(2));
      else if (P0.npStart(1)) { const r0 = P0.parseNP(1, { subj: true }); if (r0 && r0.end < S.length) S2 = S.slice(1, r0.end).concat([S[0]], S.slice(r0.end)); }
      if (S2) { S[0].moved = true; const r = piece(S2, R, true); if (r != null) return r; }
    }
    for (let attempt = 0; attempt < 3; attempt++) {
      const P = parser(S), n = S.length;
      const rest = i => { while (i < n && S[i].k === 'PUNCT') i++; return i; };
      const hasFin = S.some((t, i) => P.finV(i));
      if (question && S[0].k === 'WH' && hasFin) {
        if (S[0].l === 'what' && S[1] && S[1].k === 'BE' && P.npStart(2)) { const r = P.parseNP(2, { subj: true }); if (r && rest(r.end) >= n) { const s = R.rNP(r.np); return s + J(s, '란') + ' 무엇인가'; } }
        const r = wh(P, S); if (r && rest(r.end) >= n) return R.rWh(r.node, { mode: 'q', q: true });
      }
      if (hasFin) {
        const r = P.parseClause(0, { top: true });
        if (r && rest(r.end) >= n) {
          const isPl = t => !!t && t.l === 'please', please = r.cl.imp && (r.cl.lead.some(x => isPl(x.tok)) || r.cl.vg.advs.some(isPl));
          if (please) { S.forEach(t => { if (isPl(t)) t.used = true; }); r.cl.lead = r.cl.lead.filter(x => !isPl(x.tok)); r.cl.vg.advs = r.cl.vg.advs.filter(t => !isPl(t)); }
          return R.rCl(r.cl, question ? 'q' : r.cl.imp ? (please ? 'impP' : 'imp') : 'fin');
        }
        if (r && r.end > 0 && attempt === 2) { const tail = S.slice(rest(r.end)); let t2 = null; try { t2 = tail.length ? piece(tail, R, false) : ''; } catch (e) { t2 = null; } const s2 = t2 == null ? glossSeq(tail, R) : t2.rough ? t2.s : t2; return { s: R.rCl(r.cl, 'fin') + ' ' + s2, rough: true }; }
      } else {
        /* no finite verb: a heading or a list */
        const t0 = S[0], gi = t0.k === 'N' && t0.c && t0.c.V ? t0.c.V.find(x => x.form === 'ing') : null;
        if (gi && S[1] && S[1].k === 'N' && !HEADN.has(S[1].lemma || S[1].l) && verb(gi.lemma)) {          // Reading Language in Layers → 층에서 언어를 읽기
          const keep = { k: t0.k, lemma: t0.lemma, ko: t0.ko };
          Object.assign(t0, { k: 'V', lemma: gi.lemma, form: 'ing', nf: true, ger: true });
          const r = P.parsePart(0, {}); if (r && rest(r.end) >= n) return R.rCl(r.cl, 'gi');
          Object.assign(t0, keep, { form: undefined, nf: false, ger: false });
        }
        if (S[0].k === 'V' && S[0].form === 'ing') { const r = P.parsePart(0, {}); if (r && rest(r.end) >= n) return R.rCl(r.cl, 'gi'); }
        if (P.npStart(0)) { const r = P.parseNP(0, { subj: true }); if (r && rest(r.end) >= n) return R.rNP(r.np); }
        if (S[0].k === 'PREP') { const r = P.parsePP(0, { subj: true }); if (r && rest(r.end) >= n) return R.rPP(r.pp, false); }
      }
      if (!promoteAmb(S)) break;
    }
    return null;
  }
  function wh(P, S) {
    /* the parser's parseWh is not exported on purpose: a question is the one place that needs it from outside */
    const t = S[0], node = { t: 'wh', w: t.l }; let j = 1, r;
    if (t.whdet) { const q = P.parseNP(1, { noConj: true }); if (q) { node.np = q.np; j = q.end; } }
    if (P.startsVP(j) && (t.l === 'what' || t.l === 'who' || t.l === 'which' || node.np)) { r = P.parseClause(j, { noSubj: true, emb: true }); node.gap = 'subj'; }
    else { r = P.parseClause(j, { emb: true }); node.gap = /^(what|who|whom|which)$/.test(t.l) || node.np ? 'obj' : 'none'; }
    if (!r) return null;
    node.cl = r.cl; return { node, end: r.end };
  }
  /* the piece could not be read with the verbs chosen: take the most verb-like word that was read as a noun */
  function promoteAmb(S) {
    let best = -1, bs = -99;
    S.forEach((t, i) => {
      if (!t.amb || !t.c || !t.c.V) return;
      const p = S[i - 1], q = S[i + 1]; let s = 0;
      if (p && /^(DET|POSS|GEN|PREP|A|NUM|VA)$/.test(p.k)) s -= 6;
      if (p && (p.k === 'N' || p.k === 'PRON')) s += 1;
      if (q && /^(DET|POSS|PRON|TO|COMP|WH|PREP|NUM|NEG|SC|D|A|VA)$/.test(q.k)) s += 2;
      if (q && /^(BE|MODAL|HAVE|DO)$/.test(q.k)) s -= 4;
      const r = t.c.V[0]; s += VPRI.has(r.lemma) ? 2 : NPRI.has(r.lemma) ? -2 : 0;
      if (s > bs) { bs = s; best = i; }
    });
    if (best < 0 || bs < -3) return false;
    const t = S[best], vs = t.c.V, r = vs.find(x => x.form === 's') || vs.find(x => x.form === 'base') || vs.find(x => x.form === 'past') || vs.find(x => x.form === 'ed') || vs[0];
    t.k = 'V'; t.lemma = r.lemma; t.form = r.form === 'ed' ? 'past' : r.form; t.amb = false; t.nf = false; t.unk = !!r.unk;
    return true;
  }
  /* the fallback: phrase by phrase in the English order */
  function glossSeq(S, R) {
    const P = parser(S), n = S.length, out = []; let i = 0;
    for (let g = 0; g < 200 && i < n; g++) {
      const t = S[i], k = t.k;
      if (k === 'PUNCT') { if (t.t === ',') out.push(','); i++; continue; }
      if (k === 'PREP') { const r = P.parsePP(i, {}); if (r && r.end > i) { out.push(R.rPP(r.pp, false)); i = r.end; continue; } }
      if (P.npStart(i)) { const r = P.parseNP(i, {}); if (r && r.end > i) { out.push(R.rNP(r.np)); i = r.end; continue; } }
      if (k === 'V' || k === 'HAVE' || k === 'DO') { const e = verb(t.lemma || t.l); let p = e ? pred(e.tr, e.adj ? 'a' : 'v') : { pre: '', stem: (t.lemma || t.t) + '하', cls: 'v' }; if (t.pass && e) p = pred(e.pass || passiveOf(e.tr)); if (t.form === 'past') p.past = true; out.push(t.form === 'ing' ? F.adn(p) : F.fin(p)); i++; continue; }
      if (k === 'A' || k === 'VA') { out.push(R.attrA(t)); i++; continue; }
      if (k === 'D') { const s = R.advK(t); if (s) out.push(s); i++; continue; }
      if (k === 'CC') { out.push(CCK[t.l] || ''); i++; continue; }
      if (k === 'SC') { out.push(SCK[t.sc] || t.t); i++; continue; }
      if (k === 'NEG') { out.push('않다'); i++; continue; }
      if (k === 'BE') { out.push('이다'); i++; continue; }
      if (k === 'MODAL' || k === 'TO' || k === 'COMP' || k === 'REL' || k === 'EX' || k === 'GEN') { i++; continue; }
      if (k === 'WH') { out.push(WHK[t.l] || t.t); i++; continue; }
      out.push(t.ko != null ? t.ko : t.t); i++;
    }
    return out.filter(Boolean).join(' ');
  }
  const POSK = { N: '명사', V: '동사', A: '형용사', D: '부사' };
  /* dictionary lines for one word: [{ pos, lemma, ko }] */
  function gloss(word) {
    const l = String(word || '').toLowerCase().replace(/[^a-z'\-.]/g, ''), out = [];
    if (!l) return out;
    const n = nounOf(l), v = verbOf(l), a = adjOf(l), d = advOf(l);
    if (n) out.push({ pos: POSK.N, lemma: n.lemma, ko: n.ko });
    const seen = {};
    v.forEach(x => { if (seen[x.lemma]) return; seen[x.lemma] = 1; const e = verb(x.lemma); if (e) out.push({ pos: POSK.V, lemma: x.lemma, ko: e.intr !== e.tr ? e.intr + ' · ' + e.tr : e.tr }); });
    if (a && a.ko) out.push({ pos: POSK.A, lemma: a.lemma, ko: a.ko });
    if (d && d.ko) out.push({ pos: POSK.D, lemma: d.lemma, ko: d.ko });
    if (!out.length) { if (PREPS[l]) out.push({ pos: '전치사', lemma: l, ko: fillJ('것', PREPS[l][0]).trim() }); else if (PRON[l]) out.push({ pos: '대명사', lemma: l, ko: PRON[l] }); else if (SCS[l]) out.push({ pos: '접속사', lemma: l, ko: SCK[SCS[l]] || '' }); }
    return out.filter(x => x.ko);
  }
  G.LVTranslate = {
    version: '1', source: 'en', target: 'ko',
    size: NL.size + VL.size + AL.size + DL.size,
    sentence: (text, hint) => translate(text, hint).ko,
    detail: translate,
    gloss,
    _: { tokenize, merge, cand, resolve, parser, pred, F, AUX, eo, under, J, endJong }
  };
});
