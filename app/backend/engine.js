/* LinguaVec Web — backend/engine.js
 * Local linguistic engine (no network). Breaks a document into nested units:
 *   document → paragraph → sentence → clause → phrase → word → morpheme
 * and tags every word with POS (UPOS / 한국어 품사), sentence role and phrase type.
 * English POS comes from compromise.js when it is loaded; otherwise a lexicon fallback.
 * Korean is split by eojeol, then particles (조사) and endings (어미) are peeled off.
 * Also builds TF‑IDF sentence vectors for the "의미 유사도" overlay.
 */
LV_FILE('backend/engine.js', function (G) {
  'use strict';

  const HANGUL = /[가-힣]/g;
  const detectLang = t => {
    const h = (t.match(HANGUL) || []).length, l = (t.match(/[A-Za-z]/g) || []).length;
    return h > l * 0.35 ? 'ko' : 'en';
  };

  /* ---------- text cleanup & paragraphs ---------- */
  function normalize(raw) {
    return String(raw || '')
      .replace(/\r\n?/g, '\n')
      .replace(/([A-Za-z]) ?[-­‐] *\n\s*([a-z])/g, '$1$2')   // obser-\nvation, Founda -\n\ntion
      .replace(/[ \t]+\n/g, '\n')
      .replace(/­/g, '');
  }
  const FIG_MARK = /^\[\[fig:([\w-]+)\]\]$/;
  // "Table 3 Corpus size", "<표 1> 연구 대상", "Figure 2 …": a caption is a sentence of the body, not a heading
  const CAPTION = /^\s*[<\[〈【(]?\s*(?:Figure|FIGURE|Fig\.?|FIG\.?|Table|TABLE|Tab\.|Chart|Scheme|Plate|그림|도표|사진|표)\s*[A-Z]?[\dIVXL]+/;
  // a bulleted list item ("• 사람의 속성", "- item") is never a heading, however short
  const BULLET_ITEM = /^\s*(?:[•◦▪▫■□●○◆◇▶▷►▸‣⁃∙➢➤✓✔☐☑※]|[-–—*·]\s)/;
  function paragraphs(raw) {
    const t = normalize(raw);
    const blocks = [];
    t.split(/\n\s*\n+/).forEach(p => {
      if (FIG_MARK.test(p.trim())) { blocks.push(p.trim()); return; }   // a figure / table placeholder from PDF import
      const lines = p.trim().split('\n');
      // a short first line without end punctuation is a heading ("Abstract", "1 Introduction")
      if (lines.length > 1 && lines[0].trim().length < 70 && !/[.!?。:;,다요]$/.test(lines[0].trim()) && lines[0].trim().split(/\s+/).length < 10 && !CAPTION.test(lines[0]) && !BULLET_ITEM.test(lines[0])) {
        blocks.push(lines[0]); blocks.push(lines.slice(1).join('\n'));
      } else blocks.push(p);
    });
    return blocks.map(p => {
      const fm = p.trim().match(FIG_MARK); if (fm) return { text: '', fig: fm[1] };
      const lines = p.trim().split('\n');
      const isHeading = lines.length === 1 && p.trim().length < 90 && !/[.!?。다요]$/.test(p.trim()) && !CAPTION.test(p) && !BULLET_ITEM.test(p);
      const md = p.trim().match(/^(#{1,6})\s+(.*)$/);
      const text = (md ? md[2] : p).replace(/\s*\n\s*/g, ' ').replace(/\s{2,}/g, ' ').trim();
      return { text, heading: !!md || (isHeading && text.length > 0 && text.split(' ').length < 12) };
    }).filter(p => p.text || p.fig);
  }

  /* ---------- sentences ---------- */
  const ABBR = /\b(?:e\.g|i\.e|etc|vs|Fig|fig|Eq|eq|al|Dr|Mr|Mrs|Ms|Prof|No|Vol|pp|cf|approx)\.$/;
  function sentences(p) {
    const out = []; let buf = '';
    const parts = p.split(/(?<=[.!?。？！]["'”’)\]]?)\s+/);
    for (const s of parts) {
      buf = buf ? buf + ' ' + s : s;
      if (ABBR.test(buf) || /(^|\s)[A-Z]\.$/.test(buf) || /(^|\s)\d{1,2}\.$/.test(buf)) continue;
      out.push(buf.trim()); buf = '';
    }
    if (buf.trim()) out.push(buf.trim());
    return out.filter(Boolean);
  }

  /* ---------- English word tagging ---------- */
  const EN = {
    DET: 'the a an this that these those every each some any no another such both either neither all'.split(' '),
    PRON: 'i you he she it we they me him her us them my your his its our their mine yours hers ours theirs myself yourself himself herself itself ourselves themselves who whom whose which what one'.split(' '),
    ADP: 'of in on at by for with about against between into through during before after above below to from up down over under near beside across along among around behind beyond inside onto toward towards upon within without via per than like'.split(' '),
    CCONJ: 'and or but nor yet so'.split(' '),
    SCONJ: 'although though because since unless while whereas if when whenever where wherever whether that once until till as after before'.split(' '),
    AUX: 'is am are was were be been being do does did have has had will would shall should can could may might must'.split(' '),
    PART: ['not', "n't", 'to'],
  };
  const COPULA = new Set('is am are was were be been being become becomes became seem seems seemed appear appears remain remains look looks feel feels felt sound sounds sounded stay stays stayed'.split(' '));
  const NOUN_PREP = new Set('of about between among regarding concerning toward towards versus'.split(' '));   // after a noun these belong to it
  const ADJ_PREP = new Set('with to of from about than as for'.split(' '));                                  // consistent with, similar to, as … as
  const UPOS_FROM_TAG = [
    ['ProperNoun', 'PROPN'], ['Pronoun', 'PRON'], ['Determiner', 'DET'], ['Preposition', 'ADP'],
    ['Conjunction', 'CCONJ'], ['Copula', 'AUX'], ['Auxiliary', 'AUX'], ['Modal', 'AUX'], ['Negative', 'PART'],
    ['Verb', 'VERB'], ['Adjective', 'ADJ'], ['Adverb', 'ADV'], ['Value', 'NUM'], ['Cardinal', 'NUM'],
    ['Expression', 'INTJ'], ['Noun', 'NOUN'],
  ];
  function fallbackPos(w) {
    const l = w.toLowerCase();
    if (/^[^\w]+$/.test(w)) return 'PUNCT';
    if (/^\d/.test(w)) return 'NUM';
    for (const k of ['DET', 'PRON', 'AUX', 'CCONJ', 'PART', 'ADP', 'SCONJ']) if (EN[k].includes(l)) return k;
    if (/ly$/.test(l) && l.length > 4) return 'ADV';
    if (/(ed|ing|ize|ise|ify|ate)$/.test(l)) return 'VERB';
    if (/(ous|ful|ive|able|ible|al|ic|less|ary)$/.test(l)) return 'ADJ';
    if (/^[A-Z]/.test(w)) return 'PROPN';
    return 'NOUN';
  }
  function fallbackLemma(w, pos) {
    const l = w.toLowerCase();
    if (pos === 'NOUN' && /ies$/.test(l)) return l.slice(0, -3) + 'y';
    if (pos === 'NOUN' && /[^s]s$/.test(l)) return l.slice(0, -1);
    if (pos === 'VERB') return l.replace(/ied$/, 'y').replace(/(ed|ing)$/, '').replace(/es$/, 'e') || l;
    return l;
  }
  function tagEnglish(sentence) {
    const nlp = G.nlp;
    if (nlp) {
      try {
        const doc = nlp(sentence); doc.compute && doc.compute('root');
        const terms = [];
        doc.json({ terms: { normal: true } }).forEach(s => s.terms.forEach(t => terms.push(t)));
        const out = [];
        for (const t of terms) {
          const tags = t.tags || [];
          let pos = 'NOUN';
          for (const [tag, u] of UPOS_FROM_TAG) if (tags.includes(tag)) { pos = u; break; }
          const n = (t.normal || t.text || '').toLowerCase();
          if (pos === 'CCONJ' && EN.SCONJ.includes(n) && !EN.CCONJ.includes(n)) pos = 'SCONJ';
          if (n === 'to' && tags.includes('Preposition') === false) pos = 'PART';
          if (EN.DET.includes(n) && pos === 'NOUN') pos = 'DET';
          if (n === 'how' || n === 'why' || ((n === 'where' || n === 'when') && pos !== 'SCONJ')) pos = 'ADV';   // wh-adverbs, never nouns
          const pre = (t.pre || '').trim(), post = (t.post || '').trim();
          if (pre) out.push({ t: pre, pos: 'PUNCT' });
          out.push({ t: t.text, pos, lemma: (t.root || t.normal || t.text).toLowerCase(), tags });
          if (post) post.split(/(?=[.,;:!?)"”’])/).filter(Boolean).forEach(p => out.push({ t: p, pos: 'PUNCT' }));
        }
        if (out.length) return fixEnglish(out);
      } catch (e) { /* fall through */ }
    }
    return (sentence.match(/[A-Za-z]+(?:['’][A-Za-z]+)?|\d+(?:[.,]\d+)*%?|[^\sA-Za-z\d]/g) || []).map(w => {
      const pos = fallbackPos(w); return { t: w, pos, lemma: fallbackLemma(w, pos) };
    });
  }

  /* ---------- Korean morpheme splitting ----------
     Rule-based, nothing to download. An 어절 is read in this order: fixed words (접속사, 부사, 관형사, known nouns),
     predicate endings (종결, then 연결), particles (조사, checked against the 받침 of the syllable before them), and
     last the forms that need the next word (관형형, -적 관형사), which tagKorean settles. Nouns that the document
     itself marks with an unambiguous particle (연구를, 신뢰도에서) are collected first and are not cut again. */
  const set = s => new Set(s.split(' '));
  const jong = ch => { const c = (ch || ' ').charCodeAt(0) - 0xac00; return c >= 0 && c < 11172 ? c % 28 : -1; };   // 받침: 0 none, 4 ㄴ, 8 ㄹ, 17 ㅂ, 20 ㅆ; -1 not Hangul
  const rejong = (ch, to) => String.fromCharCode(ch.charCodeAt(0) - jong(ch) + (to || 0));                         // 본 → 보, (려, ㅂ) → 렵
  const lastCh = s => s.charAt(s.length - 1);
  const M = (t, p, l) => (l ? { t, p, l } : { t, p });
  const W = (t, pos, lemma, m, x) => Object.assign({ t, pos, lemma, m }, x || {});

  /* particles, longest first. After the form: what the syllable before it must be (c 받침, v no 받침, r no 받침 or ㄹ,
     x 받침 other than ㄹ) and the kind (s 주격, t 은/는, o 목적격, g 관형격, c 접속, x 도/만, a 부사격). */
  const JOSA = ('에서부터 으로부터:x 로부터:r 에게서 으로서:x 으로써:x 이라고:c 이라는:c:g 이라도:c:x 이라서:c 이라면:c 에서는 에서도 에서의::g 에서만 에게는 에게도 으로는:x 으로도:x 으로의:x:g 으로만:x 께서는::s 까지는 까지도 까지의::g 부터는 보다는 보다도 만으로:x ' +
    '에는 에도 에의::g 에만 와의:v:g 과의:c:g 와는:v 과는:c 와도:v 과도:c 로서:r 로써:r 로는:r 로도:r 로의:r:g 로만:r 라고:v 라는:v:g 라도:v:x 라서:v 라면:v 만을::o 만이::s 만의::g 만은::t ' +
    '에서 에게 께서::s 까지 부터 처럼 보다 마다 조차::x 마저::x 만큼 대로 으로:x 이나:c:c 이란:c:t 이든:c:x 이랑:c:c 같이 ' +
    '와:v:c 과:c:c 은:c:t 는:v:t 이:c:s 가:v:s 을:c:o 를:v:o 의::g 에 도::x 만::x 로:r 나:v:c 란:v:t 랑:v:c 께 뿐::x')
    .split(' ').map(e => { const a = e.split(':'); return { f: a[0], c: a[1] || '', k: a[2] || 'a' }; }).sort((a, b) => b.f.length - a.f.length);
  const JLAB = { s: '주격조사', t: '보조사', o: '목적격조사', g: '관형격조사', c: '접속조사', x: '보조사', a: '부사격조사' };
  // these also end ordinary nouns (평가, 정도, 정의, 결과 …): after one syllable they count only for a noun that stands alone
  const WEAK = set('이 가 은 는 도 의 로 나 만 과 와 란 랑 께 뿐 대로 같이 보다 라는 라고 라도 라서 라면 이란');
  const STRONG = ['에서부터', '으로부터', '에게서', '에서는', '에서도', '에서의', '에게는', '에게도', '에서', '에게', '으로', '에는', '에도', '까지', '부터', '를', '을'];
  const ONE_NOUN = set('목 빵 옷 밥 술 문 벽 칼 컵 코 귀 섬 별 땀 잎 국 떡 쌀 콩 닭 형 배 것 수 때 곳 등 점 말 일 책 집 삶 힘 글 눈 손 몸 길 뜻 값 돈 물 불 땅 꿈 법 줄 데 바 뿐 밖 속 앞 뒤 비 산 피 표 차 방 죄 잠 적 장 부 절 항 권 회 셈 김 덕 옆 위 밑 끝 날 뇌 팀 앱 암 병 빛 맛 숲 꽃 밤 봄 뼈 키 코 입 팔 옷 밥 술 쌀 쪽 편 탓 채 척 듯 터 분 명 개 번 건 해 년 월 차 둘 셋 넷 안');
  const LOC_ONE = set('간 외 중 후 전 초 말 측 시 내 상 하');
  const KO_PRON = set('이 그 저 나 너 누 이것 그것 저것 여기 거기 저기 우리 저희 너희 그들 그녀 이들 자신 자기 누구 무엇 어디 언제 이곳 그곳 저곳 이때 그때 이쪽 그쪽 당신 본인 아무 이것들 그것들');
  const PRON_GA = { 내가: '나', 네가: '너', 제가: '저' };
  const KO_NUM = set('하나 둘 셋 넷 다섯 여섯 일곱 여덟 아홉 첫째 둘째 셋째 넷째 수십 수백 수천 몇몇');
  const KO_CONJ = set('그리고 그러나 하지만 그래서 따라서 또는 혹은 그러므로 그런데 즉 및 또한 그러면 그렇지만 그럼에도 한편 반면 더구나 게다가 아울러 나아가 그리하여 요컨대 예컨대 가령 다만 왜냐하면 그래도 그러니까 그러면서');
  const KO_ADV = set('손수 끝내 계속 해마다 날마다 달마다 주마다 매년 오래 일부러 조금씩 하나씩 밤새 매우 아주 너무 정말 다시 천천히 빨리 함께 같이 모두 이미 아직 항상 자주 가끔 결코 거의 특히 또 더 가장 잘 못 곧 늘 이제 먼저 바로 많이 조금 오히려 비록 만약 마치 ' +
    '더욱 훨씬 점차 점점 다소 약간 보다 그대로 반드시 단지 오직 비로소 더불어 이른바 소위 대개 종종 때때로 우선 역시 과연 아마 만일 설령 도리어 차라리 심지어 전혀 별로 그다지 대략 각각 각기 직접 스스로 저절로 일찍 오랫동안 그동안 한동안 ' +
    '이처럼 그처럼 이같이 이렇게 그렇게 어떻게 왜 얼마나 아무리 그만큼 이만큼 가까이 멀리 널리 굳이 일일이 낱낱이 더욱이 일찍이 달리 홀로 따로 함부로 제대로 이대로 때로 실로 새로 서로 주로 대체로 날로 없이 불과 그만 이만 ' +
    '언제나 적어도 아무래도 결국 물론 비교적 가급적 최대한 최소한 꼭 좀 꽤 덜 다 흔히 극히 여전히 당연히 분명히 이어서 이어');
  const KO_DET = set('이 그 저 이런 그런 저런 어떤 모든 각 새 헌 여러 몇 한 두 세 네 본 전 현 총 약 타 매 무슨 어느 온갖 오랜 옛 첫 맨 여타');
  const DET_RISKY = set('본 전 현 총 약 타 매 각 새 한 두 세 네');
  /* nouns that look like a stem with a particle or an ending */
  const KO_NOUN = set('추가 휴가 대가 허가 화가 주가 여가 고가 저가 부가 유가 귀가 ' +
    '정도 제도 태도 속도 의도 지도 온도 밀도 강도 빈도 척도 용도 구도 한도 각도 농도 고도 시도 주도 유도 인도 보도 수도 연도 년도 별도 안도 난이도 신뢰도 만족도 완성도 인지도 선호도 중요도 정확도 민감도 친밀도 의존도 충성도 몰입도 참여도 이해도 기여도 집중도 위험도 복잡도 유사도 타당도 ' +
    '의의 주의 정의 회의 합의 동의 논의 토의 강의 편의 호의 결의 심의 협의 질의 유의 임의 고의 선의 악의 창의 성의 예의 발의 ' +
    '결과 효과 성과 학과 초과 통과 경과 교과 인과 경로 진로 피로 도로 회로 통로 항로 원로 근로 공로 과로 누나 불만 자만 비만 충만 미만 ' +
    '사이 차이 나이 아이 종이 길이 높이 깊이 넓이 놀이 먹이 풀이 추이 전이 변이 어린이 젊은이 지은이 글쓴이 ' +
    '측면 반면 표면 방면 화면 장면 국면 단면 전면 이면 내면 외면 정면 평면 지면 대면 수면 양면 일면 당면 직면 ' +
    '광고 경고 사고 창고 권고 참고 최고 해고 예고 제고 재고 선고 숙고 신고 문서 순서 질서 정서 도서 독서 부서 비서 증서 저서 안내서 ' +
    '언어 단어 용어 영어 국어 주어 술어 표어 자아 유아 영아 이해 피해 견해 오해 방해 침해 손해 저해 화해 분해 폐해 재해 공해 독해 상해 ' +
    '참여 기여 부여 관여 잉여 증여 대여 급여 수여 제한 권한 무한 유한 기한 북한 남한 극한 역할 분할 관할 행운 기운 불운 어른 가운데 어머니 할머니 ' +
    '지난해 이듬해 고려 배려 우려 염려 격려 장려 문의 모친 부친 양친 선친 강아지 송아지 망아지 바가지 저하 이하 지하 영하 부하 산하 휘하 천하 귀하 각하 낙하 투하 침하 인하 여지 해지 무기한 무제한 성역할');
  const NOUN_TAIL = set('결과 효과 평가 국가 증가 차이 사이 추이 주의 경로 제한 권한 역할 측면 화면 장면 국면 이해 피해 견해 오해 방해 침해 손해 재해 장치 위치 조치 가치 수치 정치 배치 설치 일치 처치 ');
  const tailNoun = t => t.length > 3 && (NOUN_TAIL.has(t.slice(-2)));
  const JEOK2 = set('사적 공적 법적 양적 질적 동적 정적 내적 외적 물적 인적 심적 미적 영적 극적 시적 지적');
  /* predicate stems */
  const VT = /(?:하|되|시키|드리|[어아워와려혀라러해여져커빠켜겨껴뤄춰눠꺼써펴쳐]지)$/;
  const V_SET = set('보 주 오 가 나 두 쓰 크 서 내 대 세 빼 이루 미치 가지 지니 다루 이끄 만드 나타나 드러나 일어나 벗어나 늘어나 생겨나 태어나 뛰어나 살아가 나아가 이어가 따르 이르 다르 부르 모르 흐르 오르 고르 누르 기르 빠르 느리 나쁘 바쁘 기쁘 슬프 아프 올바르 ' +
    '터지 익히 넓히 좁히 밝히 굳히 맞히 입히 묻히 막히 잡히 던지 만지 견디 버티 꾸미 숨기 지우 비우 깨지 퍼지 무너지 쓰러지 넘어지 부서지 흩어지 쏟아지 미끄러지 나르 모으 그리 마시 ' +
    '마치 거치 끼치 그치 펼치 가르치 느끼 여기 즐기 맡기 남기 옮기 이기 생기 비추 낮추 맞추 갖추 늦추 멈추 감추 바꾸 키우 채우 세우 배우 싸우 피우 태우 깨우 보이 높이 줄이 늘이 들이 붙이 속이 죽이 먹이 기울이 움직이 받아들이 쓰이 놓이 쌓이 모이 ' +
    '나타내 드러내 보내 지내 끝내 밝혀내 찾아내 해내 살펴보 바라보 알아보 돌아보 찾아보 지나 만나 떠나 끝나 자라 바라 놀라 모자라 알리 늘리 올리 돌리 살리 걸리 열리 달리 밀리 풀리 흘리 불리 버리 내리 다니 지키 일으키 가리키 나누 다투 겨루 미루 ' +
    '사라지 떨어지 이어지 벌어지 넘어서 들어서 나서 앞서 맞서 건너 잇따르 뒤따르 아니 ' +
    '어긋나 둘러싸 감싸 에워싸 흐리 성기 뭉치 고치 다치 놓치 넘치 겹치 외치 해치 망치 훔치 부딪치 넘겨주 건네주 돌려주 보여주 알려주');
  const A_ANY = set('있 없 같 많 높 낮 깊 넓 좋 짧 젊 늦 않 싶 받 얻 찾 맺 믿 넘 앉 닮 젖 늙 낡 먹 겪 묶 섞 읽 맞 옳 싫 밝 맑 붉 굵 얇 깎 닦 볶 쌓 놓 넣 낳 닿 잃 끊 끓 뚫 밟 갖 잊 찢 꽂 맡 붙 덮 엎 짚 갚 앓 꿇 닳 옮 굶 묽 얽 긁');
  const A_ONE = set('작 적 입 남 죽 막 심 숨 삼 담 감 참 굳 곧 익 식 썩 녹 묵 박 찍 접 굽 좁 뽑 닫 묻 걷 쏟 뜯 벗 씻 웃 솟 신 잡 집 안 속 듣 싣 곱 돕 눕 줍 씹 업');
  const A_ONE_EUN = set('작 적 입 남 죽 숨 담 굳 익 썩 녹 묵 찍 굽 좁 뽑 닫 묻 걷 쏟 뜯 벗 씻 웃 솟 잡 막 심 삼');
  const B_TAIL = set('렵 롭 럽 겁 깝 답 쉽 맙 갑 둡 볍 섭 겹 춥 덥 밉');
  const L_STEM = set('들 열 만들 이끌 늘 줄 벌 풀 밀 물 끌 알 살 걸 놀 불 팔 멀 길 울 굴 헐 빌 썰 털 흔들 기울 머물 서둘 거들 떠들 베풀 시들 물들 깃들 길들 힘들 낯설 거칠 둥글 가늘 드물');
  const lstem = st => L_STEM.has(st) || (st.length > 2 && /(만들|이끌|흔들)$/.test(st));
  const vtail = st => { for (let k = 2; k <= 4 && k < st.length; k++) if (V_SET.has(st.slice(-k))) return true; return false; };
  /* 뛰어놀 · 지켜보 · 따라가: a verb joined to another by -어/-아. Only where an ending already says "predicate"
     (뛰어놀고, 지켜보기), never to tell a bare noun from a verb (바나나는) */
  const COMP_TAIL = set('보 주 가 오 내 놓 두 버리 놀 나 서 들 올리 내리 넣');
  const compV = st => {
    if (!st || st.length < 3) return false;
    for (let k = 1; k < st.length; k++) {
      const code = st.charCodeAt(k - 1) - 0xAC00;
      if (code < 0 || code > 11171 || code % 28) continue;
      if ([0, 1, 4, 6, 9, 14].includes(Math.floor(code / 28) % 21) && COMP_TAIL.has(st.slice(k))) return true;   // ㅏ ㅐ ㅓ ㅕ ㅘ ㅝ
    }
    return false;
  };
  const isPredX = st => isPred(st) || compV(st);
  function isPred(st) {
    if (!st || KO_NOUN.has(st) || KO_PRON.has(st)) return false;
    const c = lastCh(st), g = jong(c);
    if (g < 0) return false;
    if (g === 20 || VT.test(st)) return true;                              // 있 · 했 · 었, …하 · …되 · …어지
    if (g > 0) return A_ANY.has(c) || B_TAIL.has(c) || (st.length === 1 && A_ONE.has(st)) || lstem(st);
    return V_SET.has(st) || vtail(st);
  }
  const I_VERB = set('보 높 줄 들 붙 죽 속 먹 끓 늘 숙 녹 벌 쓰 놓 쌓 모 섞 묶 꼬 깎 덮 트 짜 기울 움직 망설 끄덕 반짝 속삭 받아들 덧붙 끌어들 길들 깃들 곁들 사들 드높 내보 엿보 선보 돋보');
  const iVerb = h => I_VERB.has(h) || [2, 3, 4].some(k => h.length > k && I_VERB.has(h.slice(-k)));
  const ADJ_ST = set('맛있 재미있 멋있 맛없 재미없 춥 덥 맵 싸 비싸 짜 달 어리 그렇 이렇 저렇 어떻 없 같 많 적 크 작 높 낮 깊 넓 좁 길 짧 좋 나쁘 다르 멀 빠르 느리 드물 옳 그르 아니 싶 젊 밝 바쁘 기쁘 슬프 아프 예쁘 올바르 바르 굵 얇 맑 붉 싫 늦 가늘 둥글 거칠 힘들 낯설');
  const ADJ_TAIL = /(롭|스럽|답|쉽|렵|겁|깝|맙|갑|럽|둡|볍|없)$/;
  const ADJ_HA = set('당당 따뜻 무력 만 깨끗 조용 시원 친절 행복 불행 건강 위험 안전 편리 불편 유명 화려 소중 익숙 비슷 서늘 포근 넉넉 순수 엄격 솔직 정직 성실 겸손 공평 공정 평범 평온 한가 무관 유능 무능 우수 미묘 모호 애매 다급 신중 신선 중요 필요 다양 가능 세심 신속 꾸준 무난 상세 자세 용이 유연 생생 선명 절실 간절 시급 쾌적 단단 튼튼 꼼꼼 엄밀 현명 정당 부당 합당 적당 과도 생소 빈번 미세 미약 미흡 충실 진지 심오 온화 원만 막연 희미 흐릿 깔끔 똑똑 친숙 수월 난처 허술 부실 극심 막강 치열 격렬 불가능 유사 동일 상이 적절 적합 타당 명확 분명 정확 강력 복잡 단순 유용 유의 유리 불리 심각 충분 부족 풍부 긴밀 밀접 친밀 독특 특별 특이 일정 유일 유효 건강 안전 위험 편리 불편 확실 불확실 불가피 미미 현저 탁월 우수 열악 취약 민감 신중 엄격 광범위 뚜렷 깨끗 조용 ' +
    '강 약 흔 착 선 악 급 순 독 상당 대단 당연 마땅 곤란 난해 모호 애매 불분명 불명확 불완전 완전 온전 건전 공정 불공정 평등 불평등 동등 균등 비슷 유능 무능 무관 무의미 유의미 성실 진실 솔직 정직 친절 익숙 능숙 미숙 원활 활발 다정 냉정 차분 침착 소중 귀중 중대 막대 거대 방대 광대 위대 견고 확고 단호 완벽 철저 치밀 정밀 세밀 면밀 정교 간단 간결 간편 편안 불안 행복 불행 우울 자유');
  const VSYL = set('나 보 주 가 오 서 쓰 크 루 치 지 이 끼 우 르 누 꾸 내 리 기 키 히 추 두 하 되 대 세 뜨 끄 트 프 쁘 싸 짜 라 니 으 그 뉘 뀌 시 뛰 쉬 튀 휘 켜 펴 져 쳐');
  const UNC = { 해: '하', 돼: '되', 져: '지', 쳐: '치', 켜: '키', 혀: '히', 려: '리', 껴: '끼', 겨: '기', 여: '이', 펴: '피', 봐: '보', 줘: '주', 춰: '추', 꿔: '꾸', 눠: '누', 뤄: '루', 둬: '두', 써: '쓰', 커: '크', 떠: '뜨', 꺼: '끄', 와: '오', 셔: '시' };
  const R_IRR = { 지어: '짓', 그어: '긋', 저어: '젓', 날라: '나르', 퍼: '푸', 이르러: '이르', 서둘러: '서두르', 머물러: '머무르', 달라: '다르', 몰라: '모르', 불러: '부르', 흘러: '흐르', 올라: '오르', 골라: '고르', 눌러: '누르', 길러: '기르', 일러: '이르', 빨라: '빠르', 갈라: '가르', 잘라: '자르', 발라: '바르', 둘러: '두르', 질러: '지르', 굴러: '구르', 따라: '따르', 치러: '치르' };
  const U_VERB = set('배 세 키 채 싸 피 태 깨 외 메 비 치 지');
  // 해 → 하, 보여 → 보이, 달라 → 다르, 어려워 → 어렵: the stem behind a syllable that has swallowed -어/-아
  function unc(head, c) {
    const whole = head + c, p = lastCh(head);
    for (const k in R_IRR) if (whole.endsWith(k)) return whole.slice(0, -k.length) + R_IRR[k];
    if (c === '워') return p && jong(p) === 0 && !U_VERB.has(p) ? head.slice(0, -1) + rejong(p, 17) : head + '우';
    if (c === '어' || c === '아') return head || c;
    return head + (UNC[c] || c);
  }
  const L_WHOLE = { 아: '알', 드: '들', 사: '살', 여: '열', 거: '걸', 푸: '풀', 느: '늘', 노: '놀', 머: '멀', 기: '길', 버: '벌' };
  const lfix = s => (L_WHOLE[s] ? L_WHOLE[s] : /(만드|이끄|흔드)$/.test(s) ? s.slice(0, -1) + rejong(lastCh(s), 8) : s);   // 만든 → 만들다
  const nounPos = s => (KO_PRON.has(s) ? '대명사' : /^\d/.test(s) || KO_NUM.has(s) ? '수사' : '명사');
  function nounM(stem, pos) {
    const n = stem.length;
    if (n > 1 && stem.endsWith('들') && stem !== '아들' && (n > 2 || ONE_NOUN.has(stem.charAt(0)))) return [M(stem.slice(0, -1), pos), M('들', '접미사')];
    if (n > 2 && stem.endsWith('적') && jong(stem.charAt(n - 2)) >= 0) return [M(stem.slice(0, -1), pos), M('적', '접미사')];
    return [M(stem, pos)];
  }
  function nounW(core, stem, j, pos, x) {
    pos = pos || nounPos(stem);
    const m = nounM(stem, pos), w = W(core, pos, m.length > 1 && m[1].t === '들' ? m[0].t : stem, m, x);
    if (j) { w.m.push(M(j.f, '조사', JLAB[j.k])); w.josa = j.f; w.jk = j.k; } else w.bare = true;
    return w;
  }
  // the nouns a document marks itself: whatever stands before an unambiguous particle
  function koCtx(text) {
    const nouns = new Set(), re = /[가-힣]{3,}/g; let m;
    while ((m = re.exec(text))) {
      const w = m[0];
      for (const f of STRONG) {
        if (!w.endsWith(f) || w.length - f.length < 2) continue;
        const st = w.slice(0, -f.length), c = lastCh(st), g = jong(c);
        if (f === '을' ? g === 0 || A_ANY.has(c) : f === '를' ? g > 0 : f === '으로' ? g === 0 || g === 8 : false) break;
        if (/(에서|에게|으로|만|에)$/.test(st) || ((f === '까지' || f === '부터') && /로$/.test(st))) break;
        if (/(면서|하고|되고|해서|하여|되어|지만|도록|으며|하며|되며|하기|되기)$/.test(st)) break;   // 하면서부터, 하기까지: not a noun to protect
        nouns.add(st); break;
      }
    }
    return { nouns };
  }
  function findJosa(core) {
    for (const j of JOSA) {
      const f = j.f; if (core.length <= f.length || !core.endsWith(f)) continue;
      const stem = core.slice(0, -f.length), g = jong(lastCh(stem));
      if (g < 0) { if (!/[A-Za-z0-9)\]%’”'"〉》」』]$/.test(stem)) continue; }
      else if (j.c === 'c' ? g === 0 : j.c === 'v' ? g > 0 : j.c === 'r' ? g > 0 && g !== 8 : j.c === 'x' ? g === 0 || g === 8 : false) continue;
      // after a single syllable only a particle that cannot end a noun counts (책에서), or a noun that stands alone (것은): 결과는 is 결과 + 는
      if (stem.length === 1 && g >= 0 && !ONE_NOUN.has(stem) && !KO_PRON.has(stem) && !(/^의/.test(f) && LOC_ONE.has(stem)) && (WEAK.has(f) || !/^(에|을$|를$|으로|까지|부터|처럼|마다|조차|마저|께서|이라|만큼)/.test(f))) continue;
      return { stem, j };
    }
    return null;
  }

  /* a predicate 어절. stem = the surface up to the endings; its last syllable may have swallowed an ending (했, 한, 합, 해).
     ends = [[surface, label] …]. o: n ㄴ inside (한다, 본), l ㄹ inside (할), b ㅂ inside (합니다), a 어/아 inside (해, 져),
     plain = dictionary-like -다, noun = a bare noun may stand before the ending (문제다, 문제며), pos = forced class */
  function koVerb(core, stem, ends, o, ctx) {
    o = o || {};
    const pre = [], tail = ends.map(e => M(e[0], e[1], e[2]));
    while (stem.length > 1) {
      const c = lastCh(stem);
      if (c === '었' || c === '았' || c === '겠' || (c === '였' && stem.charAt(stem.length - 2) === '하')) { pre.unshift(M(c, '선어말어미')); stem = stem.slice(0, -1); } else break;
    }
    const c = lastCh(stem), g = jong(c), head = stem.slice(0, -1);
    // 체언 + 이다: 것이다, 학생이며, 문제였다, 학생입니다; after a vowel the 이 may be dropped (문제다)
    if ((o.plain || o.noun) && g === 0 && stem.length > 1 && !pre.length && (KO_NOUN.has(stem) || ctx.nouns.has(stem) || tailNoun(stem) || (!isPred(stem) && !VSYL.has(c))))
      return W(core, o.pos || '서술격', stem + '이다', nounM(stem, nounPos(stem)).concat(tail));
    if (head && !iVerb(head) && !o.n && !o.l && !o.a) {
      const cop = c === '이' ? M('이', '조사', '서술격조사') : c === '였' ? M('였', '조사', '서술격조사+선어말어미') : c === '입' && o.b ? M('입', '조사', '서술격조사+어미') : null;
      if (cop) return W(core, o.pos || '서술격', head + '이다', nounM(head, nounPos(head)).concat([cop], pre, tail));
    }
    let ls = stem, fl = '';
    if (g === 20 && c !== '있') { ls = unc(head, rejong(c)); fl = '어간+선어말어미'; }
    else if (o.n && g === 4) { ls = lfix(head + rejong(c)); fl = o.fl || '어간+어미'; }
    else if (o.l && g === 8) { ls = lfix(head + rejong(c)); fl = o.fl || '어간+어미'; }
    else if (o.b && g === 17) { ls = head + rejong(c); fl = '어간+어미'; }
    else if (o.a) { ls = unc(head, c); fl = '어간+연결어미'; }
    const hd = stem.length > 1 && ls.length === stem.length && /[하되]$/.test(ls);                // 분석 + 했
    const m = (hd ? [M(head, '어근'), M(c, '어간', fl)] : [M(stem, '어간', fl)]).concat(pre, tail);
    // 있다 (존재) is a 형용사; as a 보조용언 after -고/-어 (뛰어놀고 있다) tagKorean makes it a verb again
    const adj = ADJ_ST.has(ls) || ls === '있' || ADJ_TAIL.test(ls) || (ls.length > 1 && /하$/.test(ls) && (ADJ_HA.has(ls.slice(0, -1)) || (!!o.plain && !pre.length && ls === stem)));
    return W(core, o.pos || (ls === '이' ? '서술격' : adj ? '형용사' : '동사'), ls + '다', m, adj ? { aj: 1 } : null);
  }
  // 종결: -다, -ㄴ다/-는다, -었다, -습니다/-ㅂ니다, -어요, -ㄹ까
  function koFinal(core, ctx) {
    let m;
    if ((m = /^(.+?)(습니다|습니까)$/.exec(core))) return koVerb(core, m[1], [[m[2], '종결어미']], {}, ctx);
    if ((m = /^(.+?)(는구나|로구나|구나)$/.exec(core)) && (m[2] !== '구나' || /이$/.test(m[1]) || isPred(m[1]))) return koVerb(core, m[1], [[m[2], '종결어미']], { noun: 1 }, ctx);   // 풍경이구나, 먹는구나
    if ((m = /^(.+)(니다|니까)$/.exec(core)) && jong(lastCh(m[1])) === 17) return koVerb(core, m[1], [[m[2], '종결어미']], { b: 1 }, ctx);
    // 무엇이 다른가, 하는가, 버렸네, 좋네요: question and exclamation endings after a predicate stem
    if ((m = /^(.+?)(는가|은가|네요|네)$/.exec(core)) && !KO_NOUN.has(core) && (jong(lastCh(m[1])) === 20 || (m[2].charAt(0) === '는' ? isPredX(m[1]) || V_SET.has(m[1]) : m[2] === '은가' ? jong(lastCh(m[1])) > 0 && isPred(m[1]) : isPredX(m[1]))))
      return koVerb(core, m[1], [[m[2], '종결어미']], {}, ctx);
    if ((m = /^(.+)(.)가$/.exec(core)) && jong(m[2]) === 4 && isPred(m[1] + rejong(m[2], 0)) && !KO_NOUN.has(core) && !ctx.nouns.has(core))
      return koVerb(core, m[1] + m[2], [['가', '종결어미']], { n: 1 }, ctx);                                // 다른가 = 다르 + ㄴ가
    if (core.length > 1 && core.endsWith('다')) {
      const body = core.slice(0, -1), c = lastCh(body), head = body.slice(0, -1), g = jong(c), E = [['다', '종결어미']];
      if (g < 0) return null;
      if ((c === '보' || c === '마') && head && !/[아어펴해라여려워와봐쳐져내나]$/.test(head)) return null;   // 기존보다, 해마다: 조사
      if (c === '는' && head && jong(lastCh(head)) > 0) return koVerb(core, head, [['는다', '종결어미']], {}, ctx);     // 먹는다
      return koVerb(core, body, E, g === 4 ? { n: 1 } : { plain: 1 }, ctx);
    }
    if ((m = /^(.+)요$/.exec(core))) {
      const c = lastCh(m[1]), head = m[1].slice(0, -1);
      if ((c === '어' || c === '아') && head && jong(lastCh(head)) > 0) return koVerb(core, head, [[c + '요', '종결어미']], {}, ctx);
      if (/[해워져쳐려봐줘돼]/.test(c)) return koVerb(core, m[1], [['요', '종결어미']], { a: 1 }, ctx);
      if ((c === '에' || c === '예' || c === '세' || c === '네' || c === '군' || c === '죠') && head) return koVerb(core, head, [[c + '요', '종결어미']], { noun: c === '예' }, ctx);
      return null;
    }
    if ((m = /^(.+)까$/.exec(core)) && m[1].length > 0) {
      const c = lastCh(m[1]);
      if (c === '을' && m[1].length > 1) return koVerb(core, m[1].slice(0, -1), [['을까', '종결어미']], {}, ctx);
      if (jong(c) === 8 && (/[할될일볼줄갈올]/.test(c) || isPred(m[1].slice(0, -1) + rejong(c, 0)))) return koVerb(core, m[1], [['까', '종결어미']], { l: 1 }, ctx);   // 할까, 떠날까
    }
    return null;
  }
  // 연결: endings that cannot be anything else first, then the short ones (고 · 며 · 면 · 서 · 어) only after a predicate stem
  const CONN_RE = /^(.+?)(으면서|면서|지만|으므로|므로|으며|으나|으니까|니까|으니|으려고|려고|으려면|려면|도록|거나|든지|자마자|고자|더라도|어야|아야|어도|아도|어서|아서|으면|는데|은데|다가|듯이)$/;
  const CONTR_RE = /^(.*)(해|돼|져|쳐|켜|혀|려|워|와|봐|줘|춰|꿔|눠|뤄|여|겨|껴|둬|셔)(서|도|야)$/;
  const HAE1 = set('대 위 통 의 관 인 비 향 정 구 더 취 행 말 변 속 처 임 반 당');
  const HAE_NOUN = set('이해 피해 견해 오해 방해 침해 손해 저해 화해 분해 폐해 재해 공해 독해');
  const POSTP = set('대해 위해 통해 의해 관해 인해 비해 향해 대하여 위하여 통하여 의하여 관하여 인하여 비하여 향하여 따라 걸쳐 거쳐 있어 대해서 위해서 통해서 의해서 관해서 인해서 비해서');
  const RYEO = set('알 걸 달 내 올 돌 버 열 밀 풀 불 흘 늘 살 가 다 그 꾸 빌');
  const SEO = set('가 써 서 나 내 대 세 라 러 펴 커 떠 꺼');
  const V_EO = set('내 깨 베 매 떼 메 재 세 이루 나누 보 두 뛰 쉬 띄 바꾸 갖추 맞추 낮추 다루 미루 겨루 가꾸');
  const NA_VERB = set('나타나 드러나 일어나 벗어나 늘어나 생겨나 태어나 깨어나 살아나');
  function koConn(core, ctx) {
    const C = (w, conn) => { w.conn = conn.replace(/^으/, ''); if (POSTP.has(core)) w.aux = w.postp = true; return w; };
    const E = '연결어미', c = lastCh(core), head = core.slice(0, -1), p = lastCh(head);
    let m;
    if ((m = CONN_RE.exec(core))) {
      const st = m[1], e = m[2], g = jong(lastCh(st));
      // 한국어도 · 언어야 are nouns with a particle: -어도/-어야 only after a stem that is known to be a predicate
      // 재어야 · 베어서: -어 after a stem with no 받침 joins no noun (a noun takes 여야 · 이어서), so any such stem is a predicate
      const ok = e === '다가' ? !/에$/.test(st) && isPred(st) : e === '어서' || e === '아서' ? g > 0 || isPred(st) : /^[어아]/.test(e) ? isPred(st) || (g === 0 && !/이$/.test(st)) : true;
      if (ok) return C(koVerb(core, st, [[e, E]], { noun: 1 }, ctx), e);
    }
    if ((m = CONTR_RE.exec(core))) {
      const st = m[1], k = m[2], e = m[3];
      const ok = k === '여' ? /하$/.test(st) || iVerb(st) : k === '려' ? RYEO.has(lastCh(st)) : k === '와' ? e === '서' : k === '해' ? !(e === '도' && HAE_NOUN.has(st + k)) && (st.length > 0 || e !== '도') : st.length > 0;
      if (ok) return C(k === '여' && /하$/.test(st) ? koVerb(core, st, [['여' + e, E]], {}, ctx) : koVerb(core, st + k, [[e, E]], { a: 1 }, ctx), '어' + e);
    }
    if (!head) return null;
    if (core.length > 2 && core.endsWith('수록')) {                                                       // 높을수록, 할수록
      const b = core.slice(0, -2), bc = lastCh(b);
      if (bc === '을' && b.length > 1) return C(koVerb(core, b.slice(0, -1), [['을수록', E]], {}, ctx), '수록');
      if (jong(bc) === 8) return C(koVerb(core, b, [['수록', E]], { l: 1 }, ctx), '수록');
    }
    if ((c === '고' || c === '며' || c === '면') && p === '다' && head.length > 1) {                     // 한다고, 있다며, 한다면: 인용
      const q = koFinal(head, ctx);
      if (q) { q.t = core; q.m.push(M(c, E)); q.conn = '다' + c; return q; }
    }
    const cop = p === '이' && (head.length > 2 || ONE_NOUN.has(head.charAt(0))) && !iVerb(head.slice(0, -1));
    // 과학자라고 (말했다): a noun + 라고, not a stem that merely ends like one (자라 · 모자라 · 공부하라 stay verbs)
    if (c === '고' && p === '라' && head.length > 2 && !V_SET.has(head) && !isPred(head.slice(0, -1))) return null;
    if (c === '고' && (isPredX(head) || cop)) return C(koVerb(core, head, [['고', E]], {}, ctx), '고');
    if (c === '며') return C(koVerb(core, head, [['며', E]], { noun: 1 }, ctx), '며');
    if (c === '면' && (isPredX(head) || cop)) return C(koVerb(core, head, [['면', E]], {}, ctx), '면');
    if (c === '니' && (VT.test(head) || head === '보' || cop)) return C(koVerb(core, head, [['니', E]], {}, ctx), '니');
    if (c === '서' && SEO.has(p) && (head.length > 1 || /[가서나써]/.test(p))) return C(koVerb(core, head, [['서', E]], { a: 1 }, ctx), '어서');
    if (core.endsWith('하여') || core.endsWith('되어')) return C(koVerb(core, head, [[c, E]], {}, ctx), '어');
    if ((c === '어' || c === '아') && (A_ANY.has(p) || lstem(head) || (head.length === 1 && A_ONE.has(head)) || V_EO.has(head))) return C(koVerb(core, head, [[c, E]], {}, ctx), '어');
    if (c === '와' && head.length > 0 && /[어아여려]$/.test(head)) return C(koVerb(core, core, [], { a: 1 }, ctx), '어');
    if (/[져쳐켜혀춰꿔눠뤄워]/.test(c) && jong(p) >= 0) return C(koVerb(core, core, [], { a: 1 }, ctx), '어');
    if (c === '여' && iVerb(head)) return C(koVerb(core, core, [], { a: 1 }, ctx), '어');
    if (c === '해' && !HAE_NOUN.has(core) && (head.length > 1 || HAE1.has(head))) return C(koVerb(core, core, [], { a: 1 }, ctx), '어');
    if (c === '려' && head.length < 3 && RYEO.has(p) && head.length > 0 && (head.length === 1 || /[어아]$/.test(head.charAt(0)))) return C(koVerb(core, core, [], { a: 1 }, ctx), '어');
    for (const k in R_IRR) if (core.endsWith(k) && core.length - k.length <= 2) return C(koVerb(core, core, [], { a: 1 }, ctx), '어');
    if (NA_VERB.has(core)) return C(koVerb(core, core, [], {}, ctx), '어');
    return null;
  }
  // 관형형 without a particle look-alike: 중요한, 어려운, 다른, 주어진, 나타난 … (only before another word)
  const ADN_W = { 지은: '짓', 지을: '짓', 이은: '잇', 이을: '잇', 나은: '낫', 부은: '붓', 그은: '긋', 큰: '크', 긴: '길', 먼: '멀', 낯선: '낯설', 만든: '만들', 지닌: '지니', 느낀: '느끼', 여긴: '여기', 아닌: '아니', 이끈: '이끌', 깨달은: '깨닫', 가질: '가지', 이룰: '이루', 미칠: '미치', 나타날: '나타나', 다룰: '다루', 따를: '따르', 줄일: '줄이', 높일: '높이', 지닐: '지니', 만들: '만들', 이러한: '이러하', 그러한: '그러하', 저러한: '저러하', 어떠한: '어떠하', 쓴: '쓰', 뺀: '빼', 잰: '재', 낸: '내', 녹슨: '녹슬', 쓸: '쓰', 뺄: '빼', 잴: '재', 녹슬: '녹슬', 든: '들' };
  const ADN_POST = set('대한 관한 의한 위한 통한 인한 향한 따른 비한');
  const B_PRE = set('려 로 다 까 거 서 쉬 더 추 벼 미 고 러 가 두');
  const B_TWO = set('쉬운 더운 추운 미운 고운');
  function koBareAdn(t, ctx) {
    const n = t.length, c = t.charAt(n - 1), head = t.slice(0, -1), p = lastCh(head), ETM = '관형사형어미', F = '어간+관형사형어미';
    if (n < 2 && !ADN_W[t]) return null;
    // 제출기한 · 시간제한 are nouns; 제기한 · 억제한 · 구분할 are 제기 + 한, 억제 + 한, 구분 + 할
    if (jong(c) < 0 || tailNoun(t) || (KO_NOUN.has(t.slice(-2)) && !(n === 3 && /(기한|제한|유한|분할|관할|역할)$/.test(t)))) return null;
    const A = w => { w.pos = '관형형'; if (ADN_POST.has(t)) w.aux = true; return w; };
    const fused = o => A(koVerb(t, t, [], Object.assign({ fl: F }, o), ctx));
    if (ADN_W[t]) return A(W(t, '관형형', ADN_W[t] + '다', [M(t, '어간', F)], /^[큰긴먼]$|[러떠]한$/.test(t) || ADJ_ST.has(ADN_W[t]) ? { aj: 1 } : null));
    if (c === '는' && jong(p) > 0) return A(koVerb(t, head, [['는', ETM]], {}, ctx));                                  // 있는, 맺는
    if ((c === '은' || c === '을') && (A_ANY.has(p) || (n === 2 && c === '은' && A_ONE_EUN.has(head)))) return A(koVerb(t, head, [[c, ETM]], {}, ctx));
    if (c === '던' && (isPred(head) || jong(p) === 20)) return A(koVerb(t, head, [['던', ETM]], {}, ctx));
    if (c === '한' || c === '된' || c === '른') return t === '어른' ? null : fused({ n: 1 });
    if (c === '신' && head.length > 0 && !KO_NOUN.has(t)) { const lst = head.slice(0, -1) + rejong(p, 8); if (V_SET.has(head) || isPred(head) || V_SET.has(lst) || isPred(lst) || vtail(head)) return A(W(t, '관형형', (jong(p) === 0 && (V_SET.has(lst) || isPred(lst)) && !V_SET.has(head) ? lst : head) + '다', [M(head, '어간'), M('신', '어미', '선어말어미+관형사형어미')])); }
    if (c === '할' || c === '될') return fused({ l: 1 });
    if (n > 2 && t.endsWith('적인')) return A(W(t, '관형형', head + '이다', [M(t.slice(0, -2), '명사'), M('적', '접미사'), M('인', '조사', '서술격조사+관형사형어미')]));
    if (c === '운' && B_PRE.has(p) && (n > 2 || B_TWO.has(t))) return A(W(t, '관형형', head.slice(0, -1) + rejong(p, 17) + '다', [M(head, '어간'), M('운', ETM)], { aj: 1 }));
    // 주어진 · 나타난 · 살펴본 and their -ㄹ forms (달라질, 나타날): told from nouns (사진, 재난, 기본) by the syllable before
    const g8 = jong(c) === 8, cn = g8 ? rejong(c, 4) : c;
    if (jong(cn) !== 4 || !head) return null;
    const base = head + rejong(cn, 0);
    const hit = V_SET.has(base) || vtail(base) || (cn === '힌' && jong(p) > 0) || cn === '뉜' ||          // 만난 · 바꿀 · 꼽힌 · 나뉜
      (cn === '진' && /[어아워와려혀라러해여져가커빠켜겨껴뤄춰눠꺼써펴쳐]/.test(p)) ||
      (cn === '린' && (!g8 || RYEO.has(p) || /[누스기]/.test(p))) || (cn === '친' && (!g8 || /[미끼그마펼넘겹놓다]/.test(p))) || (cn === '킨' && (!g8 || /[시지으리]/.test(p))) || (cn === '뀐' && (!g8 || p === '바')) ||
      (cn === '낸' && /[타러보혀어아해겨려워쳐져]/.test(p)) || (cn === '난' && /[타어아러겨지]/.test(p)) || (cn === '온' && /[나어아해려져러가]/.test(p)) ||
      (cn === '본' && /[펴라아어해]/.test(p)) || (cn === '준' && /[여어아해려쳐와겨내네]/.test(p)) || (cn === '긴' && /[생남맡옮담잠숨넘]/.test(p)) ||
      (cn === '룬' && /[이다]/.test(p)) || (cn === '인' && iVerb(head));
    return hit ? fused(g8 ? { l: 1 } : { n: 1 }) : null;
  }
  /* 명사형 -기 of a predicate (높이기 위한, 일반화하기에는, 지켜보기만, 두기로) is still a 동사/형용사; nouns made with
     -기 that the dictionary lists (읽기, 크기, 시기) stay nouns. A two-syllable one needs a particle that says so. */
  const NOUN_GI = set('읽기 쓰기 듣기 말하기 글쓰기 크기 세기 보기 주기 기기 무기 용기 시기 초기 말기 중기 후기 전기 동기 계기 위기 경기 공기 인기 일기 향기 분위기 얘기 이야기 내기 달리기 줄넘기 더하기 빼기 곱하기 나누기 받아쓰기 띄어쓰기 물기 열기 온기 한기 습기 냉기 굵기 밝기 세기 높낮이');
  const IM_NOUN = set('책임 연임 재임 부임 취임 퇴임 신임 담임 일임 위임 방임 전임 후임 소임 선임 모임 사임 해임 겸임 유임 중임 초임 역임');
  function giVerb(core, st, j, ctx) {
    if (st.length < 2 || !st.endsWith('기') || NOUN_GI.has(st) || NOUN_GI.has(st.slice(-3)) || KO_NOUN.has(st)) return null;
    const pre = st.slice(0, -1);
    // 도구이기도 (하다), 학생이기 때문에: 체언 + 이다 in its -기 form
    if (pre.length > 1 && /이$/.test(pre) && !iVerb(pre.slice(0, -1)) && !isPredX(pre) && j && /^(도|만|는|조차|라도|까지|에|로|를|가|때문)$/.test(j.f)) {
      const n = pre.slice(0, -1), w = W(core, '서술격', n + '이다', nounM(n, nounPos(n)).concat([M('이기', '조사', '서술격조사+명사형어미'), M(j.f, '조사', JLAB[j.k])]));
      w.cgi = j.f; return w;
    }
    if (!(isPredX(pre) || V_SET.has(pre) || vtail(pre)) || (st.length < 3 && !(j && /^(에|에는|로|로는|만|도|조차)$/.test(j.f)))) return null;
    const w = koVerb(core, pre, [['기', '명사형어미']], {}, ctx);
    if (w.pos !== '동사' && w.pos !== '형용사') return null;
    if (j) { w.m.push(M(j.f, '조사', JLAB[j.k])); w.josa = j.f; w.jk = j.k; }
    w.nm = true; return w;
  }
  function koWord(core, ctx) {
    const head0 = s => s.slice(0, -1);
    const one = (pos, x) => W(core, pos, core, [M(core, pos)], x);
    if (!/[\p{L}\p{N}]/u.test(core)) return W(core, '부호', core, []);                                     // a bullet (•) or a dash standing alone
    if (!/[가-힣]/.test(core)) return one(/^\d/.test(core) ? '수사' : '명사', { bare: 1, known: 1 });          // AI, SNS, 2020: run on to the noun after
    // '반드시 줄어든다'가 · '보장되지 않는다'이다: a quoted word with a 조사 (or 이다) after the closing mark keeps its own class
    const qm = /^([가-힣]+)(['"’”」』])([가-힣]{1,3})$/.exec(core);
    if (qm) {
      const q = koWord(qm[1], ctx), jq = JOSA.find(j => j.f === qm[3]);
      if (jq || qm[3] === '이다') {
        q.t = core; delete q.bare;
        q.m = (q.m && q.m.length ? q.m : [M(qm[1], q.pos)]).concat([M(qm[2], '부호'), M(qm[3], '조사', jq ? JLAB[jq.k] : '서술격조사')]);   // the pieces spell the word, quote mark included
        if (jq) { q.josa = qm[3]; q.jk = jq.k; delete q.final; delete q.conn; } else q.final = true;
        return q;
      }
    }
    if (KO_CONJ.has(core)) return one('접속사');
    if (KO_ADV.has(core)) return one('부사');
    if (KO_NUM.has(core)) return one('수사');
    if (KO_DET.has(core)) return one('관형사', { det: 1 });
    if (KO_PRON.has(core)) return one('대명사', { bare: 1, known: 1 });
    if (PRON_GA[core]) return W(core, '대명사', PRON_GA[core], [M(core.slice(0, -1), '대명사'), M('가', '조사', JLAB.s)], { josa: '가', jk: 's' });
    let w = giVerb(core, core, null, ctx);                                                                  // 높이기 (위한), 되기
    if (w) return w;
    if (KO_NOUN.has(core) || ctx.nouns.has(core) || tailNoun(core)) return nounW(core, core, null, null, { known: 1 });
    const r = findJosa(core);
    if (/^\d/.test(core)) {
      if (r && /^\d/.test(r.stem) && !(/\d$/.test(r.stem) && /^[만이가도나]/.test(r.j.f))) return nounW(core, r.stem, r.j, '수사');
      const v = koConn(core, ctx) || koFinal(core, ctx);                                                    // 24.5세였고: a number with 이다
      if (v && v.pos === '서술격') { if (!v.conn) v.final = true; return v; }
      return one('수사', { bare: 1, known: 1 });
    }
    w = koFinal(core, ctx);
    if (w) { w.final = true; return w; }
    if ((w = koConn(core, ctx))) return w;
    // 무너뜨리는지, 높은지, 있었는지: -는지 · -은지 (간접 의문) follow only a predicate (a noun takes 인지)
    const nj = /^(.+?)(는지|은지)(는|도|를|가|조차)?$/.exec(core);
    if (nj && (nj[2] === '는지' || jong(lastCh(nj[1])) > 0) && !KO_PRON.has(nj[1]) && !KO_NOUN.has(nj[1])) {
      w = koVerb(core, nj[1], [[nj[2], '연결어미']].concat(nj[3] ? [[nj[3], '조사', '보조사']] : []), {}, ctx);
      if (w.pos === '동사' || w.pos === '형용사' || (w.pos === '서술격' && /였$|이었$/.test(nj[1]))) { w.nj = true; return w; }   // 언제였는지: 언제 + 이었 + 는지
    }
    // 효과적인지는, 사실인지를: a noun + 이다 + -ㄴ지 (메타인지, 자기인지 stay nouns)
    const inj = /^(.+?)인지(는|도|를|가|조차|의)?$/.exec(core);
    if (inj && inj[1].length > 1 && /^[가-힣]+$/.test(inj[1]) && !/(메타|자기|사회|공간|시각|청각|감각|지각|얼굴|음성|문자|패턴|대인|정서|자아|타인)$/.test(inj[1])) {
      w = W(core, '서술격', inj[1] + '이다', nounM(inj[1], nounPos(inj[1])).concat([M('인지', '조사', '서술격조사+연결어미')], inj[2] ? [M(inj[2], '조사', '보조사')] : []));
      w.nj = true; return w;
    }
    // 쓰라고 있는, 풀라는 조건, 먹으라고: -(으)라고 · -(으)라는 after a verb stem quote a command (학교라고 is a noun + 라고)
    const qc = /^(.+?)(으라고|라고|으라는|라는|으라며|라며|으라면|라면)$/.exec(core);
    if (qc && !KO_NOUN.has(qc[1]) && !ctx.nouns.has(qc[1]) && !KO_PRON.has(qc[1])) {
      const st = qc[1], e = qc[2], g = jong(lastCh(st));
      const ok = e.charAt(0) === '으' ? g > 0 && g !== 8 && (A_ANY.has(lastCh(st)) || (st.length === 1 && A_ONE.has(st)) || isPred(st)) : (g === 0 && (V_SET.has(st) || vtail(st) || compV(st) || VT.test(st))) || lstem(st);
      if (ok) {
        const adn = /라는$/.test(e);
        w = koVerb(core, st, [[e, adn ? '관형사형어미' : '연결어미']], adn ? { pos: '관형형' } : {}, ctx);
        if (!adn) w.conn = e.replace(/^으/, ''); return w;
      }
    }
    // 있냐고 묻다, 되리라고 믿다: a quoted question or guess after a predicate stem
    const qq = /^(.+?)(느냐고|으냐고|냐고|느냐는|냐는|냐며|으리라고|리라고|으리라는|리라는)$/.exec(core);
    if (qq && !KO_NOUN.has(qq[1]) && (isPredX(qq[1]) || V_SET.has(qq[1]) || jong(lastCh(qq[1])) === 20)) {
      const adn = /는$/.test(qq[2]);
      w = koVerb(core, qq[1], [[qq[2], adn ? '관형사형어미' : '연결어미']], adn ? { pos: '관형형' } : {}, ctx);
      if (!adn) w.conn = qq[2]; return w;
    }
    // 큰데, 간데: -ㄴ데 written in one syllable with the stem (크 + ㄴ데)
    if (core.length > 1 && core.endsWith('데') && jong(lastCh(head0(core))) === 4 && !KO_NOUN.has(core) && isPred(head0(core).slice(0, -1) + rejong(lastCh(head0(core)), 0))) {
      w = koVerb(core, head0(core), [['데', '연결어미']], { n: 1 }, ctx); w.conn = '는데'; return w;
    }
    // 기다리고, 지나가고: -고 after a stem of two or more syllables with no 받침 (a noun there would take 이고)
    if (/^(.+)고$/.test(core) && core.length > 2 && jong(lastCh(head0(core))) === 0 && !/(이|라|다|냐|자|요|까|마|더)$/.test(head0(core)) && !KO_NOUN.has(core) && !KO_NOUN.has(head0(core)) && !ctx.nouns.has(head0(core)) && !ctx.nouns.has(core) && !KO_CONJ.has(core)) {
      w = koVerb(core, head0(core), [['고', '연결어미']], {}, ctx); w.conn = '고'; return w;
    }
    if (/^아니(라|라서|라면|고|며|면|어서|어도|지만|므로)$/.test(core)) { w = koVerb(core, '아니', [[core.slice(2), '연결어미']], {}, ctx); w.conn = core.slice(2); return w; }   // A가 아니라 B
    const c = lastCh(core), head = core.slice(0, -1);
    const sx = /^(.+서)(는|도|만)$/.exec(core);                                                              // 간과해서는 (안 된다), 하면서도
    if (sx && !KO_NOUN.has(sx[1]) && !ctx.nouns.has(sx[1]) && (w = koConn(sx[1], ctx))) { w.t = core; w.m.push(M(sx[2], '조사', '보조사')); return w; }
    if (!r && core.length === 2 && c === '는' && isPred(head)) return koVerb(core, head, [['는', '관형사형어미']], { pos: '관형형' }, ctx);   // 되는, 하는, 보는
    // 사는 · 아는 · 파는 · 노는: a stem in ㄹ loses it before -는 (살 · 알 · 팔 · 놀)
    if (c === '는' && head && head !== '부' && jong(lastCh(head)) === 0 && !isPred(head) && !KO_NOUN.has(head) && !KO_PRON.has(head) && !ctx.nouns.has(head) && lstem(head.slice(0, -1) + rejong(lastCh(head), 8)))
      return koVerb(core, head.slice(0, -1) + rejong(lastCh(head), 8), [['는', '관형사형어미']], { pos: '관형형' }, ctx);
    if (c === '는' && head.length > 1 && lastCh(head) === '다' && (w = koFinal(head, ctx))) {               // 있다는 (점), 한다는 (주장): 인용 관형형
      w.t = core; w.m.push(M('는', '관형사형어미')); w.pos = '관형형'; return w;
    }
    if (r) {
      const st = r.stem, f = r.j.f, p = lastCh(st), ETM = '관형사형어미';
      if ((w = giVerb(core, st, r.j, ctx))) return w;                                                         // 일반화하기에는, 지켜보기만, 두기로
      const um = /^(.*)(않|없|있|같|많|옳|좋|었|았|였|했|됐|겠|왔|갔|졌|웠)음$/.exec(st);
      if (um && !KO_NOUN.has(st)) { const v = koVerb(core, st.slice(0, -1), [['음', '명사형어미'], [f, '조사', JLAB[r.j.k]]], {}, ctx); if (v.pos === '동사' || v.pos === '형용사') { v.josa = f; v.jk = r.j.k; v.nm = true; return v; } }
      // 요인임을: 요인 + 이다 (명사형 -ㅁ) + 을, a clause that says what something is
      if (st.length > 2 && st.endsWith('임') && !IM_NOUN.has(st.slice(-2)) && !KO_NOUN.has(st) && !iVerb(st.slice(0, -1)))
        return W(core, '서술격', st.slice(0, -1) + '이다', nounM(st.slice(0, -1), nounPos(st.slice(0, -1))).concat([M('임', '조사', '서술격조사+명사형어미'), M(f, '조사', JLAB[r.j.k])]));
      // 누구나 · 무엇이든 · 어디라도: 보조사 after a question word, not 접속조사
      if (/^(누구|무엇|어디|아무|언제)$/.test(st) && /^(이?나|이?든지?|이?라도)$/.test(f)) { w = nounW(core, st, r.j); w.jk = 'x'; w.m[w.m.length - 1].l = JLAB.x; return w; }
      // 쓰라고 있는, 풀라는 조건: -(으)라고 · -(으)라는 after a verb stem quote a command
      if (/^(라고|라는|라며|라면|란)$/.test(f) && !KO_NOUN.has(st) && !ctx.nouns.has(st) && (V_SET.has(st) || (st.length > 1 && isPredX(st)) || (st.length === 1 && lstem(st)))) {
        w = koVerb(core, st, [[f, f === '라는' || f === '란' ? ETM : '연결어미']], f === '라는' || f === '란' ? { pos: '관형형' } : {}, ctx);
        if (f !== '라는' && f !== '란') w.conn = f; return w;
      }
      // 사람이라고 (믿는다): 이다 + the quoting ending of a 인용절, not the 인용격조사 that follows a quotation ('예'라고)
      if (/^(이라고|라고|이라)$/.test(f) && !/['"’”」』]$/.test(st)) { w = W(core, '서술격', st + '이다', nounM(st, nounPos(st)).concat([M(f, '조사', '서술격조사+인용어미')])); w.conn = '라고'; return w; }
      const noun = KO_NUM.has(st) || KO_PRON.has(st) || ONE_NOUN.has(st) || KO_NOUN.has(st) || tailNoun(st);
      // 실패했을, 받았는지는: a 받침 ㅆ (했 · 었 · 았 · 였 · 겠) ends no noun, so this is a predicate
      if (jong(p) === 20 && p !== '있' && /^(을|은|는|는지|는지는|는지도|는지를|는지가)$/.test(f))
        return koVerb(core, st, [[f, f === '을' || f === '은' || f === '는' ? ETM : '연결어미']], f.length < 2 ? { pos: '관형형' } : {}, ctx);
      if ((f === '는' || f === '라는') && !noun && isPredX(head)) {                                       // 하는, 나타나는, 따라가는: 관형형
        w = koVerb(core, head, [['는', ETM]], { pos: '관형형' }, ctx);
        if (f === '는' && ctx.nouns.has(st)) w.alt = nounW(core, st, r.j);                                 // 가지는: 두 가지는 / 을 가지는
        return w;
      }
      if ((f === '은' || f === '을') && !KO_NOUN.has(st) && !ctx.nouns.has(st) && (A_ANY.has(p) || (st.length === 1 && f === '은' && A_ONE_EUN.has(st))))
        return koVerb(core, st, [[f, ETM]], { pos: '관형형' }, ctx);                                        // 같은, 많은, 있을
      return nounW(core, st, r.j);
    }
    if (core.length > 2 && core.endsWith('없이')) return one('부사');
    if (c === '히' && core.length > 1 && jong(lastCh(head)) >= 0) return W(core, '부사', core, [M(head, '어근'), M('히', '접미사')]);
    if (c === '게' && isPred(head)) { w = koVerb(core, head, [['게', '연결어미']], {}, ctx); w.gp = w.pos; w.pos = '부사'; return w; }   // 크게, 분명하게 (gp: the 형용사/동사 that the 품사 보기 shows)
    if (c === '기' && /^(하|되)$|.(하|되|했|됐|였|았|었|겠)$/.test(head)) { w = koVerb(core, head, [['기', '명사형어미']], {}, ctx); w.pos = '동사'; return w; }   // 측정하였기 (때문이다)
    return nounW(core, core, null);
  }
  function tagKoreanEojeol(e, ctx) {
    const m = e.match(/^([("'“‘\[]*)(.*?)([)"'”’\].,!?;:…]*)$/);
    const pre = m[1], core = m[2], post = m[3];
    const out = [];
    if (pre) out.push({ t: pre, pos: '부호', m: [] });
    if (core) out.push(koWord(core, ctx));
    if (post) out.push({ t: post, pos: '부호', m: [] });
    return out;
  }
  const AUX_CONN = set('고 어 지 게 어야 아야 도록 고자 려고');
  const ONE_ADN_L = { 볼: '보', 할: '하', 될: '되', 갈: '가', 올: '오', 줄: '주', 쓸: '쓰', 낼: '내', 둘: '두', 알: '알', 살: '살', 들: '들', 풀: '풀' };
  const ADN_ONE = { 산: '사', 간: '가', 온: '오', 본: '보', 준: '주', 쓴: '쓰', 탄: '타', 찬: '차', 편: '펴', 잔: '자', 낸: '내', 친: '치', 핀: '피', 뺀: '빼', 짠: '짜', 단: '달', 판: '팔', 산: '사', 연: '열', 운: '울', 든: '들', 건: '걸' };
  const INTJ_KO = set('아 아아 아이고 아차 어 어머 어머나 오 와 우와 야 이야 저런 네 예 응 아니 아니요 글쎄 그래 음 흠 자 여보세요 맙소사');
  function tagKorean(sentence, ctx) {
    ctx = ctx || koCtx(sentence);
    const out = [];
    sentence.split(/\s+/).filter(Boolean).forEach((e, i) => tagKoreanEojeol(e, ctx).forEach(w => { w.eo = i; out.push(w); }));
    const nounish = w => !!w && /^(명사|대명사|수사|관형사|관형형|서술격)$/.test(w.pos);
    const put = (i, w) => { w.eo = out[i].eo; out[i] = w; return w; };
    for (let i = 0; i < out.length; i++) {
      let w = out[i]; const nx = out[i + 1], pv = out[i - 1];
      if (w.pos === '부호') continue;
      // "AI 에", "Weber 는", "F/A-18 이": a 조사 set apart from a Latin word or a number (PDFs often put a space there)
      const jt = pv && pv.eo !== w.eo && /[A-Za-z0-9)%]$/.test(pv.t) && JOSA.find(j => j.f === w.t);
      if (jt) { put(i, W(w.t, '조사', w.t, [M(w.t, '조사', JLAB[jt.k])], { josa: w.t, jk: jt.k, jtok: 1 })); continue; }
      // 내 잘못, 제 생각: 나 · 저 + 의
      if ((w.t === '내' || w.t === '제') && w.bare && nx && /^(명사|대명사)$/.test(nx.pos) && /^[가-힣]/.test(nx.t)) { put(i, W(w.t, '대명사', w.t === '내' ? '나' : '저', [M(w.t, '대명사', '대명사+관형격조사')], { josa: '의', jk: 'g' })); continue; }
      // 길이 미끄럽다: 길 + 이, not the noun 길이 (length), when a predicate or an adverb follows at once
      if (w.t === '길이' && w.known && nx && (nx.pos === '부사' || nx.final || nx.conn || /^(동사|형용사)$/.test(nx.pos))) { put(i, nounW('길이', '길', JOSA.find(j => j.f === '이'))); continue; }
      // 높이는 데, 하는 것: a 관형형 that looks like noun + 는, before a 의존명사
      const dep = nx && (nx.lemma || nx.t).replace(/이다$/, '');
      if (w.josa === '는' && w.jk === 't' && nx && /^(명사|서술격)$/.test(nx.pos) && /^(데|것|수|바|줄|듯|뿐|때문|법|채|척|만큼|대로)$/.test(dep) && (isPredX(w.t.slice(0, -1)) || V_SET.has(w.t.slice(0, -1))) && !KO_PRON.has(w.t.slice(0, -1))) {
        put(i, koVerb(w.t, w.t.slice(0, -1), [['는', '관형사형어미']], { pos: '관형형' }, ctx)); continue;
      }
      // 다를 수 있다, 먹을 때, 그럴 리가: a 의존명사 needs a 관형어, so 을 · 를 before it is the -ㄹ ending, not a 조사
      const depL = nx && /^(것|수|리|때|뿐|듯|줄|만큼)(이|을|은|도|만|이다|으로|과|가|는|를|에|에는|밖에|이었다|일|인)?$/.test(nx.t) && (nx.t.charAt(0) !== '수' || /^(있|없)/.test((out[i + 2] || {}).t || ''));
      if (depL && (w.josa === '을' || w.josa === '를') && w.t.length > 1) {
        // 다를 = 다르 + ㄹ in one syllable (the reader shows a word by its pieces, so it stays one piece)
        const st = w.josa === '를' ? w.t.slice(0, -1) + '르' : w.t.slice(0, -1);
        const v = put(i, w.josa === '를' ? W(w.t, '관형형', st + '다', [M(w.t, '어간', '어간+관형사형어미')]) : koVerb(w.t, st, [['을', '관형사형어미']], { pos: '관형형' }, ctx));
        if (ADJ_ST.has(st) || (v.m || []).some(m => /형용사/.test(m.l || ''))) v.aj = 1;
        if (/^수/.test(nx.t)) v.vp = nx.vp = true;
        continue;
      }
      // 4 부는, 9 장과, 네 부는: a one-syllable 의존명사 (counter) with its 조사 after a number
      if (pv && w.bare && w.t.length > 1 && (/^\d[\d.,]*$/.test(pv.t) || (pv.pos === '관형사' && /^(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇|여러|수십|수백)$/.test(pv.t)) || KO_NUM.has(pv.t))) {
        const jc = JOSA.filter(j => /^(은|는|이|가|을|를|과|와|의|에|도|만|로|으로|에서|에게|까지|부터|보다|마다|씩)$/.test(j.f) && w.t.endsWith(j.f) && w.t.length - j.f.length === 1 && !KO_NOUN.has(w.t)).sort((a, b) => b.f.length - a.f.length)[0];
        if (jc) { put(i, nounW(w.t, w.t.slice(0, 1), jc)); continue; }
      }
      // 다섯 가지, 일곱 개: a 수사 straight before a noun is a 수관형사
      if (w.pos === '수사' && !w.josa && /^[가-힣]+$/.test(w.t) && nx && /^(명사|서술격)$/.test(nx.pos) && /^[가-힣]/.test(nx.t)) { put(i, W(w.t, '관형사', w.t, [M(w.t, '관형사', '수관형사')])); continue; }
      // 해 본, 해 주다: 하다 + -어 before a 보조용언
      if ((w.t === '해' || (/^[가사타서펴켜]$/.test(w.t) && w.bare)) && nx && (/^(보|본|봤|볼|봐|주|준|줘|줄|줬|버리|버린|놓|놓은|두|둔|온|왔|오|가|간|갔)/.test(nx.t) || (w.t === '서' && /^있/.test(nx.t))) && (nx.final || nx.conn || nx.det || /^(동사|형용사|관형형|관형사)$/.test(nx.pos))) {
        const v = put(i, koVerb(w.t, w.t, [], { a: 1 }, ctx)); v.conn = /^[가사타]$/.test(w.t) ? '아' : '어'; v.aux = true;
        if (nx.pos === '관형사' && nx.t === '본') put(i + 1, W('본', '관형형', '보다', [M('본', '어간', '어간+관형사형어미')]));
        continue;
      }
      // 두기로 한 결정: -기로 하다
      if (w.t === '한' && pv && pv.nm && pv.josa === '로') { put(i, W('한', '관형형', '하다', [M('한', '어간', '어간+관형사형어미')])); continue; }
      // 받아 적은, 써 둔: after a -아/-어 verb, 적은/적을 is 적다 "write", a verb (적은 양 stays "few")
      if (/^적[은을]$/.test(w.t) && w.pos === '관형형' && w.aj && pv && pv.conn && /^[아어]$/.test(pv.conn)) { delete w.aj; continue; }
      // 잘못 알다: a 부사 before a predicate (잘못을 is the noun)
      if (w.t === '잘못' && w.bare && nx && (nx.final || nx.conn || /^(동사|형용사|관형형)$/.test(nx.pos))) { put(i, W('잘못', '부사', '잘못', [M('잘못', '부사')])); continue; }
      // 아, 네! — an exclamation that stands alone at the start (감탄사), not a noun
      if (!out.slice(0, i).some(q => q.pos !== '부호') && nx && /^[,!]$/.test(nx.t) && INTJ_KO.has(w.t)) { put(i, W(w.t, '감탄사', w.t, [M(w.t, '감탄사')])); continue; }
      // 어제 산 사과, 내가 쓴 글: a one-syllable 관형형 after one of its arguments, before a noun (산 · 쓴 are nouns elsewhere)
      const argPv = pv && (/^[os]$/.test(pv.jk || '') || pv.pos === '부사' || (pv.bare && TIME_KO.has(pv.t)) || /^(어제|오늘|내일|방금|지난|최근|그때|직접|손수|새로)$/.test(pv.t));
      if ((w.bare || w.det) && ADN_ONE[w.t] && argPv && nx && /^(명사|대명사)$/.test(nx.pos)) { delete w.det; put(i, W(w.t, '관형형', ADN_ONE[w.t] + '다', [M(w.t, '어간', '어간+관형사형어미')], ADJ_ST.has(ADN_ONE[w.t]) ? { aj: 1 } : null)); continue; }
      // 공을 차고, 배는 달고 맛있었다: a one-syllable stem + -고 after its object, or after its subject before another predicate
      if (w.bare && w.t.length === 2 && w.t.endsWith('고') && pv && nx && jong(w.t.charAt(0)) >= 0 && (pv.jk === 'o' || (!KO_NOUN.has(w.t) && /^[st]$/.test(pv.jk || '') && (nx.final || nx.conn || /^(동사|형용사)$/.test(nx.pos))))) {
        const v = put(i, koVerb(w.t, w.t.charAt(0), [['고', '연결어미']], {}, ctx)); v.conn = '고'; continue;
      }
      // 잠들 때, 만들 것: a word in -ㄹ before 때 · 것 · 줄 … is a 관형형
      if (w.bare && nx && /^(때|것|적|줄|리|뿐|듯|만큼|무렵|즈음|경우)/.test(nx.t) && jong(lastCh(w.t)) === 8 && ((w.t.length > 1 && !KO_NOUN.has(w.t) && !ctx.nouns.has(w.t)) || ONE_ADN_L[w.t])) {
        const st = ONE_ADN_L[w.t] || (V_SET.has(w.t) || /(들|살|알|열|놀|울|풀|밀|걸|불|길|멀|달|벌)$/.test(w.t) ? w.t : w.t.slice(0, -1) + rejong(lastCh(w.t), 0));
        put(i, W(w.t, '관형형', st + '다', [M(w.t, '어간', '어간+관형사형어미')], ADJ_ST.has(st) ? { aj: 1 } : null)); continue;
      }
      // 길을 잃을까 봐: -ㄹ까 + 보조형용사 보다 (-아), the reason for what follows
      if (/^봐(서|도)?$/.test(w.t) && pv && /까$/.test(pv.t) && (pv.final || pv.conn)) {
        delete pv.final; pv.conn = '까'; pv.aux = true;
        const v = put(i, W(w.t, '형용사', '보다', [M('보', '어간', '어간+연결어미')].concat(w.t.length > 1 ? [M('서', '연결어미')] : []), { aj: 1 })); v.conn = '어'; continue;
      }
      // 우리 팀, 저희 학교: the pronoun stands for 우리의
      if (w.bare && /^(우리|저희|너희)$/.test(w.t) && nx && nx.pos === '명사') w.gen = 1;
      // 내 동생, 제 생각: 나의 · 저의 (not 기간 내, where 내 follows its noun)
      if (/^(내|제)$/.test(w.t) && w.pos === '명사' && nx && /^(명사|서술격)$/.test(nx.pos) && !/^\d/.test(nx.t) && !(pv && pv.pos === '명사' && !pv.josa)) {
        w.pos = '대명사'; w.lemma = w.t === '내' ? '나' : '저'; w.m = [M(w.t, '대명사', '대명사+관형격조사')]; w.gen = 1; w.bare = true;
      }
      if (w.alt) { if (!pv || /^(관형사|수사|관형형)$/.test(pv.pos)) w = put(i, w.alt); else delete w.alt; }
      if (w.det) {                                                           // 이 · 그 · 본 · 전 …: 관형사 only before a noun
        delete w.det;
        if (nx && nx.t === '가지다' && /^(한|두|세|네|몇|여러)$/.test(w.t)) { put(i + 1, W('가지다', '서술격', '가지이다', [M('가지', '명사'), M('다', '종결어미')], { final: true })); continue; }   // 두 가지다
        if (!nounish(nx)) { w.pos = /^[이그저]$/.test(w.t) ? '대명사' : DET_RISKY.has(w.t) ? '명사' : w.pos; w.m = [M(w.t, w.pos)]; if (w.pos === '명사') w.bare = true; }
        continue;
      }
      const mj = (w.bare || w.josa) && nx && /^(않|못|말|아니)/.test(nx.t) && /^(.+)지(는|도|만|를)?$/.exec(w.t);
      if (mj && (isPred(mj[1]) || /.이$/.test(mj[1]) || (/^(않|못하|못했|못한|못할|못하기|말)/.test(nx.t) && !KO_NOUN.has(w.t) && !KO_NOUN.has(mj[1])))) {   // 알아차리지 못하다: before 않다 · 못하다 · 말다 any stem                       // 하지 않다, 되지는 않는다
        w = put(i, koVerb(w.t, mj[1], [['지', '연결어미']].concat(mj[2] ? [[mj[2], '조사', '보조사']] : []), {}, ctx));
        w.conn = '지'; w.aux = true; continue;
      }
      if (w.bare && (w.t === '안' || w.t === '못') && nx && (nx.final || nx.conn || /^(동사|형용사|관형형)$/.test(nx.pos))) { w.pos = '부사'; w.m = [M(w.t, '부사')]; delete w.bare; continue; }   // 안 된다, 못 한다
      if (w.bare && nx && nx.pos !== '부호') {
        const a = w.known ? null : koBareAdn(w.t, ctx);
        if (a) { put(i, a); continue; }
        const n = w.t.length;
        if (nounish(nx) && w.t.endsWith('적') && (n > 2 || JEOK2.has(w.t)) && jong(w.t.charAt(n - 2)) >= 0) { w.pos = '관형사'; w.m = [M(w.t.slice(0, -1), '명사'), M('적', '접미사')]; delete w.bare; }
      }
    }
    // 본용언 + 보조용언 (읽고 있다, 하지 않는다, 하게 되다) and -ㄹ 수 있다 stay one predicate
    out.forEach((w, i) => {
      const nx = out[i + 1], pv = out[i - 1];
      // 지켜보기만 했다, 도구이기도 하다: -기 + 보조사 + 하다 is one predicate
      if ((w.nm || w.cgi) && nx && /^(만|도|는|조차|라도|까지)$/.test(w.josa || w.cgi || '') && /^(하|한|할|했|해|합|하였|함)/.test(nx.t)) { w.conn = '기'; w.aux = true; }
      // 참여하게 되었다 · 웃게 만든다: -게 before 되다/만들다 is part of the predicate, not a 부사
      if (w.gp && nx && /^(되|된|될|됐|돼|만들|만든|만드)/.test(nx.t) && (nx.final || nx.conn || /^(동사|형용사|관형형)$/.test(nx.pos))) { w.pos = w.gp; w.conn = '게'; w.aux = true; delete w.gp; }
      // 현실적이지 않음을: 않다 after an adjective is a 보조형용사
      if (w.conn === '지' && nx && /^않/.test(nx.t) && (w.aj || w.pos === '형용사' || w.pos === '서술격') && nx.pos === '동사') { nx.pos = '형용사'; nx.aj = 1; }
      if (w.conn && !w.aux && nx && nx.pos !== '부호' && AUX_CONN.has(w.conn)) {
        if (/^(있|없|않|못하|싶)/.test(nx.t)) {
          w.aux = true;
          if (/^있/.test(nx.t) && (w.conn === '고' || w.conn === '어') && nx.aj) { if (nx.pos === '형용사') nx.pos = '동사'; delete nx.aj; }   // 읽고 있다, 앉아 있다: 보조동사
        }
        else if (w.conn !== '고' && /^(하|한|할|했|해|되|된|될|됐|보|본|볼|봤|주|준|줄|줬|오|온|올|왔|가|간|갈|갔|내|낸|낼|냈|두|둔|놓|버리|버린|나가)/.test(nx.t) && (nx.final || nx.conn || /^(동사|형용사|관형형)$/.test(nx.pos))) w.aux = true;
      }
      if (/^수(가|는|도|만|조차)?$/.test(w.t) && pv && nx && /^(있|없)/.test(nx.t)) {
        if (pv.bare && ONE_ADN_L[pv.t]) { pv.pos = '관형형'; pv.lemma = ONE_ADN_L[pv.t] + '다'; pv.m = [M(pv.t, '동사')]; delete pv.bare; }   // 볼 수 있다
        if (pv.pos === '관형형' && jong(lastCh(pv.t)) === 8) pv.vp = w.vp = true;
      }
    });
    return out;
  }

  /* ---------- clauses ---------- */
  const SUB_EN = new Set('although though because since unless while whereas if when whenever where wherever whether once until till after before'.split(' '));
  const REL_EN = new Set(['who', 'whom', 'whose', 'which']);
  // never prepositions, whatever the tagger says ("When a clause is embedded …")
  const SUB_ONLY = new Set('although though because unless while whereas if when whenever wherever whether'.split(' '));
  const COMP_V = new Set('show argue suggest find indicate demonstrate believe think say report note claim assume conclude propose reveal mean imply know hypothesize state observe confirm predict expect ensure recognize acknowledge emphasize explain posit contend maintain suspect doubt hope fear feel see notice realize learn discover prove establish estimate mention stress highlight agree deny admit remember decide determine require recommend insist demand request found showed shown said thought knew known felt saw seen meant held'.split(' '));
  const SUBJ_PRON = /^(i|we|they|he|she|it|you|there|this|these|those)$/i;
  const isVerbEn = w => !!w && (w.pos === 'VERB' || w.pos === 'AUX');
  // a verb that can carry a clause: not "to read", not a bare -ing form
  function finiteEn(words, i) {
    const w = words[i], p = words[i - 1];
    if (!isVerbEn(w)) return false;
    if (w.pos === 'VERB' && /ing$/i.test(w.t) && !(p && p.pos === 'AUX')) return false;
    if (p && p.t.toLowerCase() === 'to') return false;
    return true;
  }
  /* "that" is tagged as a determiner far too often. Before a subject or a verb it opens a clause:
     a relative clause after a noun (the model that we propose), a complement clause after a verb or adjective (show that …). */
  /* word classes the tagger often gets wrong, each settled by its neighbours */
  const ORD_EN = /^(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\d+(st|nd|rd|th))$/i;
  const ADV_EN = new Set('aloud abroad ahead apart indoors outdoors overseas upstairs downstairs alike verbatim together afterwards meanwhile'.split(' '));
  const COMPAR_EN = new Set('better worse faster slower harder longer more less earlier later further sooner'.split(' '));
  const PRE_V = /^(often|always|also|usually|never|really|then|still|just|only|actually|generally|typically|frequently|rarely|seldom|sometimes|already|finally|clearly|largely|mostly|simply|even|ever|later|now|thus|therefore|certainly|probably|indeed|merely|consistently|significantly|strongly|greatly|quickly|soon|eventually|gradually|immediately|suddenly)$/i;
  const LINK_ADJ = /^(go|goes|went|gone|going|get|gets|got|getting|turn|turns|turned|grow|grows|grew|grown|fall|falls|fell|fallen|keep|keeps|kept|come|comes|came|prove|proves|proved|run|runs|ran)$/;
  const ING_ADJ = new Set('interesting surprising amazing exciting boring confusing convincing promising challenging demanding encouraging disappointing misleading striking worrying alarming compelling pressing outstanding willing missing existing leading charming annoying frightening satisfying rewarding tiring relaxing shocking touching moving puzzling'.split(' '));
  const NATION_EN = /^(korean|english|american|chinese|japanese|french|german|spanish|italian|russian|british|indian|canadian|african|european|asian|latin|arabic|greek|roman|dutch|swedish|thai|vietnamese|mexican|brazilian|australian|western|eastern|northern|southern)$/;
  const BE_EN = /^(be|is|am|are|was|were|been|being)$/i;
  // nouns that take a "that" clause of their own: "evidence that bilingualism delays …" is no relative clause
  const COMP_N = new Set('evidence fact idea claim finding findings notion belief hypothesis assumption possibility view argument sign indication suggestion concern hope fear conclusion observation proposal premise expectation likelihood chance probability risk news assertion realization recognition principle impression feeling sense knowledge doubt'.split(' '));
  const TIME_N = new Set('second seconds minute minutes hour hours day days week weeks month months year years decade decades semester semesters term terms night morning evening afternoon weekend summer winter spring fall autumn century'.split(' '));
  /* nouns that keep a prepositional phrase as their own complement: "the reliance on", "changes in", "access to" */
  const N_PREP = {
    on: new Set('effect effects impact impacts influence emphasis focus reliance dependence research study studies data information report reports article paper book books debate comments views perspective perspectives pressure limit limits restriction restrictions ban tax attack attention lecture chapter section survey workshop seminar consensus agreement decision'.split(' ')),
    in: new Set('increase increases decrease decreases change changes difference differences interest participation role experience improvement improvements decline growth rise variation variations trends trend gap gaps gains gain shift shifts reduction reductions skills success'.split(' ')),
    for: new Set('need needs support demand reason reasons preference implications evidence strategies strategy tool tools basis framework model method methods criteria guidelines recommendations potential opportunity opportunities motivation responsibility'.split(' ')),
    with: new Set('problems problem difficulty difficulties experience relationship relationships contact interaction interactions familiarity satisfaction association associations correlation correlations'.split(' ')),
    to: new Set('access approach approaches response responses contribution contributions attention exposure resistance solution solutions key introduction commitment reference threat barriers barrier adaptation adjustment'.split(' ')),
    from: new Set('data feedback evidence results findings students participants respondents teachers samples sample'.split(' ')),
  };
  const PHR_V = new Set('pick cut give take put set turn carry find point figure look make bring come go get break sum fill write show hand shut wake clean throw work rule call end hold keep let lay pay sort start back sign line build follow'.split(' '));
  // verbs whose -ing object is a gerund with its own object ("enjoys baking bread"), not an adjective before a noun
  const GERUND_V = new Set('enjoy enjoys enjoyed avoid avoids avoided finish finished keep keeps kept stop stops stopped start started begin began consider considered suggest suggested recommend recommended mind practice quit risk imagine deny admit continue continued prefer like likes liked love loves hate hates miss involve involves'.split(' '));
  function normEnglish(words) {
    const n = words.length;
    for (let i = 0; i < n; i++) {
      const w = words[i], l = w.t.toLowerCase(), pv = words[i - 1], nx = words[i + 1], np = nx ? nx.pos : '', nn = words[i + 2];
      const set = p => { if (w.pos !== p) { w.pos = p; delete w.m; } };
      if (/^(up|down|out|off|away|back|over)$/.test(l) && pv && pv.pos === 'VERB' && PHR_V.has((pv.lemma || pv.t).toLowerCase().replace(/(s|ed|ing)$/, '')) && (!nx || /^(DET|NOUN|PROPN|PRON|NUM|PUNCT)$/.test(np) || /^(on|with|to|for|of)$/i.test(nx.t))) { set('PART'); continue; }   // "pick up the kids": a phrasal verb's particle
      if (BE_EN.test(l) && w.pos === 'VERB') set('AUX');                                                 // "can be": a copula is AUX
      else if (w.pos === 'NUM' && ORD_EN.test(l)) set('ADJ');                                            // "the second experiment"
      else if (ADV_EN.has(l)) set('ADV');                                                                // "reading aloud"
      else if (/^(my|our|your|their|his|its)$/.test(l) && /^(NOUN|PROPN|ADJ|NUM|VERB)$/.test(np)) set('DET');   // "our findings"
      else if (/^(many|most|few|several)$/.test(l) && w.pos === 'ADJ' && /^(NOUN|PROPN|ADJ)$/.test(np)) set('DET');
      else if (/^(this|these|those)$/.test(l) && w.pos === 'DET' && (!/^(NOUN|PROPN|ADJ|NUM)$/.test(np) || /^(who|whom|which)$/i.test(nx.t))) set('PRON');   // "those of Smith"
      else if (l === 'there' && nx && (BE_EN.test(nx.t) || /^(seems?|appears?|remains?|exists?)$/i.test(nx.t))) set('ADV');   // existential "there is"
      else if (l === 'to' && w.pos === 'PART' && (/^(DET|NOUN|PROPN|NUM)$/.test(np) || (np === 'PRON' && /^(me|him|her|us|them|it|this|these|those|each|all|both|my|our|your|their|his|its)$/i.test(nx.t)) || (np === 'ADJ' && nn && /^(NOUN|PROPN)$/.test(nn.pos)))) set('ADP');   // "belongs to my sister"
      else if (EN.ADP.includes(l) && !/^(ADP|SCONJ|PART)$/.test(w.pos) && /^(DET|NUM)$/.test(np)) set('ADP');     // "over a period"
      else if (l === 'as' && /^(ADJ|ADV)$/.test(np) && nn && nn.t.toLowerCase() === 'as') set('ADV');           // "as effective as"
      else if (/^(no|all|both|each|every|some|any|several|few|many|most)$/.test(l) && w.pos !== 'DET' && /^(ADJ|NOUN|PROPN|NUM|DET)$/.test(np) && !(l === 'most' && np === 'ADJ')) set('DET');   // "no significant difference", "All interviews"
      else if (/^(who|whom|which|what)$/.test(l) && /^(NOUN|PROPN|ADP|ADJ)$/.test(w.pos)) set('PRON');                    // "those who", "what they should bring"
      else if (w.pos === 'VERB' && (!/(ing|ed|en)$/i.test(l) || glossOf(w.t).some(e => e.pos === '명사')) && pv && (/^(a|an|the|my|our|your|their|his|its)$/i.test(pv.t) || /^(next|last|this|every|each|early|late|following|previous)$/i.test(pv.t))) set('NOUN');   // "next spring", "the run"
      else if (w.pos === 'ADJ' && pv && pv.pos === 'ADP' && (!nx || np === 'PUNCT')) set('NOUN');                // "on average,"
      else if (/^(later|earlier)$/.test(l) && w.pos === 'ADJ' && !/^(NOUN|PROPN|ADJ)$/.test(np) && !(pv && /^(DET|AUX)$/.test(pv.pos))) set('ADV');   // "and later coded"
      else if (/^(less|more|most|least)$/.test(l) && w.pos !== 'ADV' && nx && (np === 'ADJ' || (np === 'VERB' && /ed$/i.test(nx.t) && nn && /^(NOUN|PROPN)$/.test(nn.pos)))) set('ADV');   // "less experienced teachers"
      else if (l === 'yet' && (!nx || np === 'PUNCT')) set('ADV');
      else if (l === 'home' && pv && pv.pos === 'VERB' && /^(go|goes|went|gone|going|get|gets|got|getting|come|comes|came|coming|return|returns|returned|head|headed|drive|drove|walk|walked|arrive|arrived|stay|stayed|run|ran|hurry|hurried)$/i.test(pv.t)) set('ADV');   // "get home"
      // "pick up the kids", "cut down on sugar": the particle of a phrasal verb belongs to the verb
      else if (/^(up|down|out|off|away|back|over)$/.test(l) && pv && pv.pos === 'VERB' && PHR_V.has((pv.lemma || pv.t).toLowerCase().replace(/(s|ed|ing)$/, '')) && (!nx || /^(DET|NOUN|PROPN|PRON|NUM|PUNCT)$/.test(np) || /^(on|with|to|for|of)$/i.test(nx.t))) set('PART');
      // "When did the museum decide …", "They did not go": do as an auxiliary before its main verb
      else if (/^(do|does|did)$/.test(l) && w.pos === 'VERB') { let k = i + 1; while (k < n && /^(DET|ADJ|NOUN|PROPN|PRON|NUM|ADV|PART)$/.test(words[k].pos)) k++; if (k < n && k < i + 6 && words[k].pos === 'VERB') set('AUX'); }
      // "after local families signed a petition": before a subject and its verb these open a clause (once the sentence has its own verb)
      else if (/^(after|before|since|until|till|once)$/.test(l)) {
        let k = i + 1; while (k < n && /^(DET|ADJ|NOUN|PROPN|PRON|NUM)$/.test(words[k].pos)) k++;
        // "… before the sun rose.": the last word, read as a noun, is the clause's verb
        if (i > 0 && !(k < n && isVerbEn(words[k])) && k - 1 > i + 1 && words[k - 1].pos === 'NOUN' && (k === n || words[k].pos === 'PUNCT') && /^(DET|ADJ|NOUN|PROPN)$/.test(words[k - 2].pos) && verbFirst(words[k - 1]) && words.slice(0, i).some((x, q) => finiteEn(words, q))) { k--; words[k].pos = 'VERB'; delete words[k].m; }
        const opens = k > i + 1 && k < n && isVerbEn(words[k]) && !/ing$/i.test(words[k].t) && (i === 0 || words.slice(0, i).some((x, q) => finiteEn(words, q) && !/ing$/i.test(x.t)));
        if (opens && w.pos !== 'SCONJ') set('SCONJ'); else if (!opens && w.pos === 'SCONJ' && (!nx || np !== 'PRON')) set('ADP');
      }
      else if (/^(about|around|approximately|roughly|nearly|almost)$/.test(l) && (np === 'NUM' || (/^(a|an)$/i.test(nx ? nx.t : '') && nn && TIME_N.has(nn.t.toLowerCase())))) set('ADV');   // "about an hour", "around 30"
      else if (w.pos === 'ADJ' && /ed$/i.test(l) && pv && pv.pos === 'CCONJ' && words[i - 2] && words[i - 2].pos === 'VERB' && /ed$/i.test(words[i - 2].t) && !/^(NOUN|PROPN)$/.test(np)) set('VERB');   // "recorded and transcribed"
      else if (w.pos === 'VERB' && /(ed|en)$/i.test(l) && pv && (/^(DET|ADJ)$/.test(pv.pos) || (pv.pos === 'ADV' && /^(less|more|most|least|highly|well|very|poorly|newly|recently|fully|partly|widely|commonly|frequently|previously|carefully|clearly|rarely)$/i.test(pv.t))) && /^(NOUN|PROPN)$/.test(np)) set('ADJ');   // "a grounded theory"
      else if (w.pos === 'VERB' && /ing$/i.test(l) && np === 'NOUN' && (!pv || /^(DET|ADJ|ADV|SCONJ|CCONJ|VERB|PUNCT)$/.test(pv.pos)) && !(pv && pv.pos === 'VERB' && GERUND_V.has(pv.t.toLowerCase())) && !(pv && pv.pos === 'VERB' && COPULA.has((pv.lemma || pv.t).toLowerCase()))) {
        set(glossOf(w.t).some(e => e.pos === '명사') ? 'NOUN' : 'ADJ'); w.lemma = l;                       // "reading comprehension", "working memory"
      }
      else if (/^(more|less|fewer)$/.test(l) && w.pos === 'ADV' && /^(NOUN|PROPN)$/.test(np)) set('ADJ');                     // "more data"
      else if (/^(nobody|everybody|somebody|anybody|someone|everyone|anyone|nothing|everything|something|anything)$/.test(l) && w.pos !== 'PRON') set('PRON');
      else if (/^(back|straight|home|away|ahead|abroad|forward|forwards|together|apart|overseas)$/.test(l) && w.pos !== 'ADV' && pv && pv.pos === 'VERB' && !COPULA.has((pv.lemma || pv.t).toLowerCase()) && !(nx && /^(NOUN|PROPN)$/.test(np))) set('ADV');   // "came back", "went straight"
      else if (w.pos === 'ADJ' && /ed$/i.test(l) && pv && (BE_EN.test(pv.t) || (pv.pos === 'ADV' && words[i - 2] && BE_EN.test(words[i - 2].t))) && (glossOf(w.t)[0] || {}).pos === '동사') set('VERB');   // "was needed", "was closed": a passive
      else if (w.pos === 'VERB' && ING_ADJ.has(l) && pv && BE_EN.test(pv.t) && !(nx && /^(DET|NOUN|PROPN|PRON|NUM)$/.test(np))) set('ADJ');   // "the results were promising"
      else if (w.pos === 'ADJ' && /ing$/i.test(l) && pv && BE_EN.test(pv.t) && !ING_ADJ.has(l) && glossOf(w.t).some(e => e.pos === '동사')) set('VERB');   // "is melting"
      else if (NATION_EN.test(l) && /^(NOUN|PROPN)$/.test(w.pos) && /^(NOUN|PROPN)$/.test(np)) set('ADJ');                // "Korean history"
      else if (/^(outside|inside|nearby|upstairs|downstairs|indoors|outdoors)$/.test(l) && w.pos === 'ADJ' && !/^(NOUN|PROPN|ADJ)$/.test(np)) set('ADV');   // "played outside"
      else if (/^(around|about|across|along|behind|beyond|inside|outside|near|past|through|over|under|toward|towards)$/.test(l) && w.pos === 'ADV' && nx && (/^(DET|NUM)$/.test(np) || (np === 'PRON' && /^(me|him|her|us|them|it|this|that|these|those)$/i.test(nx.t)))) set('ADP');   // "around him"
      else if (l === 'one' && w.pos === 'NUM' && pv && /^(the|this|that|each|every|which|any|another)$/i.test(pv.t) && !(nx && /^(NOUN|PROPN)$/.test(np))) set('NOUN');   // "the one that …"
      else if (COMPAR_EN.has(l) && w.pos === 'ADJ' && !/^(NOUN|PROPN|ADJ)$/.test(np) && pv && (pv.pos === 'NOUN' || pv.pos === 'PRON' || (pv.pos === 'VERB' && !COPULA.has((pv.lemma || pv.t).toLowerCase())))) set('ADV');   // "performed better", "learn words faster"
    }
  }
  function fixEnglish(words) {
    const n = words.length;
    if (n > 2 && words[0].pos === 'VERB' && words[1].t === ',') { words[0].pos = 'NOUN'; delete words[0].m; }   // "Trust, intimacy, and commitment are …": a list, not a command
    normEnglish(words);
    for (let i = 1; i < n - 1; i++) {
      const w = words[i];
      if (w.t.toLowerCase() !== 'that') continue;
      const pv = words[i - 1], nx = words[i + 1], np = nx.pos;
      if (np === 'PUNCT') continue;
      let verbAfter = false; for (let k = i + 1; k < n; k++) if (isVerbEn(words[k])) { verbAfter = true; break; }
      const afterV = pv.pos === 'VERB' || pv.pos === 'ADJ' || pv.pos === 'AUX';
      let head = nx; for (let k = i + 1; k < n && /^(DET|ADJ|NUM|NOUN|PROPN)$/.test(words[k].pos); k++) head = words[k];
      const plural = head.pos === 'NOUN' && (head.tags || []).includes('Plural');
      const opens = SUBJ_PRON.test(nx.t) || np === 'DET' || np === 'PROPN' || isVerbEn(nx) || (np === 'ADV' && isVerbEn(words[i + 2])) ||
        (afterV && (verbAfter || COMP_V.has((pv.lemma || pv.t).toLowerCase()))) || (plural && verbAfter) || (np === 'NOUN' && isVerbEn(words[i + 2]));
      if (!opens) continue;
      if (pv.pos === 'NOUN' && COMP_N.has(pv.t.toLowerCase()) && verbAfter) { w.pos = 'SCONJ'; w.that = 'comp'; }   // "evidence that …"
      else if (pv.pos === 'PRON' && /^(me|us|him|them|you|her)$/i.test(pv.t) && words[i - 2] && words[i - 2].pos === 'VERB' && verbAfter) { w.pos = 'SCONJ'; w.that = 'comp'; }   // "reminded us that …"
      else if (pv.pos === 'NOUN' || pv.pos === 'PROPN' || (pv.pos === 'PRON' && !SUBJ_PRON.test(pv.t))) { w.pos = 'PRON'; w.that = 'rel'; }
      else { w.pos = 'SCONJ'; w.that = 'comp'; }
    }
    coordEnglish(words);
    for (let i = 1; i < n; i++) {
      const w = words[i], pv = words[i - 1], nx = words[i + 1], l = w.t.toLowerCase();
      const noVerbBefore = () => { for (let k = i - 1; k >= 0; k--) { const x = words[k]; if (x.t === ',' || x.pos === 'CCONJ' || x.pos === 'SCONJ' || x.that || REL_EN.has(x.t.toLowerCase())) return true; if (finiteEn(words, k)) return false; } return true; };
      // "The new policy aims to reduce", "the report … last week shows what went wrong": an -s word after its subject
      if (w.pos === 'NOUN' && /[^s']s$/i.test(w.t) && /^(NOUN|PROPN|PRON)$/.test(pv.pos) && nx && glossOf(w.t).some(e => e.pos === '동사') &&
        ((nx.t.toLowerCase() === 'to' && words[i + 2] && words[i + 2].pos === 'VERB') || (/^(what|how|why|whether|where|when|who|that)$/i.test(nx.t) && words.slice(i + 2).some(x => isVerbEn(x)))) &&
        (noVerbBefore() || words.slice(0, i).some(x => x.that === 'rel' || REL_EN.has(x.t.toLowerCase())))) { w.pos = 'VERB'; w.lemma = l.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'); delete w.m; continue; }
      // "than planes", "of trees": an -s word right after a preposition is a noun
      if (w.pos === 'VERB' && /[^s']s$/i.test(w.t) && pv.pos === 'ADP' && !/^to$/i.test(pv.t) && canNoun(w)) { w.pos = 'NOUN'; w.lemma = l.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'); delete w.m; continue; }
      // "hired engineers": an -s word straight after a past-tense verb is its object
      if (w.pos === 'VERB' && /[^s']s$/i.test(w.t) && pv.pos === 'VERB' && /ed$/i.test(pv.t) && canNoun(w)) { w.pos = 'NOUN'; w.lemma = l.replace(/ies$/, 'y').replace(/([^s])s$/, '$1'); delete w.m; continue; }
      // "expressed concern about": a word that is a noun too, right after the verb, before a preposition or the end
      if (w.pos === 'VERB' && !/(ing|ed)$/i.test(l) && pv.pos === 'VERB' && finiteEn(words, i - 1) && !/^(help|helps|helped|make|makes|made|let|lets|see|saw|watch|watched|hear|heard|have|has|had)$/i.test(pv.t) && (!nx || /^(ADP|PUNCT)$/.test(nx.pos)) && glossOf(w.t).some(e => e.pos === '명사')) { w.pos = 'NOUN'; w.lemma = l; delete w.m; continue; }
      // "reduced costs or improved quality": an -ed word after "and"/"or" with its own object repeats the verb before it
      if (w.pos === 'ADJ' && /ed$/i.test(l) && pv.pos === 'CCONJ' && nx && /^(NOUN|DET|PRON|ADJ)$/.test(nx.pos)) {
        let k = i - 2; while (k >= 0 && !/^(VERB|AUX|PUNCT)$/.test(words[k].pos)) k--;
        if (k >= 0 && words[k].pos === 'VERB' && /ed$/i.test(words[k].t)) { w.pos = 'VERB'; w.lemma = (glossOf(w.t).length ? l.replace(/d$/, '') : l); delete w.m; continue; }
      }
      // "to encourage recycling.": an -ing word that ends the clause after a verb is that verb's object (동명사)
      // (not after keep · start · stop …: "kept flickering" is one 동사구)
      if (w.pos === 'VERB' && /ing$/i.test(l) && pv.pos === 'VERB' && !/ing$/i.test(pv.t) && !COPULA.has((pv.lemma || pv.t).toLowerCase()) && !/^(keep|keeps|kept|start|starts|started|stop|stops|stopped|begin|begins|began|begun|continue|continues|continued|finish|finishes|finished|quit|quits)$/i.test(pv.t) && (!nx || /^(PUNCT|CCONJ)$/.test(nx.pos))) { w.pos = 'NOUN'; w.lemma = l; delete w.m; }
    }
    return words;
  }
  /* what the tagger's own word list and the built-in dictionary say a word can be */
  let LEX = null;
  const lexOf = t => { if (!LEX) { try { if (G.nlp) LEX = G.nlp.model().one.lexicon || {}; } catch (e) { LEX = {}; } } return (LEX && LEX[String(t).toLowerCase()]) || ''; };
  const glossOf = t => { try { return (G.LVTranslate && G.LVTranslate.gloss && G.LVTranslate.gloss(String(t).toLowerCase())) || []; } catch (e) { return []; } };
  const canNoun = w => { const x = lexOf(w.t); if (/Plural|Singular|Noun|Uncountable/.test(x)) return true; const g = glossOf(w.t); return g.some(e => e.pos === '명사') || (!x && !g.length); };
  const verbFirst = w => { const x = lexOf(w.t); if (/Infinitive|PresentTense/.test(x)) return true; const g = glossOf(w.t); return !!g.length && g[0].pos === '동사'; };
  /* 병렬: the parts of a coordination are the same kind of word.
     - "surveys, interviews, and diaries" · "gave the students books and pencils": an -s word inside a list of nouns,
       or in a list that follows the clause's verb, is a plural noun, not a verb
     - "negotiate meaning": an -ing word right after a verb, with no object of its own, is a noun (동명사)
     - "process sequences and capture dependencies": after "and", a word that is mostly a verb and takes an object
       of its own repeats the verb before it (공유 주어의 서술어 병렬) */
  function coordEnglish(words) {
    const n = words.length;
    const sep = k => !!words[k] && (words[k].t === ',' || words[k].pos === 'CCONJ');
    const itemBefore = i => { let k = i - 1; if (!sep(k)) return null; while (k >= 0 && sep(k)) k--; return k >= 0 ? k : null; };
    const itemAfter = i => { let k = i + 1; if (!sep(k)) return null; while (k < n && sep(k)) k++; while (k < n && /^(DET|ADJ|NUM)$/.test(words[k].pos)) k++; return k < n ? k : null; };
    const plS = w => !!w && w.pos === 'VERB' && /[^s']s$/i.test(w.t) && !/^(is|was|has|does|goes)$/i.test(w.t) && canNoun(w);
    const endsItem = k => !words[k + 1] || /^(PUNCT|CCONJ|ADP|SCONJ)$/.test(words[k + 1].pos);
    const nounW = w => !!w && (w.pos === 'NOUN' || w.pos === 'PROPN');
    const verbBefore = i => { for (let k = i - 1; k >= 0; k--) { const l = words[k].t.toLowerCase(); if (words[k].that || REL_EN.has(l) || (SUB_EN.has(l) && (words[k].pos !== 'ADP' || SUB_ONLY.has(l))) || words[k].t === ';') return false; if (finiteEn(words, k)) return true; } return false; };
    const toNoun = w => { w.pos = 'NOUN'; w.lemma = fallbackLemma(w.t, 'NOUN'); delete w.m; };
    for (let i = 0; i < n; i++) {
      const w = words[i];
      if (!plS(w) || !endsItem(i)) continue;
      const a = itemBefore(i), b = itemAfter(i);
      if (a == null && b == null) continue;                                  // not part of a list
      let ok = nounW(words[a]);
      if (!ok && (nounW(words[b]) || plS(words[a]) || plS(words[b]))) {
        let s = i; for (let k = itemBefore(s); k != null && plS(words[k]); k = itemBefore(s)) s = k;
        ok = verbBefore(s) && !!words[s - 1] && /^(NOUN|PROPN|ADJ|DET|PRON|NUM)$/.test(words[s - 1].pos);
      }
      if (ok) toNoun(w);
    }
    // "for analyzing complex sentences.": an -s word that ends the sentence after a verb and its noun is that verb's object
    for (let i = 2; i < n; i++) {
      const w = words[i], nx = words[i + 1];
      if (plS(w) && (!nx || /^[.?!;:]/.test(nx.t)) && /^(NOUN|ADJ)$/.test(words[i - 1].pos) && words[i - 2].pos === 'VERB') toNoun(w);
    }
    // "Such errors occur": an -s word between a determiner and a verb is the subject
    for (let i = 0; i < n - 1; i++) {
      const w = words[i], p = words[i - 1];
      if (plS(w) && finiteEn(words, i + 1) && (i === 0 || /^(DET|ADJ|NUM)$/.test(p.pos) || /^such$/i.test(p.t))) toNoun(w);
    }
    // "rely on test scores when …", "compared reaction times": an -s word after a noun, once its clause has a verb, is a plural noun
    for (let i = 1; i < n; i++) {
      if (!plS(words[i]) || !/^(NOUN|PROPN)$/.test(words[i - 1].pos)) continue;
      let k = i - 2; while (k >= 0 && !isVerbEn(words[k]) && !/^[,;:]$/.test(words[k].t) && !/^(that|which|who|when|if|because|although|while)$/i.test(words[k].t)) k--;
      if (k >= 0 && isVerbEn(words[k])) toNoun(words[i]);
    }
    // "a linear regression model": a word the dictionary has only as an adjective, before a noun
    for (let i = 0; i < n - 1; i++) if (words[i].pos === 'NOUN' && /^(NOUN|PROPN)$/.test(words[i + 1].pos)) { const g = glossOf(words[i].t); if (g.length && g.every(e => e.pos === '형용사')) { words[i].pos = 'ADJ'; delete words[i].m; } }
    // "raise important questions": an -s word straight after an adjective is a plural noun
    for (let i = 1; i < n; i++) if (((plS(words[i]) && words[i - 1].pos === 'ADJ') || (words[i].pos === 'VERB' && /[^s']s$/i.test(words[i].t) && words[i - 1].pos === 'NUM')) && !(words[i - 2] && COPULA.has(words[i - 2].t.toLowerCase()))) toNoun(words[i]);
    for (let i = 1; i < n; i++) {
      const w = words[i], p = words[i - 1], nx = words[i + 1];
      if (w.pos === 'VERB' && /ing$/i.test(w.t) && p.pos === 'VERB' && !/ing$/i.test(p.t) && !COPULA.has((p.lemma || p.t).toLowerCase()) &&
        glossOf(w.t).some(e => e.pos === '명사') && (!nx || !/^(DET|NOUN|PROPN|PRON|ADJ|NUM)$/.test(nx.pos))) { w.pos = 'NOUN'; w.lemma = w.t.toLowerCase(); delete w.m; }
    }
    for (let i = 2; i < n - 1; i++) {
      const w = words[i], c = words[i - 1], nx = words[i + 1];
      // "…, and return to it later": its own object or phrase follows
      if (w.pos !== 'NOUN' || c.pos !== 'CCONJ' || !/^(and|or|but)$/i.test(c.t) || !/^(DET|NOUN|PROPN|PRON|ADJ|NUM|ADP|PART)$/.test(nx.pos)) continue;
      const pi = words[i - 2].t === ',' ? i - 3 : i - 2;
      if (pi < 1 || !/^(NOUN|PROPN|PRON)$/.test(words[pi].pos) || !verbFirst(w)) continue;
      let v = -1; for (let k = i - 2; k >= 0; k--) { if (words[k].that || words[k].t === ';' || REL_EN.has(words[k].t.toLowerCase())) break; if (words[k].pos === 'VERB' && finiteEn(words, k)) { v = k; break; } }
      if (v < 0) continue;
      const vw = words[v], base = x => x.t.toLowerCase() === (x.lemma || x.t).toLowerCase() && !/[^s]s$/i.test(x.t), third = x => /[^s]s$/i.test(x.t);
      if ((base(vw) && base(w)) || (third(vw) && third(w))) { w.pos = 'VERB'; w.lemma = w.t.toLowerCase().replace(/ies$/, 'y').replace(/([^s])s$/, '$1'); delete w.m; }
    }
    // "…, and the report describes the experiment": a verb-first -s word after a noun, with its object next and no verb yet in its clause
    for (let i = 2; i < n - 1; i++) {
      const w = words[i], p = words[i - 1], nx = words[i + 1];
      if (w.pos !== 'NOUN' || !/[^s']s$/i.test(w.t) || p.pos !== 'NOUN' || /s$/i.test(p.t) || !/^(DET|PRON|NUM)$/.test(nx.pos) || !verbFirst(w)) continue;
      let fin = false;
      for (let k = i - 1; k >= 0; k--) { const x = words[k]; if (x.t === ',' || x.t === ';' || x.pos === 'CCONJ' || x.pos === 'SCONJ' || x.that || REL_EN.has(x.t.toLowerCase())) break; if (finiteEn(words, k)) { fin = true; break; } }
      if (!fin) { w.pos = 'VERB'; w.lemma = w.t.toLowerCase().replace(/ies$/, 'y').replace(/([^s])s$/, '$1'); delete w.m; }
    }
  }
  function clausesEnglish(words) {
    const n = words.length, cl = [];
    const lower = i => words[i].t.toLowerCase();
    const verbIn = (a, b) => { for (let k = a; k < b; k++) if (finiteEn(words, k)) return true; return false; };
    const opener = i => { const w = words[i], l = lower(i); return !!w.that || REL_EN.has(l) || (SUB_EN.has(l) && (w.pos !== 'ADP' || SUB_ONLY.has(l))) || w.t === ';'; };
    const verbToOpener = i => { for (let k = i; k < n; k++) { if (k > i && opener(k)) return false; if (finiteEn(words, k)) return true; } return false; };
    // the verb after this comma, with no further comma or clause opener in between
    const cleanVerbAfter = i => { for (let k = i + 1; k < n; k++) { if (words[k].t === ',' || opener(k)) return false; if (finiteEn(words, k)) return true; } return false; };
    // after "and": its verb comes before the next comma ("A, B, and C, …" is a list), unless an opening phrase stands between ("and in this case, …")
    const coordOk = i => { if (cleanVerbAfter(i)) return true; const x = words[i + 1]; return !!x && (x.pos === 'ADP' || x.pos === 'ADV' || x.t === ',') && verbToOpener(i + 1); };
    let cur = { type: 'main', from: 0 }, outer = null, g = 0, mainV = false, lead = false, leadP = false;
    const start = (type, i) => {
      if (i > cur.from) { cur.to = i; cl.push(cur); cur = { type, from: i }; } else cur.type = type;
      g = 0;
    };
    for (let i = 0; i < n; i++) {
      const w = words[i], l = lower(i), pv = words[i - 1];
      let st = null;
      if (w.that === 'rel') st = 'relative';
      else if (w.that === 'comp') st = 'noun';
      else if (l === 'whether' && verbIn(i + 1, n)) st = 'noun';
      // "What surprised the researchers was …": a wh-clause as the subject
      else if (i === 0 && /^(what|whatever|whoever|how|why)$/.test(l) && words[1] && words[1].pos !== 'AUX' && !words.some(x => x.t === '?') && (() => { let c = 0; for (let k = 1; k < n; k++) if (finiteEn(words, k)) c++; return c > 1; })()) st = 'noun';
      // "faster than models predicted": "than" before a subject and its verb
      else if (l === 'than' && (() => { let k = i + 1; while (k < n && /^(DET|ADJ|NOUN|PROPN|PRON|NUM)$/.test(words[k].pos) && !REL_EN.has(words[k].t.toLowerCase()) && !words[k].that) k++; return k > i + 1 && k < n && finiteEn(words, k); })()) { st = 'subordinate'; w.pos = 'SCONJ'; }
      else if (SUB_EN.has(l) && (w.pos !== 'ADP' || SUB_ONLY.has(l)) && verbIn(i + 1, n) && (i === 0 || pv.pos === 'PUNCT' || cl.length || i > 2)) st = 'subordinate';
      else if (REL_EN.has(l) && pv && (pv.pos === 'NOUN' || pv.pos === 'PROPN' || pv.pos === 'PRON' || pv.t === ',') && w.pos !== 'DET') st = 'relative';
      // "examines how working memory affects …": a wh-clause as the object of a verb or a preposition
      else if (/^(how|why|what|whether)$/.test(l) && pv && (/^(VERB|ADP)$/.test(pv.pos) || (/^(NOUN|PROPN|PRON)$/.test(pv.pos) && words[i - 2] && words[i - 2].pos === 'VERB') || (/^(PART|ADV)$/.test(pv.pos) && /^(out|up|down|over|back|about)$/i.test(pv.t) && words[i - 2] && words[i - 2].pos === 'VERB')) && verbIn(i + 1, n)) st = 'noun';   // (… "found out what …")
      // "As shown in Table 2, …": a reduced clause up to the comma
      else if (i === 0 && l === 'as' && words[1] && words[1].pos === 'VERB' && /(ed|en|wn)$/i.test(words[1].t)) { st = 'subordinate'; w.pos = 'SCONJ'; }
      // "Using a regression model, …", "Compared with the control group, …", "Taken together, …": a participle phrase up to the comma
      else if (i === 0 && /^(VERB|ADJ)$/.test(w.pos) && words[1] && (/ing$/i.test(l) ? w.pos === 'VERB' : /(ed|en|wn)$/i.test(l) && /^(ADP|ADV|DET)$/.test(words[1].pos)) && words.some((x, k) => k > 1 && x.t === ',' && cleanVerbAfter(k))) { st = 'subordinate'; leadP = true; }
      // "Officials said the new bridge will not open": a clause with its "that" left out, after a verb of saying or thinking
      else if (pv && pv.pos === 'VERB' && COMP_V.has((pv.lemma || pv.t).toLowerCase()) && /^(DET|PROPN|NOUN|PRON|ADJ|NUM)$/.test(w.pos) && !/^(me|him|her|us|them|it)$/i.test(l) && (() => { let k = i; while (k < n && /^(DET|ADJ|NOUN|PROPN|PRON|NUM)$/.test(words[k].pos)) k++; return k > i && k < n && finiteEn(words, k) && !/ing$/i.test(words[k].t); })()) st = 'noun';
      // "explains how visitors can get there and what they should bring": a second wh-clause after "and"
      else if (/^(how|why|what|whether)$/.test(l) && pv && pv.pos === 'CCONJ' && words.slice(0, i).some(x => /^(how|why|what|whether)$/i.test(x.t)) && verbIn(i + 1, n)) st = 'noun';
      // "read, annotate, and summarize articles": a verb straight after "and" shares the subject, one clause with 병렬 서술어
      else if (w.pos === 'CCONJ' && pv && (pv.t === ',' || (words[i + 1] && SUBJ_PRON.test(words[i + 1].t))) && verbIn(cur.from, i) && coordOk(i) &&
        !(isVerbEn(words[i + 1]) || (words[i + 1] && words[i + 1].pos === 'ADV' && isVerbEn(words[i + 2])))) st = 'coordinate';
      else if (pv && pv.t === ';' && verbIn(i, n)) st = 'coordinate';
      else if (w.pos === 'CCONJ' && /^(and|or|but|nor)$/i.test(l) && verbIn(cur.from, i) && !/^(relative|noun)$/.test(cur.type) && words[i + 1] && /^(DET|PROPN|NOUN|PRON|ADJ|NUM)$/.test(words[i + 1].pos) && !/^(me|him|her|us|them)$/i.test(words[i + 1].t) &&
        (() => { let k = i + 1; while (k < n && /^(DET|ADJ|NOUN|PROPN|PRON|NUM|ADP)$/.test(words[k].pos) && words[k].t !== ',') k++; return k < n && finiteEn(words, k) && !/ing$/i.test(words[k].t) && k > i + 1 && /^(NOUN|PROPN|PRON)$/.test(words[k - 1].pos); })()) st = 'coordinate';
      if (st) {
        // a clause set inside another one that still waits for its verb: remember it, to come back
        if (st === 'relative' && !verbIn(cur.from, i) && cur.type !== 'relative') outer = { type: cur.type, comma: !!pv && pv.t === ',' };
        else if (st === 'noun' && i === 0 && !w.that) outer = { type: 'main', comma: false };
        else if (st !== 'relative') outer = null;
        if (st === 'relative' && REL_EN.has(l)) w.pos = 'PRON';
        if (st === 'subordinate' && i === 0) lead = true;
        if (st === 'subordinate' && !w.that && SUB_EN.has(l) && w.pos !== 'SCONJ') w.pos = 'SCONJ';
        start(st, i);
        continue;
      }
      // "Although …, the model works": the opening clause ends at the comma that the main clause follows
      if (lead && !mainV && w.t === "," && (leadP ? i > 1 : i > 2 && verbIn(0, i)) && cleanVerbAfter(i)) { cur.to = i + 1; cl.push(cur); cur = { type: "main", from: i + 1 }; g = 0; lead = leadP = false; outer = null; continue; }
      if ((cur.type === 'relative' || cur.type === 'noun') && outer) {
        // the relative clause is over when the clause around it gets its verb: "the model that we propose | works well"
        if (g === 2 && finiteEn(words, i) && pv && !/^(CCONJ|SCONJ|DET)$/.test(pv.pos) && !SUBJ_PRON.test(pv.t) && !REL_EN.has(pv.t.toLowerCase()) && !pv.that) {
          let b = i; while (b - 1 > cur.from && words[b - 1].pos === 'ADV' && PRE_V.test(words[b - 1].t)) b--;
          cur.to = b; cl.push(cur); cur = { type: outer.type, from: b }; outer = null; g = 2; if (cur.type === 'main') mainV = true;
          continue;
        }
        if (outer.comma && g === 2 && w.t === ',' && verbToOpener(i + 1)) { cur.to = i + 1; cl.push(cur); cur = { type: outer.type, from: i + 1 }; outer = null; g = 0; continue; }
      }
      if (isVerbEn(w)) { if (g === 0) g = w.pos === 'VERB' ? 2 : 1; else if (g === 1 && w.pos === 'VERB') g = 2; if (cur.type === 'main' && finiteEn(words, i)) mainV = true; }
      else if (g === 1 && w.pos !== 'ADV' && w.pos !== 'PART') g = 2;
    }
    cur.to = n; if (cur.to > cur.from) cl.push(cur);
    if (!cl.some(c => c.type === 'main') && cl.length) cl[cl.length - 1].type = 'main';
    return repairEnglish(words, cl);
  }
  /* a full sentence whose clause has no verb at all: the tagger usually took an -s verb for a plural noun
     ("trust matters", "the model that we propose works well"). Give the clause its verb back. */
  function repairEnglish(words, cl) {
    const n = words.length, last = words[n - 1];
    if (!last || !/^[.?!]/.test(last.t)) return cl;
    const eligible = (k, from, after) => {
      const w = words[k], p = words[k - 1];
      return k > from && w.pos === 'NOUN' && /s$/.test(w.t) && !/(ss|us|is)$/.test(w.t) && (w.tags || ['Plural']).includes('Plural') && !!p && after.test(p.pos) && !/'s$/.test(p.t) && !/^(its|their|his|her|my|our|your)$/i.test(p.t);
    };
    const verb = k => { const w = words[k]; w.pos = 'VERB'; w.lemma = (w.lemma || w.t).toLowerCase().replace(/ies$/, 'y').replace(/([^s])s$/, '$1'); delete w.m; };
    const hasV = c => { for (let k = c.from; k < c.to; k++) if (isVerbEn(words[k])) return true; return false; };
    // "attachment, which develops early, | shapes later relationships": the clause goes on with its verb
    for (let x = 2; x < cl.length; x++) {
      const c = cl[x], b = cl[x - 2], w = words[c.from], nx = words[c.from + 1];
      if (cl[x - 1].type === 'relative' && b.type === c.type && !hasV(b) && w.pos === 'NOUN' && /s$/.test(w.t) && !/(ss|us|is)$/.test(w.t) && words[c.from - 1].t === ',' && nx && nx.pos !== 'PUNCT') verb(c.from);
    }
    const mainHasV = cl.filter(c => c.type === 'main').some(hasV);
    for (let x = 0; x < cl.length; x++) {
      const c = cl[x];
      if (c.type === 'main') continue;
      if (!hasV(c)) { for (let k = c.from + 2; k < c.to; k++) if (eligible(k, c.from + 1, /^(NOUN|PROPN|PRON|ADV)$/)) { verb(k); break; } continue; }
      // the last clause holds its own verb and, after it, the verb the main clause is missing
      if (x === cl.length - 1 && !mainHasV && c.type === 'relative') {
        let v = c.from; while (v < c.to && !isVerbEn(words[v])) v++;
        while (v < c.to && isVerbEn(words[v])) v++;
        for (let k = v; k < c.to; k++) if (eligible(k, c.from, /^(VERB|NOUN|PROPN|PRON|ADV)$/) || (words[k - 1].t === ',' && eligible(k, c.from, /^PUNCT$/))) {
          verb(k); let b = k; while (b - 1 > c.from && words[b - 1].pos === 'ADV') b--;
          cl.splice(x, 1, { type: 'relative', from: c.from, to: b }, { type: 'main', from: b, to: c.to });
          return cl;
        }
      }
    }
    // one clause, no verb: only when something follows the candidate ("Data sources." stays a noun phrase)
    if (!mainHasV && cl.length === 1 && n >= 5) {
      const c = cl[0]; let done = false;
      for (let k = c.from + 1; k < c.to - 2; k++) if (eligible(k, c.from, /^(NOUN|PROPN|PRON|ADV)$/) && words[k + 1].pos !== 'PUNCT' && words[k + 1].pos !== 'ADP' && words[k + 1].pos !== 'PART') { verb(k); done = true; break; }
      // "Both the speaker and the listener share context": after a coordinated subject, a word that is mostly a verb
      if (!done) for (let k = c.from + 2; k < c.to - 1; k++) {
        const w = words[k];
        if (w.pos === 'NOUN' && /^(NOUN|PROPN|PRON)$/.test(words[k - 1].pos) && !/[^s]s$/i.test(w.t) && verbFirst(w) &&
          words.slice(c.from, k - 1).some(x => x.pos === 'CCONJ' && /^(and|or|nor)$/i.test(x.t)) && /^(DET|NOUN|PROPN|PRON|ADJ|ADV|ADP|NUM)$/.test(words[k + 1].pos)) { verb(k); break; }
      }
    }
    return cl;
  }
  /* Korean: a 연결어미 closes a clause (unless a 보조용언 follows); a 관형형 closes a 관형절, -다고 · -라고 a 인용절, -기 · -음
     a 명사절, -도록 · 없이 a 부사절, each reaching back over its own arguments (one subject at most; never a topic).
     What stands before such a clause waits for the clause it belongs to: the first clause after it at the top level, when
     that clause has no subject of its own ("참가자들은 설문지를 작성한 뒤 | …"), otherwise the main clause ("그는 | 비가 그치면 …
     말했다"). A -고 clause set right before an embedded clause goes inside it ("청년 고용을 늘리고 주거 비용을 낮추는 정책"),
     so the topic before it stays out. The segments are flat; LVInsight.clauseSpans puts the pieces of one clause together. */
  const COORD_KO = set('고 며 지만 거나 든지 는데 은데 나');
  const QUOTE_KO = /^(다고|라고|자고|냐고|느냐고|으냐고|리라고|다며|라며|냐며)$/;
  const ADVC_KO = set('도록 듯이 게끔');
  const TEMP_KO = set('때 경우 동안 뒤 후 이후 직후 다음 무렵 순간 즈음 도중 가운데');
  const EMB_KO = /^(relative|noun|quote|adverbial)$/;
  const TIME_KO_ADV = set('어제 오늘 내일 매일 매년 매주 매달 매번 지금 요즘 이제 방금 최근 당시 평소 아까 늘 그때');
  function clausesKorean(words) {
    const n = words.length, cl = [];
    let from = 0, pend = [];
    const isPredW = w => w.final || w.conn || w.pos === '동사' || w.pos === '형용사' || w.pos === '서술격';
    const predAfter = i => { for (let k = i + 1; k < n; k++) if (isPredW(words[k])) return true; return false; };
    const nounLike = w => !!w && /^(명사|대명사|수사)$/.test(w.pos);
    const isArg = w => w.pos !== '부호' && (w.pos === '부사' || (w.bare && TIME_KO_ADV.has(w.t)) || (w.conn === '게' && !w.aux) || (w.josa ? w.jk !== 't' && w.jk !== 'g' : !!(w.conn && w.aux)));
    // what an adjective right before its noun takes as its own: a subject (경험이 많은, 가치가 높은 — but in 아저씨가 | 무거운
    // 상자를 a person is the verb's subject, unless the adjective counts or places: 학생이 많은, 사람이 없는), 와 · 보다 · 처럼 …,
    // and 에 · 에게 only where the adjective asks for them (건강에 좋은, 학생에게 필요한; but 시골에 | 작은 집을)
    const AJ_E = /^(좋|나쁜|적합|필요|민감|유리|불리|익숙|중요|가까|유용|알맞|충분|부족|해로|이로|쉬|어려|유사|비슷|친숙|취약|능숙|서툰|적절|가득|풍부|관련|없)/;
    const PERSON_KO = /(사람|아저씨|아주머니|할머니|할아버지|어머니|아버지|엄마|아빠|선생님|학생|아이|친구|형|누나|언니|오빠|동생|남편|아내|교수|연구자|연구진|직원|손님|주인|아들|딸|이웃|기자|부모|가족|소년|소녀|청년|노인|의사|환자|시민|주민|선수|감독)(들)?$/;
    const ajTakes = (q, w) => (q.jk === 's' && !((q.pos === '대명사' || PERSON_KO.test(q.lemma || q.t)) && !/^(많|적|없|있|드문|흔한)/.test(w.t))) ||
      /^(와|과|보다|처럼|만큼|같이)$/.test(q.josa || '') || (/^(에|에게)$/.test(q.josa || '') && AJ_E.test(w.t));
    const subjOf = (a, b) => { for (let k = a; k < Math.min(b, n); k++) if (words[k].jk === 's' && !(words[k + 1] && /^(되|된|될|됐|아니|아닌)/.test(words[k + 1].t))) return true; return false; };
    // the kind of clause that word i closes, if any
    const ends = i => {
      const w = words[i];
      if (i >= n - 1 || !predAfter(i)) return null;
      if (w.postp && words[i - 1] && words[i - 1].nm && /^위/.test(w.t)) return 'subordinate';        // 비용을 줄이기 위해
      // -게: the 부사형 of a predicate (쉽게, 크게), but a verb with its own subject before it says how (목이 터지게 외쳤다)
      if (w.pos === '부사' && w.gp === '동사' && /게$/.test(w.t) && words[i - 1] && words[i - 1].jk === 's' && !(words[i + 1] && /^(하|되|만들|했|한|된|해)/.test(words[i + 1].t))) return 'adverbial';
      if (w.conn === '게') return !w.aux && !w.aj && w.pos === '동사' && words[i - 1] && words[i - 1].jk === 's' && !(words[i + 1] && /^(하|되|만들|했|한|된|해)/.test(words[i + 1].t)) ? 'adverbial' : null;
      if (w.conn && !w.aux) return QUOTE_KO.test(w.conn) ? 'quote' : ADVC_KO.has(w.conn) ? 'adverbial' : COORD_KO.has(w.conn) ? 'coordinate' : 'subordinate';
      if (w.pos === '관형형' && !w.vp && !w.aux) return 'relative';
      if (w.nm && !w.aux && (w.josa || (words[i + 1] && words[i + 1].postp))) return 'noun';
      if (w.t === '없이' && words[i - 1] && (/^[sx]$/.test(words[i - 1].jk || '') || words[i - 1].bare)) return 'adverbial';
      return null;
    };
    const nextEndK = i => { for (let k = i + 1; k < n; k++) { const e = ends(k); if (e === 'relative' && words[k].aj && !(words[k - 1] && words[k - 1].josa && isArg(words[k - 1]) && ajTakes(words[k - 1], words[k]))) continue; if (e) return [e, k]; } return [null, n]; };
    const nextEnd = i => nextEndK(i)[0];
    // an embedded clause: back over its arguments from word i
    const scanBack = (i, type) => {
      const w = words[i];
      let a = i, mod = false, hasJ = false, subj = false;
      while (a - 1 >= from) {
        if (a < i && words[a].jtok) { a--; continue; }                     // AI 에 맡긴: the word a 조사 was set apart from
        const q = words[a - 1];
        if (q.vp) { a--; continue; }
        // 교사와 학생, 학부모가: a list inside the argument just taken
        if (q.t === ',' && a < i && nounLike(words[a]) && nounLike(words[a - 2]) && (words[a - 2].bare || /^(와|과|이나|나|및|하고)$/.test(words[a - 2].josa || ''))) { a -= 2; continue; }
        if (q.jk === 's' && subj) break;                                   // a second subject belongs to the clause around
        if (type === 'quote' && /^(에게|한테|께|더러|보고)$/.test(q.josa || '')) break;   // 우리에게 … 쓰라고 하셨다: told to us
        // a 관형절 holds no topic: 이 마을에는 | 직접 만든 빵
        if (type === 'relative' && q.josa && /[은는]$/.test(q.josa)) break;
        // an adjective takes few arguments (가치가 높은, A와 유사한); a verb takes whatever is marked before it
        if (!mod && isArg(q) && (!w.aj || type !== 'relative' || q.pos === '부사' || ajTakes(q, w))) { a--; if (q.josa) hasJ = true; if (q.jk === 's') subj = true; continue; }
        // what belongs to the argument just taken: 사회적 지지를, 부모의 지지를, 연결망 구조에, 단순한 도구가 (a bare adjective
        // there is part of it: 외국어를 짧은 기간에 익히기)
        if (a < i && q.pos !== '부호' && nounLike(words[a]) && (q.pos === '관형사' || q.pos === '관형형' || q.jk === 'g' || q.gen || (q.bare && nounLike(q)))) { a--; if (q.pos === '관형형' && !q.aj) mod = true; continue; }
        break;
      }
      return { a, hasJ };
    };
    const seg = (type, a, to) => { const c = { type, from: a, to }; cl.push(c); return c; };
    // the words from `from` up to a: a piece of a clause that comes later
    const park = a => { if (a > from) { const f = seg('main', from, a); f.frag = true; pend.push(f); } };
    // a clause at the top level settles what waits: it joins this clause, or the main clause when this one has a subject of its own
    const settle = (c, own) => {
      if (!pend.length) return;
      if (own) { pend.forEach(f => { f.type = 'main'; }); pend = []; return; }
      pend.forEach(f => { f.type = c.type; });
      const l = pend[pend.length - 1];
      if (l.to === c.from && cl.indexOf(l) === cl.indexOf(c) - 1) { c.from = l.from; cl.splice(cl.indexOf(l), 1); }
      pend = [];
    };
    const endAt = i => { let to = i + 1; if (words[to] && words[to].pos === '부호' && to < n - 1) to++; return to; };
    for (let i = 0; i < n; i++) {
      const w = words[i], type = ends(i);
      if (!type) continue;
      if (type === 'relative') {
        // 인식할 때, 높은 경우에: the clause and its noun together say when, or under what condition
        const nx = words[i + 1];
        const temp = nx.pos === '명사' && TEMP_KO.has(nx.lemma || nx.t) && (!nx.josa || /^[atx]$/.test(nx.jk || '')) && i + 2 < n && predAfter(i + 1);
        let { a, hasJ } = scanBack(i, 'relative');
        if (w.aj && !hasJ && !temp) a = i;                                // 매우 중요한 역할: a modifier, not a clause
        if (a === i && !temp && !(!w.aj && cl.length && cl[cl.length - 1].to === i && cl[cl.length - 1].type === 'coordinate')) continue;
        if (temp) {
          const own = subjOf(a, i), to = endAt(i + 1), up = !EMB_KO.test(nextEnd(i + 1) || '');
          park(a); const c = seg('subordinate', a, to); from = to;
          if (up) settle(c, own);
        } else { park(a); seg('relative', a, i + 1); from = i + 1; }
        continue;
      }
      if (EMB_KO.test(type)) {
        const { a } = scanBack(i, type);
        if (a === i && type !== 'noun') continue;
        if (a === i && type === 'noun') continue;
        park(a); seg(type, a, i + 1); from = endAt(i);
        if (from > i + 1) cl[cl.length - 1].to = from;
        continue;
      }
      // a 연결어미: 이어진 문장
      let a = from;
      // (a topic between this clause and the embedded one after it opens a clause of its own: 형은 운동을 잘하지만 | 동생은 …)
      const [ne, nk] = nextEndK(i), up = !EMB_KO.test(ne || '') || words.slice(i + 1, nk).some(x => x.jk === 't');
      // 그는 | 비가 그치면: a topic or subject, then a subject of this clause's own — the first one waits outside
      const subs = []; for (let k = from; k < i; k++) if (words[k].jk === 's' || words[k].jk === 't') subs.push(k);
      const head = k => { let b = k; while (b - 1 >= from && (words[b - 1].pos === '관형사' || words[b - 1].jk === 'g' || words[b - 1].gen || (words[b - 1].bare && nounLike(words[b - 1])) || (words[b - 1].pos === '관형형' && words[b - 1].aj))) b--; return b; };
      if (subs.length > 1 && words[subs[subs.length - 1]].jk === 's') a = head(subs[subs.length - 1]);
      else if (!up && subs.length && words[subs[0]].jk === 't') { a = subs[0] + 1; while (a < i && words[a].pos === '부호') a++; }
      // 동화책을 소리 내어: a bare noun right before the verb is its object; an object before it belongs to a later verb
      if (a === from && w.conn && /^어/.test(w.conn) && words[i - 1] && words[i - 1].bare && nounLike(words[i - 1])) { for (let k = from; k < i - 1; k++) if (words[k].jk === 'o') a = i - 1; }
      const own = subjOf(a, i);
      let t2 = type;
      // 소식을 듣고 모두가 놀랐다: a -고 with no subject anywhere before it, and one after, tells what happened first
      if (t2 === 'coordinate' && w.conn === '고' && !own && !cl.some(c => !EMB_KO.test(c.type) && subjOf(c.from, c.to)) && !subjOf(from, i) && !pend.some(f => subjOf(f.from, f.to) || words.slice(f.from, f.to).some(x => x.jk === 't')) && !words.slice(from, i).some(x => x.jk === 't')) {
        let nxt = i + 1; while (nxt < n && !ends(nxt) && !words[nxt].final) nxt++;
        if (subjOf(i + 1, nxt + 1)) t2 = 'subordinate';
      }
      const parked = pend.slice();
      park(a);
      const c = seg(t2, a, endAt(i)); from = c.to;
      if (up) {
        const mine = pend.filter(f => !parked.includes(f));                 // split off by this clause: it waits for a later one
        pend = parked; settle(c, own); pend = pend.concat(mine);
      }
    }
    if (from < n) {
      let only = true; for (let k = from; k < n; k++) if (words[k].pos !== '부호') only = false;
      if (only && cl.length) cl[cl.length - 1].to = n;
      else { const c = seg('main', from, n); pend.forEach(f => { f.type = 'main'; }); const l = pend[pend.length - 1]; if (l && l.to === c.from && cl.indexOf(l) === cl.length - 2) { c.from = l.from; cl.splice(cl.length - 2, 1); } pend = []; }
    }
    pend.forEach(f => { f.type = 'main'; });
    if (!cl.some(c => c.type === 'main') && cl.length) cl[cl.length - 1].type = 'main';
    return cl;
  }

  /* ---------- phrases & roles ---------- */
  function phrasesEnglish(words, clause) {
    const ph = []; let i = clause.from;
    const op = words[i];                                    // "that" opening the clause is no part of a phrase, unless it is the subject
    if (op && (op.that === 'rel' || (/^(which|whom)$/i.test(op.t) && clause.type === 'relative')) && words[i + 1] && !isVerbEn(words[i + 1]) && words[i + 1].pos !== 'ADV') op.role = 'object';   // "the report that (which) the committee published"
    if (op && (op.that === 'comp' || (op.that === 'rel' && words[i + 1] && !isVerbEn(words[i + 1]) && words[i + 1].pos !== 'ADV'))) i++;
    if (op && /^(what|which|who|whom|whatever)$/i.test(op.t) && clause.type === 'noun' && words[i + 1] && /^(PRON|DET|NOUN|PROPN)$/.test(words[i + 1].pos)) { op.role = 'object'; ph.push({ type: 'NP', from: i, to: i + 1, role: 'object' }); i++; }
    const isN = p => p === 'NOUN' || p === 'PROPN' || p === 'PRON' || p === 'NUM';
    const verbYet = k => { for (let q = clause.from; q < k; q++) if (finiteEn(words, q)) return true; return false; };
    const nList = j => {
      for (;;) {
        let k = j; while (k < clause.to && (words[k].t === ',' || (words[k].pos === 'CCONJ' && /^(and|or)$/i.test(words[k].t)))) k++;
        if (k === j || k >= clause.to || !/^(NOUN|PROPN)$/.test(words[k].pos) || words[j].t === ',' && !words.slice(j, clause.to).some(x => x.pos === 'CCONJ')) return j;
        let e = k; while (e < clause.to && /^(NOUN|PROPN)$/.test(words[e].pos)) e++;
        if (verbYet(j) && e < clause.to && finiteEn(words, e)) return j;          // "… and the children played": a clause of its own
        j = e;
      }
    };
    // "almost as effective", "about 40% of the steel": adverbs that go with the adjective or number after them
    const advTo = i => { let q = i; while (q < clause.to && words[q].pos === 'ADV') q++; return q < clause.to && (words[q].pos === 'ADJ' || (words[q].pos === 'NUM' && /^(about|around|approximately|nearly|almost|over|under|roughly|only|just|some)$/i.test(words[q - 1].t))) && !/^(how|why|when|where|often|usually|always|sometimes|never|rarely|seldom|frequently|generally|typically|also|still|already|now|then)$/i.test(words[i].t); };
    // "small, clean, and surprisingly quiet", "faster and more comfortable": an adjective (an adverb before it may come) after "and" or a comma
    const adjOn = q => { if (words[q] && words[q].pos === 'CCONJ') q++; return !!words[q] && (words[q].pos === 'ADJ' || (words[q].pos === 'ADV' && !!words[q + 1] && words[q + 1].pos === 'ADJ')); };
    while (i < clause.to) {
      const p = words[i].pos; let j = i, type = null;
      if (/^(both|either|neither)$/i.test(words[i].t) && words[i + 1] && /^(DET|NOUN|PROPN|PRON|ADJ|NUM)$/.test(words[i + 1].pos) && words.slice(i + 2, clause.to + 8).some(x => /^(and|or|nor)$/i.test(x.t))) { i++; continue; }
      if (p === 'ADP') {
        j++; while (j < clause.to && (['DET', 'ADJ', 'NUM', 'ADV'].includes(words[j].pos) || ((words[j].pos === 'CCONJ' || words[j].t === ',') && words[j - 1].pos === 'ADJ' && words[j + 1] && words[j + 1].pos === 'ADJ'))) j++;
        while (j < clause.to && isN(words[j].pos)) j++;
        j = nList(j);
        type = 'PP';
      } else if (['DET', 'ADJ'].includes(p) || isN(p) || (p === 'ADV' && advTo(i))) {   // "statistically significant": the adverb goes with its adjective
        while (j < clause.to && (['DET', 'ADJ', 'NUM', 'ADV'].includes(words[j].pos) || ((words[j].pos === 'CCONJ' || words[j].t === ',') && j > i && (words[j - 1].pos === 'ADJ' || (words[j - 1].t === ',' && words[j].pos === 'CCONJ' && words[j - 2] && words[j - 2].pos === 'ADJ')) && adjOn(j + 1))) && !(words[j].pos === 'ADV' && !words[j + 1])) j++;   // "cognitive and social factors"
        const k = j; while (j < clause.to && isN(words[j].pos)) j++;
        if (j > k) j = nList(j);
        if (j === k) { j = Math.max(j, i + 1); type = (p === 'ADJ' || p === 'ADV') && !words.slice(i, j).some(x => x.pos === 'NUM') ? 'ADJP' : 'NP'; } else type = 'NP';
      } else if (p === 'AUX' || p === 'VERB' || p === 'PART' && words[i + 1] && words[i + 1].pos === 'VERB') {
        while (j < clause.to && ['AUX', 'VERB', 'PART', 'ADV'].includes(words[j].pos) && !(words[j].pos === 'ADV' && j > i && (j + 1 >= clause.to ? !!words[j + 1] : !['VERB', 'AUX'].includes(words[j + 1].pos)))) j++;
        type = 'VP';
      } else if (p === 'ADV') { while (j < clause.to && words[j].pos === 'ADV') j++; type = 'ADVP'; }
      else j++;
      if (j <= i) j = i + 1;
      if (type) ph.push({ type, from: i, to: j });
      i = j;
    }
    return ph;
  }
  function rolesEnglish(words, clause, phrases) {
    const inClause = phrases.filter(p => p.from >= clause.from && p.to <= clause.to);
    const vps = inClause.filter(p => p.type === 'VP');
    // the clause's own verb: finite, not "to read", not an opening "Having finished" / "Using"
    const fin = k => finiteEn(words, k) && !(/ing$/i.test(words[k].t) && !(words[k - 1] && words[k - 1].pos === 'AUX'));
    const vp = vps.find(p => { for (let k = p.from; k < p.to; k++) if (isVerbEn(words[k])) return fin(k); return false; }) || vps[0];
    const assign = (p, r) => { p.role = r; for (let k = p.from; k < p.to; k++) if (!words[k].role) words[k].role = r; };
    // "apples, oranges, and pears": the parts of a list share one role
    const listed = (a, b) => { if (b <= a) return false; for (let k = a; k < b; k++) if (words[k].t !== ',' && words[k].pos !== 'CCONJ') return false; return true; };
    if (vp) {
      // a noun right after a non-finite verb is that verb's object ("Methods for analyzing the text are …"), unless a comma closes the phrase first
      const owned = p => vps.some(v => v.to <= p.from && v.from < vp.from && !words.slice(v.to, p.from).some(w => w.t === ','));
      const before = inClause.filter(p => p.to <= vp.from && p.type === 'NP' && !owned(p));
      const lead = vps[0] !== vp && vps[0].from === inClause[0].from && /ing$/i.test(words[vps[0].from].t) && !words.slice(vps[0].to, vp.from).some(w => w.t === ',');
      if (!before.length && lead) inClause.filter(p => p.to <= vp.from).forEach(p => assign(p, 'subject'));   // "Understanding a text requires …": the gerund phrase is the subject
      vps.forEach(v => { if (!v.role) assign(v, 'predicate'); });   // "read, annotate, and summarize": every verb of the clause is a predicate
      if (before.length) {
        // a list of subjects has its "and"/"or" ("Trust, intimacy, and commitment"); a comma alone ends an opening phrase ("To read it, we …")
        let b = before.length - 1, conj = false; const chain = [before[b]];
        while (b > 0 && listed(before[b - 1].to, before[b].from)) { for (let k = before[b - 1].to; k < before[b].from; k++) if (words[k].pos === 'CCONJ') conj = true; chain.push(before[--b]); }
        (conj ? chain : chain.slice(0, 1)).forEach(p => assign(p, 'subject'));
      }
      // what follows each verb, up to the next one, is its object or complement
      vps.forEach((v, x) => {
        const end = x + 1 < vps.length ? vps[x + 1].from : clause.to;
        const vw = words.slice(v.from, v.to), vlem = vw.map(w => (w.lemma || w.t).toLowerCase());
        const copular = vlem.some(l => COPULA.has(l)) && !vw.some(w => w.pos === 'VERB' && !COPULA.has((w.lemma || '').toLowerCase()));
        const passive = vlem.some(l => COPULA.has(l)) && vw.some(w => /ed$|en$/.test(w.t) && w.pos === 'VERB' && !COPULA.has((w.lemma || w.t).toLowerCase()) && !COPULA.has(w.t.toLowerCase()));   // "seemed tired" is no passive
        let objs = 0, prev = null;
        inClause.filter(p => p.from >= v.to && p.to <= end).forEach(p => {
          if (p.role) { prev = p; return; }
          if (p.type === 'NP' || p.type === 'ADJP') {
            if (prev && prev.role && listed(prev.to, p.from)) assign(p, prev.role);
            else if (copular && !passive) assign(p, 'complement'); else if (p.type === 'ADJP') assign(p, vlem.some(l => LINK_ADJ.test(l)) && p.from === v.to ? 'complement' : 'adverbial'); else if (objs++ < 2) assign(p, 'object'); else assign(p, 'adverbial');   // "performed better", "makes our lives easier"
          } else if (p.type === 'PP' || p.type === 'ADVP') assign(p, 'adverbial');
          prev = p;
        });
      });
    }
    inClause.forEach(p => { if (!p.role) { if (p.type === 'PP' || p.type === 'ADVP') assign(p, 'adverbial'); else if (p.type === 'NP' && !vp) assign(p, 'subject'); } });
    /* a prepositional phrase that belongs to the noun before it is part of that noun phrase, not an adverbial:
       "the effect of the intervention", "questions about the role", "the book on the table" (inside the subject,
       before its verb). After an adjective complement it completes the adjective: "consistent with those", "as effective as …".
       Such a phrase takes the role of the phrase it belongs to; the words of a noun's phrase are its 관형어 under 한국어 기준 (mod). */
    const vpFrom = vp ? vp.from : clause.to;
    let last = null;
    inClause.forEach(p => {
      const prep = p.type === 'PP' ? words[p.from].t.toLowerCase() : '';
      if (p.to - p.from === 1 && words[p.from].pos === 'CCONJ') return;
      // "between motivation and academic achievement": a noun joined by "and" inside the phrase shares its role
      if (p.type === 'NP' && last && last.att === 'n' && p.from === last.to + 1 && words[last.to].pos === 'CCONJ' && p.role !== last.role) {
        p.role = last.role; p.att = 'n';
        for (let k = last.to; k < p.to; k++) { words[k].role = last.role; words[k].mod = true; }
        last = p; return;
      }
      if (p.type === 'PP' && last && last.to === p.from && last.role && last.role !== 'adverbial') {
        const noun = last.type === 'NP' || last.att === 'n', hn = words[last.to - 1].t.toLowerCase();
        const toNoun = noun && (NOUN_PREP.has(prep) || (N_PREP[prep] && N_PREP[prep].has(hn)) || (last.role === 'subject' && p.to <= vpFrom));
        const toAdj = last.role === 'complement' && (last.type === 'ADJP' || last.att) && ADJ_PREP.has(prep);
        if (toNoun || toAdj) {
          p.role = last.role; p.att = 'n';                                          // what follows may belong to this phrase's noun
          for (let k = p.from; k < p.to; k++) { words[k].role = last.role; if (toNoun) words[k].mod = true; }
          last = p; return;
        }
      }
      last = /^(NP|ADJP|PP)$/.test(p.type) ? p : null;
    });
    // "Why did the museum decide …?", "Can you …": an auxiliary alone, then the subject, then the main verb
    for (let q = 0; q + 2 < inClause.length; q++) {
      const a = inClause[q], s = inClause[q + 1], v = inClause[q + 2];
      if (a.type === 'VP' && words.slice(a.from, a.to).every(x => x.pos === 'AUX' || x.pos === 'PART') && s.type === 'NP' && s.from === a.to && v.type === 'VP' && v.from === s.to) {
        [a, v].forEach(x => { x.role = 'predicate'; for (let k = x.from; k < x.to; k++) words[k].role = 'predicate'; });
        s.role = 'subject'; for (let k = s.from; k < s.to; k++) words[k].role = 'subject';
      }
    }
    // "last week", "every morning", "this semester": a time noun phrase after the verb says when (or before it, set off by a comma)
    inClause.forEach(p => {
      if (p.type !== 'NP' || (p.from < vpFrom && !(words[p.to] && words[p.to].t === ',')) || p.att) return;
      const f = words[p.from].t.toLowerCase(), hn = words[p.to - 1].t.toLowerCase();
      if (p.to - p.from <= 3 && TIME_N.has(hn) && (/^(last|next|this|every|each|one|that|the following|previous)$/.test(f) || (/^(a|an)$/.test(f) && words[p.from - 1] && words[p.from - 1].pos === 'ADV'))) { p.role = 'adverbial'; for (let k = p.from; k < p.to; k++) words[k].role = 'adverbial'; }
    });
    for (let k = clause.from; k < clause.to; k++) {
      const w = words[k];
      if (w.pos === 'ADJ' && words[k + 1] && ['NOUN', 'PROPN'].includes(words[k + 1].pos)) w.mod = true;
      if (w.pos === 'DET') w.mod = true;
    }
  }
  const TIME_KO = set('처음 새벽 아침 저녁 오전 오후 이후 이전 현재 최근 당시 오늘날 지금 향후 당초 애초 평소 요즘 매년 매번 매일 매주 매달 한때 그간 종전 오늘 어제 내일 올해 지난해 작년 내년 그때 이때 나중 예전');
  const LIST_KO = set('및 또는 혹은 그리고 내지 또 이나 겸');
  const QUANT_KO = set('모두 다 전부 각각 둘다 모두들 각자');
  // a bare word that never runs on into the noun after it: 내일 비가 (내일 is when), 모색하는 데 (데 is where)
  const STOP_RUN = set('데 어제 오늘 내일 매일 매년 지금 요즘 이제');
  function rolesKorean(words, clause) {
    const phrases = [], pend = [];
    let subj = false, obj = false;
    const isBare = w => !!w.bare && /^(명사|수사|대명사)$/.test(w.pos);
    const nounish = w => /^(명사|수사|대명사|서술격)$/.test(w.pos);
    const add = (type, from, to, role) => {
      const p = { type, from, to, role };
      phrases.push(p);
      for (let x = from; x < to; x++) if (words[x].pos !== '부호') words[x].role = role;
      return p;
    };
    let k = clause.from;
    while (k < clause.to) {
      const w = words[k];
      if (w.pos === '부호' || w.pos === '접속사') { k++; continue; }
      let h = k;
      // 읽고 있다 · 할 수 있다: one predicate
      if ((w.conn && w.aux && !w.postp) || w.vp) {
        while (h + 1 < clause.to && words[h + 1].pos !== '부호' && ((words[h].conn && words[h].aux) || words[h].vp)) h++;
        if (h > k) { add('VP', k, h + 1, 'predicate'); k = h + 1; continue; }
      }
      // 사회 연결망 이론은: bare nouns run on to the head that carries the particle
      while (h + 1 < clause.to && isBare(words[h]) && !words[h].gen && (!TEMP_KO.has(words[h].t) || /^(주|날|해|달|번|학기|시간|단계|세대)/.test(words[h + 1].t)) && !STOP_RUN.has(words[h].t) && nounish(words[h + 1])) h++;
      if (h + 1 < clause.to && words[h + 1].jtok) h++;                                            // AI 에: the 조사 set apart gives the role
      const head = words[h];
      let r = null, type = 'NP';
      if (head.gen) r = 'modifier';
      else       if (head.josa) {
        const j = head.jk, nx = words[h + 1];
        if (j === 's') r = nx && /^(되|된|될|됐|아니|아닌)/.test(nx.t) ? 'complement' : 'subject';
        else if (j === 't') r = /^(은|는|이란|란|께서는|만은)$/.test(head.josa) ? 'subject' : 'adverbial';
        else if (j === 'o') r = 'object';
        else if (j === 'g') r = 'modifier';
        else if (j === 'c') r = 'pend';
        else if (j === 'x') r = !subj ? 'subject' : !obj ? 'object' : 'adverbial';
        else { r = 'adverbial'; type = 'PP'; }
        if (r === 'subject') subj = true; else if (r === 'object') obj = true;
      } else if (head.final || head.pos === '서술격' || head.conn || head.pos === '동사' || head.pos === '형용사') {
        r = head.conn && head.aux ? 'adverbial' : 'predicate'; type = r === 'predicate' ? 'VP' : 'PP';
      } else if (head.pos === '부사' || (isBare(head) && (TEMP_KO.has(head.t) || head.t === '데' || (h === k && TIME_KO.has(head.t))))) { r = 'adverbial'; type = 'ADVP'; }   // 매우 · 처음 · 최근
      else if (head.pos === '관형사' || head.pos === '관형형') { r = 'modifier'; type = 'ADJP'; }
      else if (isBare(head)) {
        // 설문, 면담, 일지를 · 어휘, 문법 및 담화를: a listed noun takes the role of the noun that closes the list
        const nx = words[h + 1], pq = words[k - 1];
        // 새벽 네 시, …: a time told with a number, set off by a comma, says when
        if (nx && nx.t === ',' && /^(시|분|초|년|월|일|주|해|무렵|즈음|쯤)$/.test(head.t) && pq && /^(관형사|수사)$/.test(pq.pos)) { r = 'adverbial'; type = 'ADVP'; }
        else if (nx && (nx.t === ',' || nx.t === '·' || (nx.pos === '접속사' && LIST_KO.has(nx.t)))) r = 'pend';
        else if (nx && QUANT_KO.has(nx.t) && !subj) { r = 'subject'; subj = true; }      // 교사와 학생 모두: the subject without its particle
        else if (nx && (nx.t === '없이' || (nx.pos === '관형형' && nx.aj && !nx.aux))) r = 'subject';                  // 예고 없이, 주의 깊은 관여: 이/가 left out
        else if (nx && !obj && !nx.aj && (nx.pos === '동사' || (nx.conn && nx.pos !== '서술격')) && !/^(되|하)/.test(nx.t)) { r = 'object'; obj = true; }      // 소리 내어
        else if (pend.length) r = 'pend';                                                  // 형태론과 통사론 그리고 …
      }
      const p = add(type, k, h + 1, r === 'pend' ? null : r);
      // 신뢰도와 타당도가: the role of the noun it is joined to. 영어와 마찬가지로: nothing to join, an adverbial
      if (r === 'pend') pend.push(p); else if (pend.length && type !== 'ADJP') { const rr = type === 'NP' && r ? r : 'adverbial'; pend.forEach(q => { q.role = rr; for (let x = q.from; x < q.to; x++) if (words[x].pos !== '부호') words[x].role = rr; }); pend.length = 0; }
      k = h + 1;
    }
    pend.forEach(q => { q.role = 'adverbial'; for (let x = q.from; x < q.to; x++) if (words[x].pos !== '부호') words[x].role = 'adverbial'; });   // 타인과 맺는
    return phrases;
  }

  /* ---------- sentence analysis ---------- */
  function analyzeSentence(text, langHint, ctx) {
    const lang = langHint || detectLang(text);
    let words = lang === 'ko' ? tagKorean(text, ctx) : tagEnglish(text), clauses, phrases = [];
    const parse = whole => {
      clauses = whole ? [{ type: 'main', from: 0, to: words.length }] : lang === 'ko' ? clausesKorean(words) : clausesEnglish(words);
      clauses.forEach(c => {
        if (lang === 'ko') phrases = phrases.concat(rolesKorean(words, c));
        else { const p = phrasesEnglish(words, c); rolesEnglish(words, c, p); phrases = phrases.concat(p); for (let k = c.from; k < c.to - 1; k++) if (!words[k].role && /^(both|either|neither)$/i.test(words[k].t)) words[k].role = words[k + 1].role; }
      });
    };
    // a sentence the rules trip over is read again as one clause, so one odd sentence never stops the whole document
    try { parse(false); }
    catch (e) {
      console.warn('LinguaVec: sentence read as one clause after an error —', e && e.message, text.slice(0, 80));
      words = lang === 'ko' ? tagKorean(text, ctx) : tagEnglish(text); phrases = [];
      try { parse(true); } catch (e2) { clauses = [{ type: 'main', from: 0, to: words.length }]; phrases = []; }
    }
    // remember whether each token had whitespace before it in the original text
    let cur = 0;
    words.forEach(w => {
      const at = text.indexOf(w.t, cur);
      if (at >= 0) { w.sp = /\s/.test(text.slice(cur, at)) || (cur > 0 && /\s/.test(text[at - 1] || '')); cur = at + w.t.length; }
      else w.sp = true;
    });
    words.forEach((w, i) => { w.i = i; w.cls = clauses.findIndex(c => i >= c.from && i < c.to); if (lang === 'en' && !w.m) w.m = morphEnglish(w); });
    return { text, lang, words, clauses, phrases, pattern: patternOf(words, clauses) };
  }
  const ROLE_ABBR = { subject: 'S', predicate: 'V', object: 'O', complement: 'C', adverbial: 'A' };
  function patternOf(words, clauses) {
    return clauses.map(c => {
      const seq = []; for (let k = c.from; k < c.to; k++) { const r = words[k].role; const a = ROLE_ABBR[r]; if (a && seq[seq.length - 1] !== a) seq.push(a); }
      return seq.join('-');
    });
  }

  /* ---------- precise analysis (정밀분석): a model's reading laid over the same tokens ----------
     r = { w: [[pos, lemma, "piece/TAG piece/TAG"] | null …], c: [[type, from, to] …] | null, p: [[type, role, from, to] …] | null }
     with inclusive indices, as checked by backend/ai.js. The token list never changes, so highlights, notes and the
     reader's selection keep their words. The built-in analysis stays in s.base and comes back with restore(). */
  const TAG_KO = { NNG: '명사', NNP: '고유명사', NNB: '의존명사', NP: '대명사', NR: '수사', VV: '동사', VA: '형용사', VX: '보조용언', VCP: '서술격조사', VCN: '부정지정사', MM: '관형사', MAG: '부사', MAJ: '접속부사', IC: '감탄사',
    JKS: '주격조사', JKC: '보격조사', JKG: '관형격조사', JKO: '목적격조사', JKB: '부사격조사', JKV: '호격조사', JKQ: '인용격조사', JX: '보조사', JC: '접속조사',
    EP: '선어말어미', EF: '종결어미', EC: '연결어미', ETN: '명사형어미', ETM: '관형사형어미', XPN: '접두사', XSN: '접미사', XSV: '접미사', XSA: '접미사', XR: '어근',
    SF: '부호', SP: '부호', SS: '부호', SE: '부호', SO: '부호', SW: '기호', SL: '외국어', SH: '한자', SN: '숫자' };
  const TAG_EN = { PRE: '접두', ROOT: '어근', SUF: '접미', INFL: '굴절' };
  const ROLE_OF = { S: 'subject', V: 'predicate', O: 'object', C: 'complement', A: 'adverbial', M: 'modifier' };
  function morphsOf(token, str, ko) {
    if (!str) return null;
    const out = []; let joined = '';
    for (const part of String(str).trim().split(/\s+/)) {
      const at = part.lastIndexOf('/'); if (at < 1) return null;
      const t = part.slice(0, at), names = part.slice(at + 1).split('+').map(g => (ko ? TAG_KO[g] : TAG_EN[g]) || g);
      // p drives the colour category (조사, …어미); l is the full label shown under the word when it says more
      let p = names[0]; if (ko && /조사$/.test(p)) p = '조사';
      out.push(names.length > 1 || p !== names[0] ? { t, p, l: names.join('+') } : { t, p });
      joined += t;
    }
    return joined === token && out.length ? out : null;
  }
  function refine(s, r) {
    if (!s || !r || !Array.isArray(r.w)) return false;
    const base = s.base || { words: s.words, clauses: s.clauses, phrases: s.phrases, pattern: s.pattern };
    const n = base.words.length;
    if (r.w.length !== n) return false;
    const ko = s.lang === 'ko', punct = w => w.pos === 'PUNCT' || w.pos === '부호';
    const words = base.words.map((b, i) => {
      const w = Object.assign({}, b); delete w.role; delete w.mod;
      const x = r.w[i];
      if (x && !punct(b)) {
        if (x[0]) w.pos = x[0];
        if (x[1]) w.lemma = x[1];
        w.m = morphsOf(b.t, x[2], ko) || (ko ? (w.pos !== b.pos ? [{ t: b.t, p: w.pos }] : b.m) : morphEnglish(w));
      }
      return w;
    });
    const inside = (a, b) => a >= 0 && b > a && b <= n;
    const clauses = Array.isArray(r.c) && r.c.every(c => inside(c[1], c[2] + 1)) ? r.c.map(c => ({ type: c[0], from: c[1], to: c[2] + 1 })) : base.clauses.map(c => Object.assign({}, c));
    let phrases;
    if (Array.isArray(r.p) && r.p.every(p => inside(p[2], p[3] + 1))) {
      phrases = r.p.map(p => ({ type: p[0], role: ROLE_OF[p[1]] || null, from: p[2], to: p[3] + 1 }));
      phrases.forEach(p => { if (p.role) for (let k = p.from; k < p.to; k++) if (!punct(words[k])) words[k].role = p.role; });
    } else {
      phrases = base.phrases.map(p => Object.assign({}, p));
      base.words.forEach((b, i) => { if (b.role) words[i].role = b.role; });
    }
    words.forEach((w, i) => { w.i = i; w.cls = clauses.findIndex(c => i >= c.from && i < c.to); });
    s.base = base; s.words = words; s.clauses = clauses; s.phrases = phrases; s.pattern = patternOf(words, clauses); s.px = true;
    return true;
  }
  function restore(s) {
    if (!s || !s.base) return;
    s.words = s.base.words; s.clauses = s.base.clauses; s.phrases = s.base.phrases; s.pattern = s.base.pattern; delete s.px;
  }
  const SUFFIX_EN = [['ization', 'n.접미'], ['ation', 'n.접미'], ['ment', 'n.접미'], ['ness', 'n.접미'], ['ity', 'n.접미'], ['ing', '굴절'], ['ed', '굴절'], ['ly', 'adv.접미'], ['ous', 'adj.접미'], ['ive', 'adj.접미'], ['able', 'adj.접미'], ['ful', 'adj.접미'], ['less', 'adj.접미'], ['er', '접미'], ['es', '굴절'], ['s', '굴절']];
  const PREFIX_EN = ['un', 're', 'pre', 'dis', 'mis', 'non', 'over', 'under', 'inter', 'trans', 'sub', 'super', 'anti', 'semi', 'multi'];
  const POS_SHORT = { NOUN: '명사', PROPN: '고유명사', VERB: '동사', AUX: '조동사', ADJ: '형용사', ADV: '부사', ADP: '전치사', DET: '한정사', PRON: '대명사', CCONJ: '접속사', SCONJ: '접속사', PART: '불변화사', NUM: '수사', INTJ: '감탄사', PUNCT: '부호' };
  function morphEnglish(w) {
    const whole = [{ t: w.t, p: POS_SHORT[w.pos] || w.pos }];
    if (!['NOUN', 'VERB', 'ADJ', 'ADV', 'AUX'].includes(w.pos) || w.t.length < 4) return whole;
    const lower = w.t.toLowerCase(), lem = (w.lemma || lower).toLowerCase();
    let stem = w.t, parts = [];
    // inflection: compare with lemma (studies→study+ies, examined→examin+ed)
    if (lem !== lower) {
      let c = 0; while (c < lower.length && lower[c] === lem[c]) c++;
      if (c >= 3 && c < lower.length && lower.length - c <= 4) { stem = w.t.slice(0, c); parts.unshift({ t: w.t.slice(c), p: '굴절' }); }
    }
    // derivation: only clear, long suffixes
    if (stem.length >= 7) {
      const suf = SUFFIX_EN.find(([x]) => x.length >= 3 && stem.toLowerCase().endsWith(x) && stem.length - x.length >= 3);
      if (suf) { parts.unshift({ t: stem.slice(-suf[0].length), p: suf[1] }); stem = stem.slice(0, -suf[0].length); }
    }
    const pre = PREFIX_EN.find(p => p.length >= 3 && stem.toLowerCase().startsWith(p) && stem.length - p.length >= 4) || (/^(un|dis|non|mis)/.test(stem.toLowerCase()) && stem.length >= 7 ? stem.toLowerCase().match(/^(un|dis|non|mis)/)[1] : null);
    if (pre) { parts.unshift({ t: stem.slice(pre.length), p: '어근' }); parts.unshift({ t: stem.slice(0, pre.length), p: '접두' }); }
    else parts.unshift({ t: stem, p: '어근' });
    return parts.length > 1 ? parts : whole;
  }

  /* ---------- document ---------- */
  const STOP_EN = new Set((EN.DET.join(' ') + ' ' + EN.PRON.join(' ') + ' ' + EN.ADP.join(' ') + ' ' + EN.AUX.join(' ') + ' and or but not so as it this that there here then than also very can just').split(' '));
  function contentKeys(a) {
    return a.words.filter(w => a.lang === 'ko' ? /명사|동사|형용사/.test(w.pos) && (w.lemma || '').length > 1
      : ['NOUN', 'PROPN', 'VERB', 'ADJ', 'ADV'].includes(w.pos) && !STOP_EN.has((w.lemma || '').toLowerCase()) && (w.lemma || '').length > 2)
      .map(w => (w.lemma || w.t).toLowerCase());
  }
  /* figs (optional): figures and tables from a PDF import. Their captions, table cells and table notes are text like
     any other: each becomes sentences in the reading order, analysed the same way. Body sentences are numbered
     s0, s1, …; figure text t0, t1, … so notes made on the body keep their place when tables are re-read. */
  const HAS_LETTER = /[A-Za-zÀ-ɏͰ-ϿЀ-ӿ぀-ヿ㐀-鿿가-힯]/;
  function buildDocument(raw, meta, figs) {
    const paras = paragraphs(raw);
    const doc = { meta: Object.assign({ title: '제목 없음', created: new Date().toISOString() }, meta || {}), lang: detectLang(raw), paragraphs: [], sentences: [] };
    let nb = 0, nf = 0;
    const ctx = koCtx(String(raw || ''));                 // nouns this document marks itself: see the Korean section
    const add = (text, pi, extra) => {
      const a = analyzeSentence(text, detectLang(text), ctx);
      a.id = extra ? 't' + nf++ : 's' + nb++; a.p = pi; a.heading = false;
      if (extra) Object.assign(a, extra);
      doc.sentences.push(a); return a.id;
    };
    const split = t => { t = String(t || '').replace(/\s+/g, ' ').trim(); if (!t || !HAS_LETTER.test(t)) return []; const s = sentences(t);
      if (s.length > 1 && /^(Note|Notes|Source|Sources|주|출처|자료)\s*[.:]?$/i.test(s[0].trim())) s.splice(0, 2, s[0] + ' ' + s[1]);   // "Note." belongs to its note
      return s.length ? s : [t]; };
    paras.forEach((p, pi) => {
      if (p.fig) {
        const f = figs && figs[p.fig], para = { id: 'p' + pi, fig: p.fig, heading: false, sids: [], cap: [], note: [], cells: {} };
        if (f) {
          const cap = String(f.caption || '').replace(/^\s*[<\[〈【(]?\s*(Figure|FIGURE|Fig\.?|FIG\.?|Table|TABLE|Tab\.|Chart|Scheme|Plate|그림|도표|사진|표)\s*[A-Z]?[\dIVXL]+(?:[.\-]\d+)*[a-z]?\s*[>\]〉】)]?\s*[.:|—–\-]?\s*/, '');
          split(cap).forEach(s => para.cap.push(add(s, pi, { fig: p.fig, part: 'cap' })));
          if (f.table && Array.isArray(f.table.rows)) f.table.rows.forEach((row, r) => (row || []).forEach((c, k) => {
            if (!c || !c.t) return;
            const ids = split(c.t).map(s => add(s, pi, { fig: p.fig, part: 'cell', cell: r + ',' + k, frag: true }));
            if (ids.length) para.cells[r + ',' + k] = ids;
          }));
          if (f.table && f.table.note) split(f.table.note).forEach(s => para.note.push(add(s, pi, { fig: p.fig, part: 'note' })));
        }
        para.sids = [...para.cap, ...Object.values(para.cells).flat(), ...para.note];
        doc.paragraphs.push(para); return;
      }
      const sents = p.heading ? [p.text] : sentences(p.text);
      const ids = [];
      sents.forEach(s => {
        const id = add(s, pi); doc.sentences[doc.sentences.length - 1].heading = p.heading; ids.push(id);
      });
      doc.paragraphs.push({ id: 'p' + pi, heading: p.heading, sids: ids });
    });
    vectorize(doc);
    return doc;
  }
  function vectorize(doc) {
    const df = new Map(), N = doc.sentences.length || 1;
    doc.sentences.forEach(s => { s.keys = contentKeys(s); new Set(s.keys).forEach(k => df.set(k, (df.get(k) || 0) + 1)); });
    doc.sentences.forEach(s => {
      const tf = new Map(); s.keys.forEach(k => tf.set(k, (tf.get(k) || 0) + 1));
      const v = {}; let norm = 0;
      tf.forEach((c, k) => { const x = c * Math.log(1 + N / df.get(k)); v[k] = x; norm += x * x; });
      s.vec = v; s.norm = Math.sqrt(norm) || 1;
    });
    doc.df = Object.fromEntries(df);
  }
  function similarity(a, b) {
    let d = 0; for (const k in a.vec) if (b.vec[k]) d += a.vec[k] * b.vec[k];
    return d / (a.norm * b.norm);
  }
  function stats(doc) {
    const words = doc.sentences.flatMap(s => s.words.filter(w => w.pos !== 'PUNCT' && w.pos !== '부호'));
    const freq = new Map(); doc.sentences.forEach(s => s.keys.forEach(k => freq.set(k, (freq.get(k) || 0) + 1)));
    const lens = doc.sentences.filter(s => !s.heading && !s.frag).map(s => s.words.filter(w => w.pos !== 'PUNCT' && w.pos !== '부호').length);
    const posCount = {}; words.forEach(w => posCount[w.pos] = (posCount[w.pos] || 0) + 1);
    const syll = w => Math.max(1, (w.toLowerCase().match(/[aeiouy]+/g) || []).length - (/e$/.test(w) ? 1 : 0));
    const avg = lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0;
    let flesch = null;
    if (doc.lang === 'en' && words.length) flesch = 206.835 - 1.015 * avg - 84.6 * (words.reduce((a, w) => a + syll(w.t), 0) / words.length);
    return {
      paragraphs: doc.paragraphs.filter(p => !p.fig).length, figures: doc.paragraphs.filter(p => p.fig).length, sentences: doc.sentences.length, words: words.length,
      unique: new Set(words.map(w => (w.lemma || w.t).toLowerCase())).size, avgLen: avg,
      longest: Math.max(0, ...lens), flesch, posCount,
      top: [...freq.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14),
      complex: doc.sentences.filter(s => s.clauses.length >= 3).length,
    };
  }

  G.LVEngine = { version: '1.2.0', detectLang, normalize, paragraphs, sentences, analyzeSentence, buildDocument, similarity, stats, refine, restore };
});
