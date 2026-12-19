/* LinguaVec Web — frontend/page.js
 * The page itself: the markup both editions show. The artifact (claude.ai) and the web edition (Apps Script)
 * load the same files through frontend/boot.js, so this is the only place the layout is written down.
 * It runs before every other script and puts the markup into <body>.
 */
LV_FILE('frontend/page.js', function (G) {
  'use strict';
  const LV = G.LV = G.LV || {};
  const FONTS = 'https://fonts.googleapis.com/css2?family=Gaegu:wght@400;700&family=IBM+Plex+Sans+KR:wght@400;500;600&family=Noto+Serif+KR:wght@400;600&display=swap';
  LV.PAGE = String.raw`
<header class="top">
  <button class="ic" id="btnLib" aria-label="문서함 열고 닫기" title="문서함 열고 닫기 ( [ )">☰</button>
  <div class="brand"><svg class="lv-mark" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="lvMarkG" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E0284F"/><stop offset="1" stop-color="#A10D35"/></linearGradient></defs><rect width="64" height="64" rx="14.4" fill="url(#lvMarkG)"/><path d="M15 17v30h13M32 17l8.5 30L49 17" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg><b>LinguaVec</b><span>Web</span></div>
  <input id="docTitle" class="doc-title" value="" placeholder="문서 제목" aria-label="문서 제목">
  <div class="status" id="status">
    <span class="chip" id="stAi" title="Claude 분석·번역"><i></i>Claude</span>
    <span class="chip" id="stDrive" title="Google Drive 폴더"><i></i>Drive</span>
  </div>
  <div class="top-actions">
    <button class="btn ghost" id="btnOpen" title="파일 열기 (Ctrl+O)">열기</button>
    <button class="btn primary" id="btnSave" title="Google Drive에 저장 (Ctrl+S)">Drive에 저장</button>
    <button class="btn ghost" id="btnView" aria-haspopup="dialog" aria-expanded="false" title="화면 구성과 배색">화면 ▾</button>
    <div class="menu view" id="viewMenu" hidden>
      <h4>화면 구성</h4>
      <label class="sw"><input type="checkbox" data-ui="lib"><span>문서함</span><kbd>[</kbd></label>
      <label class="sw"><input type="checkbox" data-ui="side"><span>분석 · 보기 · 표시</span><kbd>L</kbd></label>
      <label class="sw"><input type="checkbox" data-ui="tools"><span>읽기 도구 막대</span><kbd>\</kbd></label>
      <label class="sw"><input type="checkbox" data-ui="insp"><span>분석 패널</span><kbd>]</kbd></label>
      <label class="sw"><input type="checkbox" data-ui="full"><span>전체화면 — 본문과 필기 도구만</span><kbd>Z</kbd></label>
      <h4>배색</h4>
      <div class="modes" id="modes" role="radiogroup" aria-label="배색">
        <button role="radio" data-m="white"><i class="pv pv-white"></i><b>흰 바탕 (기본)</b><small>흰 배경에 검은 글자</small></button>
        <button role="radio" data-m="base"><i class="pv pv-base"></i><b>청록 책상</b><small>차분한 청록 배경</small></button>
        <button role="radio" data-m="contrast"><i class="pv pv-contrast"></i><b>고대비</b><small>또렷한 흑백, 진한 색</small></button>
        <button role="radio" data-m="sepia"><i class="pv pv-sepia"></i><b>편안한 종이</b><small>눈부심 적은 미색</small></button>
      </div>
    </div>
    <button class="btn ghost" id="btnMore" aria-haspopup="menu" title="더 보기">⋯</button>
    <div class="menu" id="moreMenu" role="menu" hidden>
      <button role="menuitem" data-act="dlProj">LinguaVec 파일(.lv) 내려받기</button>
      <button role="menuitem" data-act="saveNotes">노트를 Drive에 PDF로 저장</button>
      <button role="menuitem" data-act="dlNotes">노트 내려받기 (PDF)</button>
      <button role="menuitem" data-act="copyNotes">노트 복사</button>
      <button role="menuitem" data-act="paste">텍스트 붙여넣기로 새 문서</button>
      <button role="menuitem" data-act="homeAdd" hidden>홈 화면에 추가 — LV 아이콘으로</button>
      <button role="menuitem" data-act="help">단축키 보기</button>
    </div>
  </div>
</header>

<nav class="toolbar" aria-label="읽기 도구">
  <button class="tb side-tg" id="tgSide" aria-controls="side" aria-expanded="true" title="분석 · 보기 · 표시 패널 열고 닫기 (L)"><span class="tb-l"><svg class="gi" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2" width="13" height="12" rx="2.4" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M6.2 2.6v10.8" stroke="currentColor" stroke-width="1.5"/><path d="M3 5h1.7M3 7.2h1.7M3 9.4h1.7" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>분석 · 보기 · 표시</span><span class="tb-v" id="vSide"></span></button>
  <button class="tb" id="hTools" data-pop="read" aria-haspopup="dialog" aria-expanded="false" title="읽기 — 페이지 넘김 · 집중 · 번역 병기 · 그림·표 · 소리 내어 읽기 · 본문 글자 크기 (B · F · T · G · R)"><span class="tb-l"><svg class="gi" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 4.2C6.6 3 4.6 2.6 2 2.8v9.6c2.6-.2 4.6.2 6 1.4 1.4-1.2 3.4-1.6 6-1.4V2.8c-2.6-.2-4.6.2-6 1.4Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M8 4.2v9.6" stroke="currentColor" stroke-width="1.5"/></svg>읽기<svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg></span><span class="tb-v" id="vRead"></span></button>
  <button class="ins-tg" id="tgInsp" aria-pressed="false" title="분석 패널 열고 닫기 ( ] )"><svg viewBox="0 0 18 14" aria-hidden="true"><rect x="1" y="1" width="16" height="12" rx="2.6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M11.4 1.6v10.8" stroke="currentColor" stroke-width="1.5"/><path d="M13.3 4.4h1.6M13.3 6.6h1.6M13.3 8.8h1.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg><span>분석 패널</span></button>
  <button class="ic fold" id="foldTools" title="도구 막대 접기 ( \ )" aria-label="도구 막대 접기"><span class="only-narrow">접기</span>▴</button>
</nav>
<div class="pop" id="pop" role="dialog" aria-labelledby="popTitle" hidden><i class="pop-ar" aria-hidden="true"></i><div class="pop-b" id="popBody"></div></div>

<div class="shell">
  <aside class="lib" id="lib" aria-label="문서함">
    <div class="lib-h"><h2>문서함</h2><span><button class="ic" id="btnRefresh" title="새로고침" aria-label="Drive 목록 새로고침">↻</button><button class="ic" id="foldLib" title="문서함 접기 ( [ )" aria-label="문서함 접기">«</button></span></div>
    <a class="folder" id="folderLink" target="_blank" rel="noopener">Google Drive 폴더 열기 ↗</a>
    <div id="driveList" class="flist"><p class="muted">Drive 목록을 불러오는 중…</p></div>
    <div class="lib-local">
      <label class="drop" id="drop">
        <input type="file" id="fileIn" accept=".lv,.txt,.md,.pdf,.json,text/plain,application/pdf" hidden>
        <b>내 컴퓨터에서 열기</b><span>LV · PDF · TXT · MD<br>여기로 끌어다 놓아도 됩니다</span>
      </label>
      <button class="btn ghost wide" id="btnPaste">텍스트 붙여넣기</button>
      <button class="btn ghost wide" id="btnSample">예제 논문 열기</button>
    </div>
  </aside>
  <!-- 분석 · 보기 · 표시: cards that fold open in place, several at once; 보기 and 표시 work together, so they are one group -->
  <aside class="side" id="side" aria-label="분석 · 보기 · 표시">
    <div class="side-h"><h2>분석 · 보기 · 표시</h2><span><button class="side-all" id="sideAll" type="button">모두 펼치기</button><button class="ic" id="foldSide" type="button" title="패널 닫기 (L)" aria-label="분석 · 보기 · 표시 패널 닫기">«</button></span></div>
    <section class="sx" data-sx="unit">
      <button class="sx-h" id="hUnit" data-sx="unit" type="button" aria-expanded="false" aria-controls="sxUnit" title="분석 — 단위 · 의미 유사도 · 분석 방식 (숫자 1–7 · M)"><svg class="gi" viewBox="0 0 16 16" aria-hidden="true"><rect x="2" y="2.5" width="12" height="3" rx="1"/><rect x="2" y="7" width="8" height="3" rx="1"/><rect x="2" y="11.5" width="5" height="2.5" rx="1"/></svg><span class="sx-t"><b>분석</b><small>단위 · 의미 유사도 · 정밀분석</small></span><svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg><span class="tb-v sx-v" id="vUnit"></span></button>
      <div class="sx-b" id="sxUnit" role="region" aria-labelledby="hUnit" hidden></div>
    </section>
    <div class="sx-grp" role="group" aria-label="보기와 표시 — 함께 움직이는 메뉴">
      <button class="sx-link" id="sxLink" type="button" aria-pressed="false" title="보기와 표시를 함께 펼치고 접기"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.6 9.4 9.4 6.6M7.3 4.4l1.2-1.2a2.6 2.6 0 0 1 3.7 3.7L11 8.1M8.7 11.6l-1.2 1.2a2.6 2.6 0 0 1-3.7-3.7L5 7.9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg><span><b>보기 → 표시</b><small>보기에서 고른 범주를 표시에서 꾸밉니다</small></span><em>함께 펼치기</em></button>
      <section class="sx" data-sx="color">
        <button class="sx-h" id="hColor" data-sx="color" type="button" aria-expanded="false" aria-controls="sxColor" title="보기 — 품사 · 문장성분(성분 · 구 · 절) · 한국어 · 영어 기준 · 구문 겹쳐 보기 (C · Y)"><svg class="gi" viewBox="0 0 16 16" aria-hidden="true"><circle cx="5.5" cy="6" r="3.2"/><circle cx="10.5" cy="6" r="3.2" opacity=".7"/><circle cx="8" cy="10.3" r="3.2" opacity=".45"/></svg><span class="sx-t"><b>보기</b><small>품사 · 문장성분 · 문법 기준 · 구문 겹쳐 보기</small></span><svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg><span class="tb-v sx-v" id="vColor"></span></button>
        <div class="sx-b" id="sxColor" role="region" aria-labelledby="hColor" hidden></div>
      </section>
      <section class="sx" data-sx="fx">
        <button class="sx-h" id="hFx" data-sx="fx" type="button" aria-expanded="false" aria-controls="sxFx" title="표시 — 하이라이트 색 · 글자색 · 글자 크기 · 글씨체 · 굵게 · 밑줄 · 기울임"><svg class="gi" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 13 5.6 3h.8L10 13M3.3 9.6h5.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12.6" cy="11" r="2.2"/></svg><span class="sx-t"><b>표시</b><small>하이라이트 · 글자색 · 크기 · 글씨체 · 강조</small></span><svg class="chev" viewBox="0 0 10 6" aria-hidden="true"><path d="M1 1l4 4 4-4"/></svg><span class="tb-v sx-v" id="vFx"></span></button>
        <div class="sx-b" id="sxFx" role="region" aria-labelledby="hFx" hidden></div>
      </section>
    </div>
  </aside>
  <div class="side-scrim" id="sideScrim" hidden></div>

  <main class="reader-wrap" id="readerWrap">
    <div class="legend" id="legend"></div>
    <article class="paper" id="reader" tabindex="0" aria-label="본문"></article>
  </main>

  <aside class="insp min" id="insp" aria-label="분석 패널">
    <div class="tabs" role="tablist">
      <div class="tabseg"><button role="tab" data-t="analysis" aria-selected="true">분석</button>
      <button role="tab" data-t="translate">번역</button>
      <button role="tab" data-t="stats">통계</button></div>
      <button class="ic fold" id="foldInsp" title="분석 패널 닫기 ( ] )" aria-label="분석 패널 닫기">»</button>
    </div>
    <section class="pane" id="pane-analysis"></section>
    <section class="pane" id="pane-translate" hidden></section>
    <section class="pane" id="pane-stats" hidden></section>
  </aside>
</div>

<div class="dlg" id="dlg" hidden role="dialog" aria-modal="true">
  <div class="dlg-box">
    <h3 id="dlgTitle"></h3>
    <div id="dlgBody"></div>
    <div class="dlg-act" id="dlgAct"></div>
  </div>
</div>
<div class="toast" id="toast" role="status" aria-live="polite"></div>
`;
  LV.mount = function () {
    if (document.getElementById('reader')) return;
    const wait = document.getElementById('lvLoad'); if (wait) wait.remove();   // the web edition's "opening…" line
    const root = document.documentElement;
    if (!root.lang) root.lang = 'ko';
    if (!root.dataset.mode) root.dataset.mode = 'white';
    if (!document.querySelector('link[href*="fonts.googleapis.com/css2"]')) {
      const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = FONTS; document.head.appendChild(l);
    }
    // the crimson LV icon for the tab, the home screen and the phone's status bar (the web edition's page has none of its own)
    // the artifact uses its own icons; the web edition and its kept copy use the short address's
    const base = (LV.boot && !LV.boot.web && LV.boot.base) || LV.SHORT || 'https://omnianomino.github.io/linguavec/';
    const tag = (sel, html) => { if (!document.head.querySelector(sel)) document.head.insertAdjacentHTML('beforeend', html); };
    tag('link[rel~="icon"]', `<link rel="icon" type="image/svg+xml" href="${base}assets/icon.svg"><link rel="icon" type="image/png" sizes="32x32" href="${base}assets/icon-32.png">`);
    tag('link[rel="apple-touch-icon"]', `<link rel="apple-touch-icon" href="${base}assets/icon-180.png">`);
    tag('meta[name="theme-color"]', '<meta name="theme-color" content="#B5173F">');
    document.body.insertAdjacentHTML('afterbegin', LV.PAGE);
  };
  LV.mount();
});
