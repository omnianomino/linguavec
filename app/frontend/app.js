/* LinguaVec Web — frontend/app.js
 * Reader UI. Talks to the backend only through LV.api(route, payload).
 */
LV_FILE('frontend/app.js', function () {
  'use strict';
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const api = (r, p, on) => LV.api(r, p, on);
  /* Texts that depend on where the app runs. Default: the artifact inside claude.ai (Claude + the Drive connector).
     The web edition (Apps Script) replaces them through LV.text and adds its own dialogs through LV.ui. */
  const TXT = {
    ai: 'Claude',
    aiOn: 'Claude 분석·번역 사용 가능',
    aiOff: 'Claude를 쓰려면 claude.ai에서 여세요',
    aiNeed: '이 기능은 claude.ai에서 열었을 때 연결된 Claude로 동작합니다.',
    aiHelp: '<p>분석·번역·질문 기능은 claude.ai에서 이 아티팩트를 열었을 때 Claude를 통해 동작합니다. 지금은 규칙 기반 자동 분석(품사·문장성분·절·유사도)과 기본 번역(영어 → 한국어 직역 초안)을 쓸 수 있습니다.</p>',
    dlOff: '내려받기는 claude.ai에서 이 아티팩트를 열었을 때 쓸 수 있습니다.',
    driveOff: 'Google Drive는 claude.ai에서 이 아티팩트를 열었을 때 쓸 수 있습니다.',
    driveMissing: 'claude.ai 설정 → 커넥터에서 Google Drive를 추가하세요.',
    driveListOff: 'Google Drive는 claude.ai에서 이 아티팩트를 열었을 때 사용할 수 있습니다. 지금은 내 컴퓨터의 파일을 여세요.',
    driveSaveOff: 'Google Drive는 claude.ai에서 이 아티팩트를 열었을 때 쓸 수 있습니다. 지금 작업은 이 브라우저에 자동 보관됩니다.',
    driveIdle: 'Google Drive는 연결하지 않아도 됩니다. 연결하면 문서와 노트를 Drive 폴더에 보관하고 다른 기기에서 이어서 볼 수 있습니다.',
    driveNeed: 'Google Drive가 연결되어 있지 않습니다. 위쪽 Drive 표시를 눌러 연결하세요.',
    driveChip: { ready: 'Google Drive 연결됨', idle: 'Google Drive 연결 안 함 — 눌러서 연결', reauth: 'Google Drive 다시 로그인 필요', missing: 'Google Drive 커넥터를 추가하세요', off: 'claude.ai에서 열면 Drive를 쓸 수 있습니다', unknown: '처음 사용할 때 권한을 묻습니다' },
    driveOk: 'Google Drive 폴더에 연결됨',
    trNeed: 'claude.ai에서 열어 번역한 뒤 내보내세요.',
    trHow: 'AI 번역은 claude.ai에서 이 아티팩트를 열면 Claude가 합니다.',
    aiBtn: 'AI 연결 보기',
  };
  const T = k => (LV.text && LV.text[k] != null ? LV.text[k] : TXT[k]);
  const store = {
    get(k, d) { try { const v = localStorage.getItem('lv.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('lv.' + k, JSON.stringify(v)); return true; } catch (e) { return false; /* storage full or unavailable */ } },
  };

  const POS_KO = { NOUN: '명사', PROPN: '고유명사', VERB: '동사', AUX: '조동사', ADJ: '형용사', ADV: '부사', ADP: '전치사', DET: '한정사', PRON: '대명사', CCONJ: '등위접속사', SCONJ: '종속접속사', PART: '불변화사', NUM: '수사', INTJ: '감탄사', PUNCT: '부호', SYM: '기호', X: '기타' };
  const ROLE_KO = { subject: '주어', predicate: '서술어', object: '목적어', complement: '보어', adverbial: '부사어', modifier: '수식어' };
  const CL_KO = { main: '주절', subordinate: '종속절', relative: '관계·관형절', coordinate: '대등절', noun: '명사절', adverbial: '부사절', quote: '인용절' };
  /* 보기 categories, by the grammar they follow (기준): 한국어 학교 문법 or 영어 문법. Each: key · name · colour · a short
     definition (shown when the pointer rests on it). The reader marks every word with its key under both (data-kc · data-ec,
     data-kr · data-er, and its phrase data-pk · data-pe), so switching the 기준 only rewrites the colour rules. Words of the
     other language take the nearest category of the chosen grammar, or none. */
  const CDEF = {
    pos: {
      ko: 'noun 명사 c 체언. 사람·사물·개념의 이름 (기계, 숙련)|pron 대명사 c 체언. 이름 대신 가리키는 말 (이것, 우리)|num 수사 c 체언. 수량·순서 (하나, 셋째)|verb 동사 c 용언. 움직임을 나타내며 활용함, 어미까지 (배워야, 내린다)|adj 형용사 c 용언. 성질·상태를 나타내며 활용함 (새로운, 많은)|det 관형사 c 수식언. 체언 앞에서 꾸미며 모양이 바뀌지 않음 (그, 세, 사회적)|adv 부사 c 수식언. 용언·문장을 꾸밈, 접속 부사 포함 (여전히, 그러나)|josa 조사 c 관계언. 체언 뒤에 붙어 관계를 나타내거나 뜻을 더함 (가, 를, 의, 은)|intj 감탄사 c 독립언. 느낌·부름·대답 (아, 네)',
      en: 'noun 명사 c Noun. 사람·사물·개념의 이름 (machine, data)|pron 대명사 c Pronoun. 명사를 대신함 (it, they, which)|verb 동사 c Verb. 동작·상태를 서술함 (learn, change)|aux 조동사 c Auxiliary. 본동사에 시제·가능·의무를 더함 (can, will, have)|adj 형용사 c Adjective. 명사를 꾸미거나 보어가 됨 (skilled, important)|adv 부사 c Adverb. 동사·형용사·문장을 꾸밈 (still, carefully)|adp 전치사 c Preposition. 명사 앞에서 관계를 나타냄 (from, of, in)|conj 접속사 c Conjunction. 단어·구·절을 이음 (and, but, because)|det 한정사 c Determiner. 명사의 범위를 정함, 관사 포함 (the, a, this)|num 수사 c Numeral. 수·순서 (two, 2026)|intj 감탄사 c Interjection. 느낌·반응 (oh, well)',
    },
    role: {
      ko: 'subject 주어 r 주성분. 서술의 주체, 누가·무엇이 (기계가, 장인은)|predicate 서술어 r 주성분. 주어를 풀이함, 어찌하다·어떠하다·무엇이다 (배워야 했다)|object 목적어 r 주성분. 동작의 대상, 무엇을 (기술을)|complement 보어 r 주성분. 되다·아니다 앞에서 뜻을 채움 (학생이 되다)|modifier 관형어 r 부속 성분. 체언을 꾸밈 (사람의, 새로운)|adverbial 부사어 r 부속 성분. 용언·문장을 꾸밈 (여전히, 환경에서)|independent 독립어 r 독립 성분. 다른 성분과 직접 관계없이 홀로 쓰임 (아, 철수야)',
      en: 'subject 주어 (S) r 동작·상태의 주체 (Machines, craftsmen)|predicate 동사 (V) r 주어의 동작·상태를 서술함 (change, judge)|object 목적어 (O) r 동사의 동작을 받음 (decisions, the quality)|complement 보어 (C) r 주어·목적어를 보충함 (She is a teacher)|adverbial 수식어 (M) r 필수 요소가 아니라 꾸미는 말, 부사구·전치사구 (from data, carefully)',
    },
    phrase: {
      ko: 'NP 명사구 p 명사를 중심으로 두 어절 이상이 모여 명사처럼 쓰임 (사회 연결망 이론은)|VP 동사구 p 본용언과 보조 용언 등이 모여 서술함 (할 수 있었다)|ADJP 관형사구 p 체언을 꾸미는 말의 덩어리 (아주 새)|ADVP 부사구 p 용언을 꾸미는 말의 덩어리, 영어 전치사구 포함 (아주 빨리, from data)',
      en: 'NP 명사구 (NP) p 명사가 중심, 한정사·형용사가 붙음 (skilled workers)|VP 동사구 (VP) p 조동사와 본동사의 덩어리 (have been learning)|PP 전치사구 (PP) p 전치사 + 명사(구) (from data, of their work)|ADJP 형용사구 (AdjP) p 형용사가 중심 (very important)|ADVP 부사구 (AdvP) p 부사가 중심 (very carefully)',
    },
    clause: {
      ko: 'main 주절 k 문장의 중심이 되는 절, 이어진 문장의 뒤 절|coordinate 대등절 k -고·-며·-지만 등으로 나란히 이어진 앞 절|subordinate 종속절 k -면서·-어서·-면 등으로 이유·조건·때를 더하는 앞 절|relative 관형절 k -ㄴ·-는·-ㄹ로 체언을 꾸미는 안긴 절 (경험이 많은 장인)|noun 명사절 k -기·-음으로 명사처럼 쓰이는 안긴 절 (비가 오기를)|adverbial 부사절 k -게·-도록·없이로 서술어를 꾸미는 안긴 절 (목이 터지게)|quote 인용절 k -다고·-라고로 남의 말·생각을 옮긴 안긴 절 (비가 온다고)',
      en: 'main 주절 k Main clause. 혼자서 문장이 될 수 있는 절|coordinate 등위절 k and·but·or로 대등하게 이어진 절|subordinate 종속절 k because·when·if 등이 이끌어 주절에 기대는 부사절|relative 관계절 k who·which·that으로 명사를 꾸미는 절 (that learn from data)|noun 명사절 k that·whether·what 등이 이끌어 주어·목적어가 되는 절 (that the plan works)',
    },
  };
  // where a category's mark sits in the text, under each 기준 (K = its key)
  const CSEL = { pos: ['[data-kc=K]', '[data-ec=K]'], role: ['.w[data-kr=K]', '.w[data-er=K]'], phrase: ['.xp[data-pk=K]', '.xp[data-pe=K]'], clause: ['.xc[data-t=K]', '.xc[data-t=K]'] };
  const CATS = {};
  Object.entries(CDEF).forEach(([mode, by]) => { CATS[mode] = {}; Object.entries(by).forEach(([lg, str], li) => CATS[mode][lg] = str.split('|').map(x => {
    const [, k, n, v, d] = /^(\S+) (.+?) (\w) (.+)$/.exec(x);
    return { k, n, d, v: `--${v}-${k}`, sel: [CSEL[mode][li].replace('K', k)], extra: k === 'verb' && mode === 'pos' ? 'font-weight:600' : '' };
  })); });
  const tvar = c => c.v.replace(/^--(\w)-/, '--t$1-');   // --c-noun → --tc-noun (text-colour twin)
  // per-category colour: the user's own pick if set, otherwise the palette default (which follows the colour mode)
  const hlOf = (c, st) => st.bg || `var(${c.v})`;
  // 'none': this 범주 keeps the text colour (프리셋)
  const fgOf = (c, st) => st.fg === 'none' ? 'var(--ink)' : st.fg || `var(${tvar(c)})`;
  const FONTS = {
    '': { n: '기본', css: '' },
    serif: { n: '명조', css: 'font-family:"Noto Serif KR",Georgia,serif' },
    sans: { n: '고딕', css: 'font-family:"IBM Plex Sans KR",system-ui,sans-serif' },
    hand: { n: '손글씨', css: 'font-family:"Gaegu","Comic Sans MS",cursive' },
    mono: { n: '고정폭', css: 'font-family:ui-monospace,Consolas,"D2Coding",monospace' },
  };
  // emphasis set: bold / underline / italic, each toggled per category
  const EMS = [{ k: 'b', n: '굵게', s: 'B', css: 'font-weight:700' }, { k: 'u', n: '밑줄', s: 'U', css: 'text-decoration:underline 2px currentColor;text-underline-offset:4px' }, { k: 'i', n: '기울임', s: 'I', css: 'font-style:italic' }];
  const fxOn = k => { if (!S.fx[k]) { S.fx[k] = true; store.set('fx', S.fx); } };   // using a way's control switches that way on
  const emCss = st => S.fx.em ? EMS.filter(e => st[e.k]).map(e => e.css) : [];
  // a legend chip previews exactly how its category will look in the text
  function chipLook(c, st) {
    const bg = hlOf(c, st), fg = fgOf(c, st), f = S.fx.font && st.font && FONTS[st.font] ? ';' + FONTS[st.font].css : '';
    return `background:${S.fx.hl && !(c.line && !st.bg) ? bg : 'var(--paper)'};color:${S.fx.fg && st.fg !== 'none' ? fg : 'var(--ink)'}${S.fx.hl && c.line && !st.bg ? `;text-decoration:underline 2px ${bg};text-underline-offset:3px` : ''}${f}${emCss(st).map(x => ';' + x).join('')}`;
  }
  // live colour picking: restyle while the picker is open, save when it closes
  function legendInput(e) {
    const t = e.target, mode = S.color;
    if (t.dataset.col) {
      const c = catList(mode).find(x => x.k === t.dataset.cat), st = catState(mode, t.dataset.cat);
      st[t.dataset.col] = t.value; if (!st.on) st.on = true; fxOn(t.dataset.col === 'bg' ? 'hl' : 'fg');
      buildCatStyle(); $$(`.lg[data-cat="${c.k}"]`).forEach(chip => chip.style.cssText = chipLook(c, st));
      const ic = t.nextElementSibling; if (ic) ic.style[t.dataset.col === 'bg' ? 'background' : 'color'] = t.value;
      if (e.type === 'change') { store.set('cats', S.cats); paintSyntax(); t.blur(); renderLegend(); }
    } else if (t.dataset.font && e.type === 'change') {
      const st = catState(mode, t.dataset.font); if (t.value) st.font = t.value; else delete st.font; if (!st.on) st.on = true; if (t.value) fxOn('font');
      const box = e.currentTarget && e.currentTarget.querySelector ? e.currentTarget : $('#legend');
      store.set('cats', S.cats); buildCatStyle(); t.blur(); renderLegend(); const again = box.querySelector(`[data-font="${t.dataset.font}"]`); again && again.focus();
    }
  }
  // resolve a palette variable (which may be light-dark()) to #rrggbb for <input type=color>
  function toHex(cssColor) {
    const e = document.createElement('i'); e.style.color = cssColor; e.style.display = 'none'; document.body.appendChild(e);
    const m = (getComputedStyle(e).color.match(/[\d.]+/g) || [0, 0, 0]).slice(0, 3); e.remove();
    return '#' + m.map(x => Math.round(+x).toString(16).padStart(2, '0')).join('');
  }
  const catState = (mode, k) => ((S.cats[mode] = S.cats[mode] || {})[k] = S.cats[mode][k] || { on: true, size: 100 });
  // the grammar the colours follow: the reader's pick, else the language most of the document is in
  let langMemo = null;
  function docLang() {
    if (!S.doc) return 'ko';
    if (!langMemo || langMemo[0] !== S.doc) { const n = S.doc.sentences.filter(s => s.lang === 'en').length; langMemo = [S.doc, n > S.doc.sentences.length / 2 ? 'en' : 'ko']; }
    return langMemo[1];
  }
  const std = () => S.std || docLang();
  const catList = (mode = S.color) => CATS[mode] ? CATS[mode][std()] : null;
  // when the grammar changes (a 기준 tap, or a document in the other language), categories only the new grammar has
  // follow the pick: on if everything was on, off if only a few were picked — so 명사만 stays 명사만
  let catStd = null;
  function syncCats() {
    const now = std();
    if (catStd && catStd !== now) Object.keys(CATS).forEach(m => {
      const was = CATS[m][catStd], all = was.every(c => catState(m, c.k).on), l = CATS[m][now];
      l.forEach(c => { if (!was.some(o => o.k === c.k)) catState(m, c.k).on = all; });
      if (!l.some(c => catState(m, c.k).on)) l.forEach(c => catState(m, c.k).on = true);
    });
    catStd = now;
  }
  function buildCatStyle() {
    syncCats(); const css = [];
    Object.keys(CATS).forEach(mode => catList(mode).forEach(c => {
      const st = catState(mode, c.k);
      if (!st.on) return;
      // 표시 is for 품사 and 성분 (구 · 절 categories only name the nodes of the 구문 트리)
      if (mode === 'phrase' || mode === 'clause') return;
      // four independent ways to show a category: highlight, text colour, text size, typeface
      const decl = [], bg = hlOf(c, st), fg = fgOf(c, st);
      if (S.fx.hl) decl.push(c.line && !st.bg ? `text-decoration:underline 2px ${bg};text-underline-offset:4px` : `background:${bg}`);
      const nf = st.fg === 'none';
      if (S.fx.fg && !nf) decl.push(`color:${fg}`);
      if (c.extra && (S.fx.hl || (S.fx.fg && !nf)) && !(S.fx.font && st.font)) decl.push(c.extra);
      if (S.fx.size && st.size !== 100) decl.push(`font-size:${st.size / 100}em`);
      if (S.fx.font && st.font && FONTS[st.font]) decl.push(FONTS[st.font].css);
      decl.push(...emCss(st));
      if (decl.length) css.push(c.sel.map(s => `.c-${mode} ${s}`).join(',') + '{' + decl.join(';') + '}');
    }));
    $('#catStyle').textContent = css.join('\n');
  }
  const UNIT_KO = { doc: '글', para: '문단', sent: '문장', clause: '절', phrase: '구', word: '단어', morph: '형태소' };

  // Every start opens the same calm screen (the user's choice, 2026-12-15): 분석 문단 · 보기 없음 (so 표시 is idle) · 구문 off ·
  // 집중 / 번역 병기 off · only the reading toolbar on screen. What is picked while reading still applies until the page is closed;
  // colours, letter size, theme and translation settings are still remembered, and so is 페이지 넘김 (the user's choice, 2026-12-18).
  const S = {
    proj: null, doc: null, status: {},
    unit: 'para', color: 'none', std: null, sim: false,
    fs: store.get('fs', 19), target: store.get('target', 'ko'),
    focus: false, full: false, fit: store.get('fit', 'tall') === 'wide' ? 'wide' : 'tall', paged: store.get('paged', false), showTr: false, showFig: store.get('showFig', true), tab: 'analysis', cur: { sid: null, wi: null, pid: null }, kw: null, busy: {},
    ui: { lib: false, tools: true, insp: false },
    mode: store.get('mode', 'white'), cats: store.get('cats', {}),
    fx: Object.assign({ hl: true, fg: false, size: false, font: false, em: false }, store.get('fx', {})), tune: store.get('tune', false),   // 세부 조정 starts folded: one tap shows the colour, size and type tools
    trSize: store.get('trSize', 80),
    fold: store.get('fold', {}),   // panel cards folded to their header, by section ('unit', 'syn', 'word', 'roles', 'ai', or a card's title)
    // 겹쳐 보기 (in the 분석 menu), laid over the chosen 보기 in its colours: 'off' | 'phrase' 구 구조 | 'tree' 성분 계층 | 'attn' 어텐션
    syn: 'off',
    par: false,   // 병렬 구조, a part of 문장성분: numbers every 절 · 성분 · 구 joined as equals, coloured by height in the 구문 트리; not kept between visits
    tl: false,    // 구문 트리 선 (L), under any 보기: a 5 px line over each sentence, in the 병렬 lines' track, in the colour of each word's height in the 구문 트리; not kept between visits
    tw: store.get('tw', false),   // 트리 선 › 물결 (⇧L): the line's thickness follows the height too (in each sentence 100% at its top down to 10% at its lowest); kept, as a way of drawing the line
    stree: false,   // 구문 트리 under the chosen sentence (분석 › 문장, D); off at every start, like 겹쳐 보기
    synCard: store.get('syn', 'coord'),   // the pane's syntax card: the one last chosen ('coord' = 병렬)
    trMode: store.get('trMode', ''),   // 'basic' | 'open' (web edition) | 'ai' | '' (not chosen: AI when one is connected, otherwise basic)
  };
  const basicMemo = new Map();         // rule-based drafts, by sentence text (made on demand, never saved)
  // open-source translation (web edition): what the model is still to translate — asked for by a button, on screen, the rest of the document
  const OP = { first: [], auto: [], rest: [], job: null, ask: false, stop: false, all: false, say: 0, failed: new Set(), timer: 0, cached: null };

  /* ---------------- helpers ---------------- */
  let toastT;
  function toast(msg, ms) { const t = $('#toast'); t.onclick = () => t.classList.remove('on'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), ms || 3200); }
  function dialog(title, bodyHTML, actions) {
    return new Promise(res => {
      $('#dlg .dlg-box').className = 'dlg-box';       $('#dlgTitle').textContent = title; $('#dlgBody').innerHTML = bodyHTML;
      const act = $('#dlgAct'); act.innerHTML = '';
      (actions || [['닫기', null, '']]).forEach(([label, val, cls]) => {
        const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = label;
        b.onclick = () => { $('#dlg').hidden = true; res(val === 'form' ? $('#dlgBody') : val); }; act.appendChild(b);
      });
      $('#dlg').hidden = false; const f = $('#dlgBody').querySelector('textarea,input'); (f || act.lastChild).focus();
    });
  }
  const sentById = id => S.doc && S.doc.sentences.find(s => s.id === id);
  const curSent = () => sentById(S.cur.sid);
  const paraOf = s => S.doc.paragraphs[s.p];
  const paraText = p => p.sids.map(id => sentById(id).text).join(' ');
  const docText = () => S.doc.sentences.map(s => s.text).join(' ');
  const posName = p => POS_KO[p] || p;
  let saveT;
  let storeWarned = false;
  function keepLocal() { if (store.set('proj', S.proj ? projData() : null) || storeWarned) return; storeWarned = true; toast('브라우저 임시 저장 공간이 가득 차 자동 보관이 멈췄습니다. 작업을 잃지 않도록 위쪽 ‘저장’을 누르세요.', 8000); }
  // Drive is optional: with Drive connected the button saves there; without it, it offers a file to keep (or connecting)
  const driveReady = () => S.status.drive === 'ready' || S.status.drive === 'unknown' || S.status.drive === 'reauth';
  function markDirty() {
    const b = $('#btnSave'), on = !!(S.proj && S.proj.dirty), dr = driveReady();
    b.classList.toggle('dirty', on && dr);
    if (!b.disabled) b.textContent = dr ? 'Drive에 저장' : '저장';
    b.title = !dr ? 'LinguaVec 파일(.lv)로 내려받거나 Google Drive에 연결해 저장 (Ctrl+S) — 작업은 이 브라우저에 자동 보관됩니다' : on ? 'Drive에 저장하지 않은 변경이 있습니다 (Ctrl+S)' : 'Google Drive에 저장 (Ctrl+S)';
  }
  // the browser copy is the whole document written out at once, which takes a moment on a long one: while the pen tools
  // are in hand it waits until the writing has paused (2 s), and never runs in the middle of a line being drawn
  const inking = () => (document.body.dataset.inktool || 'select') !== 'select';
  function laterKeep() { if (document.querySelector('#reader .ink-layer path.live')) { saveT = setTimeout(laterKeep, 600); return; } saveT = 0; keepLocal(); }
  function touch() { if (!S.proj) return; S.proj.dirty = true; markDirty(); clearTimeout(saveT); saveT = setTimeout(laterKeep, inking() ? 2000 : 700); }
  function projData() {
    const p = S.proj; return { app: 'LinguaVec Web', v: 1, title: p.title, source: p.source, created: p.created, saved: p.saved, driveId: p.driveId || null, dirty: !!p.dirty, ann: p.ann, notebook: p.notebook, vocab: p.vocab, tr: p.tr, trp: p.trp || {}, tro: p.tro || {}, trg: p.trg || {}, ai: p.ai, px: p.px || {}, ink: p.ink || null, figs: p.figs || {} };
  }
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('스크립트를 불러오지 못했습니다: ' + src)); document.head.appendChild(s); }); }

  /* ---------------- open documents ---------------- */
  async function openText(text, title, extra) {
    if (!text || !text.trim()) { toast('읽을 텍스트가 없습니다.'); return; }
    $('#reader').innerHTML = '<p class="empty">문서를 분석하는 중…</p>';
    await new Promise(r => setTimeout(r, 20));
    let doc;
    try { doc = await api('engine.build', { text, meta: { title }, figs: (extra && extra.figs) || undefined }); }
    catch (e) { console.error(e); renderReader(); toast('문서를 분석하지 못했습니다: ' + (e && e.message || e), 6000); return; }
    S.doc = doc;
    S.proj = Object.assign({ title: title || '제목 없음', source: text, created: new Date().toISOString(), saved: null, ann: {}, notebook: '', vocab: [], tr: {}, trp: {}, tro: {}, trg: {}, ai: {}, px: {}, ink: null, figs: {} }, extra || {});
    LVInk.migrate(S.proj, doc); LVInk.reset();
    pxReset(); OP.failed.clear(); if (PX.on) pxApplyStored();
    S.cur = { sid: null, wi: null, pid: null }; S.kw = null;
    $('#docTitle').value = S.proj.title;
    buildCatStyle(); renderReader(); renderPane(); keepLocal(); markDirty();
    $('#readerWrap').scrollTop = 0; if (window.LVPager) { syncPaged(); LVPager.reset(); }
  }
  function openProject(data, driveId) {
    if (!data || typeof data.source !== 'string' || !data.source) { toast('LinguaVec 파일(.lv) 형식이 아닙니다.'); return; }
    return openText(data.source, data.title, { created: data.created, saved: data.saved, ann: data.ann || {}, notebook: data.notebook || '', vocab: data.vocab || [], tr: data.tr || {}, trp: data.trp || {}, tro: data.tro || {}, trg: data.trg || {}, ai: data.ai || {}, px: data.px || {}, ink: data.ink || null, figs: data.figs || {}, driveId: driveId || data.driveId || null, dirty: !driveId && !!data.dirty });
  }
  async function pdfToText(bytes) {
    if (!window.pdfjsLib) {
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'); // runs in-page (workers from CDNs are blocked)
      pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    const pdf = await pdfjsLib.getDocument({ data: bytes, isEvalSupported: false }).promise;
    const out = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      toast(`PDF 텍스트 추출 ${n}/${pdf.numPages}`, 1500);
      const page = await pdf.getPage(n), tc = await page.getTextContent();
      let lastY = null, lastH = 12, lastEnd = null, line = '', lines = [];
      tc.items.forEach(it => {
        const y = it.transform[5], x = it.transform[4], h = Math.abs(it.transform[3]) || lastH;
        if (lastY !== null && Math.abs(y - lastY) > h * 0.5) {
          lines.push({ t: line.trim(), gap: Math.abs(lastY - y) / lastH }); line = ''; lastEnd = null;
        }
        // separate text pieces that sit apart on the same line ("his" + "ASQ")
        if (lastEnd !== null && it.str && x - lastEnd > h * 0.15 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += ' ';
        line += it.str; lastY = y; lastH = h;
        if (it.str) lastEnd = x + (it.width || 0);
      });
      if (line.trim()) lines.push({ t: line.trim(), gap: 1 });
      let buf = '';
      lines.forEach((l, i) => {
        if (!l.t) return;
        if (/^\d+$/.test(l.t) && l.t.length < 4) return;                 // page numbers
        const brk = i > 0 && (lines[i].gap > 1.75 || /[.!?다]$/.test(lines[i - 1].t) && /^[A-Z가-힣\d]/.test(l.t) && lines[i - 1].t.length < 60);
        buf += (buf ? (brk ? '\n\n' : '\n') : '') + l.t;
      });
      out.push(buf);
    }
    return out.join('\n\n');
  }
  /* PDFs made by LinguaVec (notes, translations) are page images with their text embedded: reopen that text */
  async function openPdf(bytes, name) {
    const src = window.LVPdf && LVPdf.sourceOf(bytes);
    if (src) {
      const plain = src.split('\n').filter(l => !/^\|\s*-{3,}/.test(l)).map(l => l
        .replace(/^\|(.*)\|$/, (_, c) => c.split('|').map(x => x.trim()).join(' — '))
        .replace(/^\s*>\s?/, '').replace(/^\s*[-*] /, '• ').replace(/^_(.*)_$/, '$1')).join('\n');
      return openText(plain, name);
    }
    // body text + figures and tables (cropped pictures, their text kept out of the body); plain text extraction if that fails
    let r = null;
    try { r = await LVPdfIn.read(bytes, { progress: (n, N, f, t) => toast(`PDF 읽는 중 ${n}/${N}쪽${f || t ? ` · 그림 ${f} · 표 ${t}` : ''}`, 4000) }); }
    catch (e) { console.warn('figure import failed, falling back to text only', e); }
    const text = r ? r.text : await pdfToText(bytes);
    if (!text.replace(/\[\[fig:[\w-]+\]\]/g, '').trim()) { toast('이 PDF에서 글자를 찾지 못했습니다. 스캔본이나 이미지로만 된 PDF는 열 수 없습니다.', 6000); return; }
    await openText(text, name, r ? { figs: r.figs } : undefined);
    if (r && (r.counts.figures || r.counts.tables || r.counts.wordJoins || r.counts.particleJoins)) {
      const what = [r.counts.figures ? `그림 ${r.counts.figures}개` : '', r.counts.tables ? `표 ${r.counts.tables}개` : ''].filter(Boolean).join('와 ');
      toast([
        what ? `${what}를 본문 흐름에 넣었습니다.${r.counts.tables ? ' 표는 선으로 그린 틀 안의 글자만 담고, 표 제목과 주석은 본문에 그대로 둡니다.' : ''} (G로 접기·펼치기)` : '',
        r.counts.wordJoins ? `줄 끝에서 끊긴 낱말 ${r.counts.wordJoins}곳을 이어 붙였습니다.` : '',
        r.counts.particleJoins ? `영어 낱말과 떨어진 조사 ${r.counts.particleJoins}곳을 붙였습니다 ("AI 를" → "AI를").` : '',
      ].filter(Boolean).join(' '), 8000);
    }
  }
  async function openFile(file) {
    try {
      const name = file.name.replace(/\.(txt|md|pdf|json|lv)$/i, '').replace(/\.(lvproj|lv)$/i, '');
      if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') return openPdf(new Uint8Array(await file.arrayBuffer()), name);
      const text = await file.text();
      if (/\.(json|lv)$/i.test(file.name)) { try { return openProject(JSON.parse(text)); } catch (e) { /* plain json text */ } }
      return openText(text, name);
    } catch (e) { toast('열지 못했습니다: ' + e.message, 5000); }
  }
  async function openDriveFile(f) {
    toast(`“${f.name}” 불러오는 중…`);
    try {
      const r = await api('drive.open', f);
      if (r.kind === 'project') await openProject(r.data, f.id);
      else if (r.kind === 'pdf') await openPdf(LV.b64ToBytes(r.data), f.name.replace(/\.pdf$/i, ''));
      else await openText(r.data, f.name.replace(/\.(txt|md)$/i, ''));
      $$('.fitem').forEach(b => b.classList.toggle('cur', b.dataset.id === f.id));
      $('#lib').classList.remove('open');
    } catch (e) { driveError(e); }
  }

  /* ---------------- reader ---------------- */
  /* a sentence's spans, properly nested. A 절 line (rank 0) is never cut; a 구 line (1) only where a 절 line crosses it; the
     clause pieces (.cl, 2) and phrases (.ph, 3) the reader always marks give way to any line they cross. A span that is cut
     closes there and goes on in a new piece: data-cx "a" (it goes on after) · "b" (it began before). */
  function nestHTML(s, els) {
    els.sort((x, y) => x.a - y.a || y.b - x.b || x.r - y.r);
    const out = [], st = [], n = s.words.length;
    const open = (e, cont) => { st.push({ e, at: out.length, cont }); out.push(e.tag(cont ? 'b' : '')); };
    const cut = p => { out[p.at] = p.e.tag((p.cont ? 'b' : '') + 'a'); out.push('</span>'); };
    let x = 0;
    for (let k = 0; k <= n; k++) {
      let carry = [];
      for (let i; (i = st.map(p => p.e.b === k).lastIndexOf(true)) >= 0;) {
        const up = st.splice(i + 1); for (let j = up.length - 1; j >= 0; j--) cut(up[j]);
        out.push('</span>'); st.pop(); carry = up.map(p => p.e).concat(carry);
      }
      carry.forEach(e => open(e, true));
      if (k === n) break;
      // (a space only where the text has one: an opening quote can end one clause — "같은 '|자동화'를")
      if (k > 0 && needSpace(s, s.words[k - 1], s.words[k])) out.push(' ');
      for (; x < els.length && els[x].a === k; x++) {
        const e = els[x], up = [];
        if (e.r < 2) while (st.length && st[st.length - 1].e.r > e.r && st[st.length - 1].e.b < e.b) { const p = st.pop(); cut(p); up.unshift(p); }
        open(e, false); up.forEach(p => open(p.e, true));
      }
      out.push(wordHTML(s, s.words[k], k));
    }
    return out.join('');
  }
  const cxA = cx => cx ? ` data-cx="${cx}"` : '';
  function sentHTML(s) {
    const a = S.proj.ann[s.id] || {}, els = [];
    s.clauses.forEach(c => { if (c.to > c.from) els.push({ a: c.from, b: c.to, r: 2, tag: cx => `<span class="cl" data-t="${c.type}" data-k="${CL_KO[c.type] || c.type}"${cxA(cx)}>` }); });
    // the phrases the reader marks, one at a time and never across a clause (built-in Korean phrases are mostly single words; a precise analysis groups them)
    const phAt = {}; phrasesOf(s).forEach(p => { if ((s.lang === 'en' || s.px || isPhrase(s, p)) && p.to - p.from >= 1) phAt[p.from] = p; });
    s.clauses.forEach(c => { for (let k = c.from, end = -1; k < c.to; k++) if (k >= end && phAt[k] && phAt[k].to <= c.to) { const p = phAt[k]; end = p.to; els.push({ a: p.from, b: p.to, r: 3, tag: cx => `<span class="ph" data-k="${p.type}"${isPhrase(s, p) ? dAttr(['pk', 'pe'], phKeys(s, p)) : ''}${cxA(cx)}>` }); } });
    let h = `<span class="s${a.hl ? ' hl-' + a.hl : ''}${a.memo ? ' has-memo' : ''}${s.px ? ' px' : ''}" data-sid="${s.id}">` + nestHTML(s, els) + '</span>';
    if (S.showTr) {
      const saved = savedTr(S.target, s.id), tr = saved || trOf(S.target, s.id), mode = trMode();
      const wait = mode === 'open' && openWants(S.target, s.id);   // the model's translation is still to come; the draft stands in for it
      // basic mode has nothing to wait for: a sentence the rules cannot translate simply gets no line
      if (tr || mode === 'ai' || wait) h += `<span class="tr${tr ? '' : ' pending'}${trpMap(S.target)[s.id] ? ' precise' : ''}${isOpen(S.target, s.id) ? ' open' : ''}${tr && !saved ? ' basic' : ''}${wait ? ' wait' : ''}" data-trs="${s.id}">${tr ? esc(tr) : '…'}</span>`;
    }
    return h;
  }
  function needSpace(s, a, b) {
    if (!a) return false;
    if (typeof b.sp === 'boolean') return b.sp;
    if (s.lang === 'ko') return a.eo !== b.eo;
    if (b.pos === 'PUNCT' && /^[.,;:!?)\]}”’%'"]/.test(b.t)) return false;
    if (a.pos === 'PUNCT' && /[(\[{“‘]$/.test(a.t)) return false;
    if (/^['’]/.test(b.t)) return false;
    return true;
  }
  /* a word's category under each 기준: [한국어, 영어]. 한국어 학교 문법 counts 조사 as a 품사 of its own, so a Korean word
     is its body and the 조사 after it ("기계가" = 명사 + 조사); the 어미 of a 용언 stays with it ("배워야" = 동사). */
  const KO_P = { 명사: 'noun', 고유명사: 'noun', 의존명사: 'noun', 서술격: 'noun', 대명사: 'pron', 수사: 'num', 동사: 'verb', 보조용언: 'verb', 형용사: 'adj', 관형사: 'det', 부사: 'adv', 감탄사: 'intj', 조사: 'josa' };
  const EN_P = { NOUN: 'noun', PROPN: 'noun', PRON: 'pron', NUM: 'num', VERB: 'verb', AUX: 'aux', ADJ: 'adj', ADV: 'adv', ADP: 'adp', CCONJ: 'conj', SCONJ: 'conj', DET: 'det', INTJ: 'intj' };
  function posKeys(s, w) {
    if (s.lang === 'ko') {
      // 물질적인 · 학생인: 체언 + 이다 is a 명사 with its 조사; 크게 · 다르게: the 부사형 of a 형용사/동사 keeps its 품사
      if (w.pos === '관형형' && (w.m || []).some(m => /서술격조사/.test(m.l || ''))) return ['noun', 'noun'];
      if (w.pos === '관형형') { const k = w.aj || (w.m || []).some(m => /형용사/.test(m.l || m.p)) ? 'adj' : 'verb'; return [k, k]; }
      if (w.pos === '부사' && w.gp) { const k = w.gp === '형용사' ? 'adj' : 'verb'; return [k, k]; }
      if (w.pos === '서술격' && /^\d/.test(w.lemma || w.t)) return ['num', 'num'];
      if (w.pos === '서술격' && w.m && w.m[0] && /^(대명사|수사)$/.test(w.m[0].p)) { const k = w.m[0].p === '대명사' ? 'pron' : 'num'; return [k, k]; }   // 언제였는지, 그것이다
      if (w.pos === '접속사') return ['adv', 'conj'];
      const k = KO_P[w.pos] || null; return [k, k === 'josa' ? null : k];
    }
    const e = w.pos === 'PART' && /^not$|n't$/i.test(w.t) ? 'adv' : EN_P[w.pos] || null;
    return [e === 'aux' ? 'verb' : /^(adp|conj)$/.test(e) ? null : e, e];
  }
  function roleKeys(s, w) {
    if (w.pos === '감탄사' || w.pos === 'INTJ') return ['independent', null];
    if (w.pos === '접속사') return ['adverbial', null];
    return [s.lang === 'en' && w.mod ? 'modifier' : w.role || null, w.role === 'modifier' ? 'adverbial' : w.role || null];
  }
  // a phrase (구) is two words or more; Korean 명사구 keep their 조사, an English 전치사구 reads as a 부사구 under 한국어 기준
  const isPhrase = (s, p) => { let n = 0; for (let k = p.from; k < p.to; k++) if (s.words[k] && !/^(PUNCT|부호)$/.test(s.words[k].pos)) n++; return n > 1; };
  // the 구 the reader shows: the analysis's own, and in Korean a 관형어 joined to the noun after it ("새로운 기술을",
  // "세 가지 방법을", "사람의 숙련을") and a 부사 to the 부사 after it ("더 빨리") — never across a clause
  // (the same 구 the analysis card and the 구 lines use: LVInsight.phrases)
  const phrasesOf = s => window.LVInsight && LVInsight.phrases ? LVInsight.phrases(s) : s.phrases;
  const phKeys = (s, p) => s.lang === 'ko' ? [p.type === 'PP' ? 'NP' : p.type, p.type] : [p.type === 'PP' ? 'ADVP' : p.type === 'ADJP' ? null : p.type, p.type];
  const dAttr = (n, ks) => (ks[0] ? ` data-${n[0]}="${ks[0]}"` : '') + (ks[1] ? ` data-${n[1]}="${ks[1]}"` : '');
  function wordHTML(s, w, k) {
    const a = S.proj.ann[s.id + ':' + k] || {};
    const morph = (w.m && w.m.length ? w.m : [{ t: w.t, p: posName(w.pos) }]), pk = posKeys(s, w);
    // where the 조사 begin (a Korean word only): the body and the 조사 are marked apart
    const j = s.lang === 'ko' && pk[0] !== 'josa' ? morph.findIndex((m, i) => i && /조사$/.test(m.p)) : -1;
    const inner = morph.length > 1 ? '<span class="wi">' + morph.map((m, i) => `<span class="m" data-mp="${esc(m.p)}"${j > 0 ? dAttr(['kc', 'ec'], i < j ? pk : ['josa', null]) : ''}>${esc(m.t)}</span>`).join('') + '</span>' : esc(w.t);
    const label = posName(w.pos) + (w.role ? '·' + ROLE_KO[w.role] : '');
    return `<span class="w${w.t.length > 12 ? ' wl' : ''}${a.hl ? ' hl-' + a.hl : ''}" data-i="${k}" data-p="${esc(w.pos)}"${j > 0 ? '' : dAttr(['kc', 'ec'], pk)}${w.role ? ` data-r="${w.role}"` : ''}${dAttr(['kr', 'er'], roleKeys(s, w))} data-lm="${esc((w.lemma || w.t).toLowerCase())}" data-l="${esc(label)}" data-ml="${esc(morph.map(m => m.l || m.p).join('·'))}">${inner}</span>`;
  }
  /* figures and tables imported from a PDF: a picture with its caption; folded to a one-line chip when hidden */
  function figHTML(p, pi) {
    const f = (S.proj.figs || {})[p.fig];
    if (!f) return `<div class="para fig missing" data-pid="${pi}" data-fig="${esc(p.fig)}"></div>`;
    const kind = f.kind === 'table' ? '표' : '그림', label = f.label || kind;
    const cap = f.caption ? f.caption.replace(/^\s*[<\[〈【(]?\s*(Figure|FIGURE|Fig\.?|FIG\.?|Table|TABLE|Tab\.|Chart|Scheme|Plate|그림|도표|사진|표)\s*[A-Z]?[\dIVXL]+(?:[.\-]\d+)*[a-z]?\s*[>\]〉】)]?\s*[.:|—–\-]?\s*/, '') : '';
    if (!S.showFig) return `<div class="para fig folded k-${f.kind}" data-pid="${pi}" data-fig="${esc(f.id)}"><button class="fig-chip" data-figtoggle title="그림·표 보이기 (G)"><b>${esc(label)}</b>${cap ? ' ' + esc(cap.slice(0, 80)) + (cap.length > 80 ? '…' : '') : ''}<span>▸ 보기</span></button></div>`;
    // caption, cells and note are ordinary analysed text (sentences, words, highlights, translation)
    const sents = ids => (ids || []).map(id => sentById(id)).filter(Boolean).map(sentHTML).join(' ');
    const capText = p.cap && p.cap.length ? sents(p.cap) : esc(cap);
    const capHTML = `<b class="fig-k">${esc(label)}</b>${capText ? ' <span class="fig-cap">' + capText + '</span>' : ''}<span class="fig-pg">원문 ${f.page}${f.pageEnd > f.page ? '–' + f.pageEnd : ''}쪽</span>`;
    if (f.table) return `<div class="para fig k-table rebuilt" data-pid="${pi}" data-fig="${esc(f.id)}"><figure>
      <figcaption class="cap-top">${capHTML}${f.src ? '<button class="fig-orig" data-figsrc title="PDF 원본의 표 모양과 비교">원본 보기</button>' : ''}</figcaption>
      ${tableHTML(f.table, label + (cap ? ' — ' + cap : ''), (r, k, c) => p.cells && p.cells[r + ',' + k] ? sents(p.cells[r + ',' + k]) : esc(c.t), p.note && p.note.length ? sents(p.note) : null)}</figure></div>`;
    return `<div class="para fig k-${f.kind}" data-pid="${pi}" data-fig="${esc(f.id)}"><figure>
      <img src="${f.src}" alt="${esc(label + (cap ? ' — ' + cap : ''))}" style="width:min(100%, ${Math.round(f.w * 1.5)}px)" loading="lazy" title="눌러서 크게 보기">
      <figcaption>${capHTML}${f.kind === 'table' ? '<span class="fig-old">이전 버전에서 이미지로 가져온 표입니다. 원본 PDF를 다시 열면 표로 다시 그려집니다.</span>' : ''}</figcaption></figure></div>`;
  }
  /* a table rebuilt from the PDF: real rows and cells, header rows, spanning cells, numbers right-aligned */
  function tableHTML(t, label, cellHTML, noteHTML) {
    const inner = cellHTML || ((r, k, c) => esc(c.t));
    const row = (r, ri, head) => `<tr>${r.map((c, k) => c === 0 ? '' : !c ? `<${head ? 'th' : 'td'}></${head ? 'th' : 'td'}>` : `<${head ? 'th' : 'td'}${c.span ? ` colspan="${c.span}"` : ''}${c.rows ? ` rowspan="${c.rows}"` : ''}${c.num ? ' class="n"' : (c.t || '').length > 14 ? ' class="w"' : ''}>${inner(ri, k, c)}</${head ? 'th' : 'td'}>`).join('')}</tr>`;
    return `<div class="ptable-wrap"><table class="ptable${t.grid ? ' grid' : ''}" aria-label="${esc(label)}">${t.head ? `<thead>${t.rows.slice(0, t.head).map((r, i) => row(r, i, true)).join('')}</thead>` : ''}<tbody>${t.rows.slice(t.head).map((r, i) => row(r, i + t.head, false)).join('')}</tbody></table></div>${t.note ? `<p class="ptable-note">${noteHTML || esc(t.note)}</p>` : ''}`;
  }
  function zoomFig(id) {
    const f = (S.proj.figs || {})[id]; if (!f) return;
    dialog(f.label || (f.kind === 'table' ? '표' : '그림'), `<div class="fig-zoom"><img src="${f.src}" alt=""></div>${f.caption ? `<p class="muted">${esc(f.caption)}</p>` : ''}`, [['닫기', null, 'primary']]);
    $('#dlg .dlg-box').classList.add('wide');
  }
  // the paragraph's length in em (a Hangul or CJK letter is about 1 em wide, other letters about half): style.js gives a
  // paragraph that is not drawn yet a height from it (with the text's width in em, --col)
  const paraEm = p => Math.round(p.sids.reduce((a, id) => { const t = (sentById(id) || {}).text || ''; return a + t.length * .55 + (t.match(/[\u1100-\u11ff\u3130-\u318f\u3000-\u9fff\uac00-\ud7a3]/g) || []).length * .45; }, 0) * (S.showTr ? 1.9 : 1));
  let shown = null;
  function renderReader() {
    const r = $('#reader');
    if (!S.doc) { shown = null; return welcome(); }
    // built again (a translation shown, 정밀분석, 그림·표): the sentence at the top of the screen stays where it was
    let a = null;
    if (shown === S.doc && !(window.LVPager && LVPager.on())) {
      const pa = readAnchor(), vt = viewTop(), se = pa && [...pa[0].querySelectorAll('.s[data-sid]')].find(e => e.getBoundingClientRect().bottom > vt);
      a = se ? [`.s[data-sid="${CSS.escape(se.dataset.sid)}"]`, se.getBoundingClientRect().top - vt] : pa && [`.para[data-pid="${pa[0].dataset.pid}"]`, pa[1]];
    }
    shown = S.doc;
    const first = S.doc.paragraphs[0] && sentById(S.doc.paragraphs[0].sids[0]);
    const html = first && first.heading && first.text.trim() === S.proj.title.trim() ? [] : [`<h1>${esc(S.proj.title)}</h1>`];
    // list items ("• 각 장은 …", "1. …") are paragraphs of their own but stand one under the other, as in the original:
    // no paragraph space between two items (li-next), only around the list
    const LI = /^\s*(?:[•◦▪▫■□●○◆◇▶▷►▸‣⁃∙➢➤✓✔☐☑※]|[-–—*·]\s|\d{1,2}[.)]\s|\(\d{1,2}\)\s|[a-z]\)\s|[①-⑳])/;
    const isLi = p => !!p && !p.fig && !p.heading && p.sids.length > 0 && LI.test((sentById(p.sids[0]) || {}).text || '');
    S.doc.paragraphs.forEach((p, pi) => {
      if (p.fig) { html.push(figHTML(p, pi)); return; }
      const li = isLi(p) ? ' li' + (isLi(S.doc.paragraphs[pi + 1]) ? ' li-next' : '') : '';
      html.push(`<div class="para${p.heading ? ' h' : ''}${li}" data-pid="${pi}" style="--n:${paraEm(p)}">${p.sids.map(id => sentHTML(sentById(id))).join(' ')}</div>`);
    });
    synKey = parKey = tlKey = ''; r.innerHTML = html.join('');
    applyView(); markCur(); paintVec();
    const ne = a && r.querySelector(a[0]); if (ne) keepAnchor([ne, a[1]]);
    if (window.LVPager) LVPager.refresh();
    if (S.showTr) fillMissingTr();
    LVInk.paint();
    pxLater();
  }
  function setFx(k, on) { S.fx[k] = on; store.set('fx', S.fx); buildCatStyle(); applyView(); }
  function setTrSize(v) { S.trSize = Math.max(50, Math.min(160, Math.round(v / 10) * 10)); store.set('trSize', S.trSize); applyView(); }
  function applyView() {
    const b = document.body;
    b.className = b.className.replace(/\b(g|c|syn|l)-\w+/g, '').trim();
    b.classList.add('g-' + S.unit, 'c-' + S.color);
    if (synActive()) b.classList.add('syn-' + S.syn);
    b.classList.toggle('par-on', parActive());
    b.classList.toggle('tl-on', tlActive());
    b.classList.toggle('tw-on', tlActive() && S.tw);
    paintSyntax();
    $('#reader').classList.toggle('focus', S.focus);
    document.documentElement.style.setProperty('--fs', S.fs + 'px');
    document.documentElement.style.setProperty('--trs', (S.trSize / 100) + 'em');
    const rg = $('#trRange'); if (rg) { rg.value = S.trSize; $('#trRangeV').textContent = S.trSize + '%'; }
    const pv = $('#trPrev'); if (pv) pv.style.fontSize = 'calc(var(--fs) * ' + S.trSize + ' / 100)';
    // the text's width in em, for the height of paragraphs not drawn yet (style.js); set only when it changed, as it reaches every word
    const rd = $('#reader'), col = String(Math.max(8, Math.round(rd.clientWidth / S.fs)));
    if (rd.style.getPropertyValue('--col') !== col) rd.style.setProperty('--col', col);
    renderLegend();
    if (window.LVPager) LVPager.refresh();   // letters, colours or the key row changed: the pages are laid out again
  }
  /* Each toolbar menu shows on its button only what is chosen in it right now; its menu (popHTML) holds the rest.
     분석: the unit (+ 정밀, 유사도, the layer laid over the text) · 보기: the view with a few of its colours (+ 병렬) ·
     설정: the reading aids that are on. */
  const FX_ICON = { hl: '<i class="fx-i fx-hl">가</i>', fg: '<i class="fx-i fx-fg">가</i>', size: '<i class="fx-i fx-sz">가</i>', font: '<i class="fx-i fx-ft">Aa</i>', em: '<i class="fx-i fx-em"><b>B</b><u>U</u><em>I</em></i>' };
  function renderBar() {
    const v = $('#vUnit'); if (!v) return;
    v.innerHTML = `<b class="tv">${UNIT_KO[S.unit]}</b><i class="tv acc" id="tagUnit"${PX.on ? '' : ' hidden'}>정밀</i>${synActive() ? `<i class="tv acc" title="겹쳐 보기">${SYN_SHORT[S.syn]}</i>` : ''}${S.stree ? '<i class="tv acc" title="구문 트리 (D)">트리</i>' : ''}${S.sim ? '<i class="tv acc" title="의미 유사도">유사도</i>' : ''}`;
    const dots = colorsOn() ? `<i class="tv-dots" aria-hidden="true">${catList().filter(x => catState(S.color, x.k).on).slice(0, 4).map(x => `<i style="background:${hlOf(x, catState(S.color, x.k))}"></i>`).join('')}</i>` : '';
    const view = catList() ? `<b class="tv">${dots}${COLOR_KO[S.color]}</b>` : '';
    let c = view ? view + `<i class="tv std" title="${STD_KO[std()]} 문법 기준">${STD_KO[std()]}</i>` : '<span class="tv mute">없음</span>';
    if (parActive()) c += `<i class="tv acc" title="문장성분 — 병렬 구조">병렬</i>`;
    if (tlActive()) c += `<i class="tv acc" title="구문 트리 선 — 낱말 위 선의 색${S.tw ? '과 두께' : ''}가 구문 트리에서의 높이">${S.tw ? '트리 선 · 물결' : '트리 선'}</i>`;
    $('#vColor').innerHTML = c;
    const r = [S.paged && '페이지', S.focus && '집중', S.showTr && '번역 병기', S.fs !== 19 && `글자 ${S.fs}`].filter(Boolean);
    $('#vRead').innerHTML = r.length ? r.map(x => `<b class="tv">${x}</b>`).join('') : '<span class="tv mute">기본</span>';
    preMark();
  }
  /* 보기 프리셋 (user, 2026-12-26): the icons beside 전체화면. 1 and 2 come with a look of their own, ★ holds the reader's. A tap puts
     that 보기 and 표시 on, a second tap goes back to what was on before; a long press or a right click opens 프리셋 저장 · 관리,
     which stores the 보기 on screen (범주 · 색 · 크기 · 글씨체 · 강조) in any of the three. A preset names only the 범주 it marks:
     the others of that 보기 are off, and fg 'none' keeps a 범주 in the text colour while the 글자색 way is on. */
  const PRE_FX = { hl: false, fg: true, size: true, font: false, em: true };
  const PRE_DEF = {
    1: { color: 'pos', fx: PRE_FX, cats: { noun: { b: true, fg: 'light-dark(#1e3a6e,#a7bfe8)' }, josa: { size: 70, fg: 'none' }, verb: { u: true, fg: 'none' } } },
    2: { color: 'role', fx: PRE_FX, cats: { subject: { b: true }, predicate: { u: true, fg: 'none' }, object: {} } },
  };
  const PRE = { prev: null };
  const preOwn = () => store.get('presets', {}), preGet = n => preOwn()[n] || PRE_DEF[n] || null, preName = n => n == 3 ? '★' : n;
  const preCats = p => { const o = {}; ['ko', 'en'].forEach(lg => CATS[p.color][lg].forEach(c => o[c.k] = Object.assign({ on: !!(p.own || p.cats[c.k]), size: 100 }, p.cats[c.k]))); return o; };
  const preNorm = st => [!!st.on, st.size || 100, st.bg || '', st.fg || '', st.font || '', !!st.b, !!st.u, !!st.i].join();
  function preOn(n) {
    const p = preGet(n); if (!p || S.color !== p.color || !catList() || Object.keys(PRE_FX).some(k => !!S.fx[k] !== !!p.fx[k])) return false;
    const o = preCats(p); return catList().every(c => preNorm(catState(S.color, c.k)) === preNorm(o[c.k]));
  }
  function preDesc(n) {
    const p = preGet(n); if (!p) return '비어 있음 — 누르면 지금 화면의 보기를 담습니다';
    const o = preCats(p), f = p.fx, l = CATS[p.color][std()].filter(c => o[c.k].on).map(c => {
      const st = o[c.k], m = [f.hl && '하이라이트', f.fg && st.fg !== 'none' && '글자색', f.size && st.size !== 100 && st.size + '%', f.font && st.font && FONTS[st.font] && FONTS[st.font].n, ...(f.em ? EMS.filter(e => st[e.k]).map(e => e.n) : [])].filter(Boolean);
      return c.n + (m.length ? ' ' + m.join('·') : '');
    });
    return `${COLOR_KO[p.color]} — ${l.length > 4 ? l.slice(0, 3).join(', ') + ` 외 ${l.length - 3}` : l.join(', ') || '범주 없음'}${p.par ? ' · 병렬' : ''}${p.tl ? ' · 트리 선' + (p.tw ? ' 물결' : '') : ''}`;
  }
  function preMark() {
    $$('[data-preset]').forEach(b => {
      const n = b.dataset.preset, p = preGet(n), on = preOn(n);
      b.setAttribute('aria-pressed', on); b.classList.toggle('vac', !p);
      b.title = `${n == 3 ? '사용자 지정 프리셋' : '보기 프리셋 ' + n} — ${preDesc(n)}\n${p ? (on ? '다시 누르면 앞의 보기로' : '누르면 이 보기로') + ' · ' : ''}길게 누르거나 오른쪽 클릭: 저장 · 관리`;
      b.setAttribute('aria-label', b.title.replace('\n', ' — '));
    });
  }
  const preSnap = () => ({ color: S.color, fx: Object.assign({}, S.fx), cats: JSON.parse(JSON.stringify(S.cats)), par: S.par, tl: S.tl, tw: S.tw });
  function preApply(n) {
    const p = preGet(n);
    if (!p) return preSave(n);   // ★ while empty: the first tap stores what is on screen
    if (preOn(n)) {   // again: back to the 보기 before it (or 보기 없음)
      const q = PRE.prev; PRE.prev = null;
      if (q) { S.cats = q.cats; S.fx = q.fx; S.par = q.par; S.tl = q.tl; S.tw = !!q.tw; store.set('tw', S.tw); store.set('cats', S.cats); store.set('fx', S.fx); buildCatStyle(); setColor(q.color); } else setColor('none');
      return toast(`프리셋 ${preName(n)} 끔 — 앞의 보기(${COLOR_KO[S.color]})로 돌아왔습니다`);
    }
    PRE.prev = preSnap();
    S.cats[p.color] = preCats(p); S.fx = Object.assign({}, p.fx); if ('par' in p) S.par = !!p.par; if ('tl' in p) S.tl = !!p.tl; if ('tw' in p) { S.tw = !!p.tw; store.set('tw', S.tw); }
    store.set('cats', S.cats); store.set('fx', S.fx); buildCatStyle(); setColor(p.color);
    toast(`프리셋 ${preName(n)} — ${preDesc(n)}`);
  }
  function preSave(n) {
    if (!catList()) return toast('먼저 보기에서 품사나 문장성분을 고르세요 — 그 보기와 표시가 프리셋에 담깁니다.');
    const o = preOwn(); o[n] = { color: S.color, fx: Object.assign({}, S.fx), cats: JSON.parse(JSON.stringify(S.cats[S.color] || {})), par: S.par, tl: S.tl, tw: S.tw, own: 1 };
    store.set('presets', o); PRE.prev = null; renderBar(); renderPop();
    toast(`지금 보기를 프리셋 ${preName(n)}에 담았습니다 — ${preDesc(n)}`);
  }
  function preReset(n) {
    const o = preOwn(); delete o[n]; store.set('presets', o); renderBar(); renderPop();
    toast(n == 3 ? '사용자 지정 프리셋(★)을 비웠습니다.' : `프리셋 ${n} — 처음 값으로 되돌렸습니다: ${preDesc(n)}`);
  }
  /* 구문 겹쳐 보기: a layer over 품사 · 문장성분 (or over no colours) that borrows their colours */
  const synActive = () => S.syn !== 'off';
  const parActive = () => !!(S.par && S.color !== 'none');   // 병렬 shows over 품사 and 문장성분 alike
  const tlActive = () => !!(S.tl && S.doc);   // 구문 트리 선 shows under any 보기, 보기 없음 too
  const COLOR_KO = { none: '보기 없음', pos: '품사', role: '문장성분' };
  // the words are coloured by category, and 표시 applies: 품사, or 문장성분 with 성분 on
  const colorsOn = () => S.color === 'pos' || S.color === 'role';
  const STD_KO = { ko: '한국어', en: '영어' };
  function catKey(mode, s, k) {
    const w = s.words[k], i = std() === 'ko' ? 0 : 1; if (!w) return null;
    if (mode === 'pos') return posKeys(s, w)[i];
    if (mode === 'role') return roleKeys(s, w)[i];
    if (mode === 'phrase') { const p = phrasesOf(s).find(p => k >= p.from && k < p.to && isPhrase(s, p)); return p ? phKeys(s, p)[i] : null; }
    if (mode === 'clause') { const c = s.clauses[w.cls]; return c ? c.type : null; }
    return null;
  }
  // the colour of the category a word belongs to in the chosen 보기: fg (strong: frames, numbers, labels), bg (its highlight)
  function synTint(s, k) {
    if (!colorsOn()) return null;
    const list = catList(), key = list && catKey(S.color, s, k), c = key && list.find(x => x.k === key);
    if (!c) return null;
    const st = catState(S.color, key);
    return { fg: st.fg || (st.bg ? `color-mix(in srgb, ${st.bg} 60%, #000)` : `var(${tvar(c)})`), bg: hlOf(c, st), name: c.n, k: key };
  }
  // 병렬: what an item is (its name, and its colours in the pane) — 절 by their kind, words and phrases by the 품사 or 성분
  // of its head word k (whichever 보기 shows). The numbers take their shape from the kind of 병렬 and their colour from its
  // height in the 구문 트리 (LVInsight.paintPar).
  function parTint(s, k, g) {
    const pick = (m, key, fg) => { const c = key && catList(m).find(x => x.k === key); if (!c) return null; const st = catState(m, key); return { fg: fg || fgOf(c, st), bg: fg ? 'transparent' : hlOf(c, st), name: c.n, on: m === 'clause' || st.on, k: key, m }; };
    if (g && g.kind === 'clause') return pick('clause', catKey('clause', s, k), 'var(--x-clause)') || { fg: 'var(--x-clause)', bg: 'transparent', name: '절', on: true, m: 'clause' };
    const m = S.color === 'pos' ? 'pos' : 'role';
    return pick(m, catKey(m, s, k));
  }
  // how many parallel structures each category heads, for the legend chips while 병렬 is on
  const parMemo = new WeakMap();
  function parallelCounts() {
    if (!S.doc || !parActive()) return {};
    let m = parMemo.get(S.doc); if (!m) parMemo.set(S.doc, m = {});
    const key = S.color + std() + '|' + S.doc.sentences.filter(s => s.px).length;
    if (m[key]) return m[key];
    // how many groups each 품사 or 성분 (the 보기 shown) heads, and each kind of 절
    const n = { cat: {}, clause: {}, all: 0 }, inc = (o, k) => { if (k) o[k] = (o[k] || 0) + 1; };
    S.doc.sentences.forEach(s => LVInsight.parallels(s, 'all').forEach(g => {
      const [a, b] = g.items[0], h = LVInsight.spanHead(s, a, b, g.kind === 'NP' || g.kind === 'ADJP' ? 'n' : 'v');
      n.all++;
      if (g.kind === 'clause') inc(n.clause, catKey('clause', s, h)); else inc(n.cat, catKey(S.color, s, h));
    }));
    return (m[key] = n);
  }
  const parTotal = () => parallelCounts().all || 0;
  /* mark the reader's words once per document, view, colours and layer; the attention layer paints one item at a time */
  let synKey = '', parKey = '', tlKey = '';
  function paintSyntax() {
    const r = $('#reader'); if (!r || !window.LVInsight) return;
    const on = !!(synActive() && S.doc);
    const key = on ? [S.syn, S.color, std(), JSON.stringify(S.cats[S.color] || {}), S.doc.sentences.length, r.childElementCount].join('|') : '';
    if (key !== synKey) { synKey = key; LVInsight.decorate(r, on ? S.doc : null, on ? S.syn : null, on && colorsOn() ? synTint : null); }
    const pk = parActive() && S.doc ? [S.color, std(), JSON.stringify(S.cats), S.doc.sentences.length, S.doc.sentences.filter(s => s.px).length, r.childElementCount].join('|') : '';
    if (pk !== parKey) { parKey = pk; LVInsight.paintPar(r, pk ? S.doc : null, pk ? 'all' : null, parTint, pk ? treeX(0) : null); }
    // (again whenever the layer or 병렬 above was painted anew: they rebuild the words' wrappers the line's spaces sit in)
    const tk = tlActive() ? [std(), S.doc.sentences.length, S.doc.sentences.filter(s => s.px).length, r.childElementCount, synKey, parKey].join('|') : '';
    if (tk !== tlKey) { tlKey = tk; LVInsight.paintTreeLine(r, tk ? S.doc : null, tk ? treeX(0) : null); }
    paintAttnCur();
  }
  const firstPid = () => S.doc ? S.doc.paragraphs.findIndex(p => !p.fig && !p.heading && p.sids.length) : null;
  const attnX = (pid) => ({ doc: S.doc, cur: Object.assign({}, S.cur, { pid: pid != null ? pid : S.cur.pid != null ? S.cur.pid : firstPid() }), sentById });
  function paintAttnCur(hover) {
    const r = $('#reader'); if (!r || !window.LVInsight) return;
    r.querySelectorAll('.w[data-aw]').forEach(e => { e.style.background = ''; delete e.dataset.aw; });
    r.querySelectorAll('.aw-on').forEach(e => e.classList.remove('aw-on'));
    const on = synActive() && S.syn === 'attn' && !!S.doc, whole = S.unit === 'doc' || S.unit === 'para';
    // 글 · 문단: a paragraph (or a sentence) looks at the others; the chosen one, else the one the others look at most
    let q = null;
    if (on && whole) {
      q = hover ? (S.unit === 'doc' ? hover.pid : hover.sid) : (S.unit === 'doc' ? S.cur.pid : S.cur.sid);
      if (q == null) { const A = LVInsight.unitAttn(attnX(), S.unit); if (A && A.items.length > 1) q = A.items[A.hub].id; }
    }
    LVInsight.paintUnits(r, attnX(), on && whole ? S.unit : null, q);
    if (!on || whole) return;
    const w = hover || (S.cur.sid && S.cur.wi != null ? { sid: S.cur.sid, wi: S.cur.wi } : null); if (!w || w.wi == null) return;
    const se = r.querySelector(`.s[data-sid="${w.sid}"]`), s = sentById(w.sid);
    if (se && s) LVInsight.paintAttn(se, s, w.wi, colorsOn() ? synTint : null);
  }
  // 병렬 구조 is a part of 문장성분: switched on from 품사 or 보기 없음 it shows 문장성분 with what was last on in it
  function setPar(on) {
    S.par = !!on;
    if (S.par) { S.synCard = 'coord'; store.set('syn', 'coord'); }
    if (S.par && S.color === 'none') return setColor('role');
    applyView(); renderPane();
  }
  // 구문 트리 선 (L): one 5 px line over each sentence (in the 병렬 lines' track), each word in the colour of its height in the 구문 트리 (LVInsight.paintTreeLine)
  function setTl(on) { S.tl = !!on; applyView(); }
  // 물결 (⇧L), a way of drawing the 트리 선: its thickness follows the height too (insight.js · style.js); switched on, it puts the line on
  function setTw(on) { S.tw = !!on; store.set('tw', S.tw); if (S.tw) S.tl = true; applyView(); }
  /* 구문 트리 (분석 › 문장, D): the chosen sentence's 절 · 성분 · 구 · 병렬 as one tree, unfolded under its paragraph
     with the words in their order along the bottom (LVInsight.treeSVG). Pointing at a node lights its words in the text,
     pointing at a word lights its path in the tree; a click folds a node (its words under a triangle) or opens it, a click
     on a word chooses it. The pane's 구문 트리 tab draws the same tree. It shows every 절 · 성분 · 구 and 병렬 whatever 보기 is
     chosen, 성분 in their colours; 병렬 numbers take the colour of their height in it, in the text too (paintPar). */
  const fold = new Set();
  const treeOn = () => S.stree && !!S.doc;
  function treeX(fit) {
    const i = std() === 'ko' ? 0 : 1;
    const cat = (m, key) => { const c = key && (catList(m) || []).find(x => x.k === key), st = c && catState(m, key); return c ? { n: c.n, k: key, fg: fgOf(c, st), bg: hlOf(c, st) } : null; };
    // (the font is read only when a tree is drawn: reading it while the text was just changed makes the browser lay out the whole page)
    return { fit, std: std(), get font() { return getComputedStyle($('#reader')).fontFamily; }, par: true,
      role: (s, k) => cat('role', roleKeys(s, s.words[k])[i]),
      ph: (s, p) => cat('phrase', phKeys(s, p)[i]),
      cl: t => cat('clause', t),
      folded: (s, a, b) => fold.has(s.id + ':' + a + '-' + b) };
  }
  // in the page view the card floats over the page (below the chosen sentence if it is in the upper half, else above)
  // since a page has no room to give: pushed into the flow it would only land on the next page
  function drawTree(force) {
    const r = $('#reader'), old = $('.stree'), s = treeOn() && S.cur.sid ? curSent() : null, pg = !!(window.LVPager && LVPager.on());
    const key = s ? [s.id, std(), pg, JSON.stringify(S.cats)].join('|') : '';
    if (!r || (!force && (old ? old.dataset.k : '') === key)) return;
    const se = s && $(`#reader .s[data-sid="${s.id}"]`), para = se && se.closest('.para');
    // the chosen sentence (else the one the old tree hung under) stays where it is on screen
    const ref = se || (old && old.previousElementSibling), t0 = ref ? ref.getBoundingClientRect().top : 0, same = old && s && old.dataset.k.startsWith(s.id + '|');
    if (old) old.remove();
    const svg = para && LVInsight.treeSVG(s, treeX(para.clientWidth - 16));
    const card = svg && `<div class="stree${same ? ' st-na' : ''}${pg ? ' st-float' : ''}" data-k="${esc(key)}" role="group" aria-label="구문 트리"><div class="st-h"><b>구문 트리</b>${LVInsight.TKEY}<button class="st-x" data-tree-x title="구문 트리 닫기 (D) — 분석 › 문장에서 다시 켭니다" aria-label="구문 트리 닫기">×</button></div><div class="st-b" data-sid="${esc(s.id)}">${svg}</div></div>`;
    if (card && pg) { document.body.insertAdjacentHTML('beforeend', card); floatTree(); return; }
    if (card) para.insertAdjacentHTML('afterend', card);
    if (ref && ref.isConnected && !pg) { const d = ref.getBoundingClientRect().top - t0; if (Math.abs(d) > 1) { const w = $('#readerWrap'), was = w.scrollTop; w.scrollTop += d; if (w.scrollTop === was) scrollBy(0, d); } }
  }
  function floatTree() {
    const c = $('.stree.st-float'); if (!c) return;
    const se = $(`#reader .s[data-sid="${S.cur.sid}"]`), R = $('#reader').getBoundingClientRect(), r = se ? se.getBoundingClientRect() : R, up = r.top + r.bottom > R.top + R.bottom;
    Object.assign(c.style, { left: R.left + 14 + 'px', width: R.width - 28 + 'px', top: up ? R.top + 10 + 'px' : '', bottom: up ? '' : innerHeight - R.bottom + 10 + 'px' });
  }
  function setTree(on) {
    S.stree = !!on;
    applyView(); renderPane();
    toast(S.stree ? (S.cur.sid ? '고른 문장 아래에 구문 트리를 펼쳤습니다.' : '문장을 누르면 그 아래에 구문 트리가 펼쳐집니다.') : '구문 트리를 닫았습니다 — 분석 › 문장 › 구문 트리(D)로 다시 켭니다.', 3200);
  }
  // a node lights its words in the text (and its branch); a word of the chosen sentence lights its path in the tree
  let tHot = '';
  function treeHover(e) {
    const t = e.target, g = t.closest && t.closest('.stv [data-a]'), w = !g && t.closest && t.closest('#reader .s .w');
    const sid = g ? g.closest('[data-sid]').dataset.sid : w ? w.closest('.s').dataset.sid : '';
    const a = g ? +g.dataset.a : w ? +w.dataset.i : -1, b = g ? +g.dataset.b : a + 1;
    const k = a < 0 ? '' : sid + (g ? ':' : '.') + a + '-' + b; if (k === tHot) return; tHot = k;
    $$('#reader .w.tw-on').forEach(x => x.classList.remove('tw-on'));
    $$('.stv.hot').forEach(v => { v.classList.remove('hot'); v.querySelectorAll('.on').forEach(x => x.classList.remove('on')); });
    if (a < 0) return;
    if (g) { const se = $(`#reader .s[data-sid="${sid}"]`); for (let i = a; i < b; i++) { const x = se && se.querySelector(`.w[data-i="${i}"]`); x && x.classList.add('tw-on'); } }
    $$(`.st-b[data-sid="${sid}"] .stv`).forEach(v => { v.classList.add('hot'); v.querySelectorAll('[data-a]').forEach(x => { const xa = +x.dataset.a, xb = +x.dataset.b; if (g ? xa >= a && xb <= b : xa <= a && xb > a) x.classList.add('on'); }); });
  }
  function treeClick(e) {
    if (e.target.closest('[data-tree-x]')) { setTree(false); return true; }
    const g = e.target.closest('.stv [data-a]'); if (!g) return !!e.target.closest('.stree');
    const sid = g.closest('[data-sid]').dataset.sid, a = +g.dataset.a, b = +g.dataset.b;
    if (g.hasAttribute('data-lf')) { select(sid, a); return true; }
    const k = sid + ':' + a + '-' + b; if (!fold.delete(k)) fold.add(k);
    tHot = ''; drawTree(true); renderPane(); return true;
  }
  function setSyn(v) {
    if (v === 'coord') return setPar(true);   // the pane's 병렬 tab
    if (v !== 'off' && !LVInsight.LAYERS.some(x => x[0] === v)) return;
    if (v !== 'off' && synActive() && S.syn !== v) toast(`겹쳐 보기는 한 번에 하나씩 — ${SYN_SHORT[S.syn]} 대신 ${SYN_SHORT[v]}${(SYN_SHORT[v].slice(-1).charCodeAt(0) - 0xAC00) % 28 ? '을' : '를'} 보여 줍니다.`, 2400);
    S.syn = v; store.set('synLayer', v);
    if (v !== 'off' || parActive()) { S.synCard = v !== 'off' ? v : 'coord'; store.set('syn', S.synCard); }   // layer off, 병렬 on: the card shows 병렬
    applyView(); renderPane();
  }
  function synTip() {
    const c = colorsOn() ? colorName() : '';
    return ({
      phrase: c ? `구(NP·VP·PP…)를 핵심어의 ${c} 색 상자로, 절을 바깥 틀로 보여 줍니다` : '구(NP·VP·PP…)를 괄호 상자로, 절을 바깥 틀로 보여 줍니다',
      tree: c ? `성분(주어·서술어…)을 ${c} 색 밑줄과 이름으로, 안긴 절을 안쪽 틀로 보여 줍니다` : '성분(주어·서술어…)을 밑줄과 이름으로, 안긴 절을 안쪽 틀로 보여 줍니다',
      attn: S.unit === 'doc' ? '문단에 마우스를 올리거나 누르면, 그 문단이 되돌아보는 문단일수록 진하게 칠해지고 몇 %인지 붙습니다' : S.unit === 'para' ? '문장에 마우스를 올리거나 누르면, 같은 문단에서 그 문장이 되돌아보는 문장일수록 진하게 칠해집니다' : `단어를 누르거나 올려 두면 그 단어가 주의를 두는 단어가 ${c ? c + ' 색으로 ' : ''}진하게 칠해집니다`,
    })[S.syn] || '';
  }
  /* The row under the toolbar is only the colour key of the chosen 보기 (its items, on/off by a tap) and what is laid over it
     (구문, 정밀분석) — every other setting lives in its own toolbar menu. With nothing to show it is not drawn at all. */
  const SYN_SHORT = { coord: '병렬', phrase: '구 구조', tree: '성분 계층', attn: '어텐션' };
  const anyFxOn = () => S.fx.hl || S.fx.fg || S.fx.size || S.fx.font || S.fx.em;
  // the name of what the words are coloured by: 품사, or 성분 under 문장성분
  const colorName = () => S.color === 'role' ? '성분' : COLOR_KO[S.color];

  // 전체 first: from 전체 a tap on one category shows that one alone, more taps add or take away (catPick)
  function catChips(mode, par) {
    const list = catList(mode), all = list.every(c => catState(mode, c.k).on);
    return `<button class="lg lg-all" data-m="${mode}" data-lg="all" aria-pressed="${all}" data-tip="모든 범주를 칠합니다">전체</button>` + list.map(c => {
      const st = catState(mode, c.k), pick = st.on && !all;
      return `<button class="lg${st.on ? '' : ' off'}${pick ? ' pick' : ''}" data-m="${mode}" data-cat="${c.k}" aria-pressed="${pick}" data-tip="${esc(c.d)}${par[c.k] ? ` · 병렬 ${par[c.k]}곳` : ''}" style="${chipLook(c, st)}">${c.n}${S.fx.size && st.size !== 100 ? `<em>${st.size}%</em>` : ''}${par[c.k] ? `<em class="par">‖${par[c.k]}</em>` : ''}</button>`;
    }).join('');
  }
  function catPick(mode, k) {
    const list = catList(mode), on = c => catState(mode, c.k).on;
    if (list.every(on)) list.forEach(c => catState(mode, c.k).on = c.k === k);
    else { const st = catState(mode, k); st.on = !st.on; if (!list.some(on)) list.forEach(c => catState(mode, c.k).on = true); }
  }
  function renderLegend() {
    renderBar(); drawTree();   // the tree follows what 문장성분 shows (it redraws only when that changed)
    const L = $('#legend');
    let h = S.ui.tools ? '' : '<button class="act" data-lg="showTools" title="읽기 도구 막대 펼치기 ( \\ )">▾ 읽기 도구</button>';
    // only the categories that are on, each drawn exactly as it looks in the text; switching them is in the 보기 menu.

    if (catList()) {
      const P = parallelCounts();
      [S.color].forEach((mode, gi) => {
        const par = P.cat || {}, list = catList(mode), on = list.filter(c => catState(mode, c.k).on), hid = list.length - on.length;
        const name = colorName();
        h += `<button class="lg-h${gi ? ' lg-h3' : ''}"${gi ? '' : ' id="lgColor"'} data-open="color" title="${name}의 범주 — 켜고 끄기는 보기 메뉴">${name}<i>›</i></button>`
          + on.map(c => `<span class="lg key" data-m="${mode}" data-cat="${c.k}" data-tip="${esc(c.d)}" style="${chipLook(c, catState(mode, c.k))}">${c.n}${par[c.k] ? `<em class="par" title="병렬 ${par[c.k]}곳">‖${par[c.k]}</em>` : ''}</span>`).join('')
          + (hid ? `<button class="lg-more" data-open="color" title="꺼 둔 ${name} 범주 ${hid}개 — 보기 메뉴에서 켜기">${on.length ? '+' + hid + ' 꺼 둠' : '모두 꺼 둠 — 켜기'}</button>` : '');
        if (on.length && !anyFxOn()) h += '<button class="lg-hint" id="lgFx" data-open="fx">표시가 모두 꺼져 있어 색이 보이지 않습니다 — 표시 메뉴에서 켜기</button>';
      });
    }
    if (S.sim) { const u = simUnit(); h += `<button class="lg-h" data-open="unit" title="분석 메뉴 — 의미 유사도">의미 유사도<i>›</i></button><span class="lg-t">${(u === '문단' ? S.cur.pid != null : S.cur.sid) ? `고른 ${u}과 뜻이 가까운 ${u}일수록 진하게` : `${u}을 하나 고르면 뜻이 가까운 ${u}이 칠해집니다`}</span>`; }
    if (tlActive()) h += `<span class="lg-t syn-tip"><b>트리 선</b> 낱말 위 선의 색 — 그 낱말이 구문 트리에서 놓인 높이(병렬 안은 그 병렬의 높이) ${LVInsight.PKEY} · 높이가 바뀌는 곳은 색이 이어서 바뀝니다${S.tw ? ' · 물결: 높을수록 두껍게(문장마다 맨 위 100% → 가장 낮은 곳 10%)' : ''}</span>`;
    if (parActive()) h += `<span class="lg-t syn-tip"><b>병렬</b> 나란히 이어진 말 앞의 번호 — 모양은 종류 ${LVInsight.SKEY} · 색은 구문 트리에서의 높이 ${LVInsight.PKEY}</span>`;
    if (synActive()) h += `<span class="lg-t syn-tip"><b>${SYN_SHORT[S.syn]}</b> ${synTip()}</span>`;
    L.innerHTML = h; L.hidden = !h;
    pxInfo();
    L.classList.toggle('tall', L.offsetHeight > 110);   // a tall bar scrolls away with the text instead of covering it
    renderPop();
  }
  // category chips and their fine-tuning controls: the same handler serves the colour key and the 보기 / 표시 menus
  function legendClick(e) {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open) return openPop(b.dataset.open, b);
    if (b.dataset.syn) return setSyn(b.dataset.syn);
    const mode = b.dataset.m || S.color, box = e.currentTarget && e.currentTarget.querySelector ? e.currentTarget : $('#legend');
    if (!catList(mode) && !b.dataset.lg) return;
    if (b.dataset.em) {
      const st = catState(mode, b.dataset.cat); st[b.dataset.em] = !st[b.dataset.em]; if (!st.on) st.on = true; fxOn('em');
    } else if (b.dataset.sz) {
      const st = catState(mode, b.dataset.cat);
      st.size = Math.max(70, Math.min(200, st.size + (b.dataset.sz === '+' ? 10 : -10)));
      if (!st.on) st.on = true; fxOn('size');
    } else if (b.dataset.rc) {
      const st = catState(mode, b.dataset.rc); delete st.bg; delete st.fg;
    } else if (b.dataset.cat) {
      catPick(mode, b.dataset.cat);
    } else switch (b.dataset.lg) {
      case 'all': catList(mode).forEach(c => catState(mode, c.k).on = true); break;
      case 'core': catList(mode).forEach(c => catState(mode, c.k).on = CORE.includes(c.k)); break;
      case 'resetSize': catList(mode).forEach(c => catState(mode, c.k).size = 100); break;
      case 'resetColor': catList(mode).forEach(c => { const st = catState(mode, c.k); delete st.bg; delete st.fg; }); break;
      case 'resetFont': catList(mode).forEach(c => delete catState(mode, c.k).font); break;
      case 'resetEm': catList(mode).forEach(c => { const st = catState(mode, c.k); delete st.b; delete st.u; delete st.i; }); break;
      case 'showTools': return setUi('tools', true);
      default: return;
    }
    store.set('cats', S.cats); buildCatStyle(); paintSyntax(); renderLegend();
    const dm = b.dataset.m ? `[data-m="${b.dataset.m}"]` : '';
    const again = b.dataset.em ? box.querySelector(`[data-em="${b.dataset.em}"][data-cat="${b.dataset.cat}"]`) : b.dataset.cat ? box.querySelector(`[data-cat="${b.dataset.cat}"]${dm}${b.dataset.sz ? `[data-sz="${b.dataset.sz}"]` : '.lg'}`) : box.querySelector(`[data-lg="${b.dataset.lg}"]${dm}`);
    again && again.focus();
  }

  /* ---------- the menus ----------
     분석 · 보기 · 설정 are the toolbar's pop-up menus (openPop: anchored where it was opened, Esc or a click elsewhere closes
     it, on a phone a sheet from the bottom); 전체화면 is the icon beside them. Each holds everything of its kind and says what
     each choice does. 표시 belongs to 보기: its five ways sit at the foot of the 보기 menu, and the settings for each category
     open in a pop-up of their own from there (‹ 보기 goes back). The colour key and the analysis panel open the same menus. */
  const UNITS = ['doc', 'para', 'sent', 'clause', 'phrase', 'word', 'morph'];
  const UNIT_INFO = { doc: '문단끼리의 흐름', para: '문장끼리의 연결', sent: '절과 구로 짠 짜임', clause: '절 안의 구', phrase: '구 안의 단어', word: '형태소 · 기본형 · 뜻', morph: '형태소마다 하는 일' };
  const CORE = ['noun', 'verb', 'subject', 'predicate', 'NP', 'VP'], CORE_KO = { pos: '명사·동사만', role: '주어·서술어만', phrase: '명사구·동사구만' };
  const SEG_TIP = { ko: '학교 문법: 9품사 · 7문장성분', en: '영문법: 8품사 · 문장의 5요소(S·V·O·C·M)', tall: '세로로 긴 화면(세워 든 휴대폰 · 태블릿)에 맞춥니다', wide: '가로로 긴 화면(모니터 · 눕힌 태블릿)에 맞춥니다' };
  const FIT_INFO = { tall: '쪽 폭은 그대로, 화면 높이를 다 씁니다.', wide: '한 쪽을 화면 폭에 맞춰 넓히고 글 · 그림 · 표를 다시 배치합니다.' };
  const seg = (attr, opts, cur, label, note) => `<div class="pseg" role="radiogroup" aria-label="${label}"><span class="pseg-l">${label}${note ? `<small>${note}</small>` : ''}</span><span class="pseg-b">${opts.map(([v, n]) => `<button role="radio" ${attr}="${v}" aria-checked="${v === cur}" data-tip="${SEG_TIP[v]}">${n}</button>`).join('')}</span></div>`;
  // 의미 유사도 follows the unit: 글 · 문단 compare paragraphs, every smaller unit compares sentences
  const simUnit = () => S.unit === 'doc' || S.unit === 'para' ? '문단' : '문장';
  const FX_INFO = [['hl', '하이라이트', '단어 뒤에 배경색'], ['fg', '글자색', '글자 자체에 색'], ['size', '글자 크기', '범주마다 크게 · 작게'], ['font', '글씨체', '범주마다 명조 · 고딕 · 손글씨 …'], ['em', '강조', '범주마다 굵게 · 밑줄 · 기울임']];
  // 병렬 구조 shows under the 보기 chosen (품사 or 문장성분): the shape of a number is the kind of 병렬, its colour the height in the 구문 트리
  const parRow = () => { const n = S.par ? parTotal() : 0; return toggle('data-pa="par"', S.par, '병렬 구조', S.par ? `이 글에 ${n ? n + '곳' : '없음'}` : '나란히 이어진 말에 번호', 'W', 0, 'tgPar', '나란히 이어진 절 · 성분 · 구 앞에 번호 — 모양은 병렬의 종류, 색은 구문 트리에서의 높이') + (S.par ? `<div class="pkeys">${LVInsight.SKEY}${LVInsight.PKEY}</div>` : ''); };
  // 구문 트리 선 shows under any 보기: over each word, in the 병렬 lines' track, a 5 px line in the colour of its height in the tree, as the 병렬 numbers
  const tlRow = () => toggle('data-pa="tl"', S.tl, '구문 트리 선', S.tl ? '선 색 = 구문 트리에서의 높이' : '낱말 위에 높이를 색으로', 'L', !S.doc, 'tgTl', '문장마다 낱말 바로 위, 병렬 선 자리에 굵은 선 — 색은 그 낱말이 구문 트리에서 놓인 높이, 병렬 안에서는 그 병렬의 높이(병렬 번호와 같은 색: 위 빨강 → 아래 보라, 문장에만 딸린 낱말은 회색), 높이가 바뀌는 곳은 색이 그라데이션으로 이어집니다')
    + (S.tl ? toggle('data-pa="tw"', S.tw, '물결', S.tw ? '높을수록 두껍게' : '높이를 두께로도', '⇧L', !S.doc, 'tgTw', '선 두께도 구문 트리의 높이를 따릅니다 — 문장마다 맨 위 높이가 100%(7.5 px), 가장 낮은 높이가 10%(0.75 px), 그 사이 높이는 고르게 나눕니다. 선의 아래쪽은 그대로 두고 위쪽만 오르내려, 낱말에서 낱말로 물결처럼 이어집니다').replace('class="pr sw"', 'class="pr sw sub"') : '');   // 물결, shown under the line while it is on
  // 겹쳐 보기: one layer at a time over the text, in the colours of the chosen 보기
  const layInfo = k => ({ off: '하나를 골라 본문 위에 겹칩니다.', tree: '성분(주어 · 서술어 …)에 밑줄과 이름, 안긴 절은 안쪽 틀', phrase: '구(명사구 · 동사구 …)는 상자, 절은 바깥 틀',
    attn: S.unit === 'doc' ? '문단이 되돌아보는 문단일수록 진하게' : S.unit === 'para' ? '문장이 되돌아보는 문장일수록 진하게' : '단어가 주의를 두는 단어일수록 진하게' })[k];
  // a menu row: name and a short note on one line, the longer explanation on hover (tip); a switch at the end
  const toggle = (attr, on, name, desc, key, off, id, tip) => `<button class="pr sw" role="menuitemcheckbox" ${attr} aria-checked="${!!on}"${off ? ' disabled' : ''}${id ? ` id="${id}"` : ''}${tip ? ` data-tip="${tip}"` : ''}><span class="pr-t"><b>${name}</b>${desc ? `<small>${desc}</small>` : ''}</span>${key ? `<kbd>${key}</kbd>` : ''}<i class="pr-sw" aria-hidden="true"></i></button>`;
  // one choice out of a few, as a full-width row (분석 단위 · 보기 · 겹쳐 보기 · 전체화면 맞춤); what each does shows on hover
  const segw = (attr, opts, cur, tips, label) => `<div class="pseg-b full" role="radiogroup" aria-label="${label}">${opts.map(([v, n], i) => `<button role="radio" ${attr}="${v}" aria-checked="${v === cur}" data-tip="${tips[i]}">${n}</button>`).join('')}</div>`;
  /* 표시 menu, below the five switches: one row per category with every control in its own column — highlight colour · text colour
     · size · typeface · bold/underline/italic. A column whose way is off is dimmed but still works: changing a value there switches
     that way on (fxOn). The first cell previews the category as it looks in the text. */
  function tuneRows() {
    const items = catList(); if (!items) return '';
    const d = k => S.fx[k] ? '' : ' dim', col = (k, n) => `<span role="columnheader" class="c${d(k)}" title="${n}${S.fx[k] ? '' : ' — 꺼짐 (값을 바꾸면 켜집니다)'}">${FX_ICON[k]}</span>`;
    const head = `<div class="fxt-r fxt-h" role="row"><span role="columnheader">범주</span>${col('hl', '하이라이트 색')}${col('fg', '글자색')}<span></span>${col('size', '글자 크기')}${col('font', '글씨체')}${col('em', '굵게 · 밑줄 · 기울임')}</div>`;
    const rows = items.map(c => {
      const st = catState(S.color, c.k);
      return `<div class="fxt-r${st.on ? '' : ' off'}" role="row"><span class="lg" data-cat="${c.k}" style="${chipLook(c, st)}" data-tip="${esc(c.d)}${st.on ? '' : ' (보기 메뉴에서 꺼 둔 범주)'}">${c.n}</span>`
        + `<span class="c${d('hl')}"><label class="swc" title="${c.n} 하이라이트 색"><input type="color" data-col="bg" data-cat="${c.k}" value="${toHex(hlOf(c, st))}" aria-label="${c.n} 하이라이트 색"><i class="swc-hl" style="background:${hlOf(c, st)}"></i></label></span>`
        + `<span class="c${d('fg')}"><label class="swc" title="${c.n} 글자색"><input type="color" data-col="fg" data-cat="${c.k}" value="${toHex(fgOf(c, st))}" aria-label="${c.n} 글자색"><i class="swc-fg" style="color:${fgOf(c, st)}">가</i></label></span>`
        + `<span class="c">${st.bg || st.fg ? `<button class="rst" data-rc="${c.k}" title="${c.n} 색을 기본값으로" aria-label="${c.n} 색을 기본값으로">↺</button>` : ''}</span>`
        + `<span class="c${d('size')}"><span class="sz"><button data-sz="-" data-cat="${c.k}" aria-label="${c.n} 글자 작게">−</button><span>${st.size}%</span><button data-sz="+" data-cat="${c.k}" aria-label="${c.n} 글자 크게">+</button></span></span>`
        + `<span class="c${d('font')}"><select class="fsel" data-font="${c.k}" aria-label="${c.n} 글씨체">${Object.entries(FONTS).map(([k, fo]) => `<option value="${k}"${(st.font || '') === k ? ' selected' : ''}>${fo.n}</option>`).join('')}</select></span>`
        + `<span class="c${d('em')}"><span class="emset" role="group" aria-label="${c.n} 강조">${EMS.map(e => `<button class="em-${e.k}" data-em="${e.k}" data-cat="${c.k}" aria-pressed="${!!st[e.k]}" title="${c.n} ${e.n}" aria-label="${c.n} ${e.n}">${e.s}</button>`).join('')}</span></span></div>`;
    }).join('');
    const list = items.map(c => catState(S.color, c.k));
    let r = '';
    if (list.some(st => st.bg || st.fg)) r += '<button data-lg="resetColor">색 기본값</button>';
    if (list.some(st => st.size !== 100)) r += '<button data-lg="resetSize">크기 모두 100%</button>';
    if (list.some(st => st.font)) r += '<button data-lg="resetFont">글씨체 기본</button>';
    if (list.some(st => st.b || st.u || st.i)) r += '<button data-lg="resetEm">강조 모두 해제</button>';
    return `<div class="fxt-w"><div class="fxt" role="table" aria-label="범주별 표시">${head}${rows}</div></div>${r ? `<div class="pacts">${r}</div>` : ''}`;
  }
  // 표시: the five ways as tiles, at the foot of the 보기 menu and atop its own pop-up
  const fxTiles = () => `<div class="fxsw" role="group" aria-label="표시 방법">${FX_INFO.map(([f, n, dsc]) => `<button class="fxb" data-fx="${f}" role="switch" aria-checked="${!!S.fx[f]}" title="${n} — ${dsc}">${FX_ICON[f]}<b>${n}</b><i class="fxb-d" aria-hidden="true"></i></button>`).join('')}</div>`;
  function popHTML(k) {
    if (k === 'unit') return `<h4 id="popTitle">분석 단위 <span><kbd>1</kbd>–<kbd>7</kbd></span></h4>${segw('data-unit', UNITS.map(u => [u, UNIT_KO[u]]), S.unit, UNITS.map((u, i) => `${UNIT_INFO[u]} (${i + 1})`), '분석 단위')}<p class="pop-n">${UNIT_KO[S.unit]} — ${UNIT_INFO[S.unit]}</p>
      <h4>문장 구조</h4><div class="pl">${toggle('data-pa="tree"', S.stree, '구문 트리', '고른 문장 아래 나무 그림', 'D', 0, 'tgTree', '고른 문장 아래에 절 · 성분 · 구 · 병렬을 잇는 나무 그림 — 마디를 누르면 접고 펼칩니다')}</div>
      <h4>겹쳐 보기 <span><kbd>Y</kbd></span></h4>${segw('data-syn', ['off', 'tree', 'phrase', 'attn'].map(v => [v, v === 'off' ? '끔' : SYN_SHORT[v]]), S.syn, ['off', 'tree', 'phrase', 'attn'].map(layInfo), '겹쳐 보기')}<p class="pop-n">${layInfo(S.syn)}</p>
      <h4>관계 · 방식</h4><div class="pl">${toggle('data-pa="sim"', S.sim, '의미 유사도', `뜻이 가까운 ${simUnit()}일수록 진하게`, 'M', 0, 'tgSim', '글 · 문단 단위는 문단끼리, 그보다 작은 단위는 문장끼리 견줍니다')}${toggle('data-pa="precise"', PX.on, '정밀분석', `${esc(T('ai'))}가 품사 · 성분을 다시 확인`, '', 0, 'tgPrecise', '화면에 보이는 문장부터 다시 확인해 본문에 적용합니다. 끄면 자체 분석(규칙 기반 추정)')}<p class="pop-n px-info"></p></div>
      <div class="pop-f"><button data-pa="panel" data-tab="analysis">분석 패널에서 자세히<kbd>]</kbd></button></div>`;
    if (k === 'color') {
      const lg = std(), m = S.color, d = { none: '색 없이 원문 그대로', pos: lg === 'ko' ? '명사 · 동사 · 조사 … 학교 문법의 아홉 갈래' : '명사 · 동사 · 전치사 … 영문법의 여덟 갈래와 한정사 · 조동사 · 수사', role: '주어 · 서술어 · 목적어 … 문장에서 맡은 일' };
      let h = `<h4 id="popTitle">보기 <span><kbd>C</kbd></span></h4>${segw('data-color', [['none', '없음'], ['pos', '품사'], ['role', '문장성분']], m, [d.none, d.pos, d.role], '보기')}<p class="pop-n">${d[m]}</p>`;
      if (catList()) {
        const P = parallelCounts();
        h += `<div class="pl">${parRow()}${tlRow()}</div><div class="pseg-w">${seg('data-std', [['ko', '한국어'], ['en', '영어']], lg, '문법 기준', S.std ? '' : '글에 맞춤')}</div>`
          + `<h4>${colorName()} 범주 <span>하나만 · 더 누르면 함께</span></h4><div class="pchips">${catChips(m, P.cat || {})}${CORE_KO[m] ? `<button class="core" data-m="${m}" data-lg="core">${CORE_KO[m]}</button>` : ''}</div>`
          + `<h4>표시 <span>여럿을 함께</span></h4>${fxTiles()}`;
      }
      if (!catList()) h += `<div class="pl">${tlRow()}</div>`;
      return h + `<div class="pop-f">${colorsOn() ? `<button data-open="fx">${colorName()}마다 색 · 크기 · 글씨체 · 강조</button>` : ''}<button data-open="preset">보기 프리셋 1 · 2 · ★</button></div>`;
    }
    if (k === 'preset') {
      const row = n => {
        const p = preGet(n), on = preOn(n);
        return `<div class="pre-r"><button class="pr" role="menuitemcheckbox" data-pre="${n}" aria-checked="${on}"><i class="pre-i${p ? '' : ' vac'}${on ? ' on' : ''}" aria-hidden="true">${preName(n)}</i><span class="pr-t"><b>${n == 3 ? '사용자 지정' : '프리셋 ' + n}${on ? ' · 지금 화면' : ''}</b><small>${esc(preDesc(n))}</small></span></button><span class="pre-a"><button data-pre-save="${n}" title="지금 화면의 보기와 표시를 여기에 담습니다">저장</button>${preOwn()[n] ? `<button data-pre-reset="${n}">${n == 3 ? '비우기' : '처음 값'}</button>` : ''}</span></div>`;
      };
      return `<div class="pop-hd"><button class="pop-back" data-open="color" title="보기 메뉴로 돌아가기">‹ 보기</button><h4 id="popTitle">보기 프리셋 <span>도구 막대의 1 · 2 · ★</span></h4></div><div class="pl" role="menu">${[1, 2, 3].map(row).join('')}</div><p class="pop-n">누르면 그 보기와 표시로 바뀌고, 다시 누르면 앞의 보기로 돌아갑니다. 저장은 지금 화면의 보기 · 범주 · 표시(색 · 크기 · 글씨체 · 강조)를 그 자리에 담습니다. 도구 막대의 단추를 길게 누르거나 오른쪽 클릭해도 이 창이 열립니다.</p>`;
    }
    if (k === 'fs') return `<h4 id="popTitle">본문 글자 크기</h4>${fsRow()}${S.showTr ? trRow() : ''}${S.fs !== 19 ? '<div class="pacts"><button data-pa="fsReset">기본 크기 19px로</button></div>' : ''}<p class="pop-n">범주마다 다른 크기는 보기 › 표시에서 바꿉니다.</p>`;
    if (k === 'fx') {
      const h = `<div class="pop-hd"><button class="pop-back" data-open="color" title="보기 메뉴로 돌아가기">‹ 보기</button><h4 id="popTitle">표시 — ${colorsOn() ? colorName() + ' ' : ''}범주를 어떻게 드러낼까</h4></div>`;
      if (!colorsOn()) return h + `<p class="pop-n">표시는 보기에서 고른 품사 · 성분의 색을 드러내는 방법입니다. <button class="pop-l" data-color="pos">품사로 보기</button> · <button class="pop-l" data-color="role">문장성분으로 보기</button></p>`;
      return h + fxTiles() + `<h4>범주마다 다르게 <span>흐린 칸도 바꾸면 그 표시가 켜집니다</span></h4>${tuneRows()}`;
    }
    if (k === 'read') {
      const figs = S.proj && S.proj.figs && Object.keys(S.proj.figs).length;
      return `<h4 id="popTitle">읽기</h4><div class="pl" role="menu">${toggle('data-pa="paged"', S.paged, '페이지 넘김', '옆으로 넘겨 읽기', 'B', 0, 0, '한 쪽씩 나누어 옆으로 쓸어 넘기기 · 끄면 위아래 스크롤')}${toggle('data-pa="focus"', S.focus, '집중', '고른 문장만 또렷하게', 'F')}${toggle('data-pa="tr"', S.showTr, '번역 병기', '문장 아래에 번역', 'T')}${S.showTr ? trRow() : ''}${figs ? toggle('data-pa="fig"', S.showFig, '그림·표', 'PDF의 그림과 표', 'G') : ''}<button class="pr one" data-pa="speak"><i class="pr-c pr-spk" aria-hidden="true"></i><span class="pr-t"><b>소리 내어 읽기</b><small>고른 문장</small></span><kbd>R</kbd></button></div>
        <h4>본문 글자 크기</h4>${fsRow()}
        <h4>전체화면 맞춤 <span><kbd>O</kbd></span></h4>${segw('data-fit', [['tall', '세로 화면'], ['wide', '가로 화면']], S.fit, [SEG_TIP.tall, SEG_TIP.wide], '전체화면 맞춤')}<p class="pop-n">${FIT_INFO[S.fit]}</p>
        <div class="pop-f"><button data-pa="panel" data-tab="translate">번역 방식 · 언어 · 내보내기</button></div>`;
    }
    return '';
  }
  const fsRow = () => `<div class="prange"><button data-pa="fsDown" aria-label="본문 글자 작게">A−</button><input type="range" data-range="fs" min="13" max="30" step="1" value="${S.fs}" aria-label="본문 글자 크기"><button data-pa="fsUp" aria-label="본문 글자 크게">A+</button><output data-for="fs">${S.fs}px</output></div>`;
  const trRow = () => `<div class="prange"><span>번역 글자</span><button data-pa="trDown" aria-label="번역 글자 작게">가−</button><input type="range" data-range="tr" min="50" max="160" step="10" value="${S.trSize}" aria-label="병기한 번역 글자 크기 (본문 대비 %)"><button data-pa="trUp" aria-label="번역 글자 크게">가+</button><output data-for="tr">${S.trSize}%</output></div>`;
  const POP = { k: null, a: null, sel: '' };
  const HEAD = { unit: '#hUnit', color: '#hColor', fx: '#hColor', preset: '#hColor', read: '#hTools', fs: '#tgFs' };
  function openPop(k, a) {
    // asked from inside a menu (보기 → 표시, ‹ 보기, → 분석 메뉴): the new one opens under its own toolbar button, or where the last one was
    // from the colour key below the toolbar: under the menu's own button, so each menu always opens in one place
    const inner = !!(a && $('#pop').contains(a));
    if (inner) a = POP.a && POP.a.closest('.toolbar') ? $(HEAD[k]) : POP.a;
    else if (a && a.closest('#legend') && S.ui.tools && $(HEAD[k]).offsetWidth) a = $(HEAD[k]);
    else if (POP.k && POP.a === a && HEAD[POP.k] === HEAD[k]) return closePop();   // its button again (also 보기 while 표시 is open)
    $('#viewMenu').hidden = true; $('#moreMenu').hidden = true;
    POP.k = k; POP.a = a || $(HEAD[k]); POP.sel = POP.a && POP.a.id ? '#' + POP.a.id : HEAD[k];
    $$('[data-pop]').forEach(b => b.setAttribute('aria-expanded', b === POP.a));
    const p = $('#pop'); p.dataset.k = k; p.hidden = false;
    renderPop(true);
    const f = p.querySelector('[aria-checked=true]') || p.querySelector('.pr, button'); if (f) f.focus({ preventScroll: true });
  }
  function closePop(back) {
    if (!POP.k) return;
    const a = POP.a; POP.k = POP.a = null;
    $('#pop').hidden = true; $$('[data-pop]').forEach(b => b.setAttribute('aria-expanded', false));
    if (back && a && a.isConnected) a.focus({ preventScroll: true });
  }
  function renderPop(fresh) {
    if (!POP.k) return;
    const p = $('#pop'), body = $('#popBody'), act = document.activeElement;
    // while a slider is being dragged only its number changes, so the drag is not cut off
    if (!fresh && act && act.type === 'range' && p.contains(act)) { $$('#pop output[data-for=tr]').forEach(o => o.textContent = S.trSize + '%'); $$('#pop output[data-for=fs]').forEach(o => o.textContent = S.fs + 'px'); return; }
    if (!fresh && act && (act.type === 'color' || act.tagName === 'SELECT') && p.contains(act)) return;
    const focus = act && p.contains(act) ? [...p.querySelectorAll('button,input,select,summary')].indexOf(act) : -1, top = body.scrollTop;
    body.innerHTML = popHTML(POP.k); body.scrollTop = top;
    if (focus >= 0) { const f = p.querySelectorAll('button,input,select,summary')[focus]; if (f) f.focus({ preventScroll: true }); }
    pxInfo(); placePop();
  }
  function placePop() {
    if (!POP.k) return;
    const p = $('#pop'), sheet = matchMedia('(max-width: 900px)').matches;
    if (!POP.a || !POP.a.isConnected) POP.a = $(POP.sel) || $(HEAD[POP.k]);
    p.classList.toggle('sheet', sheet);
    if (sheet) { p.style.left = p.style.top = ''; $('#popBody').style.maxHeight = ''; return; }
    const r = POP.a ? POP.a.getBoundingClientRect() : null;
    if (!r || !r.width) { closePop(); return; }
    const w = p.offsetWidth, left = Math.max(10, Math.min(r.left - 8, innerWidth - w - 10)), top = r.bottom + 9;
    p.style.left = left + 'px'; p.style.top = top + 'px';
    p.querySelector('.pop-ar').style.left = Math.max(14, Math.min(w - 26, r.left + Math.min(r.width / 2, 28) - left - 6)) + 'px';
    $('#popBody').style.maxHeight = Math.max(200, innerHeight - top - 14) + 'px';
  }
  function popClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    if (b.dataset.unit) return setUnit(b.dataset.unit);
    if (b.dataset.color) return setColor(b.dataset.color);

    if (b.dataset.std) return setStd(b.dataset.std);
    if (b.dataset.syn) return setSyn(b.dataset.syn);

    if (b.dataset.fx) return setFx(b.dataset.fx, !S.fx[b.dataset.fx]);
    if (b.dataset.fit) return setFit(b.dataset.fit);
    if (b.dataset.pre) return preApply(+b.dataset.pre);
    if (b.dataset.preSave) return preSave(+b.dataset.preSave);
    if (b.dataset.preReset) return preReset(+b.dataset.preReset);
    switch (b.dataset.pa) {
      case 'precise': return pxToggle();
      case 'sim': return toggleSim();
      case 'par': return setPar(!S.par);
      case 'tl': return setTl(!S.tl);
      case 'tw': return setTw(!S.tw);
      case 'tree': return setTree(!S.stree);
      case 'full': return toggleFull();
      case 'paged': return togglePaged();
      case 'focus': return toggleFocus();
      case 'tr': return toggleTr();
      case 'fig': return toggleFig();
      case 'speak': return speak();
      case 'fsUp': return setFs(S.fs + 1);
      case 'fsDown': return setFs(S.fs - 1);
      case 'fsReset': return setFs(19);
      case 'trUp': return setTrSize(S.trSize + 10);
      case 'trDown': return setTrSize(S.trSize - 10);
      case 'panel': return showPanel(b.dataset.tab);
    }
    return legendClick(e);
  }
  // one function per choice, shared by the toolbar, its menus, the panel's header and the keyboard
  function setUnit(u) { if (!UNITS.includes(u)) return; S.unit = u; store.set('unit', u); applyView(); markCur(); paintVec(); renderPane(); }
  function setColor(c) {
    if (!COLOR_KO[c]) return;
    S.color = c; store.set('color', c);
    applyView(); renderPane();
  }
  // the grammar the colours follow; the marks in the text stay, only the colour rules change
  function setStd(v) {
    if (!STD_KO[v]) return;
    S.std = v; buildCatStyle(); store.set('cats', S.cats); applyView(); renderPane();
  }
  function toggleSim() { S.sim = !S.sim; paintVec(); renderLegend(); renderPane(); }
  function toggleFocus() { S.focus = !S.focus; applyView(); }
  /* 전체화면 (Z): only the text and the pen tools — the top bar, the reading toolbar, the colour key, the panels and the page bar
     go away, and where the browser allows it (computers, Android, iPad) its own bars too. The text stays where it was.
     A tap (or the mouse near the top) shows a small 끝내기 button for a moment; Esc and Z end it as well. Not remembered:
     every start shows the toolbar. */
  const FULL = { br: false, t: 0 };
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  // the first paragraph whose bottom is below the top of the reading area, and how far below that top it starts
  const viewTop = () => Math.max(0, $('#readerWrap').getBoundingClientRect().top);
  function readAnchor() {
    const top = viewTop(), p = $$('#reader .para').find(e => e.getBoundingClientRect().bottom > top + 4);
    return p ? [p, p.getBoundingClientRect().top - top] : null;
  }
  function keepAnchor(a) {
    if (!a || (window.LVPager && LVPager.on())) return;
    const d = a[0].getBoundingClientRect().top - viewTop() - a[1]; if (Math.abs(d) < 1) return;
    const w = $('#readerWrap'), was = w.scrollTop; w.scrollTop += d; if (w.scrollTop === was) scrollBy(0, d);
  }
  function toggleFull(on) {
    on = on === undefined ? !S.full : !!on; if (on === !!S.full) return;
    const a = readAnchor();
    closePop(); $('#viewMenu').hidden = true; $('#moreMenu').hidden = true;
    S.full = on; document.body.classList.toggle('full', on); document.body.classList.toggle('fit-wide', on && S.fit === 'wide');
    const de = document.documentElement;
    if (on) {
      const req = de.requestFullscreen || de.webkitRequestFullscreen;
      if (req && !fsEl()) try { const p = req.call(de, { navigationUI: 'hide' }); if (p && p.then) p.then(() => { FULL.br = true; }, () => { FULL.br = false; }); else FULL.br = true; } catch (_) { FULL.br = false; }
      renderFullBar(); fullHint(3200); toast('전체화면 — 화면을 누르면 위에 세로 · 가로 화면 맞춤과 끝내기 단추가 나옵니다 (O · Esc)', 3200);
    } else {
      FULL.br = false; $('#fullBar').classList.remove('on');
      const ex = document.exitFullscreen || document.webkitExitFullscreen;
      if (fsEl() && ex) try { const p = ex.call(document); if (p && p.catch) p.catch(() => {}); } catch (_) { }
    }
    keepAnchor(a); renderLegend(); if (window.LVPager) LVPager.refresh();
    requestAnimationFrame(() => keepAnchor(a));   // once the browser's own bars have gone or come back
  }
  function fullHint(ms) { const x = $('#fullBar'); if (!S.full || !x) return; x.classList.add('on'); clearTimeout(FULL.t); FULL.t = setTimeout(() => x.classList.remove('on'), ms || 2600); }
  // 화면 맞춤 in 전체화면: the page standing upright, or the same page lying on its side
  const FIT_ICON = {
    tall: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="4.25" y="1.75" width="7.5" height="12.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
    wide: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.75" y="4.25" width="12.5" height="7.5" rx="1.6" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>',
  };
  function renderFullBar() { $$('#fullBar [data-fit]').forEach(b => b.setAttribute('aria-checked', b.dataset.fit === S.fit)); }
  function initFull() {
    const bar = document.createElement('div'); bar.id = 'fullBar'; bar.className = 'full-bar';
    bar.innerHTML = `<span class="full-fit" role="radiogroup" aria-label="화면 맞춤 (O)">${['tall', 'wide'].map(v => `<button type="button" role="radio" data-fit="${v}" aria-checked="${S.fit === v}" title="${SEG_TIP[v]} (O)">${FIT_ICON[v]}<span>${v === 'tall' ? '세로' : '가로'}</span></button>`).join('')}</span>`
      + '<button type="button" id="fullX" class="full-x" title="전체화면 끝내기 (Esc · Z)" aria-label="전체화면 끝내기"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6 1.5V6H1.5M10 1.5V6h4.5M6 14.5V10H1.5M10 14.5V10h4.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg><span>끝내기</span></button>';
    document.body.appendChild(bar);
    $('#fullX').addEventListener('click', () => toggleFull(false));
    bar.addEventListener('click', e => { const b = e.target.closest('[data-fit]'); if (b) { setFit(b.dataset.fit); fullHint(2600); } });
    // a pen stroke on the text is writing, not a call for the buttons (a tap on the pen bar or beside the text still shows them)
    document.addEventListener('pointerdown', e => { if (!S.full || e.target.closest('#fullBar')) return; if ((document.body.dataset.inktool || 'select') !== 'select' && e.target.closest('#reader')) return; fullHint(); }, { passive: true });
    document.addEventListener('pointermove', e => { if (S.full && e.pointerType === 'mouse' && e.clientY < 90) fullHint(); }, { passive: true });
    bar.addEventListener('pointerenter', () => { clearTimeout(FULL.t); bar.classList.add('on'); });
    bar.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') fullHint(1600); });
    bar.addEventListener('focusin', () => fullHint(6000));
    // the browser's own way out (Esc, its bar or gesture) ends the mode too
    const left = () => { if (S.full && FULL.br && !fsEl()) toggleFull(false); };
    document.addEventListener('fullscreenchange', left); document.addEventListener('webkitfullscreenchange', left);
  }
  /* 화면 맞춤 (O): how 전체화면 lays the page out on the whole display — 세로 화면, the page as narrow and tall as usual (a phone
     held upright, a tall screen), or 가로 화면, the one page made as wide as the screen and its text, pictures and tables laid
     out across it again (a monitor, a tablet or phone on its side). In pages or in the scroll view alike, staying on the same
     text. Remembered; outside 전체화면 it waits for Z. */
  function setFit(v) {
    v = v === 'tall' || v === 'wide' ? v : S.fit === 'wide' ? 'tall' : 'wide';
    const changed = v !== S.fit; S.fit = v; store.set('fit', v); renderFullBar();
    if (changed && S.full) {
      const a = readAnchor(); document.body.classList.toggle('fit-wide', v === 'wide');
      keepAnchor(a); if (window.LVPager) LVPager.refresh();
      toast(v === 'tall' ? '세로 화면: 쪽을 원래 폭으로 세로로 길게 보여 줍니다 (O로 바꾸기)' : '가로 화면: 한 쪽을 화면 폭에 맞추어 다시 배치했습니다 (O로 바꾸기)', 2600);
    } else if (changed) toast(`전체화면(Z)에서 ${v === 'tall' ? '쪽을 원래 폭으로 세로로 길게' : '한 쪽을 화면 폭에 맞추어 넓게'} 보여 줍니다.`, 2600);
    applyView();
  }
  // 페이지 넘김 (frontend/pager.js): the text in pages turned sideways, or the usual scroll; it stays on the same text
  function togglePaged() {
    S.paged = !S.paged; store.set('paged', S.paged); syncPaged(); applyView();
    toast(S.paged ? '페이지 넘김: 옆으로 쓸어 넘기거나 ← → 키, 아래 막대로 넘깁니다.' : '위아래 스크롤로 돌아왔습니다.');
  }
  // the choice is kept, but pages are made only from a document: the start screen keeps its one plain page
  function syncPaged() { if (window.LVPager) LVPager.set(S.paged && !!S.doc); }
  function toggleTr() { S.showTr = !S.showTr; if (S.doc) renderReader(); applyView(); if (S.tab === 'translate') renderPane(); }
  function toggleFig() { S.showFig = !S.showFig; store.set('showFig', S.showFig); if (S.doc) renderReader(); applyView(); toast(S.showFig ? '그림·표를 펼쳤습니다.' : '그림·표를 한 줄로 접었습니다.'); }
  function setFs(v) { S.fs = Math.max(13, Math.min(30, Math.round(v))); store.set('fs', S.fs); applyView(); }
  function showPanel(tab) { closePop(); S.tab = tab || 'analysis'; if (!S.ui.insp) setUi('insp', true); $('#insp').classList.remove('min'); renderPane(); }
  function setUi(key, on) {
    if (key === 'lib' && matchMedia('(max-width: 900px)').matches) { $('#lib').classList.toggle('open', on); return; }
    S.ui[key] = on; store.set('ui', S.ui); applyLayout();
  }
  function applyLayout() {
    const b = document.body;
    b.classList.toggle('no-lib', !S.ui.lib); b.classList.toggle('no-tools', !S.ui.tools); b.classList.toggle('no-insp', !S.ui.insp);
    $$('#viewMenu [data-ui]').forEach(i => i.checked = !!S.ui[i.dataset.ui]);
    $('#tgInsp').setAttribute('aria-pressed', !!S.ui.insp);
    document.documentElement.dataset.mode = S.mode;
    $$('#modes button').forEach(x => x.setAttribute('aria-checked', x.dataset.m === S.mode));
    renderLegend();
  }
  function markCur() {
    $$('#reader .cur').forEach(e => e.classList.remove('cur'));
    $$('#reader .near').forEach(e => e.classList.remove('near'));
    if (S.cur.sid) {
      const se = $(`#reader .s[data-sid="${S.cur.sid}"]`);
      if (se) { if (S.unit !== 'para' && S.unit !== 'doc') se.classList.add('cur'); else se.classList.add('near'); }
      if (S.cur.wi != null && se) { const we = se.querySelector(`.w[data-i="${S.cur.wi}"]`); we && we.classList.add('cur'); }
      if (S.unit === 'para') { const pe = $(`#reader .para[data-pid="${S.cur.pid}"]`); if (pe) { pe.classList.add('cur'); pe.querySelectorAll('.s').forEach(x => x.classList.add('near')); } }
    }
    drawTree();
  }
  // 의미 유사도 (분석 menu): the chosen sentence's — or, at 글 · 문단, paragraph's — likeness to every other, as a wash of colour
  let paraVec = null;
  function paintVec() {
    const byPara = simUnit() === '문단', tint = v => v > 0.04 ? `color-mix(in srgb, var(--acc) ${Math.round(Math.min(1, v * 1.6) * 55)}%, transparent)` : '';
    $$('#reader .s, #reader .para').forEach(e => e.style.background = '');
    if (!S.sim || !S.doc || !S.cur.sid) return;
    if (!byPara) { const a = curSent(); $$('#reader .s').forEach(e => { const b = sentById(e.dataset.sid); if (b && b !== a) e.style.background = tint(LVEngine.similarity(a, b)); }); return; }
    if (!paraVec || paraVec[0] !== S.doc) paraVec = [S.doc, S.doc.paragraphs.map(p => {
      if (p.fig || p.heading || !p.sids.length) return null;
      const vec = {}; p.sids.forEach(id => { const s = sentById(id); if (s) for (const k in s.vec) vec[k] = (vec[k] || 0) + s.vec[k]; });
      let n = 0; for (const k in vec) n += vec[k] * vec[k]; return { vec, norm: Math.sqrt(n) || 1 };
    })];
    const P = paraVec[1], a = P[S.cur.pid]; if (!a) return;
    $$('#reader .para[data-pid]').forEach(e => { const i = +e.dataset.pid; if (P[i] && i !== S.cur.pid) e.style.background = tint(LVEngine.similarity(a, P[i])); });
  }
  function select(sid, wi, scroll) {
    const s = sentById(sid); if (!s) return;
    S.cur = { sid, wi: wi == null ? null : wi, pid: s.p };
    $('#insp').classList.remove('min');
    markCur(); paintVec(); paintAttnCur(); renderLegend(); renderPane(); pxLater(); openLater();
    // 페이지 넘김: turn to its page (and clear of the panel on phones)
    if (S.paged && window.LVPager && LVPager.on()) { const e = $(`#reader .s[data-sid="${sid}"]`); if (scroll) LVPager.reveal(e); else LVPager.uncover(e); return; }
    if (scroll) { const e = $(`#reader .s[data-sid="${sid}"]`); e && e.scrollIntoView({ block: matchMedia('(max-width: 900px)').matches ? 'start' : 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  }
  function step(d) {
    if (!S.doc) return;
    // text inside a figure or table is stepped through like the rest, unless figures are folded away
    const list = S.doc.sentences.filter(s => !s.fig || S.showFig), i = list.findIndex(s => s.id === S.cur.sid);
    if (S.unit === 'para' || S.unit === 'doc') {
      const ok = p => p && p.sids.length && (!p.fig || S.showFig);
      let pi = Math.max(0, Math.min(S.doc.paragraphs.length - 1, (S.cur.pid == null ? -1 : S.cur.pid) + d));
      while (S.doc.paragraphs[pi] && !ok(S.doc.paragraphs[pi]) && pi + d >= 0 && pi + d < S.doc.paragraphs.length) pi += d;
      if (!ok(S.doc.paragraphs[pi])) return;
      return select(S.doc.paragraphs[pi].sids[0], null, true);
    }
    if (!list.length) return;
    const n = Math.max(0, Math.min(list.length - 1, i < 0 ? 0 : i + d));
    select(list[n].id, null, true);
  }

  /* ---------------- panes ---------------- */
  function renderPane() {
    $$('.tabs button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === S.tab));
    $$('.pane').forEach(p => p.hidden = p.id !== 'pane-' + S.tab);
    if (S.tab === 'notes') S.tab = 'analysis';
    ({ analysis: paneAnalysis, translate: paneTranslate, stats: paneStats })[S.tab]();
    foldCards($('#pane-' + S.tab));
    if (POP.k) placePop();
  }
  /* every card in the panel folds to its header (a tap on the header); what is folded stays folded, per section */
  function foldCards(P) {
    if (!P) return;
    P.querySelectorAll(':scope > .ins, :scope > .card').forEach(c => {
      const hd = c.querySelector(':scope > .ins-h, :scope > h3'); if (!hd) return;
      const key = c.dataset.sec || (c.classList.contains('syn') ? 'syn' : c.classList.contains('ins') ? 'unit' : P.id.slice(5) + ':' + (hd.firstChild ? hd.firstChild.textContent : '').replace(/[\d()·]/g, '').trim());
      c.dataset.sec = key;
      hd.classList.add('fold-h'); hd.setAttribute('role', 'button'); hd.tabIndex = 0;
      hd.setAttribute('aria-expanded', !S.fold[key]); hd.title = S.fold[key] ? '펼치기' : '접기';
      c.classList.toggle('folded', !!S.fold[key]);
    });
  }
  function foldToggle(hd) {
    const c = hd.parentElement, key = c && c.dataset.sec; if (!key) return;
    S.fold[key] = !S.fold[key]; if (!S.fold[key]) delete S.fold[key]; store.set('fold', S.fold);
    c.classList.toggle('folded', !!S.fold[key]); hd.setAttribute('aria-expanded', !S.fold[key]); hd.title = S.fold[key] ? '펼치기' : '접기';
  }
  const noSel = what => `<div class="empty">본문에서 ${what === '문장' ? '문장을' : '문장이나 단어를'} 누르면 여기에 나타납니다.<br><br><span class="kbd">↑</span> <span class="kbd">↓</span> 문장 이동 · <span class="kbd">1</span>–<span class="kbd">7</span> 단위 바꾸기 (글 → 형태소)<br><span class="kbd">F</span> 집중 · <span class="kbd">T</span> 번역 병기 · <span class="kbd">H</span> 형광펜 · <span class="kbd">N</span> 메모 · <span class="kbd">P</span> 펜 (왼쪽 위 필기 도구)</div>`;
  /* the panel's header follows the toolbar: which unit it reads (one step bigger · smaller), the 보기 and what is laid over it.
     Each name opens the same menu as the toolbar, right here. */
  function ctxHead() {
    const i = UNITS.indexOf(S.unit), up = UNITS[i - 1], dn = UNITS[i + 1];
    const chev = '<svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg>';
    return `<div class="ctx" role="group" aria-label="지금 보는 분석">
      <div class="ctx-u"><button class="ctx-s" data-do="unitStep" data-u="${up || ''}"${up ? ` title="한 단계 크게 — ${UNIT_KO[up]} (${i})"` : ' disabled'} aria-label="한 단계 크게">‹ ${up ? UNIT_KO[up] : ''}</button>
        <button class="ctx-t" id="ctxUnit" data-do="popUnit" aria-haspopup="dialog" title="분석 메뉴 — 단위 · 분석 방식">${UNIT_KO[S.unit]} 분석${chev}</button>
        <button class="ctx-s" data-do="unitStep" data-u="${dn || ''}"${dn ? ` title="한 단계 작게 — ${UNIT_KO[dn]} (${i + 2})"` : ' disabled'} aria-label="한 단계 작게">${dn ? UNIT_KO[dn] : ''} ›</button></div>
      <div class="ctx-c"><button class="ctx-chip" id="ctxColor" data-do="popColor" aria-haspopup="dialog" title="보기 메뉴">${S.color === 'none' ? '보기 없음' : '보기 · ' + COLOR_KO[S.color] + ' · ' + STD_KO[std()]}</button>${parActive() ? `<button class="ctx-chip on" id="ctxPar" data-do="popColor" aria-haspopup="dialog" title="보기 메뉴 — 병렬 구조">병렬</button>` : ''}${synActive() ? `<button class="ctx-chip on" id="ctxSyn" data-do="popUnit" aria-haspopup="dialog" title="분석 메뉴 — 겹쳐 보기">구문 · ${SYN_SHORT[S.syn]}</button>` : ''}${PX.on ? '<button class="ctx-chip px" id="ctxPx" data-do="popUnit" aria-haspopup="dialog" title="분석 메뉴 — 정밀분석">정밀분석</button>' : ''}${S.sim ? '<button class="ctx-chip px" id="ctxSim" data-do="popUnit" aria-haspopup="dialog" title="분석 메뉴 — 의미 유사도">의미 유사도</button>' : ''}</div></div>`;
  }

  function paneAnalysis() {
    const P = $('#pane-analysis');
    if (!S.doc) { P.innerHTML = noSel('문장이나 단어'); return; }
    const s = curSent(), whole = S.unit === 'doc' || S.unit === 'para';
    // the unit chosen on the toolbar decides what this pane reads: 글 → 문단들, 문단 → 문장들, 문장 → 절·구, … 단어 → 형태소
    const X = { unit: S.unit, doc: S.doc, s, cur: whole && S.cur.pid == null ? Object.assign({}, S.cur, { pid: S.doc.paragraphs.findIndex(p => !p.fig && !p.heading && p.sids.length) }) : S.cur, syn: S.syn,
      stats: S.unit === 'doc' ? LVEngine.stats(S.doc) : null, sentById, similarity: LVEngine.similarity, posName, dictOf };
    Object.assign(X, { synCard: S.synCard, parLevel: 'all', parTint: parActive() ? parTint : null, color: S.color, tint: colorsOn() ? synTint : null, colorName: colorsOn() ? colorName() : '', tree: treeX(S.synCard === 'tree' ? P.clientWidth - 40 : 0) });
    const unitAttn = whole && synActive() && S.syn === 'attn';   // 글 · 문단: attention between paragraphs / sentences
    X.attnQ = S.unit === 'doc' ? S.cur.pid : S.cur.sid;
    let h = ctxHead() + (whole ? LVInsight.pane(X) + (unitAttn ? LVInsight.syntaxCard(X) : '') : '');
    if (!s) { P.innerHTML = h + (whole ? '' : noSel('문장이나 단어')); return; }
    if (!whole) h += LVInsight.pane(X);
    if (S.cur.wi != null && S.unit !== 'doc' && S.unit !== 'para') {
      const w = s.words[S.cur.wi], short = S.unit === 'word' || S.unit === 'morph';
      h += `<div class="card" data-sec="word"><h3>단어 · ${esc(w.t)}</h3>${short ? '' : `<div class="row"><b style="font:600 22px 'Noto Serif KR',serif">${esc(w.t)}</b>${w.lemma && w.lemma !== w.t.toLowerCase() ? `<span class="pill">기본형 ${esc(w.lemma)}</span>` : ''}<span class="pill">${esc(posName(w.pos))}</span>${w.role ? `<span class="pill">${ROLE_KO[w.role]}</span>` : ''}</div>
      ${w.m && w.m.length > 1 ? `<div class="row">${w.m.map(m => `<span class="pill">${esc(m.t)} <small>${esc(m.l || m.p)}</small></span>`).join('+')}</div>` : ''}
      ${(d => d.length ? `<p class="dict"><span class="muted">기본 사전</span> ${d.map(x => `<span><small>${esc(x.pos)}</small> ${esc(x.ko)}</span>`).join(' · ')}</p>` : '')(dictOf(s, w))}`}
      <div id="glossOut" class="ai-out"></div>
      <div class="row"><button class="btn sm primary" data-do="gloss">문맥 속 뜻 보기</button><button class="btn sm" data-do="addVocab">단어장에 추가</button></div></div>`;
    }
    if (!unitAttn && (synActive() || parActive() || ['sent', 'clause', 'phrase'].includes(S.unit))) h += LVInsight.syntaxCard(X);
    const roleRow = [];
    s.words.forEach((w, k) => { if (w.pos === 'PUNCT' || w.pos === '부호') return; const last = roleRow[roleRow.length - 1]; if (last && last.r === w.role && w.role) last.t += (needSpace(s, s.words[k - 1], w) ? ' ' : '') + w.t; else roleRow.push({ r: w.role, t: w.t }); });
    h += `<div class="card" data-sec="roles"><h3>${whole ? '고른 문장의 성분' : '문장 성분 한눈에'}</h3><p class="quote">${esc(s.text)}</p>
      <div class="roles">${roleRow.map(x => `<span style="background:${x.r ? `var(--r-${x.r})` : 'var(--panel)'}">${esc(x.t)}<small>${x.r ? ROLE_KO[x.r] : '　'}</small></span>`).join('')}</div>
      <p class="muted${s.px ? ' px-note' : ''}">${s.px ? `${esc(T('ai'))} 정밀분석이 적용된 문장입니다.` : PX.on && PX.pending.has(s.id) ? `${esc(T('ai'))}가 이 문장을 정밀분석하는 중입니다…` : `자체 분석(규칙 기반 추정)입니다. <button class="lnk" data-do="precise">정밀분석 켜기</button> — ${esc(T('ai'))}가 다시 확인해 본문에 적용합니다.`}</p></div>`;
    // the AI's help for the chosen sentence in one card: an explanation, then a question of your own
    const ai = S.proj.ai[s.id];
    h += `<div class="card" data-sec="ai"><h3>${esc(T('ai'))} 도우미</h3>
      <div class="ai-sec"><b>문장 해설</b><div id="aiAna">${ai ? aiAnalysisHTML(ai) : '<p class="muted">문장의 뼈대와 구조를 풀어 설명하고, 어려운 표현을 골라 줍니다.</p>'}</div>
      <div class="row"><button class="btn sm primary" data-do="analyze">${ai ? '해설 다시 받기' : '문장 해설 보기'}</button><span class="muted">A</span></div></div>
      <div class="ai-sec"><b>질문하기</b><textarea id="askQ" placeholder="예: 이 문장의 주어는 무엇이고, 왜 수동태를 썼나요?"></textarea>
      <div class="row"><select id="askScope" aria-label="질문 범위"><option value="s">이 문장</option><option value="p">이 문단</option><option value="d">문서 전체</option></select><button class="btn sm primary" data-do="ask">물어보기</button></div>
      <div id="askOut" class="ai-out"></div></div></div>`;
    P.innerHTML = h;
  }
  function aiAnalysisHTML(a) {
    return `${a.pattern ? `<div class="row"><span class="pattern">${esc(a.pattern)}</span></div>` : ''}
      ${a.skeleton ? `<p><span class="muted">뼈대 문장</span><br><b>${esc(a.skeleton)}</b></p>` : ''}
      ${a.explain ? `<p class="ai-out">${esc(a.explain)}</p>` : ''}
      ${Array.isArray(a.clauses) && a.clauses.length ? `<div class="cls-list">${a.clauses.map(c => `<div style="background:var(--k-${esc(c.type)},var(--panel))"><b>${esc(CL_KO[c.type] || c.type)}</b>${esc(c.text)}<br><span class="muted">${esc(c.function || '')}</span></div>`).join('')}</div>` : ''}
      ${Array.isArray(a.tokens) && a.tokens.length ? `<details><summary>형태소·품사 표 (${a.tokens.length})</summary><table class="tok"><tr><th>형태</th><th>품사</th><th>성분</th><th>뜻</th></tr>${a.tokens.map(t => `<tr><td>${esc(t.t)}${t.lemma && t.lemma !== t.t ? `<br><span class="muted">${esc(t.lemma)}</span>` : ''}</td><td>${esc(POS_KO[t.pos] || t.pos)}</td><td>${esc(ROLE_KO[t.role] || '')}</td><td>${esc(t.gloss || '')}</td></tr>`).join('')}</table></details>` : ''}
      ${Array.isArray(a.hard) && a.hard.length ? `<div><span class="muted">어려운 표현</span><div class="vocab">${a.hard.map((x, i) => `<div><b>${esc(x.t)}</b><span>${esc(x.meaning)}</span><button data-do="hardVocab" data-i="${i}" title="단어장에 추가">＋</button></div>`).join('')}</div></div>` : ''}`;
  }

  function paneTranslate() {
    const P = $('#pane-translate'); const langs = (S.status.langs) || { ko: '한국어', en: 'English' };
    const mode = trMode(), basic = mode === 'basic', open = mode === 'open', M = OPEN(), tg = S.target, lname = langs[tg] || tg;
    const mname = open ? '오픈소스 번역' : '기본 번역';
    const s = curSent(); const tr = s && S.proj && trOf(tg, s.id), isP = s && S.proj && !!trpMap(tg)[s.id], isO = !!(s && S.proj && isOpen(tg, s.id));
    const bRes = tr && isBasic(tg, s.id) ? basicRes(s) : null;   // the selected sentence shows a rule-based draft
    const sWait = !!(open && s && openWants(tg, s.id)), sFail = !!(open && s && OP.failed.has(s.id));   // the model is still to translate it / could not
    const N = S.doc ? S.doc.sentences.length : 0;
    const done = S.doc ? S.doc.sentences.filter(x => (S.proj.tr[S.target] || {})[x.id]).length : 0;
    const pdone = S.doc ? S.doc.sentences.filter(x => trpMap(S.target)[x.id]).length : 0;
    const nb = S.doc && mode !== 'ai' ? S.doc.sentences.filter(x => !savedTr(tg, x.id) && canBasic(tg, x)).length : 0;   // counted, not translated: the drafts are made when shown
    const any = S.doc ? S.doc.sentences.filter(x => savedTr(tg, x.id)).length + nb : 0;
    const oleft = openLeft(), running = !!(OP.all && OP.job);
    const mbtn = (m, label, sub) => `<button data-do="trMode" data-m="${m}" aria-pressed="${mode === m}">${label}<small>${sub}</small></button>`;
    const terms = (S.proj && S.proj.trg && S.proj.trg[S.target] && S.proj.trg[S.target].terms) || [];
    const xbtn = src => [['pdf', 'PDF 내려받기', 'PDF 파일로 내려받기'], ['drive', 'Drive에 PDF 저장', 'Google Drive 폴더에 PDF로 저장 (같은 이름이면 덮어씀)'], ['txt', 'TXT', '텍스트 파일로 내려받기'], ['copy', '복사', '번역문을 클립보드에 복사']]
      .map(([f, label, tip]) => { const why = outBlock(f); return `<button class="btn sm${why ? ' off' : ''}" data-do="trx" data-fmt="${f}" data-src="${src}" title="${esc(why || tip)}">${label}</button>`; }).join('');
    const how = `<div class="card"><h3>번역 방식</h3>
        <div class="trm${M ? ' three' : ''}" role="group" aria-label="번역 방식">${mbtn('basic', '기본 번역', 'AI 없이 바로')}${M ? mbtn('open', '오픈소스 번역', `<span id="troSub">${openSub()}</span>`) : ''}${mbtn('ai', 'AI 번역', S.status.ai ? esc(T('ai')) : '연결 필요')}</div>
        <p class="muted">${basic ? '사전과 문법 규칙으로 옮기는 <b>직역 초안</b>입니다. 영어 → 한국어만 되고, 사전에 없는 단어는 영어 그대로 둡니다. 저장하지 않고 볼 때마다 바로 만듭니다.'
          : open ? `공개 번역 모델 <b>${esc(M.name)}</b>를 이 브라우저에 내려받아 <b>이 컴퓨터에서</b> 번역합니다. 키나 설치가 필요 없고, 글이 밖으로 나가지 않습니다. 영어 → 한국어만 되고, 번역한 문장은 프로젝트에 저장됩니다.`
          : `${esc(T('ai'))}가 문맥을 보고 번역합니다. 번역한 문장은 프로젝트에 저장됩니다.`}</p>
        ${open ? `<div id="openSt">${openStatus()}</div><p class="muted tro-credit">모델: ${esc(M.credit)}</p>` : ''}
        ${mode !== 'ai' && tg !== 'ko' ? `<p class="err">${mname}은 한국어로만 옮깁니다. ${esc(lname)} 번역은 AI 번역을 쓰세요.</p>` : ''}
        ${!M && LV.boot && !LV.boot.web && LV.WEB_APP ? `<p class="muted">오픈소스 번역(공개 번역 모델을 브라우저에 내려받아 쓰는 방식)은 <a href="${esc(LV.SHORT || LV.WEB_APP)}" target="_blank" rel="noopener">웹 버전</a>에서 쓸 수 있습니다.</p>` : ''}
        ${S.status.ai === false ? `<p class="muted">${esc(T('trHow'))}</p>` : ''}</div>`;
    P.innerHTML = `${how}<div class="card"><h3>번역 언어</h3><div class="row"><select id="trLang" aria-label="번역할 언어">${Object.entries(langs).map(([k, v]) => `<option value="${k}"${k === S.target ? ' selected' : ''}>${esc(v)}</option>`).join('')}</select>
        <button class="tg" style="color:var(--ink);border-color:var(--line)" data-do="toggleTr" aria-pressed="${S.showTr}">본문에 병기</button></div>
        <div class="trsz"><label for="trRange" class="muted">병기 글자 크기</label><input type="range" id="trRange" min="50" max="160" step="10" value="${S.trSize}" aria-label="본문에 병기된 번역 글자 크기 (본문 대비 %)"><output id="trRangeV">${S.trSize}%</output></div>
        <p class="tr-prev" id="trPrev" style="font-size:calc(var(--fs) * ${S.trSize} / 100)">번역 미리보기 · Translation preview</p>
        ${S.doc ? `<p class="muted" id="trCount">${trCountText()}</p>` : ''}</div>
      ${s ? `<div class="card"><h3>선택한 문장</h3><p class="quote">${esc(s.text)}</p><div class="ai-out" id="trOut">${tr ? (isP ? '<span class="pill trp-tag">정밀</span> ' : isO ? '<span class="pill tro-tag">오픈소스</span> ' : bRes ? '<span class="pill trb-tag">기본</span> ' : '') + esc(tr) : `<span class="muted">${mode === 'ai' || sWait ? '아직 번역하지 않았습니다.' : tg !== 'ko' ? `${mname}은 한국어로만 옮깁니다.` : sFail ? '이 문장은 모델이 번역하지 못했습니다.' : `${mname}은 영어 문장만 옮깁니다.`}</span>`}</div>
        ${bRes && (bRes.rough || bRes.unknown.length) ? `<p class="muted trb-note">${bRes.rough ? '문장 구조를 끝까지 읽지 못해 구절 단위로 옮겼습니다. ' : ''}${bRes.unknown.length ? '사전에 없는 단어: ' + esc(bRes.unknown.join(', ')) : ''}</p>` : ''}
        ${sWait && bRes ? `<p class="muted trb-note">${M.state === 'ready' || M.state === 'loading' || OP.cached ? '기본 번역 초안입니다. 오픈소스 번역이 끝나면 바뀝니다.' : '기본 번역 초안입니다. 모델을 내려받으면 오픈소스 번역으로 바뀝니다.'}</p>` : sFail && tr ? '<p class="muted trb-note">이 문장은 모델이 번역하지 못해 기본 번역 초안을 보입니다. ‘문장 번역’으로 다시 해 볼 수 있습니다.</p>' : ''}
        ${basic || (open && tg !== 'ko') ? '' : '<div class="row"><button class="btn sm primary" data-do="trSent">문장 번역</button><button class="btn sm" data-do="trPara">문단 번역</button></div>'}</div>` : (S.doc ? noSel('문장') : '')}
      ${S.doc ? `<div class="card"><h3>문서 전체 번역</h3>${basic ? `<p class="muted">${tg === 'ko' ? '기본 번역은 문서 전체에 바로 적용됩니다. 위의 ‘본문에 병기’를 켜면 문장마다 아래에 보입니다.' : '기본 번역은 한국어로만 옮깁니다.'}</p>`
        : open ? (tg !== 'ko' ? '<p class="muted">오픈소스 번역은 한국어로만 옮깁니다.</p>' : `<div class="progress" id="trProg"><i style="width:${N ? Math.round((N - oleft) / N * 100) : 0}%"></i></div>
        <div class="row">${running ? `<button class="btn sm" data-do="openStop">멈추기</button><span class="muted"><span id="troLeft">${oleft}</span>문장 남음</span>` : `<button class="btn sm" data-do="trAll"${oleft ? '' : ' disabled'}>${oleft ? `전체 번역 (<span id="troLeft">${oleft}</span>문장 남음)` : '전체 번역 완료'}</button>`}</div>
        <p class="muted">위의 ‘본문에 병기’를 켜면 화면에 보이는 문장부터 차례로 번역합니다. 한 문장에 0.5–1초쯤 걸리고, 그동안은 기본 번역 초안이 보입니다.</p>`)
        : `<div class="progress" id="trProg"><i></i></div>
        <div class="row"><button class="btn sm" data-do="trAll"${done >= N ? ' disabled' : ''}>${done >= N ? '빠른 번역 완료' : `빠른 전체 번역 (${N - done}문장 남음)`}</button></div>`}
        <div class="tx-sub"><b>번역문만 내보내기</b><span class="muted">원문 없이 번역 결과만, 문단 구성 그대로 저장합니다.${mode === 'ai' ? (any >= N ? '' : ` 남은 ${N - any}문장은 내보내기 전에 먼저 번역합니다.`) : tg !== 'ko' ? '' : oleft ? ` 남은 ${oleft}문장은 내보내기 전에 먼저 번역합니다.` : any < N ? ` 영어가 아닌 ${N - any}문장은 원문 그대로 넣습니다.` : ''}</span>
          <label class="sw tx-bi"><input type="checkbox" id="trxBi"${S.trxBi ? ' checked' : ''}><span>원문도 함께 (대역본)</span></label>
          <div class="row">${xbtn('best')}</div></div></div>
      <div class="card trp-card"><h3>정밀 번역 <span class="pill">${esc(T('ai'))}</span></h3>
        <p class="muted">${esc(T('ai'))}가 문서 전체를 먼저 읽고 용어집을 만든 뒤, 문단 단위로 앞 문단 맥락과 용어를 맞춰 다시 번역합니다. 빠른 번역보다 오래 걸리지만 용어가 일관되고 문장이 자연스럽습니다.</p>
        <div class="progress" id="trpProg"><i style="width:${N ? Math.round(pdone / N * 100) : 0}%"></i></div>
        <p class="muted" id="trpMsg">${S.trpRun ? '진행 중…' : pdone >= N ? `정밀 번역 완료 · ${N}문장${terms.length ? ` · 용어 ${terms.length}개` : ''}` : pdone ? `정밀 ${pdone} / ${N}문장 — 이어서 진행할 수 있습니다.` : '아직 정밀 번역하지 않았습니다.'}</p>
        <div class="row">${S.trpRun ? '<button class="btn sm" data-do="trpStop">멈추기</button>' : `<button class="btn sm primary" data-do="trp">${pdone >= N ? '정밀 번역 다시 하기' : pdone ? '정밀 번역 이어서' : '정밀 번역 시작'}</button>`}</div>
        ${terms.length ? `<details><summary>용어집 (${terms.length})</summary><table class="tok"><tr><th>원어</th><th>번역</th></tr>${terms.map(g => `<tr><td>${esc(g.src)}</td><td>${esc(g.tr)}${g.note ? `<br><span class="muted">${esc(g.note)}</span>` : ''}</td></tr>`).join('')}</table></details>` : ''}
        ${pdone ? `<div class="tx-sub"><b>정밀 번역본 내보내기</b><span class="muted">정밀 번역문만 저장합니다${pdone < N ? ' (정밀 번역이 안 된 문장은 빠른 번역으로 채웁니다)' : ''}. 끝에 용어집이 붙습니다.</span><div class="row">${xbtn('p')}</div></div>` : ''}</div>
      <div class="card"><h3>요약</h3><div class="row"><button class="btn sm" data-do="sumPara"${s ? '' : ' disabled'}>이 문단 요약</button><button class="btn sm" data-do="sumDoc">문서 전체 요약</button></div><div id="sumOut" class="ai-out"></div></div>` : ''}`;
    openLater();   // open-source mode: the selected sentence is translated without being asked
  }


  function paneStats() {
    const P = $('#pane-stats');
    if (!S.doc) { P.innerHTML = noSel('문장'); return; }
    const st = LVEngine.stats(S.doc);
    const pos = Object.entries(st.posCount).filter(([p]) => p !== 'PUNCT' && p !== '부호').sort((a, b) => b[1] - a[1]).slice(0, 9);
    const max = pos.length ? pos[0][1] : 1;
    const s = curSent();
    let sims = [];
    if (s) sims = S.doc.sentences.filter(x => x !== s && !x.heading).map(x => [x, LVEngine.similarity(s, x)]).filter(x => x[1] > 0.02).sort((a, b) => b[1] - a[1]).slice(0, 5);
    P.innerHTML = `<div class="nums"><div><b>${st.paragraphs}</b><span>문단</span></div><div><b>${st.sentences}</b><span>문장</span></div><div><b>${st.words}</b><span>단어</span></div>
        <div><b>${st.avgLen.toFixed(1)}</b><span>문장당 단어</span></div><div><b>${st.complex}</b><span>복문(절 3+)</span></div><div><b>${st.flesch == null ? (st.unique) : Math.round(st.flesch)}</b><span>${st.flesch == null ? '서로 다른 어휘' : '읽기 쉬움(Flesch)'}</span></div></div>
      <div class="card"><h3>핵심어 — 누르면 본문에 표시</h3><div class="kw">${st.top.map(([k, n]) => `<button data-do="kw" data-k="${esc(k)}" class="${S.kw === k ? 'on' : ''}">${esc(k)} <small>${n}</small></button>`).join('')}</div></div>
      <div class="card"><h3>품사 분포</h3>${pos.map(([p, n]) => `<div class="bar"><span>${esc(posName(p))}</span><i style="width:${(n / max * 70).toFixed(1)}%"></i><small>${n}</small></div>`).join('')}</div>
      <div class="card"><h3>선택한 문장과 의미가 가까운 문장</h3>${s ? `<div class="sim">${sims.map(([x, v]) => `<button data-do="jump" data-sid="${x.id}"><em>${Math.round(v * 100)}%</em>${esc(x.text.slice(0, 110))}</button>`).join('') || '<p class="muted">겹치는 핵심어가 있는 문장이 없습니다.</p>'}</div>` : '<p class="muted">문장을 고르세요.</p>'}</div>
      <div class="card"><h3>단어장 (${S.proj.vocab.length})</h3><div class="vocab">${S.proj.vocab.map((v, i) => `<div><b>${esc(v.t)}</b><span>${esc(v.meaning || '')}</span><button data-do="delVocab" data-i="${i}" aria-label="삭제">✕</button></div>`).join('') || '<p class="muted">단어를 누르고 ‘단어장에 추가’를 쓰세요.</p>'}</div></div>`;
  }

  /* ---------------- actions ---------------- */
  function aiError(e, el) { const m = e.message || '오류'; if (el) el.innerHTML = `<p class="err">${esc(m)}</p>`; else toast(m, 5000); }
  async function translate(ids) {
    const t = S.target; S.proj.tr[t] = S.proj.tr[t] || {};
    const todo = ids.filter(id => !S.proj.tr[t][id]);
    const bar = $('#trProg i');
    for (let i = 0; i < todo.length; i += 16) {
      const chunk = todo.slice(i, i + 16);
      const out = await api('ai.translate', { texts: chunk.map(id => sentById(id).text), target: t });
      chunk.forEach((id, j) => { S.proj.tr[t][id] = out[j] || ''; showTrLive(t, id); });
      if (bar) bar.style.width = Math.round((i + chunk.length) / todo.length * 100) + '%';
      touch();
    }
  }
  /* translations: precise (Claude, glossary + context) wins over the quick one.
     Basic mode (no AI connected, or the reader chose it): a sentence with neither gets the rule-based draft of
     backend/translate.js — English → Korean only, made in the browser when shown and never saved. */
  function trpMap(t) { const p = S.proj; if (!p) return {}; p.trp = p.trp || {}; return p.trp[t] || {}; }
  function troMap(t) { const p = S.proj; if (!p) return {}; p.tro = p.tro || {}; return p.tro[t] || {}; }
  const quickTr = (t, id) => (S.proj && S.proj.tr[t] && S.proj.tr[t][id]) || '';
  function savedTr(t, id) { return trpMap(t)[id] || quickTr(t, id) || troMap(t)[id] || ''; }
  /* Which way sentences are translated now: 'ai', 'open' (the open-source model; web edition only) or 'basic'.
     Without an AI, 'ai' is not on offer; a choice that is not on offer here falls back to the default. */
  function trMode() { if (S.trMode === 'open' && OPEN()) return 'open'; return !S.status.ai || S.trMode === 'basic' ? 'basic' : 'ai'; }
  function canBasic(t, s) { return !!(window.LVTranslate && s && t === 'ko' && s.lang === 'en'); }
  function basicRes(s) {
    let r = basicMemo.get(s.text);
    if (!r) {
      try { r = window.LVTranslate.detail(s.text, s.words); } catch (e) { r = null; }
      if (!r || !r.ko) r = { ko: '', unknown: [], rough: true };
      // hardly a word is in the dictionary: another language (the engine files everything that is not Korean as English) or a row of names
      const nw = new Set(s.words.filter(w => /[A-Za-z]/.test(w.t)).map(w => w.t.toLowerCase())).size;
      if (r.unknown.length >= 3 && r.unknown.length > nw * 0.6) r = { ko: '', unknown: r.unknown, rough: true };
      if (basicMemo.size > 20000) basicMemo.clear();
      basicMemo.set(s.text, r);
    }
    return r;
  }
  function trOf(t, id) { const v = savedTr(t, id); if (v || trMode() === 'ai') return v; const s = sentById(id); return canBasic(t, s) ? basicRes(s).ko : ''; }
  function isBasic(t, id) { return !savedTr(t, id) && !!trOf(t, id); }
  function isOpen(t, id) { return !trpMap(t)[id] && !quickTr(t, id) && !!troMap(t)[id]; }   // the line shown is the open-source model's
  function dictOf(s, w) { if (!s || s.lang !== 'en' || !window.LVTranslate) return []; let d = window.LVTranslate.gloss(w.t); if (!d.length && w.lemma) d = window.LVTranslate.gloss(w.lemma); return d; }
  function showTrLive(t, id) {
    if (t !== S.target) return; const e = $(`.tr[data-trs="${id}"]`); if (!e) return;
    e.textContent = trOf(t, id); e.classList.remove('pending'); if (savedTr(t, id)) e.classList.remove('wait');
    e.classList.toggle('precise', !!trpMap(t)[id]); e.classList.toggle('open', isOpen(t, id)); e.classList.toggle('basic', isBasic(t, id));
  }

  /* ---- Open-source translation (web edition only; backend/openmt.js) ----
     A public model, downloaded once into the browser, translates on this computer: English → Korean, one sentence
     at a time. Its sentences are saved in the project (proj.tro) and rank below the AI's. Until one arrives the
     rule-based draft stands in for it. Order of work: what a button asked for, what is on screen, the rest. */
  const OPEN = () => (window.LVOpenMT && window.LVOpenMT.usable() ? window.LVOpenMT : null);
  const EN_WORD = /\b(?:the|of|and|to|is|are|was|were|be|been|for|with|that|this|these|those|by|from|we|it|its|our|their|not|can|will|would|has|have|which|when|what|how|but|than)\b/i;
  const enMemo = new WeakMap();
  // The engine files every language that is not Korean as English; a longer sentence without one English function word is something else.
  function looksEnglish(s) {
    let v = enMemo.get(s);
    if (v == null) { const n = s.words.filter(w => /[A-Za-z]{2}/.test(w.t)).length; v = n > 0 && (n < 6 || EN_WORD.test(s.text)); enMemo.set(s, v); }
    return v;
  }
  function canOpen(t, s) { const M = OPEN(); return !!(M && s && M.can(s.lang, t) && looksEnglish(s)); }
  function openWants(t, id) { if (savedTr(t, id) || OP.failed.has(id)) return false; return canOpen(t, sentById(id)); }
  const openLeft = () => (S.doc && trMode() === 'open' ? S.doc.sentences.filter(x => openWants(S.target, x.id)).length : 0);
  const breathe = () => new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = () => r(); c.port2.postMessage(0); });   // lets the page draw and take input (a timer is slowed down in a background tab)
  const openSub = () => { const M = OPEN(); return !M ? '' : M.state === 'ready' ? '준비됨' : M.state === 'loading' ? (OP.cached ? '여는 중…' : `받는 중 ${M.total ? Math.min(99, Math.round(M.loaded / M.total * 100)) : 0}%`) : OP.cached ? '받아 둠' : `${M.sizeMB}MB 받기`; };
  function openStatus() {
    const M = OPEN(); if (!M) return '';
    if (M.state === 'ready') return `<p class="muted"><span class="pill tro-tag">준비됨</span> ${esc(M.name)} 모델이 이 컴퓨터에서 번역합니다.</p>`;
    if (M.state === 'loading') {
      const pct = M.total ? Math.min(100, Math.round(M.loaded / M.total * 100)) : 0, mb = x => Math.round(x / 1e6);
      return `<div class="progress"><i style="width:${pct}%"></i></div><p class="muted">${OP.cached ? '보관해 둔 모델을 여는 중…' : M.total ? `모델을 내려받는 중… ${mb(M.loaded)} / ${mb(M.total)}MB` : '모델을 내려받을 준비를 하는 중…'}</p>`;
    }
    if (M.state === 'error') return `<p class="err">모델을 준비하지 못했습니다. 인터넷 연결을 확인하고 다시 해 보세요.<br><span class="muted">${esc(M.error)}</span></p><div class="row"><button class="btn sm primary" data-do="openLoad">다시 시도</button></div>`;
    return OP.cached ? '<p class="muted">모델이 이 브라우저에 보관되어 있습니다. 번역을 시작하면 몇 초 만에 열립니다.</p>'
      : `<p class="muted">처음 한 번 모델(약 ${M.sizeMB}MB)을 내려받아야 합니다.</p><div class="row"><button class="btn sm primary" data-do="openLoad">모델 내려받기</button></div>`;
  }
  /* The model in memory. The first time, the reader is told what will be downloaded and agrees.
     quiet: never ask (the automatic filling); sure: the reader has just pressed ‘내려받기’. */
  async function openReady(quiet, sure) {
    const M = OPEN(); if (!M) return false;
    if (M.state === 'ready') return true;
    if (M.state !== 'loading') {
      if (quiet && M.state === 'error') return false;
      OP.cached = await M.cached();
      if (!OP.cached && !sure) {
        if (quiet) return false;
        const ok = await dialog('오픈소스 번역 모델 내려받기', `<p>공개 번역 모델 <b>${esc(M.name)}</b>(약 ${M.sizeMB}MB)를 이 브라우저에 <b>한 번</b> 내려받습니다.</p>
          <ul><li>와이파이처럼 넉넉한 연결에서 받으세요. 보통 30초에서 몇 분 걸립니다.</li><li>받은 모델은 이 브라우저에 보관되어, 다음부터는 몇 초 만에 열립니다.</li><li>번역은 이 컴퓨터 안에서 하므로 글이 밖으로 나가지 않습니다. 키나 설치가 필요 없습니다.</li><li>영어 → 한국어만 됩니다.</li></ul>
          <p class="muted">모델: ${esc(M.credit)}</p>`, [['취소', false, ''], ['내려받기', true, 'primary']]);
        if (!ok) return false;
      }
    }
    try { await M.load(); return true; } catch (e) { return false; }   // the status block says what went wrong (openWatch)
  }
  const openNext = () => (OP.first.length ? OP.first.shift() : OP.auto.length ? OP.auto.shift() : OP.rest.shift());
  // ask for sentences: 'first' (a button, ahead of everything) or 'rest' (the whole document, after what is on screen)
  function openAsk(ids, where) {
    const t = S.target, add = ids.filter(id => openWants(t, id)); if (!add.length) return 0;
    const set = new Set(add);
    if (where === 'first') OP.first = add.concat(OP.first.filter(id => !set.has(id))); else OP.rest = OP.rest.concat(add.filter(id => !OP.rest.includes(id)));
    return add.length;
  }
  // one worker for all of it; resolves with the number of sentences translated when nothing is left (or it was stopped)
  function openRun(quiet) {
    if (!quiet) OP.ask = true;
    if (!OP.job) OP.job = openPump().finally(() => {
      OP.job = null;
      if (S.tab !== 'translate' || !S.doc) return;
      // the tab's counts and buttons are redrawn, unless the reader is in the middle of using one of its controls
      const a = document.activeElement; if (a && /^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName) && $('#pane-translate').contains(a)) openTick(); else renderPane();
    });
    return OP.job;
  }
  async function openPump() {
    const M = OPEN(), t = S.target, proj = S.proj; let n = 0, bad = 0;
    try {
      for (;;) {                                           // the model first: asked for aloud only when a button was pressed
        const quiet = !OP.ask; OP.ask = false;
        if (await openReady(quiet)) break;
        if (!(quiet && OP.ask)) return 0;
      }
      if (S.proj !== proj || S.target !== t) return 0;
      proj.tro = proj.tro || {}; proj.tro[t] = proj.tro[t] || {};
      let id;
      while ((id = openNext()) != null) {
        if (OP.stop || S.proj !== proj || S.target !== t || trMode() !== 'open') break;
        if (!openWants(t, id)) continue;
        try {
          const ko = await M.translate(sentById(id).text);
          if (S.proj !== proj) break;
          if (!ko) throw new Error('empty');
          proj.tro[t][id] = ko; n++; bad = 0; showTrLive(t, id);
          if (id === S.cur.sid && S.tab === 'translate') renderPane(); else openTick();
        } catch (e) {
          OP.failed.add(id);                               // not tried again by itself; ‘문장 번역’ tries once more
          const el = $(`.tr[data-trs="${id}"]`); if (el) { el.classList.remove('wait'); if (el.classList.contains('pending')) el.remove(); }
          if (M.state !== 'ready' || ++bad >= 3) break;    // the model itself is gone
        }
        if (n && n % 10 === 0) touch();
        await breathe();
      }
    } finally { OP.first = []; OP.auto = []; OP.rest = []; OP.stop = false; OP.ask = false; if (n && S.proj === proj) touch(); }
    return n;
  }
  // the selected sentence and the ones on screen, without being asked (never starts a download by itself)
  function openFill() {
    clearTimeout(OP.timer);
    const M = OPEN(); if (!M || !S.doc || !S.proj || trMode() !== 'open') return;
    const t = S.target, ids = [];
    if (S.cur.sid && (S.showTr || S.tab === 'translate')) ids.push(S.cur.sid);
    if (S.showTr) pxVisible().forEach(id => ids.push(id));
    OP.auto = ids.filter((id, i) => ids.indexOf(id) === i && openWants(t, id));
    if (!OP.auto.length || M.state === 'error' || (M.state === 'idle' && OP.cached === false)) return;
    openRun(true);
  }
  const openLater = () => { if (S.trMode !== 'open' || !S.doc) return; clearTimeout(OP.timer); OP.timer = setTimeout(openFill, 300); };
  // the parts of the 번역 tab that change while the model works, without redrawing the tab
  function openTick() {
    if (S.tab !== 'translate' || !S.doc) return;
    const c = $('#trCount'); if (c) c.textContent = trCountText();
    if (trMode() !== 'open') return;
    const left = openLeft(), N = S.doc.sentences.length;
    const b = $('#trProg i'); if (b) b.style.width = (N ? Math.round((N - left) / N * 100) : 0) + '%';
    const l = $('#troLeft'); if (l) l.textContent = left;
    if (OP.say && OP.job) toast(`오픈소스 번역 중… ${Math.max(0, OP.say - left)} / ${OP.say}문장`, 5000);
  }
  function openWatch() {
    const M = OPEN(); if (!M) return;
    let seen = M.state;
    M.onchange = () => {
      if (M.state === 'ready') OP.cached = true;
      if (M.state !== seen) { seen = M.state; if (S.tab === 'translate') renderPane(); return; }
      const e = $('#openSt'); if (e) e.innerHTML = openStatus();
      const b = $('#troSub'); if (b) b.textContent = openSub();
    };
    M.cached().then(v => { OP.cached = v; if (S.tab === 'translate') renderPane(); });
  }
  function trCountText() {
    const tg = S.target, ss = S.doc.sentences, N = ss.length, draft = trMode() !== 'ai';
    const nb = draft ? ss.filter(x => !savedTr(tg, x.id) && canBasic(tg, x)).length : 0;   // counted, not translated: the drafts are made when shown
    const od = ss.filter(x => isOpen(tg, x.id)).length, pd = ss.filter(x => trpMap(tg)[x.id]).length;
    return `번역된 문장 ${ss.filter(x => savedTr(tg, x.id)).length + nb} / ${N}${od ? ` · 오픈소스 ${od}` : ''}${nb ? ` · 기본 ${nb}` : ''}${pd ? ` · 정밀 ${pd}` : ''}`;
  }

  async function preciseTranslate(redo) {
    const t = S.target, p = S.proj, doc = S.doc;
    p.trp = p.trp || {}; p.trg = p.trg || {};
    if (redo) { p.trp[t] = {}; delete p.trg[t]; }
    p.trp[t] = p.trp[t] || {};
    const msg = m => { const e = $('#trpMsg'); if (e) e.textContent = m; };
    const bar = () => { const e = $('#trpProg i'), n = doc.sentences.filter(x => p.trp[t][x.id]).length; if (e) e.style.width = Math.round(n / doc.sentences.length * 100) + '%'; return n; };
    S.trpRun = true; S.trpStop = false; if (S.tab === 'translate') renderPane();
    try {
      if (!p.trg[t]) {
        msg(`1단계 · ${T('ai')}가 문서 전체를 읽고 용어집을 만드는 중…`);
        p.trg[t] = await api('ai.glossary', { text: docText().slice(0, 30000), target: t }); touch();
      }
      const g = p.trg[t];
      // batches of whole paragraphs, about 2,500 characters each
      const todo = doc.paragraphs.filter(pa => pa.sids.some(id => !p.trp[t][id])), batches = [];
      let cur = [], size = 0;
      todo.forEach(pa => { const len = pa.sids.reduce((a, id) => a + sentById(id).text.length, 0); if (cur.length && size + len > 2500) { batches.push(cur); cur = []; size = 0; } cur.push(pa); size += len; });
      if (cur.length) batches.push(cur);
      for (let b = 0; b < batches.length; b++) {
        if (S.trpStop) { msg(`멈췄습니다 · 정밀 ${bar()} / ${doc.sentences.length}문장. ‘이어서’로 계속할 수 있습니다.`); return false; }
        msg(`2단계 · 문단 단위 정밀 번역 ${b + 1} / ${batches.length}${g.terms.length ? ` · 용어 ${g.terms.length}개 적용` : ''}`);
        const batch = batches[b], first = batch[0], prevPa = doc.paragraphs[doc.paragraphs.indexOf(first) - 1];
        const before = prevPa ? prevPa.sids.map(id => trOf(t, id)).filter(Boolean).join(' ').slice(-1200) : '';
        const out = await api('ai.precise', { paras: batch.map(pa => ({ heading: pa.heading, table: !!pa.fig || undefined, sents: pa.sids.map(id => sentById(id).text) })), target: t, glossary: g.terms, style: g.style, before });
        batch.forEach((pa, i) => pa.sids.forEach((id, j) => { if (out[i][j]) { p.trp[t][id] = out[i][j]; showTrLive(t, id); } }));
        bar(); touch();
      }
      return true;
    } finally { S.trpRun = false; }
  }

  /* why an output can't run here ('' = it can): downloads and Drive exist only when the page runs inside claude.ai */
  function outBlock(fmt) {
    if ((fmt === 'pdf' || fmt === 'txt') && !S.status.downloads) return T('dlOff');
    if (fmt === 'drive' && (!S.status.drive || S.status.drive === 'off')) return T('driveOff');
    if (fmt === 'drive' && S.status.drive === 'idle') return T('driveNeed');
    if (fmt === 'drive' && S.status.drive === 'missing') return T('driveMissing');
    return '';
  }
  /* clipboard: the async API can be blocked inside the artifact frame, so fall back to a selection copy,
     and as a last resort show the text ready to copy by hand */
  async function copyText(text, what) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* fall back */ }
    const ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0'; document.body.appendChild(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (ok) return true;
    dialog(`${what} 복사`, `<p class="muted">이 화면에서는 자동 복사가 막혀 있습니다. 아래 내용을 눌러 전체 선택(Ctrl+A)한 뒤 복사(Ctrl+C)하세요.</p><textarea id="copyBox" readonly style="width:100%;min-height:280px">${esc(text)}</textarea>`, [['닫기', null, 'primary']]);
    setTimeout(() => { const b = $('#copyBox'); if (b) { b.focus(); b.select(); } }, 50);
    return false;
  }

  /* translation-only export: PDF (download or Drive), TXT, clipboard */
  async function exportTranslation(fmt, src) {
    const why = outBlock(fmt); if (why) { toast(why, 5000); return; }
    const t = S.target, doc = S.doc, p = S.proj, bi = !!S.trxBi;
    const langs = S.status.langs || {}, lname = langs[t] || t;
    const mode = trMode(), basic = mode !== 'ai';   // without the AI, drafts (and the original text) stand in where there is nothing better
    if (mode === 'open' && t === 'ko') {            // open-source mode: what the model can still translate is translated first
      const todo = doc.sentences.filter(x => openWants(t, x.id)).map(x => x.id);
      if (todo.length) {
        toast(`남은 ${todo.length}문장을 먼저 번역하는 중…`, 8000);
        OP.say = todo.length; openAsk(todo, 'rest');
        try { await openRun(false); } finally { OP.say = 0; }
        if (S.proj !== p || S.target !== t) return;
        const left = doc.sentences.filter(x => openWants(t, x.id)).length;   // stopped, or the model was not downloaded
        if (left) { toast(`오픈소스 번역이 끝나지 않아 내보내지 않았습니다 (${left}문장 남음). 다시 내보내면 이어서 번역합니다.`, 7000); return; }
      }
    }
    // without the AI, into Korean: a sentence that is not translated (one that is not English) goes in as it is
    const own = id => { const x = basic && t === 'ko' && sentById(id); return x ? x.text : ''; };
    const get = id => trOf(t, id) || own(id);
    const missing = doc.sentences.filter(x => !get(x.id)).map(x => x.id);
    if (missing.length) {
      if (basic) { toast(`${mode === 'open' ? '오픈소스 번역' : '기본 번역'}은 영어 → 한국어만 됩니다. ${S.status.ai ? '번역 방식을 ‘AI 번역’으로 바꾼 뒤 내보내세요.' : T('trNeed')}`, 6000); return; }
      toast(`남은 ${missing.length}문장을 먼저 번역하는 중…`, 8000); await translate(missing);
    }
    const join = /^(ja|zh)/.test(t) ? '' : ' ';
    const usedP = doc.sentences.some(x => trpMap(t)[x.id]), usedB = doc.sentences.some(x => isBasic(t, x.id)), usedO = doc.sentences.some(x => isOpen(t, x.id)), usedQ = doc.sentences.some(x => !trpMap(t)[x.id] && quickTr(t, x.id));
    const kind = [usedP && (usedB || usedO || usedQ ? '정밀 번역' : `정밀 번역 (${T('ai')})`), usedQ && '빠른 번역', usedO && '오픈소스 번역 (OPUS-MT)', usedB && '기본 번역 (규칙 기반 직역 초안)'].filter(Boolean).join(' + ') || '빠른 번역';
    const title = `${p.title} — ${lname} 번역`, date = new Date().toLocaleDateString('ko-KR');
    const md = [`# ${title}`, '', `_${kind} · LinguaVec Web · ${date}_`, ''], txt = [title, `${kind} · ${date}`, ''];
    const cellTxt = s => s.replace(/\|/g, '/').replace(/\s+/g, ' ').trim();
    doc.paragraphs.forEach(pa => {
      if (pa.fig) {   // a figure's caption, and a table redrawn with its translated cells
        const f = (p.figs || {})[pa.fig]; if (!f || !pa.sids.length) return;
        const lab = f.label || (f.kind === 'table' ? '표' : '그림'), capTr = pa.cap.map(get).filter(Boolean).join(join).trim();
        // a table's caption is a body paragraph of its own
        if (capTr) { md.push(`**${lab}** ${capTr}`, ''); txt.push(`[${lab}] ${capTr}`); }
        if (bi && pa.cap.length) { const o = pa.cap.map(id => sentById(id).text).join(' '); md.push(`> ${o}`, ''); txt.push(o); }
        if (f.table) {
          const cell = (r, k, c) => { const ids = pa.cells[r + ',' + k]; return ids ? ids.map(get).filter(Boolean).join(join) || c.t : c.t; };
          // each row holds one slot per column (0 = covered by a merged cell), so columns stay aligned
          const rows = f.table.rows.map((row, r) => row.map((c, k) => c ? cellTxt(cell(r, k, c)) : ''));
          const n = Math.max(...rows.map(r => r.length));
          rows.forEach((r, i) => { while (r.length < n) r.push(''); md.push(`| ${r.join(' | ')} |`); if (i === 0) md.push(`| ${r.map(() => '---').join(' | ')} |`); txt.push(r.join('\t')); });
          const noteTr = pa.note.map(get).filter(Boolean).join(join).trim();
          if (noteTr) { md.push('', noteTr); txt.push(noteTr); }
        }
        md.push(''); txt.push('');
        return;
      }
      const tr = pa.sids.map(get).filter(Boolean).join(join).trim(), orig = pa.sids.map(id => sentById(id).text).join(' ');
      if (!tr) return;
      if (pa.heading) { md.push(`## ${tr}`); txt.push('', tr, ''); if (bi) { md.push(`> ${orig}`); txt.push(orig, ''); } md.push(''); return; }
      if (bi) { md.push(`> ${orig}`); txt.push(orig); }
      md.push(tr, ''); txt.push(tr, '');
    });
    const terms = usedP && p.trg && p.trg[t] ? p.trg[t].terms : [];
    if (terms.length) { md.push('## 용어집', '', '| 원어 | 번역 |', '| --- | --- |'); terms.forEach(g => md.push(`| ${g.src.replace(/\|/g, '/')} | ${g.tr.replace(/\|/g, '/')} |`)); txt.push('', '[용어집]', ...terms.map(g => `${g.src} — ${g.tr}`)); }
    const base = `${safeName(p.title)} - ${lname} 번역${usedP ? ' (정밀)' : usedQ ? '' : usedO ? ' (오픈소스)' : usedB ? ' (기본)' : ''}${bi ? ' (대역)' : ''}`;
    if (fmt === 'copy') { if (await copyText(txt.join('\n').replace(/\n{3,}/g, '\n\n'), '번역문')) toast('번역문을 복사했습니다.'); return; }
    if (fmt === 'txt') { await api('file.download', { filename: base + '.txt', data: '﻿' + txt.join('\n').replace(/\n{3,}/g, '\n\n'), mimeType: 'text/plain;charset=utf-8' }); toast('번역문 TXT를 내려받았습니다.'); return; }
    toast('PDF를 만드는 중…', 8000);
    const pdf = await LVPdf.fromMarkdown(md.join('\n'), { title });
    if (fmt === 'drive') { const r = await api('drive.save', { name: base + '.pdf', base64: pdf.base64, mimeType: 'application/pdf', replace: true }); toast(`번역문 PDF(${pdf.pages}쪽)를 Drive 폴더에 ${r.updated ? '같은 이름 파일로 업데이트' : '저장'}했습니다.`); refreshDrive(); }
    else { await api('file.download', { filename: base + '.pdf', data: pdf.bytes, mimeType: 'application/pdf' }); toast(`번역문 PDF(${pdf.pages}쪽)를 내려받았습니다.`); }
  }
  let trFilling = false;
  async function fillMissingTr() {
    const mode = trMode();
    if (mode === 'open') return openFill();   // the model translates what is on screen; the drafts stand in meanwhile
    if (trFilling || mode === 'basic') return;   // basic mode: the drafts are already in the page, and no AI is called
    const pending = $$('.tr.pending').map(e => e.dataset.trs);
    if (!pending.length) return;
    trFilling = true;
    try { await translate(pending.slice(0, 48)); } catch (e) { toast(e.message, 5000); } finally { trFilling = false; }
  }
  async function act(name, el) {
    const s = curSent();
    // the unit and syntax views of the analysis pane
    if (name === 'syn') return setSyn(el.dataset.v);
    if (name === 'unitStep') return setUnit(el.dataset.u);
    if (name === 'popUnit') return openPop('unit', el);
    if (name === 'popColor') return openPop('color', el);
    if (name === 'precise') return pxToggle();
    if (name === 'goSent') return select(el.dataset.sid, null, true);
    if (name === 'goPara') { const p = S.doc && S.doc.paragraphs[+el.dataset.p]; if (p && p.sids.length) { if (S.unit === 'doc') { S.unit = 'para'; store.set('unit', S.unit); applyView(); } select(p.sids[0], null, true); } return; }
    if (name === 'attnQ') { if (s) select(s.id, +el.dataset.i); return; }
    if (name === 'attnU') { const id = el.dataset.id; if (S.unit === 'doc') { const p = S.doc.paragraphs[+id]; if (p && p.sids.length) select(p.sids[0], null, true); } else select(id, null, true); return; }
    try {
      switch (name) {
        case 'gloss': {
          const w = s.words[S.cur.wi]; const o = $('#glossOut'); o.textContent = '찾는 중…'; o.classList.add('loading');
          const g = await api('ai.gloss', { word: w.t, sentence: s.text, target: S.target === 'en' && s.lang === 'en' ? 'ko' : S.target });
          o.classList.remove('loading');
          o.innerHTML = `<b>${esc(g.lemma || w.t)}</b> ${g.ipa ? `<span class="muted">/${esc(String(g.ipa).replace(/^\/|\/$/g, ''))}/</span>` : ''} <span class="pill">${esc(g.pos || '')}</span><br>${esc(g.meaning || '')}${Array.isArray(g.other) && g.other.length ? `<br><span class="muted">다른 뜻: ${esc(g.other.join(' · '))}</span>` : ''}${g.note ? `<br><span class="muted">${esc(g.note)}</span>` : ''}`;
          w._gloss = g.meaning; break;
        }
        case 'addVocab': {
          const w = s.words[S.cur.wi];
          if (S.proj.vocab.some(v => v.t === (w.lemma || w.t))) { toast('이미 단어장에 있습니다.'); break; }
          S.proj.vocab.push({ t: w.lemma || w.t, meaning: w._gloss || dictOf(s, w).map(x => x.ko).join(' · '), sid: s.id, added: new Date().toISOString() }); touch(); toast(`“${w.lemma || w.t}” 단어장에 추가`); break;
        }
        case 'hardVocab': {
          const x = S.proj.ai[s.id].hard[+el.dataset.i];
          if (!S.proj.vocab.some(v => v.t === x.t)) { S.proj.vocab.push({ t: x.t, meaning: x.meaning, sid: s.id, added: new Date().toISOString() }); touch(); }
          toast(`“${x.t}” 단어장에 추가`); break;
        }
        case 'analyze': {
          const o = $('#aiAna'); o.innerHTML = `<p class="ai-out loading">${esc(T('ai'))}가 문장을 풀이하는 중…</p>`; el.disabled = true;
          try { const r = await api('ai.analyze', { sentence: s.text, lang: s.lang }); S.proj.ai[s.id] = r; touch(); if (curSent() === s) paneAnalysis(); }
          catch (e) { aiError(e, o); el.disabled = false; }
          break;
        }
        case 'ask': {
          const q = $('#askQ').value.trim(); if (!q) { $('#askQ').focus(); break; }
          const scope = $('#askScope').value, o = $('#askOut');
          const ctx = scope === 's' ? s.text : scope === 'p' ? paraText(paraOf(s)) : docText().slice(0, 24000);
          o.textContent = '생각하는 중…'; o.classList.add('loading');
          try { const t = await api('ai.ask', { question: q, context: ctx, target: 'ko' }, ({ text }) => { o.classList.remove('loading'); o.textContent = text; }); o.textContent = t; }
          catch (e) { aiError(e, o); }
          break;
        }
        case 'toggleTr': S.showTr = !S.showTr; renderReader(); renderPane(); break;
        case 'aiConnect': needAi(); break;
        case 'trMode': {   // AI chosen while none is connected: remember the wish (it takes effect once one is), and say how to connect
          const was = trMode(); S.trMode = el.dataset.m; store.set('trMode', S.trMode);
          if (S.trMode === 'ai' && !S.status.ai) needAi();
          const now = trMode();
          if (was !== now && S.showTr && S.doc) renderReader();
          renderPane();
          // open-source translation chosen: get the model (the first time, after saying what will be downloaded), then start on what is on screen
          if (now === 'open' && was !== 'open') { const ok = await openReady(); if (S.tab === 'translate') renderPane(); if (ok) openFill(); }
          break;
        }
        case 'openLoad': { OP.failed.clear(); const ok = await openReady(false, true); if (S.tab === 'translate') renderPane(); if (ok) { if (S.showTr && S.doc) renderReader(); else openFill(); } break; }
        case 'openStop': OP.stop = true; el.disabled = true; el.textContent = '멈추는 중…'; break;
        case 'trSent': case 'trPara': case 'trAll': {
          if (trMode() === 'open') {   // the open-source model: no AI is needed
            const ids = name === 'trSent' ? [s.id] : name === 'trPara' ? paraOf(s).sids : S.doc.sentences.map(x => x.id);
            if (name !== 'trAll') ids.forEach(id => OP.failed.delete(id));   // asked for by hand: try again what failed
            if (!openAsk(ids, name === 'trAll' ? 'rest' : 'first')) { toast(name === 'trAll' ? '번역할 문장이 남아 있지 않습니다.' : ids.some(id => savedTr(S.target, id)) ? '이미 번역한 문장입니다.' : '오픈소스 번역은 영어 문장을 한국어로만 옮깁니다.'); renderPane(); break; }
            OP.stop = false;
            if (name === 'trSent') { const o = $('#trOut'); if (o && !savedTr(S.target, s.id)) o.insertAdjacentHTML('beforeend', ' <span class="muted">· 번역 중…</span>'); }
            else if (name === 'trPara') toast('문단 번역 중…');
            else OP.all = true;
            const run = openRun(false); if (name === 'trAll') renderPane();
            let n = 0; try { n = await run; } finally { if (name === 'trAll') OP.all = false; if (S.tab === 'translate') renderPane(); }
            if (name === 'trPara' && n) toast('문단 번역 완료'); else if (name === 'trAll') { const left = openLeft(); toast(left ? `멈췄습니다 — ${left}문장 남음` : '전체 번역 완료'); }
            break;
          }
          if (!S.status.ai) { needAi(); break; }
          if (name === 'trSent') { const o = $('#trOut'); o.textContent = '번역 중…'; await translate([s.id]); renderPane(); }
          else if (name === 'trPara') { toast('문단 번역 중…'); await translate(paraOf(s).sids); renderPane(); toast('문단 번역 완료'); }
          else { el.disabled = true; await translate(S.doc.sentences.map(x => x.id)); toast('전체 번역 완료'); renderPane(); }
          break;
        }
        case 'trp': {
          if (!S.status.ai) { needAi(); break; }
          const N = S.doc.sentences.length, pdone = S.doc.sentences.filter(x => trpMap(S.target)[x.id]).length;
          try { const ok = await preciseTranslate(pdone >= N); if (ok) toast('정밀 번역 완료 — 아래 ‘정밀 번역본 내보내기’로 저장할 수 있습니다.', 5000); }
          finally { if (S.tab === 'translate') renderPane(); }
          break;
        }
        case 'trpStop': S.trpStop = true; el.disabled = true; el.textContent = '멈추는 중…'; break;
        case 'trx': { const all = $$('[data-do="trx"]'); all.forEach(b => b.disabled = true); try { await exportTranslation(el.dataset.fmt, el.dataset.src); } finally { all.forEach(b => b.disabled = false); if (S.tab === 'translate') renderPane(); } break; }
        case 'sumPara': case 'sumDoc': {
          const o = $('#sumOut'); o.textContent = '요약하는 중…'; o.classList.add('loading');
          const text = name === 'sumPara' ? paraText(paraOf(s)) : docText();
          try { const t = await api('ai.summarize', { text, target: S.target }, ({ text }) => { o.classList.remove('loading'); o.textContent = text; }); o.textContent = t; }
          catch (e) { aiError(e, o); }
          break;
        }
        case 'delVocab': S.proj.vocab.splice(+el.dataset.i, 1); touch(); renderPane(); break;
        case 'jump': select(el.dataset.sid, null, true); break;
        case 'kw': {
          S.kw = S.kw === el.dataset.k ? null : el.dataset.k;
          $('#kwStyle').textContent = S.kw ? `.w[data-lm="${CSS.escape(S.kw)}"]{box-shadow:0 0 0 2px var(--acc);background:color-mix(in srgb,var(--acc) 25%,transparent)}` : '';
          paneStats(); break;
        }
      }
    } catch (e) { toast(e.message || String(e), 5000); }
  }
  function rerenderSents(list) {
    list.forEach(s => {
      const e = $(`#reader .s[data-sid="${s.id}"]`); if (!e) return;
      const tmp = document.createElement('span'); tmp.innerHTML = sentHTML(s);
      const trOld = e.nextElementSibling && e.nextElementSibling.classList.contains('tr') ? e.nextElementSibling : null;
      if (trOld) trOld.remove();
      e.replaceWith(...tmp.childNodes);
    });
    markCur(); paintVec(); LVInk.paint();
  }

  /* ---------------- precise analysis (정밀분석) ----------------
     Off (default): the built-in engine's analysis. On: the connected AI re-reads the sentences on screen and one
     screen ahead, a few at a time, and its reading replaces the built-in one in the text (same words, so notes and
     highlights stay where they are). Results are kept in the project (p.px): a sentence is sent only once, and
     switching the option off brings the built-in analysis back at once. */
  const PX = { on: store.get('precise', false), busy: 0, pending: new Set(), failed: new Set(), errs: 0, pause: 0, timer: 0 };
  const isPunct = w => w.pos === 'PUNCT' || w.pos === '부호';
  const pxKey = s => { let h = 0; for (let i = 0; i < s.text.length; i++) h = (h * 31 + s.text.charCodeAt(i)) | 0; return (s.base ? s.base.words : s.words).length + ':' + h; };
  const pxWants = s => !s.px && !PX.pending.has(s.id) && !PX.failed.has(s.id) && s.words.filter(w => !isPunct(w)).length >= 3;
  function pxReset() { PX.pending.clear(); PX.failed.clear(); PX.errs = 0; PX.pause = 0; }
  function pxApplyStored() {
    const px = (S.proj && S.proj.px) || {}; let n = 0;
    S.doc.sentences.forEach(s => { const r = px[s.id]; if (r && !s.px && r.k === pxKey(s) && LVEngine.refine(s, r)) n++; });
    return n;
  }
  // sentences on screen plus one screen below, in reading order
  function pxVisible() {
    const vr = $('#readerWrap').getBoundingClientRect();
    const top = Math.max(0, vr.top), bottom = Math.min(innerHeight, vr.bottom), ahead = Math.max(200, bottom - top);
    const ids = [];
    // 페이지 넘김: the page on screen and the next one (pages sit side by side, so height says nothing)
    const pg = S.paged && window.LVPager ? LVPager.view() : null;
    if (pg) {
      for (const pe of $$('#reader .para')) {
        const r = pe.getBoundingClientRect(); if (r.right < pg.left || r.left > pg.right) continue;
        const p = S.doc.paragraphs[+pe.dataset.pid];
        if (p && !(p.fig && !S.showFig)) p.sids.forEach(id => ids.push(id));
      }
      return ids;
    }
    for (const pe of $$('#reader .para')) {
      const r = pe.getBoundingClientRect();
      if (r.bottom < top - 60) continue;
      if (r.top > bottom + ahead) break;
      const p = S.doc.paragraphs[+pe.dataset.pid];
      if (p && !(p.fig && !S.showFig)) p.sids.forEach(id => ids.push(id));
    }
    return ids;
  }
  function pxNext() {
    const want = [], seen = new Set();
    const add = id => { if (seen.has(id)) return; seen.add(id); const s = sentById(id); if (s && pxWants(s)) want.push(s); };
    if (S.cur.sid) add(S.cur.sid);                       // the sentence being read comes first
    pxVisible().forEach(add);
    const batch = []; let tok = 0;
    for (const s of want) { if (batch.length && (batch.length >= 4 || tok + s.words.length > 120)) break; batch.push(s); tok += s.words.length; }
    return batch;
  }
  function pxPump() {
    clearTimeout(PX.timer);
    if (!PX.on || !S.doc || !S.status.ai) return pxInfo();
    if (Date.now() < PX.pause) { PX.timer = setTimeout(pxPump, PX.pause - Date.now() + 50); return pxInfo(); }
    while (PX.busy < 3) { const b = pxNext(); if (!b.length) break; pxRun(b); }
    pxInfo();
  }
  const pxLater = () => { if (!PX.on || !S.doc) return; clearTimeout(PX.timer); PX.timer = setTimeout(pxPump, 350); };
  async function pxRun(batch) {
    const doc = S.doc, proj = S.proj;
    PX.busy++; batch.forEach(s => PX.pending.add(s.id)); pxInfo();
    let again = true;
    try {
      const out = await api('ai.units', { sentences: batch.map(s => ({ id: s.id, lang: s.lang, text: s.text, tokens: s.words.map(w => w.t) })) });
      if (doc !== S.doc) return;                          // another document was opened meanwhile
      const got = new Map((out || []).map(r => [String(r.id), r])), changed = [];
      batch.forEach(s => {
        const r = got.get(s.id);
        if (!r) { PX.failed.add(s.id); return; }           // the answer for this sentence could not be trusted: built-in analysis stays
        const rec = { k: pxKey(s), w: r.w, c: r.c, p: r.p };
        proj.px = proj.px || {}; proj.px[s.id] = rec;
        if (!PX.on) return;                                // switched off while waiting: keep the result for later
        if (LVEngine.refine(s, rec)) changed.push(s); else PX.failed.add(s.id);
      });
      PX.errs = 0; touch();
      if (changed.length) { rerenderSents(changed); if (S.tab === 'analysis' && changed.some(s => s.id === S.cur.sid)) renderPane(); }
    } catch (e) {
      if (doc !== S.doc) return;
      if (e.code === 'rate_limited') { PX.pause = Date.now() + 30000; toast('요청이 많아 정밀분석을 30초 쉬었다가 이어갑니다.', 4000); }
      else if (['ai_off', 'not_granted', 'ai_key', 'ai_auth'].includes(e.code)) { again = false; pxSet(false, true); toast(e.message || T('aiNeed'), 6000); }
      else { batch.forEach(s => PX.failed.add(s.id)); if (++PX.errs >= 3) { again = false; pxSet(false, true); toast(`정밀분석을 멈췄습니다: ${e.message || '응답 오류'}`, 6000); } }
    } finally {
      PX.busy--; batch.forEach(s => PX.pending.delete(s.id));
      if (doc === S.doc) { pxInfo(); if (again) { clearTimeout(PX.timer); PX.timer = setTimeout(pxPump, 40); } }
    }
  }
  function pxInfo() {
    // 정밀분석 shows in three places: a tag on the 분석 header, a pill in the colour key, its switch in the 분석 menu
    const on = PX.on, busy = on && PX.busy > 0;
    const tag = $('#tagUnit'); if (tag) { tag.hidden = !on; tag.classList.toggle('busy', busy); }
    const b = $('#tgPrecise'); if (b) b.setAttribute('aria-checked', on);
    const n = on && S.doc ? S.doc.sentences.filter(s => s.px).length : 0;
    const t = !on || !S.doc ? '' : `${n}문장 적용` + (PX.busy ? ' · 분석 중…' : Date.now() < PX.pause ? ' · 잠시 쉬는 중' : !S.status.ai ? ` · ${T('ai')} 연결 없음` : '');
    $$('.px-info').forEach(e => { e.textContent = t; e.hidden = !t; });
  }
  function pxSet(on, quiet) {
    if (on && !S.status.ai) { needAi(); return; }
    PX.on = on; store.set('precise', on);
    if (on) { PX.failed.clear(); PX.errs = 0; PX.pause = 0; }
    if (S.doc) {
      if (on) pxApplyStored(); else S.doc.sentences.forEach(s => LVEngine.restore(s));
      renderReader(); renderPane();
    }
    if (!quiet) toast(on ? `정밀분석을 켰습니다 — 화면에 보이는 문장부터 ${T('ai')}가 다시 분석해 본문에 적용합니다.` : '자체 분석으로 돌아왔습니다. 정밀분석 결과는 문서에 보관됩니다.', 4500);
    renderLegend(); if (!S.doc) renderPane(); pxPump();
  }
  const pxToggle = () => pxSet(!PX.on);

  /* ---------------- Drive ---------------- */
  function driveError(e) {
    if (['server_not_connected', 'needs_reauth', 'drive_off', 'not_in_manifest', 'selection_required'].includes(e.code)) {
      setChip('#stDrive', e.code === 'needs_reauth' ? 'warn' : 'off', e.message);
    }
    toast(e.message || 'Google Drive 오류', 6000);
  }
  async function refreshDrive() {
    const L = $('#driveList');
    if (S.status.drive === 'off') { L.innerHTML = `<p class="muted">${esc(T('driveListOff'))}</p>`; return; }
    // not connected (the reader's choice): nothing is asked of Drive until they connect
    if (S.status.drive === 'idle') { L._files = []; L.innerHTML = `<p class="muted">${esc(T('driveIdle'))}</p><button class="btn sm" id="driveConnect">Google Drive 연결</button>`; return; }
    L.innerHTML = '<p class="muted">Drive 목록을 불러오는 중…</p>';
    try {
      const files = await api('drive.list');
      setChip('#stDrive', 'ok', T('driveOk'));
      L.innerHTML = files.length ? files.map(f => `<button class="fitem${S.proj && S.proj.driveId === f.id ? ' cur' : ''}" data-id="${esc(f.id)}"><b>${esc(f.name)}</b><span>${esc(kindOf(f))}${f.modified ? ' · ' + esc(String(f.modified).slice(0, 10)) : ''}</span></button>`).join('') : '<p class="muted">폴더가 비어 있습니다. 문서를 열고 ‘Drive에 저장’을 누르세요.</p>';
      L._files = files;
    } catch (e) {
      L.innerHTML = `<p class="err">${esc(e.message)}</p><button class="btn sm" id="driveRetry">다시 시도</button>`;
      driveError(e);
    }
  }
  const PROJ_EXT = '.lv', DL_EXT = () => (LV.boot && LV.boot.web ? '.lv' : '.lv.json');   // claude.ai's downloads take known file types only
  const kindOf = f => /\.(lv|lvproj\.json|lv\.json)$/i.test(f.name) ? 'LinguaVec 프로젝트' : /pdf/i.test(f.mimeType + f.name) ? 'PDF' : /markdown|\.md$/i.test(f.mimeType + f.name) ? 'Markdown' : /document/.test(f.mimeType) ? 'Google 문서' : '텍스트';
  /* the project as a file on the reader's computer; "내 컴퓨터에서 열기" opens it again */
  async function downloadProject() {
    if (!S.proj) { toast('저장할 문서가 없습니다.'); return; }
    const why = outBlock('txt'); if (why) { toast(why, 5000); return; }
    const name = safeName(S.proj.title) + DL_EXT();
    try {
      await api('file.download', { filename: name, data: JSON.stringify(Object.assign(projData(), { driveId: null, dirty: false }), null, 1), mimeType: 'application/json' });
      toast(`“${name}”을(를) 내려받았습니다. ‘내 컴퓨터에서 열기’로 다시 열 수 있습니다.`, 5000);
    } catch (e) { toast(e.message || '내려받지 못했습니다.', 5000); }
  }
  function driveConnect() { if (LV.ui && LV.ui.drive) return LV.ui.drive(uiCtx()); $('#stDrive').click(); }
  /* Drive is not connected: say where the work is now, and offer the two ways to keep it */
  async function saveChoice() {
    const canDl = !outBlock('txt'), canDrive = S.status.drive !== 'off';
    const acts = [['닫기', null, '']];
    if (canDrive) acts.push(['Google Drive 연결', 'drive', canDl ? '' : 'primary']);
    if (canDl) acts.push(['LV 파일 내려받기', 'file', 'primary']);
    const r = await dialog('저장', `<p>지금 작업은 <b>이 브라우저에 자동으로 보관</b>되고 있습니다. 다음에 이 주소를 열면 이어서 볼 수 있습니다.</p>
      <p class="muted">다른 기기에서 쓰거나 따로 보관하려면 LinguaVec 파일(.lv)로 내려받거나, Google Drive에 연결해 저장하세요. Drive 연결은 선택입니다.</p>${canDl ? '' : `<p class="muted">${esc(T('dlOff'))}</p>`}`, acts);
    if (r === 'file') downloadProject(); else if (r === 'drive') driveConnect();
  }
  async function saveToDrive() {
    if (!S.proj) { toast('저장할 문서가 없습니다.'); return; }
    if (!driveReady()) return saveChoice();
    const b = $('#btnSave'); b.disabled = true; b.textContent = '저장 중…';
    try {
      const when = new Date().toISOString(), name = safeName(S.proj.title) + PROJ_EXT;
      const data = Object.assign(projData(), { saved: when, dirty: false });
      const r = await api('drive.save', { name, content: JSON.stringify(data, null, 1), mimeType: 'application/json', id: S.proj.driveId });
      if (r.id) S.proj.driveId = r.id;
      S.proj.saved = when; S.proj.dirty = false; keepLocal(); markDirty();
      toast(r.recreated ? `이전 Drive 파일을 찾지 못해 “${name}”을(를) 새로 만들어 저장했습니다.` : `Drive 폴더에 “${name}” ${r.updated ? '업데이트' : '저장'}했습니다.`, 4000); refreshDrive();
    } catch (e) { driveError(e); }
    finally { b.disabled = false; markDirty(); }
  }
  const safeName = t => (t || '제목 없음').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) || '제목 없음';
  function notesMarkdown() {
    const p = S.proj, lines = [`# ${p.title} — 읽기 노트`, '', `_LinguaVec Web · ${new Date().toLocaleDateString('ko-KR')}_`, ''];
    if ((p.notebook || '').trim()) lines.push(p.notebook.trim(), '');
    lines.push(...LVInk.markdown());
    if (p.vocab.length) { lines.push('## 단어장', '', '| 단어 | 뜻 |', '| --- | --- |'); p.vocab.forEach(v => lines.push(`| ${v.t} | ${(v.meaning || '').replace(/\|/g, '/')} |`)); }
    return lines.join('\n');
  }
  /* 홈 화면에 추가: a phone takes the home-screen icon from the page it is on, and the web edition's page is Google's,
     which has no icon of its own (an iPhone then makes one from a screenshot). The short address's ?add page carries
     the LV icon and shows how to add it; the address it leaves behind opens the app as before. Phones and tablets only. */
  const touchDevice = () => /iPhone|iPad|iPod|Android/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  function homeAdd() {
    const B = window.LV_BOOT, drv = !!(B && B.drive && B.drive.here);
    const a = document.createElement('a');
    a.href = (LV.SHORT || 'https://omnianomino.github.io/linguavec/') + (drv ? 'drive/' : '') + '?add';
    a.target = LV.boot && LV.boot.web ? '_top' : '_blank'; a.rel = 'noopener';
    document.body.appendChild(a); a.click(); a.remove();
  }
  async function menuAct(a) {
    $('#moreMenu').hidden = true;
    if (LV.onMenu && LV.onMenu(a, uiCtx())) return;
    if (a === 'homeAdd') return homeAdd();
    if (a === 'paste') return pasteDialog();
    if (a === 'dlProj') return downloadProject();
    if (a === 'help') return dialog('단축키', `<table class="tok"><tr><td><span class="kbd">↑</span> <span class="kbd">↓</span> / <span class="kbd">K</span> <span class="kbd">J</span></td><td>이전·다음 문장(문단)</td></tr><tr><td><span class="kbd">←</span> <span class="kbd">→</span></td><td>문장 안 이전·다음 단어</td></tr><tr><td><span class="kbd">1</span>–<span class="kbd">7</span></td><td>분석 단위: 글·문단·문장·절·구·단어·형태소</td></tr><tr><td><span class="kbd">C</span></td><td>보기 바꾸기: 없음·품사·문장성분 — 도구 막대의 1 · 2 · ★는 보기 프리셋 (길게 누르거나 오른쪽 클릭: 저장)</td></tr><tr><td><span class="kbd">M</span></td><td>의미 유사도 켜고 끄기 (분석 메뉴)</td></tr><tr><td><span class="kbd">Y</span></td><td>겹쳐 보기 (분석 메뉴): 끔·구 구조·성분 계층·어텐션</td></tr><tr><td><span class="kbd">W</span></td><td>병렬 구조 켜고 끄기 (품사 · 문장성분 위에)</td></tr><tr><td><span class="kbd">D</span></td><td>구문 트리 (분석 › 문장)</td></tr><tr><td><span class="kbd">B</span></td><td>페이지 넘김 켜고 끄기 (켜면 <span class="kbd">←</span> <span class="kbd">→</span> · <span class="kbd">Space</span> · <span class="kbd">PgUp</span> <span class="kbd">PgDn</span>로 넘기기)</td></tr><tr><td><span class="kbd">F</span></td><td>집중 모드</td></tr><tr><td><span class="kbd">Z</span></td><td>전체화면: 본문과 필기 도구만 — 도구 막대의 전체화면 단추와 같음 (Esc로도 끝냄)</td></tr><tr><td><span class="kbd">O</span></td><td>전체화면 맞춤: 세로 화면 · 가로 화면 (설정 메뉴)</td></tr><tr><td><span class="kbd">T</span></td><td>번역 병기</td></tr><tr><td><span class="kbd">G</span></td><td>PDF 그림·표 접기·펼치기</td></tr><tr><td><span class="kbd">-</span> <span class="kbd">=</span></td><td>병기된 번역 글자 작게·크게</td></tr><tr><td><span class="kbd">V</span></td><td>필기: 선택·스크롤</td></tr><tr><td><span class="kbd">N</span> <span class="kbd">H</span> <span class="kbd">U</span> <span class="kbd">S</span></td><td>필기: 메모 · 형광펜 · 밑줄 · 취소선</td></tr><tr><td><span class="kbd">P</span> <span class="kbd">X</span> <span class="kbd">E</span></td><td>필기: 펜 · 텍스트 상자 · 지우개</td></tr><tr><td><span class="kbd">Ctrl</span>+<span class="kbd">Z</span> / <span class="kbd">Y</span></td><td>필기 실행 취소 · 다시 실행</td></tr><tr><td><span class="kbd">A</span></td><td>문장 해설</td></tr><tr><td><span class="kbd">R</span></td><td>소리 내어 읽기</td></tr><tr><td><span class="kbd">Ctrl</span>+<span class="kbd">S</span></td><td>Drive에 저장</td></tr><tr><td><span class="kbd">[</span> <span class="kbd">\\</span> <span class="kbd">]</span></td><td>문서함 · 도구 막대 · 분석 패널 접기/펼치기</td></tr><tr><td><span class="kbd">Esc</span></td><td>선택 해제</td></tr></table>`);
    if (!S.proj) { toast('먼저 문서를 여세요.'); return; }
    const md = notesMarkdown();
    try {
      if (a === 'saveNotes' || a === 'dlNotes') {
        const why = outBlock(a === 'saveNotes' ? 'drive' : 'pdf'); if (why) { toast(why, 5000); return; }
        const p = S.proj, ink = p.ink || {};
        const empty = !(p.notebook || '').trim() && !p.vocab.length && !['marks', 'notes', 'texts', 'strokes'].some(k => (ink[k] || []).length);
        if (empty) { toast('아직 노트가 없습니다. 필기 도구로 표시·메모하거나 단어장에 단어를 추가하세요.', 4500); return; }
        toast('PDF를 만드는 중…', 8000);
        const pdf = await LVPdf.fromMarkdown(md, { title: `${p.title} — 읽기 노트` }), name = safeName(p.title) + ' - 노트.pdf';
        if (a === 'saveNotes') { const r = await api('drive.save', { name, base64: pdf.base64, mimeType: 'application/pdf', replace: true }); toast(`노트 PDF(${pdf.pages}쪽)를 Drive 폴더에 ${r.updated ? '같은 이름 파일로 업데이트' : '저장'}했습니다.`); refreshDrive(); }
        else { await api('file.download', { filename: name, data: pdf.bytes, mimeType: 'application/pdf' }); toast(`노트 PDF(${pdf.pages}쪽)를 내려받았습니다.`); }
      }
      if (a === 'copyNotes') { if (await copyText(md, '노트')) toast('노트를 복사했습니다.'); }
    } catch (e) { if (/drive|server|reauth|manifest/.test(e.code || '')) driveError(e); else toast(e.message || '실패했습니다.', 5000); }
  }
  async function pasteDialog() {
    const f = await dialog('텍스트 붙여넣기', `<input type="text" id="pTitle" placeholder="제목" style="width:100%"><textarea id="pText" style="min-height:260px" placeholder="논문 본문을 붙여 넣으세요. 빈 줄로 문단을 나눕니다."></textarea>`, [['취소', null, ''], ['열기', 'form', 'primary']]);
    if (f) openText(f.querySelector('#pText').value, f.querySelector('#pTitle').value.trim() || '붙여넣은 문서');
  }
  function setChip(sel, cls, title) { const c = $(sel); c.className = 'chip ' + cls; c.title = title; }

  /* ---------------- speech ---------------- */
  function speak() {
    const s = curSent(); if (!s) { toast('읽을 문장을 고르세요.'); return; }
    if (!window.speechSynthesis) { toast('이 브라우저는 소리 내어 읽기를 지원하지 않습니다.'); return; }
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(S.unit === 'para' ? paraText(paraOf(s)) : s.text);
      u.lang = s.lang === 'ko' ? 'ko-KR' : 'en-US'; u.rate = 0.92; speechSynthesis.speak(u);
    } catch (e) { toast('소리 내어 읽기를 시작하지 못했습니다.'); }
  }

  /* ---------------- welcome & sample ---------------- */
  const SAMPLE = `Reading Language in Layers

Abstract
Readers annotate documents to connect ideas across a text. This sample explores how grammatical structure and semantic similarity can support close reading. The examples are illustrative and were written for this tool.

1 Introduction
Although academic prose is often dense, the reader continues because each sentence builds on the previous one. The researcher who designed the study explains the result in plain terms. A sentence may contain a phrase that modifies a noun, and that phrase can be hard to see at first.

Language connects a speaker with an audience. Nearby words do not always express nearby meanings. When a clause is embedded inside another clause, the boundary should be visible without hiding the text.

2 Method
The results were reviewed by two independent readers. Each sentence was examined carefully, and every disagreement was recorded in a shared notebook. If the evidence changes, the conclusion should be revised.

3 Discussion
A scientist studies language. A researcher examines communication. These two sentences use different words, but their meanings are closely related. The experiment was described in a short report, and the report describes the experiment briefly.

읽기의 여러 층위
우리는 학교에서 책을 읽는다. 학생들이 도서관에 모여서 새로운 생각을 나누었다. 선생님께서는 어려운 문장을 천천히 설명해 주셨다. 비가 오지만 우리는 창가에 앉아 책을 읽고 있다. 친구가 추천한 책은 예상보다 재미있었다.

4 Conclusion
We read a document, mark a sentence, and return to it later. Color is a reading aid, not evidence that two claims are equivalent.`;
  function welcome() {
    $('#reader').innerHTML = `<div class="welcome"><h1>읽기를 층층이 나눠 봅니다</h1>
      <p>논문을 글 · 문단 · 문장 · 절 · 구 · 단어 · 형태소로 쪼개고, 품사 · 문장성분 · 구문(병렬 · 구 구조 · 계층 · 어텐션)을 색으로 보며, 번역과 메모를 곁에 둡니다. 작업은 이 브라우저에 자동으로 보관되고, 원하면 Google Drive에 연결해 저장할 수 있습니다.</p>
      <div class="row"><button class="btn primary" data-w="sample">예제 논문으로 시작</button><button class="btn" data-w="open">파일 열기</button><button class="btn" data-w="paste">텍스트 붙여넣기</button></div></div>`;
    renderLegend();
  }

  /* ---------------- events ---------------- */
  function bind() {
    $('#reader').addEventListener('click', e => {
      const wb = e.target.closest('[data-w]');
      if (LVInk.swallow(e) || treeClick(e)) return;
      if (wb) { ({ sample: () => openText(SAMPLE, 'Reading Language in Layers'), open: () => $('#fileIn').click(), paste: pasteDialog })[wb.dataset.w](); return; }
      if (!S.doc) return;
      const fg = e.target.closest('.para.fig');
      if (fg) { if (e.target.closest('[data-figtoggle]')) { S.showFig = true; store.set('showFig', true); renderReader(); applyView(); return; } if (e.target.closest('img, [data-figsrc]')) { zoomFig(fg.dataset.fig); return; } if (!e.target.closest('.s') && S.unit !== 'para') return; }   // text in a table or caption is selected like any other text
      const w = e.target.closest('.w'), s = e.target.closest('.s'), p = e.target.closest('.para');
      if (S.unit === 'para' && p) { const pid = +p.dataset.pid; select(s ? s.dataset.sid : S.doc.paragraphs[pid].sids[0], w && S.unit !== 'para' ? +w.dataset.i : null); return; }
      const attn = synActive() && S.syn === 'attn' && S.unit !== 'doc' && S.unit !== 'para';
      if (w && s && (['word', 'morph', 'phrase', 'clause'].includes(S.unit) || attn) || w && s && e.detail === 2) select(s.dataset.sid, +w.dataset.i);
      else if (w && s && S.cur.sid === s.dataset.sid && S.cur.wi == null) select(s.dataset.sid, +w.dataset.i);
      else if (s) select(s.dataset.sid, null);
    });
    // 어텐션 layer: hovering shows where a word (글: a paragraph, 문단: a sentence) looks; leaving the text goes back to the chosen one
    let hoverKey = '';
    $('#reader').addEventListener('mouseover', e => {
      if (!synActive() || S.syn !== 'attn' || !S.doc) return;
      const w = e.target.closest('.w'), s = e.target.closest('.s'), p = e.target.closest('.para');
      let q = null;
      if (S.unit === 'doc') { if (p && !p.classList.contains('h') && !p.classList.contains('fig')) q = { pid: +p.dataset.pid }; }
      else if (S.unit === 'para') { if (s) q = { sid: s.dataset.sid }; }
      else if (w && s) q = { sid: s.dataset.sid, wi: +w.dataset.i };
      const k = q ? JSON.stringify(q) : '';
      if (q && k !== hoverKey) { hoverKey = k; paintAttnCur(q); }
    });
    $('#reader').addEventListener('mouseleave', () => { if (synActive() && S.syn === 'attn') { hoverKey = ''; paintAttnCur(); } });
    $('#tgInsp').onclick = () => setUi('insp', !S.ui.insp);
    // 분석 · 보기 · 설정: the toolbar's menus (the colour key and the analysis panel open them too) · 전체화면: the icon beside them
    $('#tgFull').onclick = () => toggleFull(true);
    // 보기 프리셋: a tap puts it on (again: back); a long press or a right click opens 프리셋 저장 · 관리
    $$('[data-preset]').forEach(b => {
      let t = 0, long = false; const more = () => { if (!long) { long = true; openPop('preset', b); } };
      b.addEventListener('pointerdown', e => { long = false; clearTimeout(t); if (!e.button) t = setTimeout(more, 550); });
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(v => b.addEventListener(v, () => clearTimeout(t)));
      b.addEventListener('contextmenu', e => { e.preventDefault(); clearTimeout(t); more(); });
      b.addEventListener('click', e => { e.stopPropagation(); if (long && e.detail) { long = false; return; } closePop(); preApply(+b.dataset.preset); });   // detail 0: Enter / Space
    });
    $$('.toolbar [data-pop]').forEach(b => b.addEventListener('click', e => { e.stopPropagation(); openPop(b.dataset.pop, b); }));
    $('#pop').addEventListener('click', popClick);
    $('#pop').addEventListener('input', e => { const t = e.target; if (t.dataset.range === 'tr') setTrSize(+t.value); else if (t.dataset.range === 'fs') setFs(+t.value); else legendInput(e); });
    $('#pop').addEventListener('change', e => { if (!e.target.dataset.range) legendInput(e); });

    document.addEventListener('click', e => { if (!POP.k) return; const path = e.composedPath(); if (path.includes($('#pop')) || path.some(n => n.dataset && (n.dataset.pop || n.dataset.open || (n.dataset.do || '').startsWith('pop')))) return; closePop(); });
    window.addEventListener('resize', placePop);
    $('#pane-analysis').addEventListener('scroll', placePop, { passive: true });
    $('.tabs').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || !b.dataset.t) return;   // the fold button has its own handler
      const insp = $('#insp');
      if (b.dataset.t === S.tab && !insp.classList.contains('min')) { insp.classList.add('min'); return; }   // tap the open tab to fold the sheet (narrow screens)
      insp.classList.remove('min'); S.tab = b.dataset.t; renderPane();
    });
    document.addEventListener('mouseover', treeHover); addEventListener('resize', floatTree);
    document.addEventListener('click', e => { if (e.target.closest && e.target.closest('.st-float')) treeClick(e); });
    $('#insp').addEventListener('click', e => {
      if (e.target.closest('.stv') && treeClick(e)) return;
      const b = e.target.closest('[data-do]'); if (b) { if (b.dataset.do.startsWith('pop')) e.stopPropagation(); return act(b.dataset.do, b); }
      const fh = e.target.closest('.fold-h'); if (fh && !e.target.closest('a,button,input,select,textarea,label')) foldToggle(fh);
    });
    $('#insp').addEventListener('keydown', e => { const fh = e.target.classList && e.target.classList.contains('fold-h') ? e.target : null; if (fh && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); e.stopPropagation(); foldToggle(fh); } });
    $('#insp').addEventListener('change', e => { if (e.target.id === 'trLang') { S.target = e.target.value; store.set('target', S.target); if (S.showTr) renderReader(); renderPane(); } if (e.target.id === 'trxBi') S.trxBi = e.target.checked; });
    $('#insp').addEventListener('input', e => {
      if (e.target.id === 'memo') { const s = curSent(); const a = S.proj.ann[s.id] = S.proj.ann[s.id] || {}; const had = !!a.memo; a.memo = e.target.value; if (had !== !!a.memo) $(`#reader .s[data-sid="${s.id}"]`).classList.toggle('has-memo', !!a.memo); touch(); }
      if (e.target.id === 'notebook') { S.proj.notebook = e.target.value; touch(); }
      if (e.target.id === 'trRange') setTrSize(+e.target.value);
    });
    $('#docTitle').addEventListener('change', e => { if (S.proj) { S.proj.title = e.target.value.trim() || '제목 없음'; const h = $('#reader h1'); if (h) h.textContent = S.proj.title; touch(); } });
    $('#btnOpen').onclick = () => $('#fileIn').click();
    $('#fileIn').onchange = e => { const f = e.target.files[0]; if (f) openFile(f); e.target.value = ''; };
    const drop = $('#drop');
    ['dragover', 'dragenter'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => document.addEventListener(t, e => { e.preventDefault(); if (t === 'drop' || !e.relatedTarget) drop.classList.remove('over'); }));
    document.addEventListener('drop', e => { const f = e.dataTransfer && e.dataTransfer.files[0]; if (f) openFile(f); });
    $('#btnPaste').onclick = pasteDialog;
    $('#btnSample').onclick = () => { openText(SAMPLE, 'Reading Language in Layers'); $('#lib').classList.remove('open'); };
    $('#btnSave').onclick = saveToDrive;
    $('#btnRefresh').onclick = refreshDrive;
    $('#driveList').addEventListener('click', e => {
      if (e.target.id === 'driveRetry') return refreshDrive();
      if (e.target.id === 'driveConnect') return driveConnect();
      const b = e.target.closest('.fitem'); if (!b) return;
      const f = ($('#driveList')._files || []).find(x => x.id === b.dataset.id);
      if (f) { if (S.proj && S.proj.dirty && !confirmLeave()) return; openDriveFile(f); }
    });
    $('#btnMore').onclick = e => {
      e.stopPropagation(); const m = $('#moreMenu'); m.hidden = !m.hidden;
      [['saveNotes', 'drive'], ['dlNotes', 'pdf']].forEach(([a, k]) => { const b = m.querySelector(`[data-act="${a}"]`), why = outBlock(k); b.classList.toggle('off', !!why); b.title = why; });
    };
    $('#moreMenu').addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b) menuAct(b.dataset.act); });
    document.addEventListener('click', e => { if (!e.target.closest('.top-actions')) { $('#moreMenu').hidden = true; $('#viewMenu').hidden = true; $('#btnView').setAttribute('aria-expanded', false); } });
    $('#btnMore').addEventListener('click', () => { $('#viewMenu').hidden = true; });
    const narrow = () => matchMedia('(max-width: 900px)').matches;
    $('#btnLib').onclick = () => { if (!narrow()) return setUi('lib', !S.ui.lib); $('#lib').classList.toggle('open'); };
    $('#foldLib').onclick = () => narrow() ? $('#lib').classList.remove('open') : setUi('lib', false);
    $('#foldTools').onclick = () => setUi('tools', false);
    $('#foldInsp').onclick = () => setUi('insp', false);
    $('#legend').addEventListener('click', legendClick);
    $('#legend').addEventListener('input', legendInput); $('#legend').addEventListener('change', legendInput);
    $('#btnView').onclick = e => { e.stopPropagation(); const m = $('#viewMenu'); m.hidden = !m.hidden; $('#moreMenu').hidden = true; $('#btnView').setAttribute('aria-expanded', !m.hidden); };
    $('#viewMenu').addEventListener('change', e => { const i = e.target.closest('[data-ui]'); if (i) { if (i.dataset.ui === 'full') { i.checked = false; return toggleFull(true); } setUi(i.dataset.ui, i.checked); } });
    $('#modes').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b) { S.mode = b.dataset.m; store.set('mode', S.mode); applyLayout(); } });
    $('#stDrive').onclick = () => { if (LV.ui && LV.ui.drive) return LV.ui.drive(uiCtx()); if (!$('#stDrive').classList.contains('ok')) dialog('Google Drive 연결', `<p>문서는 아래 Google Drive 폴더에서 불러오고 저장합니다.</p><p><a href="${esc(LV.FOLDER_URL)}" target="_blank" rel="noopener">${esc(LV.FOLDER_URL)}</a></p><p><b>연결 방법</b></p><ol><li>claude.ai → 설정 → 커넥터에서 <b>Google Drive</b>를 추가하고 로그인합니다.</li><li>이 페이지를 claude.ai에서 다시 열고 ‘↻’를 누릅니다.</li><li>처음 사용할 때 나오는 권한 요청을 허용합니다.</li></ol><p class="muted">${esc($('#stDrive').title || '')}</p>`); };
    $('#stAi').onclick = () => { if (LV.ui && LV.ui.ai) return LV.ui.ai(uiCtx()); if (!S.status.ai) dialog(`${T('ai')} 연결`, T('aiHelp')); };
    document.addEventListener('keydown', onKey);
    $('#readerWrap').addEventListener('scroll', pxLater, { passive: true }); window.addEventListener('scroll', pxLater, { passive: true }); window.addEventListener('resize', pxLater);
    $('#readerWrap').addEventListener('scroll', openLater, { passive: true }); window.addEventListener('scroll', openLater, { passive: true }); window.addEventListener('resize', openLater);
    document.addEventListener('lvpage', () => { pxLater(); openLater(); });   // a page turned (frontend/pager.js): prepare what is now on screen
    window.addEventListener('beforeunload', () => { clearTimeout(saveT); keepLocal(); });
    // a phone closes a tab or leaves the browser without beforeunload: keep what is waiting when the page is hidden
    const flush = () => { if (saveT) { clearTimeout(saveT); saveT = 0; keepLocal(); } };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
  }
  function confirmLeave() { return true; /* local autosave keeps unsaved work; Drive save is explicit */ }
  function onKey(e) {
    if (e.key === 'Escape' && POP.k) { e.preventDefault(); closePop(true); return; }
    if (e.target.closest('input,textarea,select,[contenteditable="true"]') || !$('#dlg').hidden) { if (e.key === 'Escape') $('#dlg').hidden = true; return; }
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 's') { e.preventDefault(); saveToDrive(); return; }
    if ((e.ctrlKey || e.metaKey) && k === 'o') { e.preventDefault(); $('#fileIn').click(); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (/^[1-7]$/.test(k)) { setUnit(UNITS[+k - 1]); return; }
    if (k === 'z') { toggleFull(); return; }
    if (k === 'o') { setFit(); return; }   // O: 전체화면 laid out for a tall or a wide screen
    if (S.full && (k === 'escape' || k === '[' || k === ']' || k === '\\')) { toggleFull(false); if (k === 'escape') return; }   // a bar asked for: show the bars again
    if (k === '[') { $('#btnLib').click(); return; }
    if (k === ']') { setUi('insp', !S.ui.insp); return; }
    if (k === '\\') { setUi('tools', !S.ui.tools); return; }
    if (k === 'escape') { $('#viewMenu').hidden = true; $('#moreMenu').hidden = true; }
    if (!S.doc) return;
    const s = curSent();
    if (k === 'b') { togglePaged(); return; }   // B (book) — P is the pen's
    // 페이지 넘김: Page Down / Space and Page Up / Shift+Space turn pages, Home / End go to the first / last; ← → turn pages
    // too unless a word is chosen (then they still move from word to word)
    if (S.paged && window.LVPager && LVPager.on()) {
      if (k === 'pagedown' || (k === ' ' && !e.shiftKey)) { e.preventDefault(); LVPager.turn(1); return; }
      if (k === 'pageup' || (k === ' ' && e.shiftKey)) { e.preventDefault(); LVPager.turn(-1); return; }
      if (k === 'home' || k === 'end') { e.preventDefault(); LVPager.go(k === 'home' ? 0 : LVPager.pages() - 1); return; }
      if ((k === 'arrowright' || k === 'arrowleft') && S.cur.wi == null) { e.preventDefault(); LVPager.turn(k === 'arrowright' ? 1 : -1); return; }
    }
    if (k === 'arrowdown' || k === 'j') { e.preventDefault(); step(1); }
    else if (k === 'arrowup' || k === 'k') { e.preventDefault(); step(-1); }
    else if ((k === 'arrowright' || k === 'arrowleft') && s) {
      e.preventDefault(); const d = k === 'arrowright' ? 1 : -1; let i = S.cur.wi == null ? (d > 0 ? -1 : s.words.length) : S.cur.wi;
      do { i += d; } while (s.words[i] && (s.words[i].pos === 'PUNCT' || s.words[i].pos === '부호'));
      if (s.words[i]) select(s.id, i);
    }
    else if (k === 'escape') { S.cur = { sid: null, wi: null, pid: null }; markCur(); paintVec(); renderLegend(); renderPane(); }
    else if (k === 'c') { const cs = ['none', 'pos', 'role']; setColor(cs[(cs.indexOf(S.color) + 1) % cs.length]); }
    else if (k === 'm') toggleSim();
    else if (k === 'w') setPar(!S.par);
    else if (k === 'l') { if (e.shiftKey) setTw(!S.tl || !S.tw); else setTl(!S.tl); }   // ⇧L: 물결 (with the line off, the line with 물결)
    else if (k === 'd') setTree(!S.stree);
    else if (k === 'y') { const o = ['off', ...LVInsight.LAYERS.map(x => x[0])]; setSyn(o[(o.indexOf(S.syn) + 1) % o.length]); }
    else if (k === 'f') toggleFocus();
    else if (k === 't') toggleTr();
    else if (k === 'g') toggleFig();
    else if ((k === '=' || k === '+') && S.showTr) setTrSize(S.trSize + 10);
    else if (k === '-' && S.showTr) setTrSize(S.trSize - 10);
    else if (k === 'r') speak();
    else if (k === 'a' && s) { S.fold.ai = false; store.set('fold', S.fold); showPanel('analysis'); const b = $('[data-do="analyze"]'); b && act('analyze', b); }
  }

  /* 롤오버 뜻풀이: whatever carries data-tip says it in a small bubble — when the pointer rests on it, at once on keyboard
     focus, and for two seconds on a tap (a phone has no hover) */
  function initTips() {
    const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'tooltip'); tip.hidden = true; document.body.appendChild(tip);
    let at = null, timer = 0;
    const of = e => e.target.closest ? e.target.closest('[data-tip]') : null;
    const show = el => {
      at = el; tip.textContent = el.dataset.tip; tip.hidden = false; tip.classList.remove('on');
      const r = el.getBoundingClientRect(), w = tip.offsetWidth, h = tip.offsetHeight, top = r.top - h - 8 < 6 ? r.bottom + 8 : r.top - h - 8;
      tip.style.left = Math.max(6, Math.min(innerWidth - w - 6, r.left + r.width / 2 - w / 2)) + 'px'; tip.style.top = top + 'px';
      requestAnimationFrame(() => tip.classList.add('on'));
    };
    const hide = () => { clearTimeout(timer); at = null; tip.hidden = true; };
    document.addEventListener('pointerover', e => {
      if (e.pointerType === 'touch') return;
      const el = of(e); if (el && el === at) return;
      clearTimeout(timer); if (!el) { if (at) hide(); return; }
      timer = setTimeout(() => el.isConnected && show(el), at ? 0 : 300);
    });
    document.addEventListener('pointerdown', e => { const el = of(e); if (e.pointerType === 'touch' && el) { show(el); clearTimeout(timer); timer = setTimeout(hide, 2000); } else if (!el) hide(); }, true);
    document.addEventListener('focusin', e => { const el = of(e); if (el && el.matches(':focus-visible')) show(el); });
    document.addEventListener('focusout', () => { if (at && !at.matches(':hover')) hide(); });
    addEventListener('scroll', hide, true); addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
  }

  /* ---------------- boot ---------------- */
  async function boot() {
    const st = document.createElement('style'); st.id = 'kwStyle'; document.head.appendChild(st);
    const cs = document.createElement('style'); cs.id = 'catStyle'; document.head.appendChild(cs);
    initTips(); initFull(); $('[data-act="homeAdd"]').hidden = !touchDevice();
    if (LV.FOLDER_URL) $('#folderLink').href = LV.FOLDER_URL; else $('#folderLink').style.display = 'none';
    Object.values(S.cats).forEach(m => Object.values(m).forEach(st => { if (/^bold|^italic|Italic$/.test(st.font || '')) { if (/bold/i.test(st.font)) st.b = true; if (/italic/i.test(st.font)) st.i = true; delete st.font; } }));
    // white page became the default colour mode: move the old default (teal) over once; other picks are kept
    if (!store.get('modeV2', false)) { if (S.mode === 'base') { S.mode = 'white'; store.set('mode', 'white'); } store.set('modeV2', true); }
    LVInk.init({ proj: () => S.proj, doc: () => S.doc, touch, toast });
    bind(); openWatch(); buildCatStyle(); applyLayout(); applyView();
    const saved = store.get('proj', null);
    if (saved && saved.source) await openProject(saved); else { welcome(); renderPane(); }
    setChip('#stAi', '', '확인 중…'); setChip('#stDrive', '', '확인 중…');
    // each edition can add its own entries to the ⋯ menu (artifact: 웹 버전 안내; web edition: AI 연결 …)
    (LV.menu || []).forEach(m => { const b = document.createElement('button'); b.setAttribute('role', 'menuitem'); b.dataset.act = m.act; b.textContent = m.label; $('#moreMenu').appendChild(b); });
    if (await refreshStatus()) refreshDrive();
    if (LV.ui && LV.ui.ready) LV.ui.ready(uiCtx());
  }
  /* ask the backend what works here (AI, Drive, downloads) and show it; called again after the reader connects an AI */
  async function refreshStatus() {
    try {
      const was = trMode();
      S.status = await api('status');
      if (was !== trMode() && S.showTr && S.doc) renderReader();   // an AI was connected or lost: the lines under the text change kind
      const ai = $('#stAi'); ai.lastChild.textContent = T('ai');
      setChip('#stAi', S.status.ai ? 'ok' : 'off', S.status.ai ? T('aiOn') : T('aiOff'));
      setChip('#stDrive', { ready: 'ok', reauth: 'warn', unknown: 'warn', idle: 'off', missing: 'off', off: 'off' }[S.status.drive] || 'warn', T('driveChip')[S.status.drive] || '');
      const fl = $('#folderLink'); if (S.status.folder && driveReady()) { fl.href = S.status.folder; fl.style.display = ''; } else fl.style.display = 'none';
      markDirty();
      renderPane(); renderPop(); pxInfo(); pxPump();
      return true;
    } catch (e) { toast(e.message); return false; }
  }
  // what an edition's own dialogs (LV.ui) and menu entries (LV.onMenu) may use
  function uiCtx() { return { dialog, toast, esc, copyText, status: () => S.status, refreshStatus, refreshDrive, keep: () => { clearTimeout(saveT); keepLocal(); }, closeDialog: () => { $('#dlg').hidden = true; } }; }
  // an AI feature was asked for but no AI is connected: say why, and where the edition has a connect dialog, open it
  function needAi() { if (LV.ui && LV.ui.ai && LV.ui.aiOnDemand) LV.ui.ai(uiCtx()); else toast(T('aiNeed'), 5000); }
  // Wait for the English tagger (compromise.js) so word positions stay stable across visits.
  let nlpDone; const nlpWait = new Promise(r => { nlpDone = r; setTimeout(r, 5000); });
  window.LVApp = { nlpReady() { nlpDone(); } };
  if (window.nlp) nlpDone();
  /* The web page (gas/Code.gs) opens its kept copy when the live files do not arrive, and sets LV_HALT first.
     LV_RUN counts starts: an instance that is no longer the newest one must not start on the new page. */
  const turn = window.LV_RUN = (window.LV_RUN || 0) + 1, mine = () => !window.LV_HALT && window.LV_RUN === turn && !!$('#reader');
  (async () => { if (!mine()) return; $('#reader').innerHTML = '<p class="empty">언어 분석기를 준비하는 중…</p>'; await nlpWait; if (mine()) boot(); })();
});
