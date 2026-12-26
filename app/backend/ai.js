/* LinguaVec Web — backend/ai.js
 * The AI routes: prompts and result checks, independent of where the model runs.
 *
 *   LVAi.make(askJSON, askText) → { analyze, translate, glossary, precise, gloss, ask, summarize, units }
 *     askJSON(prompt, {modelTier: 'quick'|'default', cache}) → parsed JSON value
 *     askText(prompt, {onText, cache})                        → string
 *
 * Two backends use it with their own transport: the artifact (backend/service.js, Claude through claude.ai)
 * and the web edition (gas/web.js, the reader's own ChatGPT / Claude / Gemini key).
 */
LV_FILE('backend/ai.js', function (G) {
  'use strict';
  const LANGS = { ko: '한국어', en: 'English', ja: '日本語', zh: '中文(简体)', es: 'Español', fr: 'Français', de: 'Deutsch' };
  const L = t => LANGS[t] || t;
  const err = (code, message) => Object.assign(new Error(message), { code });

  /* ---------- precise unit analysis: checks on what the model returned ---------- */
  const POS_EN = new Set('NOUN PROPN VERB AUX ADJ ADV ADP DET PRON CCONJ SCONJ PART NUM INTJ PUNCT SYM X'.split(' '));
  const POS_KO = new Set('명사 대명사 수사 동사 형용사 관형사 부사 접속사 감탄사 서술격 관형형 부호'.split(' '));
  const CL = new Set(['main', 'subordinate', 'relative', 'coordinate', 'noun', 'adverbial', 'quote']);
  const PH = new Set(['NP', 'VP', 'PP', 'ADJP', 'ADVP']);
  const ROLES = new Set(['S', 'V', 'O', 'C', 'A', 'M', '']);
  const int = v => (typeof v === 'number' && isFinite(v) ? Math.round(v) : typeof v === 'string' && /^\d+$/.test(v) ? +v : NaN);
  // "읽/VV 었/EP 다/EF": the pieces must spell the token exactly, otherwise the split is dropped
  function morphOk(token, str) {
    if (typeof str !== 'string' || !str.trim()) return '';
    const parts = str.trim().split(/\s+/), out = [];
    let joined = '';
    for (const p of parts) {
      const at = p.lastIndexOf('/'); if (at < 1 || at === p.length - 1) return '';
      const t = p.slice(0, at), tag = p.slice(at + 1).toUpperCase();
      if (!/^[A-Z]+(\+[A-Z]+)*$/.test(tag)) return '';
      joined += t; out.push(t + '/' + tag);
    }
    return joined === token ? out.join(' ') : '';
  }
  /* one sentence of the answer → { id, w:[[pos, lemma, morphs] | null …], c:[[type, from, to] …] | null, p:[[type, role, from, to] …] | null }
     (indices inclusive). null parts mean "keep the built-in analysis there". Returns null when the answer cannot be trusted. */
  function checkUnits(sent, raw) {
    if (!raw || !Array.isArray(raw.w)) return null;
    const n = sent.tokens.length, ko = sent.lang === 'ko', posSet = ko ? POS_KO : POS_EN;
    const rows = raw.w.filter(Array.isArray);
    const w = new Array(n).fill(null);
    let hit = 0;
    if (rows.length === n) {
      rows.forEach((r, i) => { w[i] = r; if (String(r[0]) === sent.tokens[i]) hit++; });
      if (hit < n * 0.8) return null;                       // the model changed the tokens: do not guess
    } else {                                                 // a token was skipped or added: line up by spelling
      let j = 0;
      sent.tokens.forEach((t, i) => { for (let k = j; k < Math.min(rows.length, j + 4); k++) if (String(rows[k][0]) === t) { w[i] = rows[k]; j = k + 1; hit++; break; } });
      if (hit < n * 0.8) return null;
    }
    const exact = rows.length === n;                         // index lists below are only safe when no token moved
    const words = w.map((r, i) => {
      if (!r) return null;
      let pos = String(r[1] == null ? '' : r[1]).trim(); if (!ko) pos = pos.toUpperCase();
      if (!posSet.has(pos)) pos = '';
      const lemma = typeof r[2] === 'string' ? r[2].trim().slice(0, 60) : '';
      return [pos, lemma, morphOk(sent.tokens[i], r[3])];
    });
    let c = null, p = null;
    if (exact && Array.isArray(raw.c)) {
      const segs = raw.c.filter(Array.isArray).map(x => [String(x[0]), int(x[1]), int(x[2])]).filter(x => CL.has(x[0]) && x[1] >= 0 && x[2] >= x[1] && x[2] < n).sort((a, b) => a[1] - b[1]);
      let ok = segs.length > 0, at = 0;
      segs.forEach(sg => { if (sg[1] > at) sg[1] = at; if (sg[1] !== at) ok = false; at = sg[2] + 1; });   // small gaps are closed; overlaps are not accepted
      if (ok) { segs[segs.length - 1][2] = n - 1; c = segs; }
    }
    if (exact && Array.isArray(raw.p)) {
      const segOf = i => (c ? c.findIndex(sg => i >= sg[1] && i <= sg[2]) : 0);
      const list = raw.p.filter(Array.isArray).map(x => [String(x[0]).toUpperCase(), String(x[1] == null ? '' : x[1]).toUpperCase(), int(x[2]), int(x[3])])
        .filter(x => PH.has(x[0]) && ROLES.has(x[1]) && x[2] >= 0 && x[3] >= x[2] && x[3] < n).sort((a, b) => a[2] - b[2]);
      const out = []; let end = -1;
      list.forEach(x => { if (x[2] <= end) return; if (segOf(x[2]) !== segOf(x[3])) return; out.push(x); end = x[3]; });
      if (out.length) p = out;
    }
    return { id: sent.id, w: words, c, p };
  }

  function make(askJSON, askText) {
    return {
      analyze: ({ sentence, lang }) => askJSON(
`You are a linguistics tutor helping a Korean reader read an academic text closely.
Analyze this ${lang === 'ko' ? 'Korean' : 'English'} sentence. Return ONLY JSON:
{"tokens":[{"t":surface,"lemma":..,"pos":UPOS tag (NOUN,VERB,ADJ,ADV,ADP,DET,PRON,AUX,CCONJ,SCONJ,PART,NUM,PROPN,PUNCT) ${lang === 'ko' ? '— for Korean split each eojeol into morphemes and use 한국어 품사 names (명사,동사,형용사,부사,관형사,조사,어미,접사,부호)' : ''},"role":one of subject|predicate|object|complement|adverbial|modifier|null,"gloss":short Korean meaning}],
 "clauses":[{"text":..,"type":"main"|"subordinate"|"relative"|"coordinate"|"noun"|"adverbial"|"quote","function":Korean explanation of what this clause does}],
 "pattern":sentence pattern like "S-V-O" or Korean 문형,
 "skeleton":the core sentence with modifiers removed,
 "explain":2-4 Korean sentences explaining the structure and how to read it,
 "hard":[{"t":difficult word or phrase,"meaning":Korean}]}
Sentence: ${JSON.stringify(sentence)}`, { modelTier: 'default' }),

      /* precise unit analysis (정밀분석): the same tokens the reader shows, re-tagged by the model.
         sentences: [{id, lang, text, tokens[]}] → [{id, w, c, p}] (see checkUnits); a sentence the model got wrong is left out. */
      units: async ({ sentences }) => {
        const list = (sentences || []).filter(s => s && Array.isArray(s.tokens) && s.tokens.length);
        if (!list.length) return [];
        const r = await askJSON(
`You are an expert in Korean and English grammar. Analyse each sentence below for a close-reading tool that colours words by part of speech, sentence role, clause and phrase.
Every sentence is already split into numbered tokens ("0:Readers 1:annotate ..."). Keep exactly these tokens: one entry per token, same order, same spelling. Indices in your answer are these token numbers.

Return ONLY JSON: {"sentences":[{"id":..,"w":[..],"c":[..],"p":[..]}]} with one object per input sentence and the same ids.

"w": one array per token: [token, POS, lemma, morphemes]
- English token: POS is a UPOS tag (NOUN PROPN VERB AUX ADJ ADV ADP DET PRON CCONJ SCONJ PART NUM INTJ PUNCT SYM X). lemma is the dictionary form in lower case. morphemes is "" unless the word has clear parts; then give pieces that spell the token exactly, separated by spaces, each tagged PRE (prefix), ROOT, SUF (derivational suffix) or INFL (inflection): "un/PRE break/ROOT able/SUF", "stud/ROOT ies/INFL", "walk/ROOT ed/INFL".
- Korean token (어절): POS is the class of the whole 어절 by its head, one of 명사 대명사 수사 동사 형용사 관형사 부사 접속사 감탄사 서술격 관형형 부호. Use 서술격 for 체언+이다 (학생이다, 것이다), 관형형 for a verb or adjective in its adnominal form (어려운, 읽은, 연구하는, 대한), 접속사 for 접속 부사 (그러나, 따라서, 또한). lemma is the dictionary form of the head (용언은 "-다" 꼴, 체언은 조사를 뗀 꼴). morphemes are surface pieces that spell the token exactly, separated by spaces, each with a Sejong tag (NNG NNP NNB NP NR VV VA VX VCP VCN MM MAG MAJ IC JKS JKC JKG JKO JKB JKV JKQ JX JC EP EF EC ETN ETM XPN XSN XSV XSA XR SF SP SS SE SO SW SL SH SN): "연구/NNG 를/JKO", "읽/VV 었/EP 다/EF", "분석/NNG 하/XSV 였/EP 다/EF". When morphemes are fused in one syllable, keep the syllable whole and join its tags with "+": "했/VV+EP 다/EF", "어려운/VA+ETM", "간/VV+ETM".
- Punctuation token: [token, "PUNCT" or "부호", "", ""].

"c": clause segments [type, first index, last index], in order, covering every token exactly once. type is main, coordinate (대등절), subordinate (종속절: -어서·-면 clauses; English because/when/if clauses), relative (관계절·관형절), noun (명사절: -기·-음 clauses; English that/whether/wh- clauses used as a noun), adverbial (Korean 부사절: -도록·-게·없이 clauses) or quote (Korean 인용절: -다고·-라고 clauses). A clause interrupted by an embedded clause appears as two segments of its type. A sentence with one clause has one main segment.

"p": sentence constituents [type, role, first index, last index], in order, not overlapping, each inside one clause segment. type is NP, VP, PP, ADJP or ADVP. role is S (subject 주어), V (predicate 서술어), O (object 목적어), C (complement 보어), A (adverbial 부사어), M (modifier 관형어) or "".
- English: one phrase per constituent of its clause: the subject noun phrase with its determiners, adjectives and of-phrases; the whole verb group; each object, complement and adverbial.
- Korean: one phrase per 문장성분, usually one 어절; join 본용언+보조용언 (읽고 있다) and an unmodified compound noun phrase. A 관형어 is its own phrase with role M.
- Leave punctuation and conjunctions that belong to no constituent out of "p".

Sentences:
${JSON.stringify(list.map(s => ({ id: s.id, lang: s.lang === 'ko' ? 'ko' : 'en', text: s.text, tokens: s.tokens.map((t, i) => i + ':' + t).join(' ') })))}`, { modelTier: 'default', cache: true });
        const arr = r && Array.isArray(r.sentences) ? r.sentences : Array.isArray(r) ? r : null;
        if (!arr) throw err('ai_error', '정밀분석 응답 형식 오류');
        const out = [];
        list.forEach((s, i) => {
          const raw = arr.find(x => x && String(x.id) === String(s.id)) || (arr.length === list.length ? arr[i] : null);
          const ok = checkUnits(s, raw); if (ok) out.push(ok);
        });
        return out;
      },

      translate: async ({ texts, target }) => {
        const r = await askJSON(
`Translate each item into natural, faithful ${L(target)} for an academic reader. Keep technical terms accurate; keep numbering and citations.
Return ONLY a JSON array of strings, same length and order as the input.
Input: ${JSON.stringify(texts)}`, { modelTier: texts.join('').length > 3000 ? 'default' : 'quick' });
        const a = Array.isArray(r) ? r : r && Array.isArray(r.translations) ? r.translations : null;
        if (!a) throw err('ai_error', '번역 형식 오류');
        return a.map(x => String(x == null ? '' : x));
      },

      /* precise translation, step 1: a term glossary for the whole document, so every paragraph uses the same words */
      glossary: async ({ text, target }) => {
        const r = await askJSON(
`You are a professional academic translator preparing to translate the document below into ${L(target)}.
Read it and build a glossary of its key technical terms, recurring concepts, names and abbreviations (at most 40), each with the ${L(target)} rendering you will use consistently. Prefer the standard term used in ${L(target)} scholarship; keep proper names and well-known abbreviations as they are, adding the original in parentheses only where readers need it.
Also describe in one short ${L(target)} sentence the register/style the translation should keep.
Return ONLY JSON: {"terms":[{"src":original term,"tr":${L(target)} rendering,"note":short note or ""}],"style":..}
Document:
"""${text}"""`, { modelTier: 'default' });
        return { terms: Array.isArray(r && r.terms) ? r.terms.filter(x => x && x.src).map(x => ({ src: String(x.src), tr: String(x.tr || ''), note: String(x.note || '') })) : [], style: String((r && r.style) || '') };
      },
      /* precise translation, step 2: whole paragraphs at a time with the glossary and the preceding context; one output per sentence */
      precise: async ({ paras, target, glossary, style, before }) => {
        const r = await askJSON(
`You are a meticulous professional translator of academic writing. Translate the paragraphs below into ${L(target)}.
Quality rules:
- Be faithful: keep every claim, hedge, number, citation, symbol and cross-reference exactly; add nothing, omit nothing.
- Read each whole paragraph first, then write fluent, natural ${L(target)} prose that reads as if originally written by an expert, connecting sentences smoothly.
- Use the glossary renderings consistently. Keep terminology identical across sentences.
- Register: ${style || 'formal academic'}.
- Headings stay short heading-style phrases.
- A paragraph marked "table" holds a figure's or table's caption, cell texts and note: translate each item on its own (cells as short labels), never join items.
Alignment: return exactly one translated string for every input sentence, in the same order, so the result can be shown under each sentence. Do not merge or split sentences across the boundary.
Glossary: ${JSON.stringify((glossary || []).map(g => [g.src, g.tr]))}
${before ? `Previous paragraph (context only, already translated): ${JSON.stringify(before)}\n` : ''}Paragraphs (each has its sentences): ${JSON.stringify(paras.map(p => (p.heading ? { heading: true, sentences: p.sents } : p.table ? { table: true, sentences: p.sents } : { sentences: p.sents })))}
Return ONLY JSON: {"paragraphs":[[translated sentence, ...], ...]} with the same number of paragraphs and sentences as the input.`, { modelTier: 'default' });
        const out = r && Array.isArray(r.paragraphs) ? r.paragraphs : Array.isArray(r) ? r : null;
        if (!out) throw err('ai_error', '정밀 번역 형식 오류');
        return paras.map((p, i) => p.sents.map((_, j) => String((out[i] && out[i][j]) == null ? '' : out[i][j])));
      },

      gloss: ({ word, sentence, target }) => askJSON(
`Dictionary entry for the word ${JSON.stringify(word)} as used in this sentence: ${JSON.stringify(sentence)}.
Explain in ${L(target || 'ko')}. Return ONLY JSON: {"lemma":..,"pos":..,"meaning":meaning in this context,"other":[up to 3 other common meanings],"note":usage/collocation note in one sentence,"ipa":IPA or null}`, { modelTier: 'quick', cache: true }),

      ask: ({ question, context, target }, onText) => askText(
`You help a reader understand a text. Answer in ${L(target || 'ko')}, concisely, citing the exact wording from the passage when useful. Use plain text, short paragraphs or "-" bullets.
Passage:
"""${context}"""
Question: ${question}`, { onText, cache: false }),

      summarize: ({ text, target }, onText) => askText(
`Summarize this passage for a reader in ${L(target || 'ko')}. First one line with the main claim, then 3-5 "-" bullets for the supporting points, then one line "핵심 용어:" with key terms. Plain text only.
"""${text.slice(0, 24000)}"""`, { onText }),
    };
  }

  G.LVAi = { make, LANGS, checkUnits };
});
