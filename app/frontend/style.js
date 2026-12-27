/* LinguaVec Web — frontend/style.js
 * The app's stylesheet, kept as a script so that both editions get it the same way and the web edition's page
 * can hold its text for the kept copy (see frontend/boot.js). Everything between the two backticks is plain CSS;
 * write it as CSS. Two things to avoid inside it: a backtick, and a dollar sign followed by a brace.
 */
LV_FILE('frontend/style.js', function () {
  'use strict';
  const css = String.raw`
/*
VOICE   calm, scholarly, a reading desk that never shouts over the text
IDEA    an interlinear-glossed manuscript: the paper page sits on a deep teal desk, analysis lives in the margin
PICTURE the page itself — words carry POS/role colour bands and tiny interlinear labels
COLOUR  desk teal #14475c dominant, paper white support, coral pen #e45c44 accent; POS palette from LinguaVec presets
TYPE    Noto Serif KR for the text being read, IBM Plex Sans KR for every tool
LAYOUT  library | page | inspector; under 900px the library slides in and the inspector stacks below
*/
:root{color-scheme:light dark;
  --desk:light-dark(#14475c,#0b1c23);--desk2:light-dark(#0f3a4b,#081419);
  --paper:light-dark(#ffffff,#132229);--panel:light-dark(#f4f7f8,#0f1c22);--line:light-dark(#d9e2e6,#24363e);
  --ink:light-dark(#14202a,#e3ecef);--mute:light-dark(#5d6f78,#93a6ae);--acc:#e45c44;--acc-ink:#fff;--sel:light-dark(#fff3b0,#5a4c10);
  --focus:light-dark(#0b6f86,#64c6db);
  --c-noun:light-dark(#b4d7fa,#1f4f7a);--c-verb:light-dark(#ffc9a0,#7a4320);--c-adj:light-dark(#dbcefa,#4a3a7a);--c-adv:light-dark(#f3dc9d,#6a5418);
  --c-func:light-dark(#f7ce89,#6a4c14);--c-content:light-dark(#9edbd1,#1d5c52);--c-pron:light-dark(#cfe9c6,#2f5a26);--c-num:light-dark(#f4c2d7,#6c2d47);
  --r-subject:light-dark(#a8d1f7,#1f4a75);--r-predicate:light-dark(#f9b6a9,#7a3426);--r-object:light-dark(#b7dfc2,#245a35);--r-complement:light-dark(#dec4f1,#4f3170);--r-adverbial:light-dark(#f3dc9d,#665012);--r-modifier:light-dark(#bddfe6,#22545e);
  --k-main:light-dark(#bddfe6,#22545e);--k-subordinate:light-dark(#a8d1f7,#1f4a75);--k-relative:light-dark(#f9b6a9,#7a3426);--k-coordinate:light-dark(#b7dfc2,#245a35);
  --fs:19px;
}
:root[data-theme=light]{color-scheme:light}:root[data-theme=dark]{color-scheme:dark}
:root{--c-det:light-dark(#e3e6e8,#3a4248)}
/* reading mode: high contrast — pure black/white, saturated marks, heavier text */
:root[data-mode=contrast]{
  --desk:#000;--desk2:#000;--paper:light-dark(#fff,#000);--panel:light-dark(#f1f1f1,#141414);--line:light-dark(#6b6b6b,#9a9a9a);
  --ink:light-dark(#000,#fff);--mute:light-dark(#2b2b2b,#e0e0e0);--acc:light-dark(#c2185b,#ff6fa5);--sel:light-dark(#ffe100,#6b5d00);--focus:light-dark(#0040c0,#7fb2ff);
  --c-noun:light-dark(#79b8ff,#0d47a1);--c-verb:light-dark(#ff9e5e,#a63c00);--c-adj:light-dark(#c3a6ff,#5b2fb3);--c-adv:light-dark(#ffd54f,#8a6d00);
  --c-func:light-dark(#ffb300,#9c6b00);--c-pron:light-dark(#8fe08a,#1b6b16);--c-num:light-dark(#ff8fbf,#9c1450);--c-det:light-dark(#cfcfcf,#555);
  --r-subject:light-dark(#79b8ff,#0d47a1);--r-predicate:light-dark(#ff8a75,#a32313);--r-object:light-dark(#7fe0a0,#11692f);--r-complement:light-dark(#c9a2ff,#5b2fb3);--r-adverbial:light-dark(#ffd54f,#8a6d00);--r-modifier:light-dark(#80deea,#00697a);
  --k-main:light-dark(#80deea,#00697a);--k-subordinate:light-dark(#79b8ff,#0d47a1);--k-relative:light-dark(#ff8a75,#a32313);--k-coordinate:light-dark(#7fe0a0,#11692f)}
:root[data-mode=contrast] .paper{font-weight:500;letter-spacing:.01em;box-shadow:0 0 0 2px var(--line)}
:root[data-mode=contrast] .w:hover{box-shadow:0 3px 0 var(--focus)}
/* reading mode: comfortable paper — warm low-glare page, softened marks */
:root[data-mode=sepia]{
  --desk:light-dark(#4a3f33,#1b1713);--desk2:light-dark(#3c3329,#14110e);--paper:light-dark(#f7f1e3,#28221b);--panel:light-dark(#eee5d1,#211c16);--line:light-dark(#dccfb3,#3d3429);
  --ink:light-dark(#3b3125,#e4d9c6);--mute:light-dark(#7b6c58,#a69780);--acc:light-dark(#2f7d73,#6cc2b6);--sel:light-dark(#f0dfa4,#574718);--focus:light-dark(#2f7d73,#6cc2b6);
  --c-noun:light-dark(#d6e4ea,#31464f);--c-verb:light-dark(#f3d3b5,#5a3c25);--c-adj:light-dark(#e3d7ec,#463a52);--c-adv:light-dark(#efe0b0,#55491f);
  --c-func:light-dark(#ecd9a8,#56471f);--c-pron:light-dark(#d8e8cf,#34482b);--c-num:light-dark(#f0d2d6,#553238);--c-det:light-dark(#e6ded0,#3a342c);
  --r-subject:light-dark(#d6e4ea,#31464f);--r-predicate:light-dark(#f1cfc4,#5a3328);--r-object:light-dark(#d5e6d2,#30472e);--r-complement:light-dark(#e3d7ec,#463a52);--r-adverbial:light-dark(#efe0b0,#55491f);--r-modifier:light-dark(#d4e6e6,#2f4848);
  --k-main:light-dark(#d4e6e6,#2f4848);--k-subordinate:light-dark(#d6e4ea,#31464f);--k-relative:light-dark(#f1cfc4,#5a3328);--k-coordinate:light-dark(#d5e6d2,#30472e)}
:root[data-mode=sepia] .paper{line-height:2;box-shadow:0 2px 0 #0001,0 14px 40px #0002}
/* reading mode: plain white — white page and desk, black text, light marks */
:root[data-mode=white]{color-scheme:light;
  --desk:#ffffff;--desk2:#ffffff;--paper:#ffffff;--panel:#f6f6f6;--line:#d4d4d4;
  --ink:#000000;--mute:#555555;--acc:#d9482f;--sel:#fff3a6;--focus:#1a5fd0;
  --c-noun:#cfe4fb;--c-verb:#ffd9bd;--c-adj:#e5dcfb;--c-adv:#f7e7b6;--c-func:#f5d697;--c-pron:#d9efd2;--c-num:#f8d3e2;--c-det:#ebebeb;
  --r-subject:#cfe4fb;--r-predicate:#fbd0c7;--r-object:#d1ecd9;--r-complement:#e8d7f6;--r-adverbial:#f7e7b6;--r-modifier:#d3eaee;
  --k-main:#d3eaee;--k-subordinate:#cfe4fb;--k-relative:#fbd0c7;--k-coordinate:#d1ecd9}
:root[data-mode=white] .top{color:#000;border-bottom:1px solid var(--line)}
:root[data-mode=white] .doc-title{color:#000}
:root[data-mode=white] .doc-title:hover,:root[data-mode=white] .doc-title:focus{border-color:var(--line);background:var(--panel)}
:root[data-mode=white] .brand span{color:var(--acc)}
:root[data-mode=white] .chip{background:var(--panel);color:#333}
:root[data-mode=white] .top .btn.ghost{border-color:var(--line);color:#000}
:root[data-mode=white] .ic:hover{background:var(--panel)}
:root[data-mode=white] .toolbar{color:#000;border-bottom:1px solid var(--line)}
:root[data-mode=white] .seg{background:var(--panel)}
:root[data-mode=white] .seg-l{color:var(--mute)}
:root[data-mode=white] .seg button{color:#222}
:root[data-mode=white] .seg button[aria-checked=true]{background:#000;color:#fff}
:root[data-mode=white] .tg,:root[data-mode=white] .fs button,:root[data-mode=white] .legend .act{border-color:var(--line);color:#000}
:root[data-mode=white] .tg[aria-pressed=true]{color:#fff}
:root[data-mode=white] .legend .act[aria-pressed=true]{background:#000;color:#fff}
:root[data-mode=white] .fold,:root[data-mode=white] .legend .lg-t{color:var(--mute)}
:root[data-mode=white] .legend .lg{border-color:var(--line)}
:root[data-mode=white] .legend .lg:focus-visible{outline-color:var(--focus)}
:root[data-mode=white] .paper{box-shadow:none;border:1px solid var(--line)}
*{box-sizing:border-box;min-width:0}
html,body{height:100%}
body{margin:0;background:var(--desk);color:var(--ink);font:15px/1.5 "IBM Plex Sans KR",system-ui,sans-serif;overflow:hidden;display:flex;flex-direction:column}
button,input,select,textarea{font:inherit;color:inherit}
button{cursor:pointer}
:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.muted{color:var(--mute);font-size:13px}
[hidden]{display:none!important}

/* top bar */
.top{display:flex;align-items:center;gap:12px;padding:8px 16px;background:var(--desk2);color:#eef6f8}
.brand{display:flex;align-items:baseline;gap:4px;font-size:18px;white-space:nowrap}.brand b{font-weight:600}.brand span{color:#ff8e7a;font-size:13px}
.doc-title{flex:1;max-width:520px;background:transparent;border:1px solid transparent;border-radius:6px;padding:6px 8px;color:#fff;font-size:15px}
.doc-title:hover,.doc-title:focus{border-color:#ffffff40;background:#ffffff10;outline:none}
.status{display:flex;gap:6px}
.chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;padding:3px 9px;border-radius:99px;background:#ffffff14;color:#cfe3e8;white-space:nowrap;cursor:default}
.chip i{width:8px;height:8px;border-radius:50%;background:#8a9aa0}
.chip.ok i{background:#5fd39a}.chip.warn i{background:#ffc04d}.chip.off i{background:#ff7a66}
.chip.warn,.chip.off{cursor:pointer}
.top-actions{display:flex;gap:6px;position:relative;margin-left:auto}
.btn{border:1px solid var(--line);background:var(--paper);border-radius:8px;padding:8px 14px;min-height:38px;white-space:nowrap}
.top .btn.ghost{background:transparent;border-color:#ffffff40;color:#eef6f8}
.btn.primary{background:var(--acc);border-color:var(--acc);color:var(--acc-ink);font-weight:500}
.btn:disabled{opacity:.5;cursor:default}
.btn.wide{width:100%}
.btn.sm{padding:5px 10px;min-height:32px;font-size:13px}
.ic{border:0;background:transparent;font-size:18px;width:38px;height:38px;border-radius:8px;color:inherit}
.ic:hover{background:#ffffff18}
.menu{position:absolute;right:0;top:44px;z-index:30;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:10px;box-shadow:0 12px 32px #0004;padding:6px;min-width:260px;display:flex;flex-direction:column}
.menu button{border:0;background:none;text-align:left;padding:10px 12px;border-radius:6px}
.menu button:hover{background:var(--panel)}

/* toolbar */
.toolbar{display:flex;flex-wrap:wrap;gap:8px 16px;align-items:center;padding:8px 16px;background:var(--desk);color:#e4f0f3;border-bottom:1px solid #00000030}
.seg{display:flex;align-items:center;background:#00000026;border-radius:9px;padding:3px;gap:2px;flex-wrap:wrap}
.seg-l{font-size:12px;color:#a9c7cf;padding:0 8px 0 6px}
.seg button{border:0;background:transparent;color:#e4f0f3;padding:6px 11px;border-radius:7px;font-size:14px;min-height:34px}
.seg button[aria-checked=true]{background:#fff;color:#14475c;font-weight:600}
.tools{display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:auto}
.tg{border:1px solid #ffffff38;background:transparent;color:#e4f0f3;padding:6px 11px;border-radius:8px;min-height:34px;font-size:14px}
.tg[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:#fff}
.fs{display:flex}.fs button{border:1px solid #ffffff38;background:transparent;color:#e4f0f3;min-height:34px;padding:4px 10px}
.fs button:first-child{border-radius:8px 0 0 8px}.fs button:last-child{border-radius:0 8px 8px 0;border-left:0}

/* layout */
.shell{--libw:250px;--inspw:380px;flex:1;display:grid;grid-template-columns:var(--libw) minmax(0,1fr) var(--inspw);min-height:0;transition:grid-template-columns .2s}
.no-lib .shell{--libw:0px}.no-lib .lib{display:none}
.no-insp .shell{--inspw:0px}.no-insp .insp{display:none}
.no-tools .toolbar{display:none}
.shell>.lib{grid-column:1}.shell>.reader-wrap{grid-column:2}.shell>.insp{grid-column:3}
.legend .sz span{background:none;padding:0}
.legend .push{margin-left:auto}
.fold{color:#cfe3e8;font-size:16px;width:34px;height:34px}
.tabs .fold{flex:none;color:var(--mute)}.tabs .fold:hover{background:var(--panel)}
.lib-h span{display:flex}

/* view popover */
.menu.view{min-width:300px;padding:12px;gap:6px}
.menu.view h4{margin:6px 4px 2px;font-size:12px;color:var(--mute);font-weight:500}
.sw{display:flex;align-items:center;gap:10px;padding:8px 6px;border-radius:6px;cursor:pointer}
.sw:hover{background:var(--panel)}.sw span{flex:1}.sw input{width:18px;height:18px;accent-color:var(--acc)}
kbd{font:12px "IBM Plex Sans KR";border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;padding:0 5px;color:var(--mute)}
.modes{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
.modes button{display:flex;flex-direction:column;align-items:flex-start;gap:2px;border:2px solid var(--line);background:var(--paper);border-radius:10px;padding:8px;text-align:left;font-size:13px}
.modes button[aria-checked=true]{border-color:var(--acc)}
.modes small{font-size:11px;color:var(--mute);line-height:1.3}
.pv{display:block;width:100%;height:34px;border-radius:6px;margin-bottom:4px;border:1px solid #0002}
.pv-base{background:linear-gradient(90deg,#14475c 0 28%,#fff 28% 100%)}
.pv-contrast{background:linear-gradient(90deg,#000 0 28%,#fff 28% 100%);box-shadow:inset -10px 0 0 #ffe100}
.pv-sepia{background:linear-gradient(90deg,#4a3f33 0 28%,#f7f1e3 28% 100%)}
.pv-white{background:linear-gradient(90deg,#f2f2f2 0 28%,#fff 28% 100%);border-color:#bbb}

/* interactive legend */
.legend .lg{border:1px solid transparent;font:500 13px/1 "IBM Plex Sans KR";padding:6px 10px;border-radius:7px;color:var(--ink);cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:32px;transition:opacity .15s,filter .15s}
.legend .lg.off{opacity:.38;filter:grayscale(1);text-decoration:line-through}
.legend .lg:focus-visible{outline:2px solid #fff}
.legend .lg em{font-style:normal;font-size:11px;opacity:.75}
.legend .sz{display:inline-flex;align-items:center;gap:2px;background:var(--paper);border-radius:7px;padding:2px;color:var(--ink)}
.legend .sz button{border:0;background:var(--panel);border-radius:5px;width:26px;height:26px;font-size:14px;line-height:1}
.legend .sz span{font-size:11px;min-width:34px;text-align:center}
.legend .act{border:1px solid #ffffff40;background:transparent;color:#e4f0f3;border-radius:7px;padding:5px 10px;font-size:12px;min-height:32px}
.legend .act[aria-pressed=true]{background:#fff;color:#14475c}
.legend .grp{display:inline-flex;gap:4px;align-items:center}
.lib{background:var(--panel);border-right:1px solid var(--line);overflow:auto;padding:14px;display:flex;flex-direction:column;gap:10px}
.lib-h{display:flex;align-items:center;justify-content:space-between}.lib-h h2{margin:0;font-size:15px}
.lib .ic{color:var(--ink)}.lib .ic:hover{background:var(--line)}
.folder{font-size:13px;color:var(--focus);text-decoration:none}
.flist{display:flex;flex-direction:column;gap:2px}
.fitem{border:0;background:none;text-align:left;padding:8px 10px;border-radius:8px;display:flex;flex-direction:column;gap:1px}
.fitem:hover{background:var(--line)}.fitem.cur{background:var(--paper);box-shadow:inset 3px 0 0 var(--acc)}
.fitem b{font-weight:500;font-size:14px;overflow-wrap:anywhere}.fitem span{font-size:12px;color:var(--mute)}
.lib-local{margin-top:auto;display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid var(--line)}
.drop{border:1.5px dashed var(--line);border-radius:10px;padding:14px;text-align:center;cursor:pointer;display:flex;flex-direction:column;gap:4px}
.drop span{font-size:12px;color:var(--mute)}.drop.over{border-color:var(--acc);background:#e45c4414}
.lib .btn{background:var(--paper)}

.reader-wrap{overflow:auto;padding:18px clamp(12px,3vw,40px) 80px;position:relative}
.legend{position:sticky;top:-18px;z-index:5;display:flex;flex-wrap:wrap;gap:6px;max-width:860px;margin:0 auto 10px;padding:8px 0;background:var(--desk);min-height:20px}
.legend span{font-size:12px;padding:2px 8px;border-radius:5px;color:var(--ink);background:var(--paper)}
.legend .lg-t{background:none;color:#cfe3e8;padding-left:0}
.paper{max-width:860px;margin:0 auto;background:var(--paper);border-radius:4px;box-shadow:0 2px 0 #0002,0 18px 50px #0003;padding:clamp(22px,5vw,64px) clamp(18px,6vw,76px);font:var(--fs)/1.9 "Noto Serif KR",Georgia,serif;outline:none;min-height:70vh}
.paper h1{font-size:1.6em;line-height:1.3;margin:0 0 .8em;font-weight:600}

/* units */
.para{position:relative;margin:0 0 1.1em;border-radius:6px;transition:background .15s}
.para.h{font-weight:600;font-size:1.12em;margin-top:1.4em}
.para.li-next{margin-bottom:.2em}
/* A long text (2026-12-27): in the scroll view a paragraph far from the screen is not drawn until it comes near, so a change of
   보기 · 병렬 · 트리 선 lays out only what is on screen (a 900-sentence text: 0.3–1.2 s a change, now under 0.25 s). A paragraph
   not drawn yet is as tall as its length says (--n, app.js paraEm, over the text's width --col); once drawn, as it was.
   The browser's find still finds it. What is drawn past a paragraph's edge (병렬 marks over its first line, the chosen
   word's outline) stays visible through overflow-clip-margin, so only browsers that have it skip anything; not pictures and
   tables (a wide table may reach far past), not paragraphs with pen marks (ink.js .inked), not the page view (pager.js).
   Such a paragraph holds its last 번역 병기 line's lower margin, which elsewhere joins the paragraph's own: it is taken away
   where the paragraph has no padding to keep it in (every unit but 문단), so the space under the paragraph stays the same. */
@supports (content-visibility:auto) and (overflow-clip-margin:1px){body:not(.paged) #reader>.para:not(.fig):not(.inked){content-visibility:auto;contain-intrinsic-block-size:auto calc((var(--n,300) / var(--col,36) + 1) * 1lh);overflow-clip-margin:2em}
body:not(.paged):not(.g-para):not(.ua-doc) #reader>.para:not(.fig):not(.inked)>.tr:last-child{margin-bottom:0}}
.s{scroll-margin-top:90px;border-radius:4px;transition:background .15s,opacity .2s;cursor:text}
.w{border-radius:3px;cursor:pointer}
.w:hover{box-shadow:0 2px 0 var(--focus)}
.w.cur{outline:2px solid var(--acc);outline-offset:1px}
.s.cur{background:var(--sel)}
.has-memo::after{content:"✎";font:12px/1 "IBM Plex Sans KR";color:var(--acc);vertical-align:super;margin-left:2px}
.hl-yellow{background:#ffe86a80}.hl-green{background:#9be4a780}.hl-blue{background:#9cc9ff80}.hl-pink{background:#ffb0cf80}
.s.cur.hl-yellow,.s.cur.hl-green,.s.cur.hl-blue,.s.cur.hl-pink{box-shadow:0 0 0 2px var(--acc)}
.tr{display:block;font:var(--trs,.8em)/1.6 "IBM Plex Sans KR",sans-serif;color:var(--mute);margin:.1em 0 .5em;padding-left:.8em;border-left:2px solid var(--acc)}
.tr.pending{opacity:.6}

/* granularity: one DOM, CSS shows the unit */
.g-para .para{padding:.4em .6em;margin-inline:-.6em;cursor:pointer}
.g-para .para.li{padding-block:.1em}
.g-para .para:hover{background:var(--panel)}
.g-para .para.cur{background:var(--sel)}
.g-sent .s{padding:.1em 0}
.g-sent .s:hover{background:var(--panel)}
.cl,.ph{border-radius:4px}
.g-clause .cl{border:1px solid var(--line);padding:.05em .25em;margin:0 .1em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.g-clause .cl::before{content:attr(data-k);font:600 10px/1 "IBM Plex Sans KR";color:var(--mute);vertical-align:super;margin-right:3px}
.g-phrase .ph{border-bottom:2px solid var(--mute);padding:0 .1em;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.g-phrase .ph::after{content:attr(data-k);font:600 10px/1 "IBM Plex Sans KR";color:var(--mute);vertical-align:sub;margin-left:1px}
.g-word .paper,.g-morph .paper{line-height:2.9}
.g-word span.w,.g-morph span.w{display:inline-flex;flex-direction:column;align-items:center;vertical-align:top;line-height:1.35;padding:0 2px;margin:0 1px}
.g-word span.w.wl,.g-morph span.w.wl{max-width:100%;box-sizing:border-box;overflow-wrap:anywhere}   /* a long word (app.js: over 12 letters, e.g. a contents line's run of dots) may wrap inside its box instead of running on into the next page */
.g-word span.w::after,.g-morph span.w::after{content:attr(data-l);font:500 10px/1.2 "IBM Plex Sans KR";color:var(--mute);white-space:nowrap}
.w .m+.m::before{content:"";display:none}
.g-morph span.w .m+.m::before{content:"·";display:inline;color:var(--acc);margin:0 1px}
.g-morph span.w::after{content:attr(data-ml)}

/* colour overlays are generated per category by app.js (#catStyle), so each can be switched off or resized */
.m{border-radius:2px}
.focus .s{opacity:.28}.focus .s.cur,.focus .s.near{opacity:1}
.focus .para.h .s{opacity:.6}

/* inspector */
.insp{background:var(--paper);border-left:1px solid var(--line);display:flex;flex-direction:column;min-height:0}
.tabs{display:flex;border-bottom:1px solid var(--line);padding:0 8px}
.tabs button{flex:1;border:0;background:none;padding:12px 6px;font-size:14px;color:var(--mute);border-bottom:2px solid transparent;min-height:44px}
.tabs button[aria-selected=true]{color:var(--ink);border-bottom-color:var(--acc);font-weight:600}
@media (min-width:901px){.tabs button[aria-selected=true]::after{content:none!important}}
.pane{overflow:auto;padding:16px;display:flex;flex-direction:column;gap:14px;flex:1}
.pane h3{margin:0;font-size:13px;color:var(--mute);font-weight:500}
.card{border:1px solid var(--line);border-radius:10px;padding:12px;display:flex;flex-direction:column;gap:8px}
.quote{font:16px/1.7 "Noto Serif KR",serif;margin:0;padding-left:10px;border-left:3px solid var(--acc)}
.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
.pill{font-size:12px;padding:3px 8px;border-radius:6px;background:var(--panel);border:1px solid var(--line)}
.pattern{font:600 22px/1.2 "IBM Plex Sans KR";letter-spacing:.04em}
.roles{display:flex;flex-wrap:wrap;gap:4px}
.roles span{padding:3px 7px;border-radius:5px;font:14px/1.4 "Noto Serif KR",serif}
.roles small{display:block;font:500 10px/1 "IBM Plex Sans KR";color:var(--ink);opacity:.7}
.cls-list{display:flex;flex-direction:column;gap:6px}
.cls-list div{padding:6px 8px;border-radius:6px;font-size:14px}
.cls-list b{font-size:11px;font-weight:600;margin-right:6px}
.empty{color:var(--mute);font-size:14px;text-align:center;padding:30px 10px;line-height:1.7}
.kbd{font:12px "IBM Plex Sans KR";border:1px solid var(--line);border-bottom-width:2px;border-radius:4px;padding:0 5px}
select,input[type=text],textarea{border:1px solid var(--line);background:var(--paper);border-radius:8px;padding:8px 10px;font-size:16px}
textarea{width:100%;resize:vertical;min-height:90px;line-height:1.6}
.ai-out{white-space:pre-wrap;font-size:14px;line-height:1.7}
.ai-out.loading{color:var(--mute)}
.err{color:#c0392b;font-size:13px}
table.tok{width:100%;border-collapse:collapse;font-size:13px}
table.tok td,table.tok th{padding:4px 6px;border-bottom:1px solid var(--line);text-align:left;vertical-align:top}
.bar{display:flex;align-items:center;gap:8px;font-size:13px}
.bar i{display:block;height:10px;border-radius:3px;background:var(--focus);opacity:.7}
.bar span:first-child{width:72px;flex:none;color:var(--mute)}
.kw{display:flex;flex-wrap:wrap;gap:5px}
.kw button{border:1px solid var(--line);background:var(--panel);border-radius:99px;padding:3px 10px;font-size:13px}
.kw button.on{background:var(--acc);color:#fff;border-color:var(--acc)}
.nums{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.nums div{background:var(--panel);border-radius:8px;padding:8px}.nums b{display:block;font-size:20px}.nums span{font-size:12px;color:var(--mute)}
.sim{display:flex;flex-direction:column;gap:6px}
.sim button{border:1px solid var(--line);background:none;border-radius:8px;text-align:left;padding:8px;font-size:13px;line-height:1.5}
.sim button em{font-style:normal;color:var(--acc);font-weight:600;margin-right:6px}
.vocab{display:flex;flex-direction:column;gap:4px}
.vocab div{display:flex;gap:8px;align-items:baseline;font-size:14px;border-bottom:1px solid var(--line);padding:4px 0}
.vocab b{font-weight:600}.vocab span{flex:1;color:var(--mute)}.vocab button{border:0;background:none;color:var(--mute)}
.progress{height:4px;background:var(--line);border-radius:2px;overflow:hidden}.progress i{display:block;height:100%;background:var(--acc);width:0;transition:width .3s}

/* dialog, toast */
.dlg{position:fixed;inset:0;background:#0008;display:grid;place-items:center;z-index:50;padding:16px}
.dlg-box{background:var(--paper);color:var(--ink);border-radius:12px;padding:20px;width:min(640px,100%);max-height:90vh;overflow:auto;display:flex;flex-direction:column;gap:12px}
.dlg-box h3{margin:0;font-size:18px}
.dlg-act{display:flex;justify-content:flex-end;gap:8px}
.toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%) translateY(120px);background:#14202a;color:#fff;padding:10px 16px;border-radius:10px;font-size:14px;z-index:60;transition:transform .25s;max-width:90vw}
.toast.on{transform:translateX(-50%) translateY(0)}
.only-narrow{display:none}
.welcome{font-family:"IBM Plex Sans KR",sans-serif;text-align:center;padding:40px 0}
.welcome h1{font-family:"Noto Serif KR",serif}
.welcome p{color:var(--mute);max-width:460px;margin:0 auto 22px}
.welcome .row{justify-content:center}

@media (max-width:1200px){.shell{--libw:220px;--inspw:330px}.no-lib .shell{--libw:0px}.no-insp .shell{--inspw:0px}}
@media (max-width:900px){
  body{overflow:auto;height:auto}
  .shell{grid-template-columns:minmax(0,1fr);}.shell>.reader-wrap{grid-column:1}
  .only-narrow{display:inline-block}
  .lib{position:fixed;inset:0 auto 0 0;width:min(300px,86vw);z-index:40;transform:translateX(-105%);transition:transform .25s;box-shadow:8px 0 30px #0005}
  .lib.open{transform:none}
  .no-lib .lib{display:flex}
  .reader-wrap{overflow:visible;padding-bottom:52vh}
  .insp{position:fixed;left:0;right:0;bottom:0;height:48vh;z-index:20;border-left:0;border-top:1px solid var(--line);border-radius:14px 14px 0 0;box-shadow:0 -12px 32px #0004}
  .insp.min{height:auto}.insp.min .pane{display:none!important}
  .insp.min~.reader-wrap,.shell:has(.insp.min) .reader-wrap{padding-bottom:70px}
  .tabs button[aria-selected=true]::after{content:" ▾";font-size:11px}
  .insp.min .tabs button[aria-selected=true]::after{content:" ▴"}
  .status{display:none}
  .doc-title{max-width:none}
  .top{flex-wrap:wrap}
}
@media (max-width:600px){
  .top-actions .btn{padding:8px 10px}
  .seg button{padding:6px 8px;font-size:13px}

  .tools{margin-left:0}
  :root{--fs:17px}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}
/* translation size control */
.trsz{display:flex;align-items:center;gap:8px;margin-top:8px}.trsz input{flex:1;accent-color:var(--acc)}
.trsz output{min-width:44px;text-align:right;font-variant-numeric:tabular-nums}
.tr-prev{margin-top:6px;padding-left:.8em;border-left:2px solid var(--acc);color:var(--mute);font-family:"IBM Plex Sans KR",sans-serif;line-height:1.6}
/* view: text-colour twins of the highlight palette (readable as glyph colour) */
:root{
  --tc-noun:light-dark(#1d5fb4,#8cc4ff);--tc-verb:light-dark(#c24a0c,#ffae7a);--tc-adj:light-dark(#6a3fc4,#c7b0ff);--tc-adv:light-dark(#8a6400,#f0d27a);
  --tc-func:light-dark(#9a5a00,#f2c06b);--tc-pron:light-dark(#2f7a24,#9fdc8f);--tc-num:light-dark(#b0306a,#ff9cc8);--tc-det:light-dark(#5b6670,#b5bec6);
  --tr-subject:light-dark(#1d5fb4,#8cc4ff);--tr-predicate:light-dark(#c0392b,#ff9b8c);--tr-object:light-dark(#1f7a43,#8fdcaa);--tr-complement:light-dark(#7a3fb4,#d3aaff);--tr-adverbial:light-dark(#8a6400,#f0d27a);--tr-modifier:light-dark(#0f6f80,#8fd8e6);
  --tk-main:light-dark(#0f6f80,#8fd8e6);--tk-subordinate:light-dark(#1d5fb4,#8cc4ff);--tk-relative:light-dark(#c0392b,#ff9b8c);--tk-coordinate:light-dark(#1f7a43,#8fdcaa)}
:root[data-mode=contrast]{--tc-noun:light-dark(#0039a6,#9cc9ff);--tc-verb:light-dark(#b02a00,#ffa070);--tr-subject:light-dark(#0039a6,#9cc9ff);--tr-predicate:light-dark(#a30d00,#ff8a75)}
/* view-style toggles: highlight / text colour / size */
.fx{display:inline-flex;gap:4px;align-items:center}
.fx .tg{display:inline-flex;align-items:center;gap:6px}
.fx .tg:disabled{opacity:.4;cursor:not-allowed}
.fx-i{font-style:normal;font-weight:700;font-size:12px;line-height:1;padding:3px 4px;border-radius:4px}
.fx-hl{background:#ffd54f;color:#222}.fx-fg{color:#ff8a65;background:transparent;border:1px solid currentColor}.fx-sz{font-size:15px;padding:1px 3px}
.seg-l b{font-weight:700;color:#fff;font-size:13px}
:root[data-mode=white] .seg-l b{color:#000}
:root[data-mode=white] .fx-fg{color:#d9482f}
.fx .tg[aria-pressed=true] .fx-fg{color:#fff}
/* per-category tuning: colour swatches, reset, typeface */
.fx-ft{font-family:"Noto Serif KR",serif;font-style:italic}
.legend .grp{background:#00000018;border-radius:9px;padding:2px 3px 2px 2px}
.swc{position:relative;display:inline-flex;width:26px;height:26px;border-radius:6px;cursor:pointer;background:var(--paper);border:1px solid var(--line);overflow:hidden;align-items:center;justify-content:center}
.swc input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer;border:0;padding:0}
.swc i{pointer-events:none;font-style:normal}
.swc-hl{width:16px;height:16px;border-radius:4px;background:currentColor}
.swc-fg{font:700 14px/1 "IBM Plex Sans KR",sans-serif}
.swc:focus-within{outline:2px solid var(--focus);outline-offset:1px}
.legend .rst{border:0;background:var(--paper);color:var(--ink);width:24px;height:26px;border-radius:6px;font-size:13px}
.legend .fsel{height:28px;border-radius:6px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:12px;padding:0 4px}
:root[data-mode=white] .legend .grp{background:#00000008}
/* small screens: the toolbar and legend become single swipeable rows, and the fold button stays pinned at the right */
.toolbar>.fold{flex:none}
@media (max-width:900px){
  .toolbar{flex-wrap:nowrap;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none;gap:8px;padding:6px 0 6px 10px}
  .toolbar::-webkit-scrollbar,.legend::-webkit-scrollbar{display:none}
  .toolbar>*{flex:none}
  .seg,.fx,.tools{flex-wrap:nowrap}
  .tools{margin-left:0}
  .seg button,.fx .tg,.tools .tg{white-space:nowrap}
  .toolbar>#foldTools{position:sticky;right:0;z-index:2;width:auto;height:40px;padding:0 12px;border-radius:0;font-size:13px;gap:4px;display:inline-flex;align-items:center;background:var(--desk);box-shadow:-12px 0 12px var(--desk);color:inherit}
  .legend{position:static;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none;padding:6px 2px;margin-bottom:8px}
  .legend>*{flex:none}
  .legend .lg-t{white-space:nowrap}
  .legend .lg{white-space:nowrap}
}
@media (min-width:901px){.toolbar{position:relative;padding-right:52px}.toolbar>#foldTools{position:absolute;right:10px;top:8px}}
/* the legend belongs to the reading toolbar: folding the toolbar folds it too, leaving only the restore handles */
.no-tools .legend>:not([data-lg=showTools]):not([data-lg=showInsp]){display:none!important}
.no-tools .legend{padding:6px 0;min-height:0}
/* emphasis set (B U I) */
.fx-em{display:inline-flex;gap:2px;font:12px/1 Georgia,serif}.fx-em b{font-weight:800}.fx-em em{font-style:italic}
.legend .emset{display:inline-flex;background:var(--paper);border-radius:6px;padding:2px;gap:2px}
.legend .emset button{border:0;width:26px;height:24px;border-radius:5px;background:var(--panel);color:var(--ink);font:14px/1 Georgia,serif}
.legend .emset .em-b{font-weight:800}.legend .emset .em-u{text-decoration:underline 2px;text-underline-offset:2px}.legend .emset .em-i{font-style:italic}
.legend .emset button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
/* ===== ink layer (Acrobat-style handwriting) ===== */
.inkdock{position:sticky;top:var(--inktop,0px);z-index:8;height:0;max-width:860px;margin:0 auto}
.inkbar{position:absolute;left:8px;top:10px;display:flex;flex-direction:column;align-items:center;gap:2px;padding:4px;background:var(--paper);color:var(--ink);border:1px solid var(--line);border-radius:12px;box-shadow:0 6px 20px #0003}
.ink-tg{display:flex;flex-direction:column;align-items:center;gap:1px;border:0;background:transparent;color:var(--ink);border-radius:8px;padding:4px 2px;font-size:10px;width:40px}
.ink-tg:hover{background:var(--panel)}
.inkbar:not(.closed) .ink-tg{color:var(--acc)}
.ink-tools{display:flex;flex-direction:column;align-items:center;gap:2px}
.inkbar.closed .ink-tools{display:none!important}
.ink-b{position:relative;width:38px;height:36px;border:0;border-radius:8px;background:transparent;color:var(--ink);display:grid;place-items:center}
.ink-b:hover{background:var(--panel)}
.ink-b[aria-pressed=true]{background:var(--ink);color:var(--paper)}
.ink-b:disabled{opacity:.3;cursor:default;background:transparent}
.ink-b .ic-col{stroke:var(--ic,currentColor)}
.ink-sep{width:24px;height:1px;background:var(--line);margin:3px 0}
.ink-cols{display:flex;flex-wrap:wrap;gap:6px}
.ink-cols button{width:24px;height:24px;border-radius:50%;border:2px solid var(--paper);background:var(--c);box-shadow:0 0 0 1px var(--line)}
.ink-cols button[aria-pressed=true]{box-shadow:0 0 0 2px var(--ink)}
/* cursors and touch: while drawing, the page must not scroll or select text */
body[data-inktool=pen] #reader,body[data-inktool=erase] #reader,body[data-inktool=hl] #reader,body[data-inktool=ul] #reader,body[data-inktool=st] #reader{touch-action:none;user-select:none;-webkit-user-select:none}
body:not([data-inktool=select]) #reader .w:hover{box-shadow:none}
/* drag preview for text markup */
.w.ink-pre{background-image:linear-gradient(color-mix(in srgb,var(--ink-pre) 40%,transparent),color-mix(in srgb,var(--ink-pre) 40%,transparent))!important}
[data-ink-pre=ul] .w.ink-pre{background-image:none!important;text-decoration:underline 2px var(--ink-pre)!important}
[data-ink-pre=st] .w.ink-pre{background-image:none!important;text-decoration:line-through 2px var(--ink-pre)!important}
/* per-paragraph overlay */
.ink-layer{position:absolute;inset:0;pointer-events:none;z-index:3}
.ink-svg{position:absolute;left:0;top:0;width:100%;height:100%;overflow:visible}
.ink-svg path{pointer-events:none}
.ink-note{position:absolute;pointer-events:auto;width:28px;height:26px;padding:0;border:0;border-radius:6px 6px 6px 2px;background:var(--c);color:#3a3000;display:grid;place-items:center;box-shadow:0 2px 6px #0004;cursor:pointer;touch-action:none;font:inherit}
.ink-note svg{width:17px;height:17px}
.ink-note.empty{opacity:.7}
.ink-note:hover,.ink-note:focus-visible{transform:scale(1.12)}
.ink-text{position:absolute;pointer-events:auto;min-width:3em;max-width:60%;font:600 .82em/1.4 "IBM Plex Sans KR",sans-serif;display:flex;gap:2px;align-items:flex-start}
.ink-text .tx{outline:1px dashed transparent;outline-offset:2px;padding:1px 3px;border-radius:3px;white-space:pre-wrap;min-width:2em;background:color-mix(in srgb,var(--paper) 70%,transparent)}
.ink-text .tx:empty::before{content:"텍스트 입력";color:var(--mute);font-weight:400}
.ink-text:hover .tx,.ink-text .tx:focus{outline-color:currentColor}
.ink-text .grip{opacity:0;cursor:move;user-select:none;color:var(--mute);font-size:14px;line-height:1.3;touch-action:none}
.ink-text:hover .grip,.ink-text:focus-within .grip{opacity:1}
/* sticky-note popover */
.ink-pop{position:fixed;z-index:60;background:#fffbe0;color:#222;border:1px solid #e5d98a;border-radius:10px;box-shadow:0 14px 40px #0005;padding:8px;display:flex;flex-direction:column;gap:6px}
.ink-pop-h{display:flex;align-items:center;gap:6px}.ink-pop-h b{font-size:13px;margin-right:auto}
.ink-pop .ink-cols button{width:18px;height:18px;border-color:#fffbe0}
.ink-pop .pa{border:0;background:transparent;color:#555;border-radius:6px;padding:3px 6px;font-size:12px}.ink-pop .pa:hover{background:#0001}
.ink-pop textarea{min-height:110px;resize:vertical;border:1px solid #e5d98a;border-radius:6px;background:#fff;color:#222;padding:8px;font:14px/1.5 "IBM Plex Sans KR",sans-serif}
.ink-pop small{color:#776;font-size:11.5px;line-height:1.4}
/* small screens: the bar sits at the top-left, collapsed to one button until opened; tools run in a row */
@media (max-width:900px){
  .inkdock{top:0}
  .inkbar{flex-direction:row;left:0;top:6px;max-width:calc(100vw - 24px);overflow-x:auto;scrollbar-width:none}
  .ink-tools{flex-direction:row}
  .ink-tg{flex-direction:row;width:auto;padding:6px 8px;font-size:12px;gap:4px;flex:none}
  .ink-sep{width:1px;height:24px;margin:0 3px}
  .ink-b{flex:none}
}
/* ink bar: colour / width as single buttons, palette only on demand (nothing stays over the text) */
.ink-colb .ink-dot{width:18px;height:18px;border-radius:50%;background:var(--c);box-shadow:0 0 0 2px var(--paper),0 0 0 3px var(--line)}
.ink-wb .ink-line{width:20px;height:var(--w,4px);border-radius:9px;background:var(--c,#ff4d3d)}
.ink-pal{position:absolute;display:flex;flex-direction:column;gap:6px;padding:6px;background:var(--paper);border:1px solid var(--line);border-radius:12px;box-shadow:0 6px 20px #0003;z-index:2}
.ink-pal.row{flex-direction:row}
.ink-pal [data-col]{width:26px;height:26px;border-radius:50%;border:2px solid var(--paper);background:var(--c);box-shadow:0 0 0 1px var(--line)}
.ink-pal [data-col][aria-checked=true]{box-shadow:0 0 0 2px var(--ink)}
.ink-pal [data-w]{width:40px;height:28px;border:1px solid var(--line);border-radius:7px;background:var(--paper);display:grid;place-items:center;padding:0 7px}
.ink-pal [data-w] i{display:block;width:100%;border-radius:9px}
.ink-pal [data-w][aria-checked=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
/* small screens: the bar takes its own row above the page (sticky like an app toolbar) instead of floating over the text */
@media (max-width:900px){
  .inkdock{height:auto;margin:0 0 8px;top:0;background:var(--desk);padding:4px 0}
  .inkbar{position:relative;left:auto;top:auto;display:inline-flex;max-width:100%;overflow-x:auto}
  .inkbar.closed{overflow:visible}
  .ink-pal{position:fixed}
}
/* pen transparency: a checkerboard shows through the colour, so the amount of see-through is visible at a glance */
.ink-chk{position:relative;display:block;width:20px;height:20px;border-radius:50%;overflow:hidden;background:conic-gradient(#ccc 25%,#fff 0 50%,#ccc 0 75%,#fff 0) 0 0/8px 8px;box-shadow:0 0 0 1px var(--line)}
.ink-chk>i{position:absolute;inset:0;display:block}
.ink-ob .ink-chk>i{background:var(--c);opacity:var(--o,1)}
.ink-ob{flex-direction:column;gap:0}.ink-ob small{font-size:9px;line-height:1;color:var(--mute);margin-top:1px}
.ink-ob{display:flex;align-items:center;justify-content:center}
.ink-wb .ink-line{opacity:var(--o,1)}
.ink-pal .ink-op{display:flex;align-items:center;gap:6px;height:30px;padding:0 8px 0 5px;border:1px solid var(--line);border-radius:8px;background:var(--paper);color:var(--ink);font-size:12px;font-variant-numeric:tabular-nums}
.ink-pal .ink-op[aria-checked=true]{border-color:var(--ink);box-shadow:inset 0 0 0 1px var(--ink)}
/* while an ink tool is active, the mouse pointer takes that tool's shape and colour over the whole page */
body:not([data-inktool=select]) #reader,body:not([data-inktool=select]) #reader *{cursor:var(--ink-cursor)!important}
/* translation export + precise translation */
.tx-sub{display:flex;flex-direction:column;gap:6px;margin-top:12px;padding-top:10px;border-top:1px dashed var(--line)}
.tx-sub>span{font-size:12.5px;line-height:1.5}
.tx-sub .tx-bi{font-size:13px}
.trp-card .pill,.trp-tag{background:var(--acc);color:#fff;border-color:transparent;font-size:11px}
.trp-card details{margin-top:8px}.trp-card details table{margin-top:6px}
.tr.precise{border-left-color:#7a5cff}
/* translation mode (basic = rule-based draft, AI) */
.trm{display:flex;gap:6px}
.trm button{flex:1;display:flex;flex-direction:column;align-items:center;gap:1px;border:1px solid var(--line);background:var(--paper);color:var(--ink);border-radius:9px;padding:7px 8px;min-height:46px;font-size:14px;font-weight:600}
.trm button small{font-size:11px;font-weight:400;color:var(--mute)}
.trm button[aria-pressed=true]{background:var(--acc);border-color:var(--acc);color:var(--acc-ink)}
.trm button[aria-pressed=true] small{color:inherit;opacity:.85}
.trb-tag{font-size:11px;color:var(--mute)}
.trb-note{font-size:12.5px;line-height:1.5}
.tr.basic{border-left-style:dashed;border-left-color:var(--mute)}
/* open-source translation (web edition): a third mode, its status block, its lines under the text */
.trm.three{gap:4px}
.trm.three button{font-size:13px;padding:7px 3px;min-width:0;word-break:keep-all;text-align:center;line-height:1.25}
.tro-tag{font-size:11px;background:#12805c;color:#fff;border-color:transparent}
.tro-credit{font-size:12px}
#openSt{margin:8px 0 2px}
#openSt .progress{margin-bottom:6px}
#openSt .row{margin-top:6px}
.tr.open{border-left-color:#12805c}
.tr.wait{opacity:.72}
.dict{font-size:14px;line-height:1.7}
.dict small{font-size:11px;color:var(--mute)}
/* save / export state */
.btn.dirty{position:relative}
.btn.dirty::after{content:"";position:absolute;top:-3px;right:-3px;width:10px;height:10px;border-radius:50%;background:#ffb020;border:2px solid var(--bg,#fff)}
.btn.off,#moreMenu button.off{opacity:.45}
#moreMenu button.off::after{content:" · claude.ai에서만";font-size:11px;color:var(--mute)}
/* figures and tables imported from PDF */
.para.fig{margin:1.4em 0;text-align:center}
.para.fig figure{margin:0;display:inline-block;max-width:100%}
.para.fig img{display:block;margin:0 auto;max-width:100%;height:auto;border:1px solid var(--line);border-radius:6px;background:#fff;cursor:zoom-in;box-shadow:0 1px 4px rgba(0,0,0,.06)}
.para.fig figcaption{margin-top:.55em;font:calc(var(--fs) * .78)/1.55 "IBM Plex Sans KR",sans-serif;color:var(--mute);text-align:left;max-width:62ch;margin-left:auto;margin-right:auto}
.fig-k{display:inline-block;padding:1px 8px;margin-right:4px;border-radius:999px;background:var(--acc);color:#fff;font-size:.9em;font-weight:600}
.k-table .fig-k{background:#7a5cff}
.fig-pg{margin-left:8px;font-size:.85em;opacity:.7}
.fig-chip{display:flex;gap:8px;align-items:baseline;width:100%;text-align:left;padding:8px 12px;border:1px dashed var(--line);border-radius:8px;background:var(--panel);color:var(--mute);font:calc(var(--fs) * .76)/1.5 "IBM Plex Sans KR",sans-serif;cursor:pointer}
.fig-chip b{color:var(--acc)}.k-table .fig-chip b{color:#7a5cff}
.fig-chip span{margin-left:auto;white-space:nowrap;color:var(--acc)}
.para.fig.missing{display:none}
.dlg-box.wide{width:min(1100px,96vw);max-width:96vw}
.fig-zoom{max-height:72vh;overflow:auto;background:#fff;border:1px solid var(--line);border-radius:6px}
.fig-zoom img{display:block;max-width:none;width:100%;min-width:600px}
/* tables rebuilt from PDF */
.para.fig.rebuilt figure{display:block;text-align:left}
.para.fig.rebuilt .cap-top{margin:0 0 .5em;max-width:none}
.fig-orig{margin-left:8px;padding:1px 8px;border:1px solid var(--line);border-radius:999px;background:var(--panel);color:var(--mute);font-size:.85em;cursor:pointer}
.fig-orig:hover{color:var(--acc);border-color:var(--acc)}
.ptable-wrap{overflow-x:auto;-webkit-overflow-scrolling:touch}
.ptable{border-collapse:collapse;margin:0 auto;min-width:60%;font:calc(var(--fs) * .8)/1.45 "IBM Plex Sans KR",sans-serif;color:var(--ink);border-top:2px solid var(--ink);border-bottom:2px solid var(--ink)}
.ptable th,.ptable td{padding:.35em .8em;text-align:left;vertical-align:top}
.ptable th,.ptable td{word-break:keep-all;overflow-wrap:break-word}
.ptable td.w,.ptable th.w{min-width:9em}
.ptable thead tr:last-child th{border-bottom:1px solid var(--ink)}
.ptable th{font-weight:600;text-align:center}
.ptable td.n,.ptable th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.ptable tbody tr:nth-child(even) td{background:color-mix(in srgb,var(--panel) 60%,transparent)}
.ptable-note{margin:.4em 0 0;font:calc(var(--fs) * .72)/1.5 "IBM Plex Sans KR",sans-serif;color:var(--mute)}
.ptable th{vertical-align:bottom}
.ptable th[colspan]{border-bottom:1px solid var(--line)}
.fig-old{display:block;margin-top:.3em;font-size:.88em;color:#b26a00}
.ptable th[rowspan],.ptable td[rowspan]{vertical-align:middle}
.ptable.grid td,.ptable.grid th{border:1px solid var(--line)}
/* text inside tables and captions is ordinary analysed text */
.ptable .tr{margin:.15em 0 0;padding-left:.5em;line-height:1.4;word-break:keep-all;min-width:5em;text-align:left;font-weight:400}
.ptable .s{cursor:pointer}
.ptable td.n .s,.ptable th.n .s{white-space:nowrap}
.fig-cap .tr{margin:.2em 0 .1em}
/* pen widths 2 / 12 / 24: the previews stay inside their buttons */
.ink-wb .ink-line{height:min(var(--w,12px),22px)}
.ink-pal [data-w]{width:46px;height:36px}
/* library closed (wide screens): the ink bar leaves the page and stands in the left margin, outside the text.
   library open: it keeps its place on the top-left corner of the page. */
@media (min-width:901px){
  .no-lib .reader-wrap{padding-left:max(clamp(12px,3vw,40px),66px)}
  .no-lib .inkdock .inkbar{left:auto;right:calc(100% + 10px);top:0}
}
/* 정밀분석 switch at the end of the unit row: off = built-in analysis, on = the connected AI re-reads what is on screen */
@keyframes pxpulse{50%{opacity:.2}}
.legend .px-info{font-size:12px;white-space:nowrap}
.pane .px-note{display:inline-flex;align-items:center;gap:6px}
.pane .px-note::before{content:"";width:8px;height:8px;border-radius:50%;background:var(--acc)}
/* ===== Apple-style layer: system type, translucent bars, segmented controls, grouped rounded cards =====
   Every control keeps its job; this layer only re-dresses them. The crimson LV of the icon is the accent. */
:root{--lv-red:#C8143F;--ui:-apple-system,BlinkMacSystemFont,"SF Pro Text","Apple SD Gothic Neo","Pretendard","IBM Plex Sans KR","Segoe UI Variable Text","Segoe UI",system-ui,sans-serif;
  --sh1:0 1px 2px #0000000d,0 2px 10px #0000000a;--sh2:0 12px 40px #00000026,0 2px 8px #00000014;--ease:cubic-bezier(.25,.1,.25,1);--track:#7676801f;--thumb:#fff;--thumb-sh:0 3px 8px #0000001f,0 3px 1px #0000000a}
:root[data-mode=white]{--acc:#C8143F;--focus:#0A6CFF;--panel:#F5F5F7;--line:#E3E3E8;--mute:#6E6E73;--ink:#1D1D1F;--desk:#F5F5F7;--desk2:#F5F5F7;--sel:#FFF0B3}
body{font-family:var(--ui);-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale}
:focus-visible{outline:3px solid color-mix(in srgb,var(--focus) 55%,transparent);outline-offset:2px}
/* bars */
.top{min-height:52px;padding:6px 14px;gap:10px;position:relative;z-index:25}
:root[data-mode=white] .top,:root[data-mode=white] .toolbar{background:rgba(255,255,255,.8);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);border-bottom:1px solid #0000000f}
.brand{align-items:center;gap:8px;font-size:17px;letter-spacing:-.02em}.brand b{font-weight:650}
.lv-mark{width:28px;height:28px;flex:none;border-radius:7px;box-shadow:0 1px 3px #00000033}
.brand span{font-size:11px;font-weight:600;padding:2px 7px;border-radius:6px;background:#ffffff26;color:#ffe3e9}
:root[data-mode=white] .brand span{background:color-mix(in srgb,var(--lv-red) 11%,transparent);color:var(--lv-red)}
.doc-title{border-radius:9px;font-weight:500;letter-spacing:-.01em}
.btn{border-radius:980px;padding:7px 16px;min-height:34px;font-size:14px;font-weight:500;transition:background .2s var(--ease),transform .12s var(--ease),box-shadow .2s}
.btn:active:not(:disabled){transform:scale(.97)}
.btn.sm{border-radius:980px;padding:5px 12px;min-height:30px}
.btn.primary{box-shadow:0 1px 2px #0000001a}
:root[data-mode=white] .top .btn.ghost{background:var(--track);border-color:transparent;color:var(--ink)}
:root[data-mode=white] .top .btn.ghost:hover{background:#76768033}
:root[data-mode=white] .btn:not(.primary):not(.ghost){background:#fff;border-color:transparent;box-shadow:var(--sh1)}
.ic{border-radius:9px}
.chip{border-radius:980px;font-weight:500}
.menu{border-radius:14px;border:1px solid #0000001a;box-shadow:var(--sh2);padding:6px;top:46px}
:root[data-mode=white] .menu{background:rgba(255,255,255,.9);-webkit-backdrop-filter:saturate(180%) blur(30px);backdrop-filter:saturate(180%) blur(30px)}
.menu button{border-radius:8px;padding:9px 12px;font-size:14px}
:root[data-mode=white] .menu button:hover{background:color-mix(in srgb,var(--focus) 12%,transparent)}
.modes button{border-radius:12px;border-width:1.5px}
/* segmented controls (분석 · 보기 · 분석 패널 탭 · 구문) */
.toolbar{gap:8px 12px;padding:8px 14px}
.seg{border-radius:10px;padding:2px;gap:0}
:root[data-mode=white] .seg{background:var(--track)}
.seg button{border-radius:8px;padding:5px 12px;min-height:30px;font-size:13px;font-weight:500;transition:background .2s var(--ease),box-shadow .2s var(--ease),color .2s}
.seg button[aria-checked=true]{box-shadow:var(--thumb-sh)}
:root[data-mode=white] .seg button[aria-checked=true]{background:var(--thumb);color:var(--ink);font-weight:600}
.seg-l{padding:0 8px 0 8px}.seg-l b{font-size:12px;font-weight:600}
:root[data-mode=white] .seg-l b{color:var(--mute)}
.tg{border-radius:980px;padding:5px 12px;min-height:30px;font-size:13px;font-weight:500;transition:background .2s var(--ease),color .2s}
:root[data-mode=white] .tg{background:var(--track);border-color:transparent;color:var(--ink)}
:root[data-mode=white] .tg[aria-pressed=true]{background:var(--acc);color:#fff}
.fs button{min-height:30px;font-size:13px}
:root[data-mode=white] .fs button{background:var(--track);border-color:transparent;color:var(--ink)}
.fs button:first-child{border-radius:980px 0 0 980px;padding-left:12px}.fs button:last-child{border-radius:0 980px 980px 0;padding-right:12px;border-left:1px solid #0000000d}
.segm{display:flex;background:var(--track);border-radius:9px;padding:2px;gap:0}
.segm button{flex:1;border:0;background:none;border-radius:7px;padding:5px 9px;min-height:28px;font-size:12px;font-weight:500;color:var(--ink);white-space:nowrap;transition:background .2s var(--ease),box-shadow .2s}
.segm button[aria-checked=true]{background:var(--paper);box-shadow:var(--thumb-sh);font-weight:600}
.legend .segm{flex:none}
:root:not([data-mode=white]) .legend .segm{background:#00000033}
:root:not([data-mode=white]) .legend .segm button{color:#e4f0f3}
:root:not([data-mode=white]) .legend .segm button[aria-checked=true]{background:#fff;color:#14202a}
.tabs{padding:10px 12px 6px;border-bottom:0;align-items:center;gap:6px}
.tabseg{flex:1;display:flex;background:var(--track);border-radius:9px;padding:2px}
.tabs .tabseg button{flex:1;border:0;border-radius:7px;padding:5px 6px;min-height:30px;font-size:13px;font-weight:500;color:var(--ink)}
.tabs .tabseg button[aria-selected=true]{background:var(--paper);box-shadow:var(--thumb-sh);font-weight:600}
/* reading surface */
.paper{border-radius:18px}
:root[data-mode=white] .paper{border:0;box-shadow:0 1px 3px #0000000d,0 14px 44px #00000012}
.legend .lg,.legend .act{border-radius:980px}
:root[data-mode=white] .legend .act{background:#fff;border-color:transparent;box-shadow:var(--sh1)}
:root[data-mode=white] .legend .act[aria-pressed=true]{background:var(--ink);color:#fff}
.w{transition:background .15s var(--ease)}
/* library and analysis pane */
:root[data-mode=white] .lib{background:rgba(242,242,247,.92);border-right:1px solid #0000000f}
.fitem{border-radius:10px}
:root[data-mode=white] .fitem.cur{background:#fff;box-shadow:var(--sh1)}
.drop{border-radius:14px}
:root[data-mode=white] .insp{background:var(--panel);border-left:1px solid #0000000f}
.pane{padding:10px 12px 28px;gap:12px}
.card{border:0;border-radius:16px;background:var(--paper);box-shadow:var(--sh1);padding:14px}
.pane h3{font-size:12px;font-weight:600;color:var(--mute)}
.pill{border:0;border-radius:6px}
.quote{border-left-color:var(--lv-red);border-left-width:3px}
.roles span{border-radius:7px}
select,input[type=text],textarea{border-radius:10px}
.dlg{background:#0000004d;-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px)}
.dlg-box{border-radius:18px;box-shadow:var(--sh2);padding:22px}
.toast{border-radius:980px;background:rgba(29,29,31,.92);-webkit-backdrop-filter:blur(20px);backdrop-filter:blur(20px);box-shadow:var(--sh2);padding:10px 18px}
.inkbar{border-radius:14px;box-shadow:var(--sh2)}
@media (max-width:900px){.insp{border-radius:18px 18px 0 0}}

/* ===== analysis by unit (insight.js) ===== */
.ins{background:var(--paper);border-radius:16px;box-shadow:var(--sh1);padding:14px;display:flex;flex-direction:column;gap:12px}
.ins-h{display:flex;gap:10px;align-items:flex-start}
.ins-u{flex:none;font-size:11px;font-weight:700;color:#fff;background:var(--lv-red);border-radius:6px;padding:3px 7px;margin-top:1px;letter-spacing:.02em}
.ins.syn .ins-u{background:var(--ink);color:var(--paper)}
.ins-h b{display:block;font-size:16px;font-weight:650;letter-spacing:-.01em;line-height:1.35}
.ins-h small{display:block;font-size:12px;color:var(--mute);margin-top:2px;line-height:1.45}
.ins-b{display:flex;flex-direction:column;gap:8px}
.ins-b h4{margin:6px 0 0;font-size:12px;font-weight:600;color:var(--mute)}.ins-b h4 small{font-weight:400;margin-left:4px}
.meter{display:block;height:4px;border-radius:2px;background:var(--line);overflow:hidden;width:48px}.meter>i{display:block;height:100%;background:var(--lv-red);border-radius:2px}
.flows{display:flex;flex-direction:column}
.flow{display:grid;grid-template-columns:auto minmax(0,1fr) auto;grid-template-areas:"pn ft fs" "fn fk mt";gap:3px 8px;align-items:center;text-align:left;border:0;background:var(--panel);border-radius:12px;padding:8px 10px;font-size:13px;color:var(--ink);transition:background .15s}
.flow:hover{background:color-mix(in srgb,var(--lv-red) 8%,var(--panel))}
.flow .pn{grid-area:pn;font-weight:700;color:var(--lv-red)}.flow .ft{grid-area:ft;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.flow .fs{grid-area:fs;color:var(--mute);font-size:11px}
.flow .fn{grid-area:fn;font-size:11px;font-weight:600;color:var(--mute)}.flow .fk{grid-area:fk;display:flex;gap:4px;flex-wrap:wrap}.flow .fk em{font-style:normal;font-size:11px;background:var(--paper);border-radius:5px;padding:0 6px}.flow .meter{grid-area:mt}
.link{font-size:10px;color:var(--mute);padding:3px 0 3px 22px;position:relative}
.link::before{content:"";position:absolute;left:14px;top:0;bottom:0;width:2px;border-radius:1px;background:var(--line)}
.link.hi::before{background:var(--lv-red)}.link.mid::before{background:color-mix(in srgb,var(--lv-red) 45%,var(--line))}.link.lo{color:#b26b00}
.flow-h{font-size:12px;font-weight:700;margin:10px 0 4px}
.kgrid{display:grid;grid-template-columns:auto repeat(var(--n),minmax(5px,1fr));gap:3px;align-items:center;font-size:11px}
.kg-k{color:var(--mute);padding-right:4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:96px}
.kg-c{display:block;height:12px;border-radius:3px;background:var(--lv-red);opacity:calc(.18 + var(--v) * .82)}.kg-c.z{background:var(--line);opacity:1}
.lx{display:flex;flex-direction:column;border-radius:12px;background:var(--panel);overflow:hidden}
.lx-i{display:grid;grid-template-columns:58px minmax(0,1fr);gap:10px;padding:9px 12px;font-size:13px;line-height:1.6}
.lx-i+.lx-i{border-top:1px solid var(--line)}
.lx-t{font-size:11px;font-weight:700;align-self:start;margin-top:2px;padding:2px 0;border-radius:6px;text-align:center}
.lx-t.mo{background:#E8F0FE;color:#1A56C4}.lx-t.sy{background:#FDECEF;color:#B3123A}.lx-t.se{background:#E6F4EA;color:#17733A}.lx-t.pr{background:#FFF3E0;color:#A35A00}
.lx-b small{color:var(--mute)}
.tag{display:inline-block;font-size:11px;padding:0 6px;border-radius:5px;background:var(--paper);border:1px solid var(--line);margin:1px 3px 1px 0;line-height:1.6;color:var(--ink)}
.srows{display:flex;flex-direction:column;gap:5px}
.srow{display:grid;grid-template-columns:22px minmax(0,1fr);grid-template-areas:"sn st" "sn sm" ". mt";gap:3px 8px;text-align:left;border:0;background:var(--panel);border-radius:12px;padding:8px 10px;font-size:13px;line-height:1.5;color:var(--ink)}
.srow:hover{background:color-mix(in srgb,var(--lv-red) 7%,var(--panel))}
.srow.on{box-shadow:inset 0 0 0 2px var(--lv-red)}
.srow .sn{grid-area:sn;font-weight:700;color:var(--lv-red)}.srow .st{grid-area:st;font-family:"Noto Serif KR",serif}.srow .sm{grid-area:sm;display:flex;flex-wrap:wrap;gap:4px}
.srow .sm em{font-style:normal;font-size:11px;padding:0 6px;border-radius:5px;background:var(--paper);color:var(--mute)}.srow .sm em.key{background:var(--lv-red);color:#fff}.srow .sm em.mk{color:#A35A00}
.srow .meter{grid-area:mt;width:100%}
.chains{display:flex;flex-wrap:wrap;gap:6px;font-size:12px}.chains span{background:var(--panel);border-radius:8px;padding:3px 8px}.chains b{margin-right:6px}
.chains i{font-style:normal;display:inline-block;min-width:18px;text-align:center;background:var(--paper);border-radius:4px;margin:0 1px}
.cllist{display:flex;flex-direction:column;gap:6px}
.clrow{background:var(--k);border-radius:12px;padding:8px 10px;font-size:13px;display:flex;flex-direction:column;gap:2px}
.clrow b{font-size:11px}.clrow span{font:14px/1.6 "Noto Serif KR",serif}.clrow small{opacity:.8}.clrow small em{font-style:normal;font-weight:700}
.phlist{display:flex;flex-wrap:wrap;gap:4px}
.phc{display:inline-flex;flex-direction:column;border-radius:9px;padding:3px 8px;font:14px/1.4 "Noto Serif KR",serif;background:var(--pc,var(--panel))}
.phc small{font:600 10px/1.3 var(--ui);color:var(--pt,var(--mute))}
.phc[data-k=NP],.bk[data-k=NP],.syn-phrase .ph[data-k=NP],.syn-phrase .w[data-px=NP]{--pc:#E8F0FE;--pt:#1A56C4}
.phc[data-k=VP],.bk[data-k=VP],.syn-phrase .ph[data-k=VP],.syn-phrase .w[data-px=VP]{--pc:#FDECEF;--pt:#B3123A}
.phc[data-k=PP],.bk[data-k=PP],.syn-phrase .ph[data-k=PP],.syn-phrase .w[data-px=PP]{--pc:#E6F4EA;--pt:#17733A}
.phc[data-k=ADJP],.bk[data-k=ADJP],.syn-phrase .ph[data-k=ADJP],.syn-phrase .w[data-px=ADJP]{--pc:#F3E8FD;--pt:#7B2CBF}
.phc[data-k=ADVP],.bk[data-k=ADVP],.syn-phrase .ph[data-k=ADVP],.syn-phrase .w[data-px=ADVP]{--pc:#FFF3E0;--pt:#A35A00}
.phrows,.wrows,.mrows{display:flex;flex-direction:column;gap:6px}
.phrow{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:12px}
.wrow,.mrow{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:4px 8px;align-items:center;background:var(--panel);border-radius:12px;padding:7px 10px;font-size:13px}
.mrow{grid-template-columns:auto auto auto minmax(0,1fr)}
.wrow b,.mrow b{font:600 16px/1.3 "Noto Serif KR",serif}.wrow small{grid-column:1/-1;color:var(--mute)}.mrow small{color:var(--mute);font-size:11px}
.wrow.hd{box-shadow:inset 3px 0 0 var(--lv-red)}
.quote.sm{font-size:14px}
/* syntax card */
.cg{--sgc:var(--lv-red);border-radius:12px;background:var(--panel);padding:8px 10px;display:flex;flex-direction:column;gap:6px;box-shadow:inset 3px 0 0 var(--sgc)}
.cg-h{display:flex;align-items:center;gap:6px;font-size:13px}.cg-h small{color:var(--mute);margin-left:auto}
.cg-i{display:flex;flex-wrap:wrap;align-items:center;gap:4px;font:14px/1.5 "Noto Serif KR",serif}
.cg-i span{background:color-mix(in srgb,var(--sgc) 14%,var(--paper));border-radius:8px;padding:2px 8px}
.cg-i span i{font:700 12px var(--ui);color:var(--sgc);margin-right:4px;font-style:normal}.cg-i em{font:600 12px var(--ui);color:var(--sgc);font-style:normal}
.cg[data-g="1"]{--sgc:#0A6CFF}.cg[data-g="2"]{--sgc:#1E9E5A}.cg[data-g="3"]{--sgc:#8E44D6}.cg[data-g="4"]{--sgc:#E07A00}.cg[data-g="5"]{--sgc:#0097A7}
.brk{font:14px/2.3 "Noto Serif KR",serif}
.bk{border:1.5px solid color-mix(in srgb,var(--pt,var(--mute)) 55%,transparent);border-radius:7px;padding:.15em .3em;margin:0 .1em;background:var(--pc,transparent);box-decoration-break:clone;-webkit-box-decoration-break:clone}
.bk sub{font:700 9px var(--ui);color:var(--pt,var(--mute));margin-right:3px;vertical-align:top}
.bk.cl{border-style:dashed;--pt:var(--ink);background:transparent;padding:.45em .35em}
.bw{margin:0 .15em}
/* 구문 트리: under the chosen sentence's paragraph, and in the pane — 절 · 구 framed in their colour and line, 성분 filled
   in theirs, 병렬 in a double frame; pointing dims what is not on the branch */
.stree{margin:.15em 0 1.2em;border:1px solid var(--line);border-radius:14px;background:var(--paper);box-shadow:0 1px 2px rgb(0 0 0/.04),0 8px 20px -12px rgb(0 0 0/.22);user-select:none;-webkit-user-select:none;line-height:1.3;text-indent:0;break-inside:avoid;animation:stIn .22s ease-out}
@keyframes stIn{from{opacity:0;transform:translateY(-4px)}}
.stree.st-float{position:fixed;z-index:30;margin:0;max-height:46vh;overflow:auto;box-shadow:0 14px 44px -14px rgb(0 0 0/.38)}.stree.st-na{animation:none}@media (prefers-reduced-motion:reduce){.stree{animation:none}}
.st-h{display:flex;align-items:center;gap:12px;padding:7px 6px 0 14px;font:12px/1.4 system-ui,sans-serif;color:var(--mute)}
.st-h b{color:var(--ink);font-weight:650;font-size:12.5px;white-space:nowrap}
.st-lg{display:flex;flex-wrap:wrap;gap:4px 10px;font:11px/1.4 system-ui,sans-serif;color:var(--mute);margin:2px 0 6px}
.st-h .st-lg{margin:0;flex:1}
.st-lg i{font-style:normal;display:inline-flex;align-items:center;gap:4px}
.st-lg i::before{content:"";width:15px;height:9px;border-radius:5px;border:1.3px solid var(--c);box-sizing:border-box}
.st-lg .ch::before{border:0;background:var(--r-subject)}
.st-lg .pa::before{border:3px double var(--c)}
.st-x{border:0;background:none;font:18px/1 system-ui,sans-serif;color:var(--mute);cursor:pointer;padding:3px 8px;border-radius:8px}
.st-x:hover{background:var(--panel);color:var(--ink)}
.st-b{overflow-x:auto;padding:4px 8px 10px;overscroll-behavior-x:contain}
.stv{display:block;margin:0 auto;overflow:visible}
.stv text{text-anchor:middle;fill:var(--ink)}
.stv .lf{font-size:15px;cursor:pointer}
.stv .nd{cursor:pointer}
.stv .nd rect{fill:var(--paper);stroke:var(--c);stroke-width:1.4}
.stv .nd rect.in{fill:none}
.stv .k-ch rect{fill:var(--f);stroke:none}
.stv .k-root rect{fill:color-mix(in srgb,var(--ink) 9%,var(--paper));stroke:none}
.stv .nd text{font:600 12px system-ui,sans-serif;fill:var(--c)}
.stv g.pb text{font:700 8px system-ui,sans-serif;text-anchor:middle}
.stv path{fill:none;stroke-width:1.3;stroke-linejoin:round}
.stv .eb{stroke:var(--mute);opacity:.4}
.stv .e{opacity:.65}
.stv [data-a]{transition:opacity .12s}
.stv.hot [data-a]:not(.on),.stv.hot .eb{opacity:.2}
.stv .nd.on rect{stroke-width:2.2}
.stv .k-ch.on rect{stroke:var(--c);stroke-width:1.5}
#reader .w.tw-on{box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 60%,transparent);border-radius:4px}
.syn .st-b{padding:2px 0 6px}
.aws{display:flex;flex-wrap:wrap;gap:3px}
.aw{border:0;border-radius:6px;padding:2px 6px;background:var(--panel);font:14px/1.5 "Noto Serif KR",serif;color:var(--ink);transition:background .15s}
.aw.q{background:var(--lv-red);color:#fff}
.atop{display:flex;flex-direction:column;gap:4px}.atop span{display:grid;grid-template-columns:minmax(0,96px) 1fr 38px;align-items:center;gap:8px;font-size:13px}
.atop .meter{width:100%}.atop small{color:var(--mute);text-align:right}
.amx{display:grid;grid-template-columns:repeat(var(--n),var(--c));gap:1px;width:max-content;max-width:100%;overflow:auto;padding:2px}
.amx i{display:block;width:var(--c);height:var(--c);background:var(--lv-red);border-radius:2px;cursor:pointer}
.amx i.q{outline:1.5px solid var(--ink)}
.fine{font-size:11px;line-height:1.55}
/* ===== 구문 views on the reading page ===== */
.syn-tree .w[data-sl]::before{content:attr(data-sl);font:700 .56em/1 var(--ui);vertical-align:super;margin-right:2px;letter-spacing:0;white-space:nowrap}
.syn-phrase .ph,.syn-phrase .w[data-px]{--pt:var(--mute);--pc:transparent;border:1.5px solid color-mix(in srgb,var(--pt) 50%,transparent);border-radius:7px;padding:0 .18em;margin:0 .06em;background:color-mix(in srgb,var(--pc) 70%,transparent);box-decoration-break:clone;-webkit-box-decoration-break:clone}
.syn-phrase .w[data-px]{display:inline}
.syn-phrase .ph::after,.syn-phrase .w[data-px]::after{content:attr(data-k);font:700 .5em/1 var(--ui);color:var(--pt);vertical-align:sub;margin-left:2px;display:inline}
.syn-phrase .w[data-px]::after{content:attr(data-px)}
.syn-phrase .cl,.syn-tree .cl{border-radius:9px;box-decoration-break:clone;-webkit-box-decoration-break:clone;padding:.08em .22em}
.syn-phrase .cl{border:1px dashed color-mix(in srgb,var(--ink) 30%,transparent)}
.syn-phrase .cl::before{content:"S";font:700 .52em/1 var(--ui);color:var(--mute);vertical-align:super;margin-right:3px}
.syn-phrase .cl:not([data-t=main])::before{content:"S′ " attr(data-k)}
.syn-tree .w[data-cr]{--rc:transparent;box-shadow:inset 0 -2.5px 0 var(--rc);border-radius:0}
.syn-tree .w[data-cr=subject]{--rc:var(--tr-subject)}.syn-tree .w[data-cr=predicate]{--rc:var(--tr-predicate)}.syn-tree .w[data-cr=object]{--rc:var(--tr-object)}
.syn-tree .w[data-cr=complement]{--rc:var(--tr-complement)}.syn-tree .w[data-cr=adverbial]{--rc:var(--tr-adverbial)}.syn-tree .w[data-cr=modifier]{--rc:var(--tr-modifier)}
.syn-tree .w[data-sl]::before{color:var(--rc)}
.syn-tree .cl:not([data-t=main]){background:color-mix(in srgb,var(--ink) 5%,transparent);outline:1px dashed color-mix(in srgb,var(--ink) 25%,transparent);outline-offset:-1px}
.syn-tree .cl:not([data-t=main])::before{content:attr(data-k);font:700 .5em/1 var(--ui);color:var(--mute);vertical-align:super;margin-right:3px}
.syn-attn .w{cursor:crosshair}
.syn-attn .w[data-aw=q]{outline:2px solid var(--lv-red);outline-offset:1px;border-radius:4px}
.syn-attn .w[data-aw=hi]{font-weight:600}
.g-doc .para{position:relative}
.g-doc .para:not(.h):not(.fig)::before{content:"¶";position:absolute;left:-1.3em;top:.1em;font:600 .7em var(--ui);color:color-mix(in srgb,var(--lv-red) 60%,transparent)}
.g-doc .s:hover{background:var(--panel)}
/* ===== Apple pass 2: headed toolbar groups · 구문 as a layer over each 보기 · attention between sentences and paragraphs ===== */
/* toolbar: every group has a small header above its control, so 분석 · 보기 · 표시 · 읽기 read as headings, not as one more choice */
.toolbar{align-items:flex-end;gap:10px 20px;padding:7px 16px 9px}
.seg button:not([aria-checked=true]):hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.seg button:active,.tg:active,.segm button:active,.legend .lg:active,.legend .act:active,.tabs .tabseg button:active{transform:scale(.96)}
.seg button,.tg,.segm button,.legend .lg,.legend .act{transition:background .2s var(--ease),box-shadow .2s var(--ease),color .2s,transform .12s var(--ease)}
@media (max-width:900px){
  .toolbar{align-items:flex-end;gap:14px;padding:6px 0 8px 12px}
  .toolbar>#foldTools{align-self:stretch;height:auto}
}
/* the row under the toolbar: the chosen 보기's own items, then the 구문 layer — a floating bar of the same material */
.legend{align-items:center;gap:6px;border-radius:16px;padding:7px 10px;top:-12px}
:root[data-mode=white] .legend{background:rgba(255,255,255,.72);-webkit-backdrop-filter:saturate(180%) blur(20px);backdrop-filter:saturate(180%) blur(20px);box-shadow:0 0 0 1px #0000000d,0 6px 20px #0000000a}
:root:not([data-mode=white]) .legend{background:color-mix(in srgb,var(--desk) 88%,transparent);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);box-shadow:0 0 0 1px #ffffff14}
.legend .lg-h{background:none;padding:0;border-radius:0}
.legend .lg-h{display:inline-flex;align-items:center;gap:5px;font:700 13px/1 var(--ui);color:#fff;padding:0 4px 0 4px;white-space:nowrap;letter-spacing:-.01em}
:root[data-mode=white] .legend .lg-h{color:var(--ink)}
.legend .lg-h i{font-style:normal;font-weight:400;color:var(--mute);font-size:15px;margin-top:-1px}
:root[data-mode=white] .legend .segm{background:var(--track);padding:2px}
.legend .segm{padding:2px}
.legend .segm button{min-height:26px;padding:4px 10px}
.legend .lg .par{font:700 10.5px/1 var(--ui);font-style:normal;opacity:1;padding:2px 5px;border-radius:980px;background:color-mix(in srgb,currentColor 13%,transparent);margin-left:1px}
.legend .syn-tip{flex-basis:100%;padding:2px 4px 0;font-size:12px;line-height:1.45}
@media (max-width:900px){.legend{border-radius:12px;padding:6px 8px}.legend .syn-tip{display:none}}
/* ---- 구문 layer on the page, in the colours of the 보기 underneath (inline --pt/--pc, --rc come from the tint; 병렬 numbers take --pnc) ---- */
/* 어텐션: the words looked at less are paler */
.aw-on .w:not([data-aw]){background-image:linear-gradient(color-mix(in srgb,var(--paper) 64%,transparent),color-mix(in srgb,var(--paper) 64%,transparent))}
.aw-on .w[data-aw=lo]{opacity:.8}
.syn-attn .w[data-aw=q]{background:color-mix(in srgb,var(--lv-red) 12%,transparent)}
.syn-tree .w[data-cr]{box-shadow:inset 0 -3px 0 var(--rc)}
/* ---- 글 · 문단: attention between paragraphs / sentences on the page ---- */
.syn-attn.g-para .s,.syn-attn.g-doc .para:not(.h):not(.fig){cursor:pointer}
.ua-on .s[data-ua],.ua-on .para[data-ua],.ua-para .para{transition:background .25s var(--ease),box-shadow .25s var(--ease),opacity .25s var(--ease)}
.ua-para .para:not(.ua-p):not(.h):not(.fig){opacity:.4}
.ua-para .s[data-ua]{background:var(--uac);border-radius:5px;box-decoration-break:clone;-webkit-box-decoration-break:clone}
.ua-para .s[data-ua=q]{background:color-mix(in srgb,var(--lv-red) 6%,transparent);box-shadow:0 0 0 2px var(--lv-red)}
.ua-para .s[data-ua=lo]{opacity:.78}
.ua-on .s[data-up]::before,.ua-doc .para[data-up]::after{content:attr(data-up);display:inline-block;font:700 10.5px/1 var(--ui);letter-spacing:0;color:#fff;background:var(--uab,var(--lv-red));padding:3px 7px;border-radius:980px;vertical-align:.22em;margin-right:5px;font-style:normal;text-indent:0;white-space:nowrap}
.ua-on .s[data-ua=q]::before,.ua-doc .para[data-ua=q]::after{background:var(--ink);color:var(--paper)}
.ua-doc .para[data-ua]{border-radius:14px;background:var(--uac);box-shadow:inset 4px 0 0 var(--uab);padding:8px 12px;margin-left:-12px;margin-right:-12px}
.ua-doc .para[data-ua=q]{background:color-mix(in srgb,var(--lv-red) 5%,transparent);box-shadow:0 0 0 2px var(--lv-red)}
.ua-doc .para[data-ua=lo]{opacity:.72}
.ua-doc .para[data-up]::after{position:absolute;right:10px;top:-10px;margin:0;box-shadow:0 2px 6px #0000002e;z-index:1}
/* ---- pane: tinted syntax card, attention map ---- */
.ins-h b small.on{font:600 11px var(--ui);color:var(--lv-red);margin-left:5px}
.tag.ct{background:var(--cb);color:var(--cc);font-weight:700}
.cg-i span[style]{background:var(--sgb)}
.ins.attn-u .lead{font-size:13px;line-height:1.6;margin:0}
.arcs{overflow-x:auto;margin:0 -4px;padding:2px 4px;scrollbar-width:thin}
.arcs svg{display:block;max-width:none;margin:0 auto;overflow:visible}
.arcs .ab0{fill:none;stroke:color-mix(in srgb,var(--ink) 15%,transparent);stroke-width:1.2}
.arcs .ab1{fill:none;stroke:var(--lv-red);stroke-linecap:round}
.arcs .apct{font:700 10px var(--ui);fill:var(--lv-red);text-anchor:middle}
.arcs .an{cursor:pointer;outline:none}
.arcs .an circle{fill:var(--paper);stroke:color-mix(in srgb,var(--ink) 28%,transparent);stroke-width:1.5;transition:fill .2s}
.arcs .an text{font:700 10px var(--ui);fill:var(--ink);text-anchor:middle;pointer-events:none}
.arcs .an .afn{font:600 9px var(--ui);fill:var(--mute)}
.arcs .an.hub circle{stroke:var(--lv-red);stroke-dasharray:2.5 2}
.arcs .an.q circle{fill:var(--lv-red);stroke:var(--lv-red)}
.arcs .an.q text:not(.afn){fill:#fff}
.arcs .an:hover circle{fill:color-mix(in srgb,var(--lv-red) 14%,var(--paper))}
.arcs .an.q:hover circle{fill:var(--lv-red)}
.arcs .an:focus-visible circle{stroke:var(--focus);stroke-width:3}
.aqq{display:flex;gap:10px;align-items:flex-start;background:color-mix(in srgb,var(--lv-red) 6%,var(--panel));border-radius:12px;padding:10px 12px}
.aqq small{font:600 11px var(--ui);color:var(--lv-red)}
.aqq p{margin:3px 0 0;font:14px/1.5 "Noto Serif KR",serif}
.anum{flex:none;display:inline-grid;place-items:center;min-width:24px;height:24px;padding:0 6px;border-radius:980px;background:var(--panel);font:700 11px/1 var(--ui);color:var(--ink);box-shadow:inset 0 0 0 1px var(--line)}
.anum.q{background:var(--lv-red);color:#fff;box-shadow:none}
.arows{display:flex;flex-direction:column;gap:5px}
.arow{display:grid;grid-template-columns:auto minmax(0,1fr) 58px 36px;grid-template-areas:"n t b p" "n r r r";gap:4px 8px;align-items:center;text-align:left;border:0;background:var(--paper);border-radius:12px;padding:8px 10px;cursor:pointer;color:var(--ink);box-shadow:0 0 0 1px #0000000a;transition:background .15s,transform .12s}
.arow:hover{background:color-mix(in srgb,var(--lv-red) 5%,var(--paper))}
.arow:active{transform:scale(.99)}
.arow .anum{grid-area:n;align-self:start}
.arow .atx{grid-area:t;font:13px/1.45 "Noto Serif KR",serif;overflow:hidden;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.arow .atx small{font:600 10.5px var(--ui);color:var(--mute)}
.arow .abar{grid-area:b;height:6px;border-radius:980px;background:var(--track);overflow:hidden}
.arow .abar i{display:block;height:100%;border-radius:inherit;background:var(--lv-red)}
.arow .apc{grid-area:p;font:700 12px var(--ui);text-align:right;color:var(--lv-red)}
.arow:not(.hi) .apc{color:var(--mute)}
.arow:not(.hi) .abar i{background:color-mix(in srgb,var(--lv-red) 50%,transparent)}
.arow .arsn{grid-area:r;display:flex;flex-wrap:wrap;gap:4px}
.arow .arsn:empty{display:none}
.arsn em{font:500 11px/1.35 var(--ui);font-style:normal;padding:2px 8px;border-radius:980px;background:var(--panel);color:var(--ink)}
.arsn .ar-w{background:color-mix(in srgb,#0A6CFF 10%,var(--paper));color:light-dark(#0A4FC4,#9cc9ff)}
.arsn .ar-r{background:color-mix(in srgb,#8E44D6 12%,var(--paper));color:light-dark(#6B2FAE,#d7b8ff)}
.arsn .ar-c{background:color-mix(in srgb,#E07A00 13%,var(--paper));color:light-dark(#8F4C00,#ffc58a)}
.ahub{display:flex;gap:10px;align-items:center;font-size:13px;line-height:1.5;margin:0;padding:10px 12px;border-radius:12px;background:var(--panel)}
.ahub .anum{background:transparent;box-shadow:inset 0 0 0 1.5px var(--lv-red);color:var(--lv-red)}
.adet{border-radius:12px;background:var(--panel);padding:9px 12px}
.adet summary{cursor:pointer;font:600 13px var(--ui);list-style:none;display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.adet summary::-webkit-details-marker{display:none}
.adet summary::before{content:"›";display:inline-block;width:10px;transition:transform .2s var(--ease);color:var(--mute);font-size:16px;line-height:1}
.adet[open] summary::before{transform:rotate(90deg)}
.adet summary small{color:var(--mute);font-weight:500;font-size:11px}
.adet>.amx,.adet>.umx{margin-top:10px}
.umx{display:grid;grid-template-columns:20px repeat(var(--n),var(--c));gap:2px;width:max-content;max-width:100%;overflow:auto}
.umx b{font:700 9px var(--ui);line-height:var(--c);color:var(--mute);text-align:center}
.umx i{display:block;width:var(--c);height:var(--c);background:var(--lv-red);border-radius:3px;cursor:pointer}
.umx i.self{background:var(--track);cursor:default}
.umx i.q{box-shadow:inset 0 0 0 1.5px var(--ink)}
.attn-go{display:flex;align-items:center;gap:11px;width:100%;text-align:left;border:0;border-radius:14px;padding:10px 12px;margin:10px 0 2px;background:linear-gradient(135deg,color-mix(in srgb,var(--lv-red) 10%,var(--paper)),var(--paper) 70%);box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--lv-red) 20%,transparent);cursor:pointer;color:var(--ink);transition:transform .12s var(--ease),box-shadow .2s}
.attn-go:hover{box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--lv-red) 40%,transparent),0 4px 14px #0000000f}
.attn-go:active{transform:scale(.985)}
.attn-go i{width:30px;height:30px;border-radius:9px;flex:none;background:var(--lv-red);position:relative;overflow:hidden}
.attn-go i::before{content:"";position:absolute;left:5px;right:5px;bottom:9px;height:14px;border:2px solid #fff;border-bottom:0;border-radius:14px 14px 0 0}
.attn-go i::after{content:"";position:absolute;left:3px;right:3px;bottom:6px;height:5px;background:radial-gradient(circle,#fff 2.4px,transparent 2.8px) 0 0/8px 5px repeat-x}
.attn-go span{display:flex;flex-direction:column;gap:2px;flex:1;min-width:0}
.attn-go b{font:600 13.5px var(--ui)}.attn-go small{font:12px/1.4 var(--ui);color:var(--mute)}
.attn-go em{font-style:normal;color:var(--mute);font-size:20px;line-height:1}
/* motion: popovers grow from their button, dialogs rise as sheets, pane cards settle in */
@keyframes lvPop{from{opacity:0;transform:translateY(-6px) scale(.96)}to{opacity:1;transform:none}}
@keyframes lvFade{from{opacity:0}to{opacity:1}}
@keyframes lvSheet{from{opacity:0;transform:translateY(22px) scale(.98)}to{opacity:1;transform:none}}
@keyframes lvRise{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
.menu:not([hidden]){animation:lvPop .22s cubic-bezier(.2,.8,.2,1) both;transform-origin:top right}
.dlg:not([hidden]){animation:lvFade .2s ease both}
.dlg:not([hidden]) .dlg-box{animation:lvSheet .36s cubic-bezier(.2,.9,.25,1.04) both}
.pane>.ins,.pane>.card{animation:lvRise .28s cubic-bezier(.2,.8,.2,1) both}
.pane>:nth-child(2){animation-delay:.03s}.pane>:nth-child(3){animation-delay:.06s}.pane>:nth-child(n+4){animation-delay:.09s}
@media (prefers-reduced-motion:reduce){.menu,.dlg,.dlg .dlg-box,.pane>*{animation:none!important}.seg button:active,.tg:active,.segm button:active,.legend .lg:active,.legend .act:active,.arow:active,.attn-go:active{transform:none}}
/* 표시: one capsule of icon toggles (the words show as tooltips, and beside the icons on very wide screens) */
.fx{background:#00000026;border-radius:980px;padding:2px;gap:2px}
:root[data-mode=white] .fx{background:var(--track)}
.fx .tg{height:30px;min-height:30px;padding:0 10px;gap:6px;border:0;background:transparent}
:root[data-mode=white] .fx .tg{background:transparent}
:root[data-mode=white] .fx .tg[aria-pressed=true]{background:var(--thumb);color:var(--ink);box-shadow:var(--thumb-sh)}
.fx .tg[aria-pressed=true]{background:#fff;color:#14202a;box-shadow:var(--thumb-sh)}
.fx .tg[aria-pressed=true] .fx-fg{color:var(--lv-red)}
.legend .segm button{flex:none}
/* a sentence the chosen one looks at is underlined, thicker for more attention, over whatever colours the words have */
.ua-para .s[data-ua]:not([data-ua=q]){text-decoration-line:underline;text-decoration-color:var(--uab);text-decoration-thickness:calc(1.5px + var(--ua) * 4px);text-underline-offset:6px;text-decoration-skip-ink:none}
.ua-para .s[data-ua=q]{box-shadow:0 0 0 1.5px var(--lv-red)}
.legend.tall{position:relative;top:auto}
.arow{grid-template-columns:auto minmax(0,1fr) 40px;grid-template-areas:"n t t" "n b p" "n r r";gap:5px 10px}
.arow .atx{-webkit-line-clamp:2}
.arow .abar{align-self:center}
/* ===== Apple pass 3: one menu per toolbar group · the row under the toolbar is only the colour key · the panel follows the toolbar ===== */
/* group headers are buttons: 분석 ▾ · 보기 ▾ · 표시 ▾ · 읽기 ▾ open that group's own menu */
/* the panel switch at the end of the toolbar */
.ins-tg{display:inline-flex;align-items:center;gap:7px;height:30px;padding:0 10px;border-radius:9px;border:0;background:transparent;color:inherit;cursor:pointer;flex:none;align-self:flex-end;font:500 12.5px/1 var(--ui);transition:background .15s var(--ease)}
.ins-tg svg{width:18px;height:14px;flex:none}
.ins-tg:hover{background:#ffffff1a}
.ins-tg[aria-pressed=true]{background:#ffffff2e;color:#fff}
:root[data-mode=white] .ins-tg:hover{background:var(--track)}
:root[data-mode=white] .ins-tg[aria-pressed=true]{background:var(--track);color:var(--lv-red)}
@media (max-width:1699px){.ins-tg span{display:none}.ins-tg{padding:0 8px}}
/* ---- the menu: a translucent sheet under the header it came from ---- */
.pop{position:fixed;z-index:60;left:10px;top:60px;width:344px;max-width:calc(100vw - 20px);border-radius:14px;color:var(--ink);background:color-mix(in srgb,var(--paper) 97%,transparent);-webkit-backdrop-filter:saturate(180%) blur(26px);backdrop-filter:saturate(180%) blur(26px);box-shadow:0 0 0 1px color-mix(in srgb,var(--ink) 11%,transparent),0 18px 48px #0000002e,0 4px 12px #00000014;animation:lvPop .2s cubic-bezier(.2,.8,.2,1) both;transform-origin:top left}
.pop[hidden]{display:none}
.pop[data-k=fx]{width:400px}
.pop-ar{position:absolute;top:-6px;left:24px;width:12px;height:12px;transform:rotate(45deg);background:var(--paper);box-shadow:-1px -1px 0 color-mix(in srgb,var(--ink) 11%,transparent);border-radius:2px 0 0 0}
.pop-b{position:relative;overflow:auto;padding:6px;max-height:70vh;overscroll-behavior:contain;border-radius:14px}
.pop h4{margin:14px 12px 6px;font:700 11px/1.2 var(--ui);color:var(--mute);letter-spacing:.02em;display:flex;justify-content:space-between;align-items:baseline;gap:8px}
.pop h4:first-child{margin-top:6px}
.pop h4 span{font-weight:500;opacity:.85;letter-spacing:0}
.pop .pl{display:flex;flex-direction:column;gap:1px}
.pop .pr{display:grid;grid-template-columns:18px 1fr auto;align-items:center;gap:2px 8px;width:100%;text-align:left;border:0;background:none;color:inherit;padding:7px 10px 7px 8px;border-radius:8px;cursor:pointer;font:inherit;transition:background .12s}
.pop .pr.sw{grid-template-columns:1fr auto auto;padding-left:12px}
.pop .pr.sw.sub{padding-left:30px}.pop .pr.sw.sub .pr-t b::before{content:"↳ ";color:var(--mute);font-weight:400}   /* a way of the switch above it (트리 선 › 물결) */
.pop .pr:hover:not(:disabled){background:color-mix(in srgb,var(--ink) 6%,transparent)}
.pop .pr:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
.pop .pr:disabled{opacity:.42;cursor:default}
.pop .pr-t{display:flex;flex-direction:column;gap:2px;min-width:0}
.pop .pr-t b{font:600 13.5px/1.3 var(--ui);display:inline-flex;align-items:center;gap:7px}
.pop .pr-t small{font:400 11.5px/1.4 var(--ui);color:var(--mute)}
/* one line per row: the name, then a short note cut to fit (the full explanation is the row's hover tip) */
.pop .pr:is(.sw,.one) .pr-t{flex-direction:row;align-items:baseline;gap:8px}
.pop .pr:is(.sw,.one) .pr-t b{flex:none}
.pop .pr.sw .pr-sw{grid-column:3}
.pop .pr:is(.sw,.one) .pr-t small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pop kbd{opacity:.75}
/* a full-width row of choices */
.pop .pseg-b.full{display:flex;margin:0 10px;padding:3px;border-radius:10px}
.pop .pseg-b.full button{flex:1;min-width:0;padding:8px 2px;white-space:nowrap}
.pop .pseg-b.full+.pop-n{margin:7px 12px 4px}
.pop .pkeys{display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;padding:0 12px 6px}
.pop kbd{font:500 10.5px/1 var(--ui);color:var(--mute);border:1px solid color-mix(in srgb,var(--ink) 15%,transparent);border-bottom-width:2px;border-radius:5px;padding:3px 5px;min-width:19px;text-align:center;background:none}
.pop .pr-c{width:16px;height:16px;display:block}
.pop .pr[aria-checked=true] .pr-c::before{content:"";display:block;width:5px;height:10px;margin:1px 0 0 5px;border:solid var(--lv-red);border-width:0 2.2px 2.2px 0;transform:rotate(45deg)}
.pop .pr-spk::before{content:"";display:block;width:14px;height:14px;margin:1px;background:currentColor;opacity:.7;-webkit-mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M2 6h3l4-3v10l-4-3H2z'/%3E%3Cpath d='M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.6a6 6 0 0 1 0 8.8' fill='none' stroke='%23000' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat;mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Cpath d='M2 6h3l4-3v10l-4-3H2z'/%3E%3Cpath d='M11 5.5a3.5 3.5 0 0 1 0 5M12.8 3.6a6 6 0 0 1 0 8.8' fill='none' stroke='%23000' stroke-width='1.4' stroke-linecap='round'/%3E%3C/svg%3E") center/contain no-repeat}
/* switches */
.pop .pr-sw{width:36px;height:22px;border-radius:980px;background:color-mix(in srgb,var(--ink) 17%,transparent);position:relative;transition:background .2s var(--ease)}
.pop .pr-sw::after{content:"";position:absolute;top:2px;left:2px;width:18px;height:18px;border-radius:50%;background:#fff;box-shadow:0 1px 3px #00000040;transition:transform .2s var(--ease)}
.pop .pr[aria-checked=true] .pr-sw{background:#34c759}
.pop .pr[aria-checked=true] .pr-sw::after{transform:translateX(14px)}
.pop .pr .fx-i{background:var(--track);color:var(--ink);min-width:22px;text-align:center}
.pop .pr .fx-i.fx-hl{background:#ffe066;color:#000}
.pop .pr .fx-i.fx-fg{color:var(--lv-red)}
.pop-n{margin:2px 10px 8px;font:400 12px/1.5 var(--ui);color:var(--mute)}
.pop-n[hidden]{display:none}
.pop .pl .pop-n{margin:0 12px 6px}
.pop-l{border:0;background:none;padding:0;color:var(--lv-red);font:600 12px var(--ui);cursor:pointer;text-decoration:underline;text-underline-offset:2px}
.pop-f{border-top:1px solid color-mix(in srgb,var(--ink) 9%,transparent);margin:6px 0 0;padding-top:4px}
.pop-f button{width:100%;display:flex;justify-content:space-between;align-items:center;gap:8px;border:0;background:none;color:var(--lv-red);font:600 13px/1.3 var(--ui);padding:9px 10px;border-radius:8px;cursor:pointer;text-align:left}
.pop-f button::after{content:"›";font-size:18px;line-height:1;margin-left:auto}
.pop-f button kbd{margin-left:auto}
.pop-f button:hover{background:color-mix(in srgb,var(--lv-red) 8%,transparent)}
/* category chips and fine-tuning inside the menus */
.pop .pchips{display:flex;flex-wrap:wrap;gap:5px;padding:2px 10px 4px}
.pop .lg{border:1px solid transparent;font:500 13px/1 var(--ui);padding:6px 11px;border-radius:980px;cursor:pointer;display:inline-flex;align-items:center;gap:6px;min-height:30px;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--ink) 8%,transparent)}
.pop .lg.off{opacity:.38;filter:grayscale(1);text-decoration:line-through}
.pop .lg em{font-style:normal;font-size:11px;opacity:.75}
.pop .lg .par{font:700 10.5px/1 var(--ui);padding:2px 5px;border-radius:980px;background:color-mix(in srgb,currentColor 13%,transparent);opacity:1}
.pop .pacts{display:flex;gap:6px;padding:6px 10px 6px;flex-wrap:wrap}
.pop .pacts button,.pop .pchips .core{border:0;background:var(--track);color:var(--ink);border-radius:980px;padding:6px 12px;font:500 12px var(--ui);cursor:pointer;min-height:28px}
.pop .pacts button:hover,.pop .pchips .core:hover{background:color-mix(in srgb,var(--ink) 12%,transparent)}
.pop .prange{display:flex;align-items:center;gap:6px;padding:4px 10px 8px 12px}
.pop .prange input{flex:1;min-width:60px;accent-color:var(--lv-red)}
.pop .prange button{border:0;background:var(--track);color:var(--ink);border-radius:7px;min-width:34px;height:28px;font:600 12px var(--ui);cursor:pointer}
.pop .prange output{font:600 12px var(--ui);min-width:40px;text-align:right;color:var(--mute)}
.pop .prange span{font:500 12px var(--ui);color:var(--mute);white-space:nowrap}
.pop .tune{display:flex;flex-direction:column;gap:2px}
.pop .rst{border:0;background:var(--track);color:var(--ink);width:26px;height:26px;border-radius:6px;font-size:13px;cursor:pointer}
.pop .sz{display:inline-flex;align-items:center;gap:2px;background:var(--track);border-radius:7px;padding:2px}
.pop .sz button{border:0;background:var(--paper);color:var(--ink);border-radius:5px;width:24px;height:24px;font-size:14px;line-height:1;cursor:pointer}
.pop .sz span{font-size:11px;min-width:34px;text-align:center}
.pop .fsel{height:28px;border-radius:7px;border:1px solid var(--line);background:var(--paper);color:var(--ink);font-size:12px;padding:0 4px;max-width:96px}
.pop .emset{display:inline-flex;background:var(--track);border-radius:7px;padding:2px;gap:2px}
.pop .emset button{border:0;width:24px;height:24px;border-radius:5px;background:var(--paper);color:var(--ink);font:14px/1 Georgia,serif;cursor:pointer}
.pop .emset .em-b{font-weight:800}.pop .emset .em-u{text-decoration:underline 2px;text-underline-offset:2px}.pop .emset .em-i{font-style:italic}
.pop .emset button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
/* on a phone the menu is a sheet from the bottom */
.pop.sheet{left:0;right:0;top:auto;bottom:0;width:auto;max-width:none;border-radius:18px 18px 0 0;animation:lvSheet .26s cubic-bezier(.2,.8,.2,1) both;box-shadow:0 -10px 40px #00000033}
.pop.sheet .pop-ar{display:none}
.pop.sheet .pop-b{max-height:74vh;padding:10px 8px calc(14px + env(safe-area-inset-bottom));border-radius:18px 18px 0 0}
.pop.sheet .pop-b::before{content:"";display:block;width:38px;height:5px;border-radius:3px;background:color-mix(in srgb,var(--ink) 20%,transparent);margin:0 auto 6px}
/* ---- the row under the toolbar: only the colour key, and what is laid over it ---- */
.legend[hidden]{display:none}
.legend button.lg-h{border:0;background:none;cursor:pointer;border-radius:980px;padding:6px 8px 6px 6px;min-height:30px}
.legend button.lg-h:hover{background:color-mix(in srgb,currentColor 10%,transparent)}
.legend .lg-hint{border:1px dashed color-mix(in srgb,currentColor 35%,transparent);background:none;color:inherit;font:500 12px var(--ui);border-radius:980px;padding:6px 12px;cursor:pointer;opacity:.85}
:root[data-mode=white] .legend .lg-hint{color:var(--mute)}
:root:not([data-mode=white]) .legend .lg-hint{color:#cfe3e8}
/* ---- the panel: a header that follows the toolbar, cards that fold to their title ---- */
.ctx{position:sticky;top:-10px;z-index:3;margin:-10px -12px 0;padding:10px 12px 9px;display:flex;flex-direction:column;gap:7px;background:color-mix(in srgb,var(--paper) 86%,transparent);-webkit-backdrop-filter:saturate(170%) blur(18px);backdrop-filter:saturate(170%) blur(18px);border-bottom:1px solid color-mix(in srgb,var(--ink) 8%,transparent);animation:none!important}
:root[data-mode=white] .ctx{background:color-mix(in srgb,var(--panel) 86%,transparent)}
.ctx-u{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:6px}
.ctx-s{justify-self:start;border:0;background:color-mix(in srgb,var(--ink) 6%,transparent);color:var(--mute);font:500 12px/1 var(--ui);height:28px;padding:0 11px;border-radius:980px;cursor:pointer;white-space:nowrap;transition:background .15s}
.ctx-s:last-child{justify-self:end}
.ctx-s:hover:not(:disabled){background:color-mix(in srgb,var(--ink) 11%,transparent);color:var(--ink)}
.ctx-s:disabled{visibility:hidden}
.ctx-t{border:0;background:none;color:var(--ink);font:700 15px/1.2 var(--ui);display:inline-flex;align-items:center;gap:6px;cursor:pointer;padding:5px 10px;border-radius:9px;white-space:nowrap}
.ctx-t:hover{background:color-mix(in srgb,var(--ink) 6%,transparent)}
.ctx-t .chev,.ctx .chev{width:10px;height:6px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;opacity:.6}
.ctx-c{display:flex;gap:6px;flex-wrap:wrap;justify-content:center}
.ctx-chip{border:1px solid color-mix(in srgb,var(--ink) 13%,transparent);background:none;color:var(--ink);font:500 11.5px/1 var(--ui);padding:5px 11px;border-radius:980px;cursor:pointer;transition:background .15s}
.ctx-chip:hover{background:color-mix(in srgb,var(--ink) 6%,transparent)}
.ctx-chip.on,.ctx-chip.px{border-color:transparent;background:color-mix(in srgb,var(--lv-red) 12%,transparent);color:var(--lv-red);font-weight:600}
.fold-h{cursor:pointer;position:relative;padding-right:24px;user-select:none;border-radius:8px}
.fold-h:focus-visible{outline:2px solid var(--focus);outline-offset:2px}
.fold-h::after{content:"";position:absolute;right:6px;top:.5em;width:7px;height:7px;border:solid var(--mute);border-width:0 1.7px 1.7px 0;transform:rotate(45deg);transition:transform .2s var(--ease);opacity:.8}
.folded>.fold-h::after{transform:rotate(-45deg);top:.62em}
.folded>:not(.fold-h){display:none!important}
.folded{gap:0!important}
.ins.folded,.card.folded{padding-bottom:12px}
.pane .ai-sec{display:flex;flex-direction:column;gap:8px}
.pane .ai-sec+.ai-sec{border-top:1px solid color-mix(in srgb,var(--ink) 8%,transparent);padding-top:12px}
.pane .ai-sec>b{font:600 13px var(--ui)}
.pane .ai-sec .row .muted{font-size:11px;border:1px solid var(--line);border-radius:5px;padding:2px 5px}
.pane .lnk{border:0;background:none;padding:0;color:var(--lv-red);font:600 inherit;font-size:inherit;cursor:pointer;text-decoration:underline;text-underline-offset:2px}
@media (prefers-reduced-motion:reduce){.pop,.pop.sheet{animation:none}}
/* choices in a menu read on one line: the name, then a short note */
/* ===== pass 4: the toolbar is four buttons that show only what is chosen; 표시 has all its controls in one table ===== */
.toolbar{gap:4px;align-items:center;padding-top:6px;padding-bottom:6px}
@media (min-width:901px){.toolbar>#foldTools{top:calc(50% - 17px)}}
.tb{display:inline-flex;flex-direction:column;align-items:flex-start;gap:4px;min-width:84px;padding:5px 11px 6px;border:0;border-radius:11px;background:transparent;color:inherit;cursor:pointer;text-align:left;font:inherit;flex:none;transition:background .15s var(--ease)}
.tb:hover{background:#ffffff14}
.tb[aria-expanded=true]{background:#ffffff26}
:root[data-mode=white] .tb:hover{background:color-mix(in srgb,var(--ink) 5%,transparent)}
:root[data-mode=white] .tb[aria-expanded=true]{background:color-mix(in srgb,var(--ink) 8%,transparent)}
.tb:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.tb:active{transform:scale(.98)}
.tb-l{display:inline-flex;align-items:center;gap:5px;font:700 11px/1 var(--ui);letter-spacing:.02em;color:#cfe3e8;white-space:nowrap}
:root[data-mode=white] .tb-l{color:color-mix(in srgb,var(--ink) 60%,transparent)}
.tb-l .gi{width:13px;height:13px;flex:none;fill:#ff9fb6;color:#ff9fb6}
:root[data-mode=white] .tb-l .gi{fill:var(--lv-red);color:var(--lv-red)}
.tb .chev{width:9px;height:6px;flex:none;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round;opacity:.75;transition:transform .2s var(--ease)}
.tb[aria-expanded=true] .chev{transform:rotate(180deg)}
.tb-v{display:inline-flex;align-items:center;gap:4px;min-height:26px;white-space:nowrap}
.tv{display:inline-flex;align-items:center;gap:6px;height:26px;padding:0 10px;border-radius:980px;font:600 13px/1 var(--ui);font-style:normal;background:#ffffff2b;color:#fff}
:root[data-mode=white] .tv{background:var(--track);color:var(--ink)}
.tv.acc,:root[data-mode=white] .tv.acc{background:var(--lv-red);color:#fff;font-size:12px;padding:0 9px}
.tv[hidden]{display:none}
.tv.acc.busy{animation:pxpulse 1.1s ease-in-out infinite}
.tv.mute,:root[data-mode=white] .tv.mute{background:none;color:inherit;opacity:.62;font-weight:500;padding:0 3px}
.tv-dots{display:inline-flex}
.tv-dots i{width:10px;height:10px;border-radius:50%;box-shadow:0 0 0 1.5px #00000024;margin-left:-3px}
.tv-dots i:first-child{margin-left:0}
.ins-tg{margin-left:auto;align-self:center}
@media (max-width:900px){.tb{padding:4px 9px 5px;min-width:0}.tv{height:24px;font-size:12.5px}}
/* 표시 menu: five switches, then a table of every category × every way */
.pop[data-k=fx]{width:580px}
.pop .fxsw{display:grid;grid-template-columns:repeat(5,1fr);gap:6px;padding:4px 8px 8px}
.pop .fxb{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;padding:13px 4px 10px;border:0;border-radius:12px;background:color-mix(in srgb,var(--ink) 5%,transparent);color:var(--ink);cursor:pointer;font:inherit;transition:background .15s,box-shadow .15s}
.pop .fxb b{font:600 12px/1.2 var(--ui)}
.pop .fxb .fx-i{font-size:15px;padding:4px 6px;min-width:30px;text-align:center;background:var(--paper);box-shadow:0 1px 2px #0000001f}
.pop .fxb .fx-i.fx-hl,.pop .fxt .fx-i.fx-hl{background:#ffe066;color:#000}
.pop .fxb .fx-i.fx-sz{font-size:19px;padding:1px 6px}
.pop .fxb:hover:not(:disabled){background:color-mix(in srgb,var(--ink) 9%,transparent)}
.pop .fxb[aria-checked=true]{background:color-mix(in srgb,var(--lv-red) 11%,var(--paper));box-shadow:inset 0 0 0 1.5px var(--lv-red)}
.pop .fxb[aria-checked=true] b{color:var(--lv-red)}
.pop .fxb-d{position:absolute;top:7px;right:7px;width:15px;height:15px;border-radius:50%;box-shadow:inset 0 0 0 1.5px color-mix(in srgb,var(--ink) 25%,transparent)}
.pop .fxb[aria-checked=true] .fxb-d{background:var(--lv-red);box-shadow:none}
.pop .fxb[aria-checked=true] .fxb-d::after{content:"";display:block;width:3px;height:7px;margin:2.5px 0 0 5.5px;border:solid #fff;border-width:0 1.7px 1.7px 0;transform:rotate(45deg)}
.pop .fxb:disabled{opacity:.42;cursor:default}
.pop .fxb:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.pop .fxt-w{overflow-x:auto;padding:0 4px 2px;overscroll-behavior-x:contain}
.pop .fxt{min-width:536px;display:flex;flex-direction:column;gap:1px}
.pop .fxt-r{display:grid;grid-template-columns:minmax(104px,1fr) 30px 30px 22px 92px 88px 84px;align-items:center;column-gap:6px;padding:3px 6px;border-radius:9px}
.pop .fxt-r:not(.fxt-h):nth-child(even){background:color-mix(in srgb,var(--ink) 3.5%,transparent)}
.pop .fxt-h{position:sticky;top:-6px;z-index:1;background:var(--paper);padding-top:4px;padding-bottom:5px;font:600 11px var(--ui);color:var(--mute)}
.pop .fxt-h .fx-i{font-size:11.5px;padding:3px 4px;min-width:20px;text-align:center;font-style:normal}
.pop .fxt-h .fx-ft{font-style:italic}
.pop .fxt .c{display:flex;justify-content:center;align-items:center;transition:opacity .15s}
.pop .fxt .c.dim{opacity:.34}
.pop .fxt .c.dim:hover,.pop .fxt .c.dim:focus-within{opacity:.9}
.pop .fxt-r .lg{justify-content:center;cursor:default;min-height:28px;padding:5px 9px;font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.pop .fxt-r.off>.lg{opacity:.45;text-decoration:line-through}
.pop .fxt .swc{width:28px;height:28px}
.pop .fxt .fsel{width:88px;max-width:88px}
.pop .fxt .rst{width:22px;height:22px;font-size:12px;padding:0}
/* the colour key shows only what is on, as it looks in the text */
.legend .lg.key{cursor:default}
.legend .lg-more{border:0;background:none;color:inherit;opacity:.78;font:500 12px var(--ui);padding:6px 8px;border-radius:980px;cursor:pointer;text-decoration:underline;text-underline-offset:2px;white-space:nowrap}
:root:not([data-mode=white]) .legend .lg-more{color:#cfe3e8}
:root[data-mode=white] .legend .lg-more{color:var(--mute)}
.legend .lg-more:hover{opacity:1}
.legend .syn-tip b{font-weight:700;margin-right:5px;color:#ff9fb6}
:root[data-mode=white] .legend .syn-tip b{color:var(--lv-red)}
.pop.sheet[data-k=fx]{width:auto}
@media (max-width:600px){.pop .fxt{min-width:500px}.pop .fxt-r{grid-template-columns:82px 30px 30px 22px 92px 88px 84px}.pop .fxsw{gap:4px;padding:4px 4px 8px}.pop .fxb{padding:12px 2px 9px;gap:6px}.pop .fxb b{font-size:11px;letter-spacing:-.02em}.pop .fxb-d{top:5px;right:5px;width:13px;height:13px}.pop .fxb[aria-checked=true] .fxb-d::after{margin:2px 0 0 4.8px;height:6px}}
/* 페이지 넘김 (frontend/pager.js): the sheet is one page high and clips; its text sits in one strip (.pg-flow) laid out in
   columns, one page per view, the column gap being the two side margins so every page keeps its margins. Turning slides
   the strip on its own layer (a transform), so the text is not drawn again while it moves. Figures and tables stay whole
   where they fit on one page. */
/* the scroll bar the page view hides keeps its room, so the text is exactly as wide as in the scroll view and every line
   breaks at the same word (switching views keeps the same first line) */
@media (min-width:901px){.paged .reader-wrap{scrollbar-gutter:stable}}   /* wide: the reading area scrolls */
@media (max-width:900px){.pg-root{scrollbar-gutter:stable}}             /* narrow: the window scrolls */
.paged .reader-wrap{overflow:hidden}
.paged .paper{box-sizing:border-box;height:var(--pgh,70vh);min-height:0;overflow:hidden;touch-action:pan-y pinch-zoom;overscroll-behavior-x:contain}
.pg-flow{height:100%;column-count:1;column-gap:var(--pgg,96px);column-fill:auto;will-change:transform;backface-visibility:hidden;overflow-x:visible;overflow-y:clip}
.paged .pg-flow>.pg-far{visibility:hidden}
.paged .paper .para.fig{break-inside:avoid}
.paged .paper .para.h,.paged .paper h1{break-after:avoid}
.paged .paper .para.fig img{max-height:var(--pgx,calc(var(--pgc,60vh) - 4.5em));width:auto;max-width:100%;object-fit:contain}
/* a table starts right where the text before it ends: as many rows as there is room for, the rest on the next pages, cut
   between rows, its heading row again at the top of each page and its caption kept with its first rows — so no page is
   left half empty for a table. One wider than the page is cut at the page's edge and slides sideways under the hand
   (pager.js), a soft edge showing the side where more columns are. Neither is a box that scrolls: a box that scrolls
   cannot be divided between pages. (Pictures cannot be cut, and stay whole.) */
.paged .ptable-wrap{overflow:visible}
.paged .paper .para.fig.rebuilt{break-inside:auto}
.paged .para.fig.rebuilt figcaption{break-after:avoid}
.paged .ptable thead{break-inside:avoid;break-after:avoid}
.paged .ptable tr{break-inside:avoid}
.paged .ptable tbody tr.pg-cut{break-inside:auto}   /* taller than a quarter of a page (pager.js): may go on over the page turn */
.paged .ptable-wrap.pg-pan{overflow-x:clip;overflow-y:visible}
.paged .ptable-wrap.pg-pan>table{transform:translateX(var(--pan,0px))}   /* a transform: moving it lays nothing out again (57 → 17 ms a frame) */
.paged .ptable-wrap.pg-r{-webkit-mask-image:linear-gradient(90deg,#000 calc(100% - 32px),#0000);mask-image:linear-gradient(90deg,#000 calc(100% - 32px),#0000)}
.paged .ptable-wrap.pg-l{-webkit-mask-image:linear-gradient(90deg,#0000,#000 32px);mask-image:linear-gradient(90deg,#0000,#000 32px)}
.paged .ptable-wrap.pg-l.pg-r{-webkit-mask-image:linear-gradient(90deg,#0000,#000 32px,#000 calc(100% - 32px),#0000);mask-image:linear-gradient(90deg,#0000,#000 32px,#000 calc(100% - 32px),#0000)}
.paged .pg-flow>.para.pg-cap{break-after:avoid;break-inside:avoid}
.paged .pg-flow>.para.h{break-inside:avoid}
.paged .paper .s,.paged .paper .tr{orphans:2;widows:2}
.pg-drag,.pg-drag *{-webkit-user-select:none!important;user-select:none!important;cursor:grabbing!important}
/* a later part of a paragraph that runs over two pages shows its stretch of the paragraph's pen marks (pager.js) */
.pg-slice{position:absolute;left:0;right:0;overflow:hidden;pointer-events:none}
.pg-slice>svg{position:absolute;left:0;overflow:visible}
.pg-nav[hidden]{display:none}
.pg-arr{position:absolute;top:var(--pgy,50%);z-index:6;width:44px;height:44px;margin-top:-22px;border:0;border-radius:50%;display:grid;place-items:center;padding:0;color:var(--ink);cursor:pointer;
  background:color-mix(in srgb,var(--paper) 74%,transparent);-webkit-backdrop-filter:blur(16px) saturate(1.7);backdrop-filter:blur(16px) saturate(1.7);
  box-shadow:0 0 0 .5px #0000001a,0 1px 2px #0000001a,0 8px 22px #00000024;opacity:0;transform:scale(.9);transition:opacity .28s var(--ease),transform .38s cubic-bezier(.34,1.56,.64,1),background .2s}
.pg-prev{left:var(--pgxl,8px)}.pg-next{left:var(--pgxr,calc(100% - 52px))}
.pg-arr svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
@media (hover:hover){.paged .reader-wrap:hover .pg-arr:not(:disabled){opacity:1;transform:scale(1)}}
.pg-arr:focus-visible{opacity:1;transform:scale(1);outline:2px solid var(--lv-red);outline-offset:2px}
.paged .reader-wrap .pg-arr:hover{transform:scale(1.07)}
.paged .reader-wrap .pg-arr:active{transform:scale(.92);transition-duration:.08s}
.pg-arr:disabled{pointer-events:none}
.pg-ind{position:absolute;left:var(--pgcx,50%);top:var(--pgby,auto);z-index:6;transform:translateX(-50%);display:flex;align-items:center;gap:12px;padding:7px 14px;border-radius:980px;
  background:color-mix(in srgb,var(--paper) 72%,transparent);-webkit-backdrop-filter:blur(16px) saturate(1.7);backdrop-filter:blur(16px) saturate(1.7);
  box-shadow:0 0 0 .5px #00000014,0 1px 2px #00000012,0 6px 18px #0000001c;font:600 12px/1 var(--ui);color:var(--mute);font-variant-numeric:tabular-nums;white-space:nowrap}
.pg-bar{position:relative;display:block;width:clamp(90px,22vw,240px);height:18px;cursor:pointer;touch-action:none;outline:none}
.pg-bar::before{content:"";position:absolute;left:0;right:0;top:50%;height:4px;margin-top:-2px;border-radius:2px;background:var(--track,#7676801f)}
.pg-bar i{position:absolute;left:0;right:0;top:50%;height:4px;margin-top:-2px;border-radius:2px;background:var(--lv-red);transform-origin:0 50%;scale:0 1;will-change:scale}
.pg-bar b{position:absolute;top:50%;left:0;width:14px;height:14px;margin:-7px 0 0 -7px;border-radius:50%;background:var(--thumb,#fff);box-shadow:var(--thumb-sh,0 2px 6px #0003);transition:scale .3s cubic-bezier(.34,1.56,.64,1);will-change:translate}
.pg-bar:hover b,.pg-bar[data-drag] b{scale:1.25}
.pg-bar:focus-visible b{outline:2px solid var(--lv-red);outline-offset:2px}
.pg-num{min-width:52px;text-align:right}
@media (max-width:900px){
  body.paged{overflow:hidden;height:100%}
  /* the analysis panel open over the lower page: the page can be pushed up to read what is under it */
  body.paged:not(.no-insp):has(.insp:not(.min)){overflow:visible;height:auto}
  body.paged:not(.no-insp) .shell:has(.insp:not(.min)) .reader-wrap{padding-bottom:calc(48vh + 24px)}
  .paged .shell:has(.insp.min) .reader-wrap{padding-bottom:0}
  .paged .reader-wrap{overflow:hidden;padding-bottom:0}
}
@media (prefers-reduced-motion:reduce){.pg-arr,.pg-bar b{transition:none}}
/* 보기 by grammar (한국어 · 영어 기준): colours of the categories only one of them has, following each reading mode */
:root{--c-josa:var(--c-func);--tc-josa:var(--tc-func);--c-aux:var(--c-func);--tc-aux:var(--tc-func);
  --c-adp:light-dark(#a9e0d8,#1d5c52);--tc-adp:light-dark(#127064,#8fe0d4);--c-conj:light-dark(#f2c9bd,#6a3326);--tc-conj:light-dark(#a8432a,#ffab94);
  --c-intj:light-dark(#ffc6cc,#7a2430);--tc-intj:light-dark(#b8283c,#ff9aa8);--r-independent:var(--c-intj);--tr-independent:var(--tc-intj);
  --p-NP:var(--c-noun);--tp-NP:var(--tc-noun);--p-VP:var(--c-verb);--tp-VP:var(--tc-verb);--p-PP:var(--r-object);--tp-PP:var(--tr-object);
  --p-ADJP:var(--c-adj);--tp-ADJP:var(--tc-adj);--p-ADVP:var(--c-adv);--tp-ADVP:var(--tc-adv)}
.c-pos .wi>.m{border-radius:0}.c-pos .wi>.m:first-child{border-radius:3px 0 0 3px}.c-pos .wi>.m:last-child{border-radius:0 3px 3px 0}
.pseg-w{display:flex;flex-wrap:wrap;gap:8px 16px;padding:8px 12px 2px}
.pseg{display:flex;align-items:center;gap:8px}
.pseg-l{display:flex;flex-direction:column;gap:2px;font:600 11.5px/1.15 var(--ui);color:var(--mute)}
.pseg-l small{font-weight:500;font-size:10px;opacity:.85}
.pseg-b{display:inline-flex;padding:2px;border-radius:9px;background:color-mix(in srgb,var(--ink) 8%,transparent)}
.pseg-b button{border:0;background:none;font:600 12.5px/1 var(--ui);color:var(--ink);padding:6px 12px;border-radius:7px;cursor:pointer;transition:background .2s var(--ease),box-shadow .2s var(--ease)}
.pseg-b button[aria-checked=true]{background:var(--paper);box-shadow:0 1px 3px #0000002e,0 0 0 .5px #0000001a}
.pop .lg-all{background:var(--paper);color:var(--ink)}
.pop .lg-all[aria-pressed=true]{background:var(--ink);color:var(--paper)}
.pop .lg.pick{box-shadow:0 0 0 2px var(--ink)}
.tv.std{font-size:11px;font-weight:600;padding:0 7px;background:none;opacity:.78}
#tip{position:fixed;z-index:90;max-width:min(300px,calc(100vw - 12px));padding:7px 11px;border-radius:10px;background:color-mix(in srgb,var(--ink) 92%,transparent);color:var(--paper);font:500 12.5px/1.45 var(--ui);box-shadow:0 8px 26px #0000003a;pointer-events:none;opacity:0;transform:translateY(3px) scale(.98);transition:opacity .16s var(--ease),transform .22s var(--ease)}
#tip.on{opacity:1;transform:none}
#tip[hidden]{display:none}
/* a word longer than the line (a DOI, a web address) breaks instead of making the page wider than a phone — a wider
   page slid left and right under the finger while scrolling. Tables keep their own widths (min-content is unchanged). */
#reader{overflow-wrap:break-word}
/* a message hides by its own height, however many lines it wraps to on a phone */
.toast{bottom:calc(20px + env(safe-area-inset-bottom,0px));transform:translateX(-50%) translateY(calc(100% + 40px));opacity:0;visibility:hidden;pointer-events:none;transition:transform .25s,opacity .2s,visibility 0s .25s}
.toast.on{transform:translateX(-50%) translateY(0);opacity:1;visibility:visible;pointer-events:auto;cursor:pointer;transition:transform .25s,opacity .2s}
/* 전체화면 (Z): only the text and the pen tools */
body.full .top,body.full .toolbar,body.full #legend,body.full .insp,body.full .lib,body.full .pg-nav,body.full #pop{display:none!important}
body.full .shell{grid-template-columns:minmax(0,1fr)!important}
body.full .shell>.reader-wrap{grid-column:1}
body.full .reader-wrap{padding-top:max(22px,env(safe-area-inset-top,0px))}
body.full:not(.paged) .reader-wrap{padding-bottom:max(30vh,env(safe-area-inset-bottom,0px))}
/* a tap shows, top right: 세로 · 가로 화면 맞춤 (O) and 끝내기 */
.full-bar{position:fixed;top:max(12px,env(safe-area-inset-top,0px));right:max(12px,env(safe-area-inset-right,0px));z-index:70;display:flex;align-items:center;gap:8px;opacity:0;transform:translateY(-8px) scale(.96);pointer-events:none;transition:opacity .22s var(--ease),transform .32s var(--ease)}
body.full .full-bar.on,body.full .full-bar:has(:focus-visible){opacity:1;transform:none;pointer-events:auto}
body:not(.full) .full-bar{display:none}
.full-x,.full-fit{display:inline-flex;align-items:center;border:0;border-radius:980px;background:color-mix(in srgb,var(--ink) 80%,transparent);color:var(--paper);font:600 13px/1 var(--ui);-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px);box-shadow:0 6px 22px #0000002e}
.full-x{gap:6px;padding:8px 13px 8px 11px;cursor:pointer}
.full-x svg,.full-fit svg{width:14px;height:14px;flex:none}
.full-fit{padding:3px;gap:2px}
.full-fit button{display:inline-flex;align-items:center;gap:5px;padding:5px 10px 5px 8px;border:0;border-radius:980px;background:transparent;color:inherit;font:inherit;cursor:pointer;opacity:.7;transition:background .2s,opacity .2s}
.full-fit button[aria-checked=true]{background:color-mix(in srgb,var(--paper) 24%,transparent);opacity:1}
.full-fit button:hover{opacity:1}
/* the page reaches down to the foot of the screen: 전체화면 has no page bar (pager.js reads --pgfoot) */
body.full #reader{--pgfoot:18px}
/* 가로 화면 맞춤 (app.js): the one page is made as wide as the screen, and its text, pictures and tables are laid out across
   it again; the pen bar keeps to the left margin beside it */
body.full.fit-wide .paper,body.full.fit-wide .inkdock{max-width:none}
/* the pen tools stay in 전체화면: on wide screens the bar stands in the left margin beside the text (as with the library closed) */
@media (min-width:901px){
  body.full .reader-wrap{padding-left:max(clamp(12px,3vw,40px),66px)}
  body.full .inkdock .inkbar{left:auto;right:calc(100% + 10px);top:0}
}
/* narrow screens: the bar keeps its own row at the top, clear of the phone's status bar */
@media (max-width:900px){body.full .inkdock{top:env(safe-area-inset-top,0px)}}
/* a phone on its side: the screen is short, so the bar leaves its row and stands in the left margin as on wide screens,
   and the page gets the whole height. Opened, it scrolls when its tools are taller than the screen; its palette opens
   beside the button (ink.js), not inside the bar */
@media (max-width:900px) and (orientation:landscape) and (max-height:560px){
  body.full .reader-wrap{padding-left:max(66px,calc(env(safe-area-inset-left,0px) + 56px))}
  body.full .inkdock{height:0;margin:0 auto;padding:0;background:none;top:0}
  body.full .inkbar,body.full .inkbar.closed{position:absolute;left:auto;right:calc(100% + 10px);top:0;flex-direction:column;max-width:none;max-height:calc(100vh - 24px);overflow:hidden auto}
  body.full .ink-tools{flex-direction:column}
  body.full .ink-tg{flex-direction:column;width:40px;padding:4px 2px;font-size:10px;gap:1px}
  body.full .ink-sep{width:24px;height:1px;margin:3px 0}
}
/* 분석 · 보기 · 설정 menus: what belongs to a choice hangs under it, joined by a line — 문장성분's size and 병렬 구조 in 보기,
   겹쳐 보기 under 문장 · 구 · 의미 유사도 in 분석 */
.pop[data-k=color]{width:392px}
/* 표시, opened from the 보기 menu in a pop-up of its own: ‹ 보기 goes back */
.pop-hd{display:flex;align-items:center;gap:2px;padding:2px 0 0}
.pop-hd h4{flex:1;margin:4px 6px!important}
.pop-back{border:0;background:none;color:var(--lv-red);font:600 13px/1 var(--ui);padding:8px 10px;border-radius:8px;cursor:pointer;white-space:nowrap;flex:none}
.pop-back:hover{background:color-mix(in srgb,var(--lv-red) 8%,transparent)}
.pop-back:focus-visible{outline:2px solid var(--focus);outline-offset:-2px}
/* 전체화면: the icon beside the menus */
.tb-ic{display:inline-grid;place-items:center;width:42px;height:42px;flex:none;border:0;border-radius:11px;background:transparent;color:#cfe3e8;cursor:pointer;transition:background .15s var(--ease)}
:root[data-mode=white] .tb-ic{color:color-mix(in srgb,var(--ink) 72%,transparent)}
.tb-ic svg{width:19px;height:19px}
.tb-ic:hover{background:#ffffff14;color:#fff}
:root[data-mode=white] .tb-ic:hover{background:color-mix(in srgb,var(--ink) 5%,transparent);color:var(--ink)}
.tb-ic:focus-visible{outline:2px solid var(--focus);outline-offset:1px}
.tb-ic:active{transform:scale(.95)}
@media (max-width:900px){.tb-ic{width:38px;height:38px}}
/* 보기 프리셋 beside 전체화면 and 글자 크기: a numbered tile, filled while its look is on screen, dashed while ★ is empty */
.pre-g{display:inline-flex;flex:none}
.tb-ic.pre{width:32px;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none;touch-action:manipulation}
.tb-ic.pre i,.pre-i{display:grid;place-items:center;width:21px;height:21px;box-sizing:border-box;border:1.6px solid currentColor;border-radius:7px;font:700 11.5px/1 var(--ui);font-style:normal}
.tb-ic.pre.vac i,.pre-i.vac{border-style:dashed;opacity:.65}
.tb-ic.pre[aria-pressed=true] i,.pre-i.on{background:var(--lv-red);border-color:var(--lv-red);color:#fff;opacity:1}
.pre-r{display:flex;align-items:center;gap:4px}.pre-r .pr{flex:1;min-width:0}
.pre-i{color:var(--mute)}
.pre-a{display:flex;gap:4px;flex:none;padding-right:6px}
.pre-a button{border:0;background:var(--track);color:var(--ink);border-radius:980px;padding:5px 11px;font:500 12px var(--ui);cursor:pointer;min-height:28px;white-space:nowrap}
.pre-a button:hover{background:color-mix(in srgb,var(--ink) 12%,transparent)}
@media (max-width:900px){.tb-ic.pre{width:30px}}
/* the 구문 트리's colours: 절 and 구 (one colour per layer, apart from the 성분 colours), and the height of a 병렬 in it —
   --pl1 right under the sentence (red) down to --pl5 and lower (violet), the same in the tree and on its numbers in the text */
/* pastel (user, 2026-12-26): light in every theme, so what sits on them is dark (--plt); a pastel used as text is mixed with --ink */
:root{--pl1:light-dark(#f4a7a7,#f7b8b8);--pl2:light-dark(#f8c58c,#fad3a4);--pl3:light-dark(#9fd8a9,#b4e3bc);--pl4:light-dark(#9fc3f0,#b6d2f5);--pl5:light-dark(#c9adeb,#d8c3f1);--plt:#1f2328}
:root[data-mode=white]{--pl1:#f4a7a7;--pl2:#f8c58c;--pl3:#9fd8a9;--pl4:#9fc3f0;--pl5:#c9adeb}
.stv .nd.k-par text{fill:color-mix(in srgb,var(--c) 45%,var(--ink))}
.cg.pl .cg-i span i,.cg.pl .cg-i em{color:color-mix(in srgb,var(--sgc) 45%,var(--ink))}
.plk{display:inline-flex;align-items:center;gap:3px;font:500 11px var(--ui);color:var(--mute);vertical-align:middle;white-space:nowrap}
.plk i{display:inline-block;width:9px;height:9px;border-radius:50%}.st-lg .plk i::before{content:none}
:root{--x-phrase:light-dark(#5b4bdb,#a9a1ff);--x-clause:light-dark(#c0267e,#ff8fca)}
:root[data-mode=contrast]{--x-phrase:light-dark(#3a1fd1,#b9b0ff);--x-clause:light-dark(#a3005f,#ff9ad2)}
:root[data-mode=sepia]{--x-phrase:light-dark(#5a4aa8,#b4aae6);--x-clause:light-dark(#a33a6e,#e8a0c4)}
:root[data-mode=white]{--x-phrase:#5b4bdb;--x-clause:#c0267e}
#reader .cl[data-cx*=b]::before,#reader .ph[data-cx*=a]::after{content:none}
/* 병렬 on the page: a number in a filled circle before each item, coloured by the height of its 병렬 in the 구문 트리 */
.pnw{white-space:nowrap;position:relative}
.pnw.pnw-l{white-space:normal;word-break:keep-all}   /* a long word under a mark (a contents line's run of dots) may wrap, so it never runs on into the next page */
.pnw-l>.pn[data-n]{bottom:calc(100% - .4em - 1px)}.pnw-l>.pn[data-k=clause]{bottom:calc(100% - .3077em - 1px)}   /* (its line, wrapped, gets no room for the mark from the ::after below, so the mark keeps within it) */
.par-on:not(.g-word):not(.g-morph) .paper{line-height:2.15}
.par-on:not(.g-word):not(.g-morph) .pnw::after{content:"";display:inline-block;width:0;height:1.53em;vertical-align:baseline}   /* a marked word's line reaches up to the top of its mark: on a page's first line the mark stays on that page (above the line, a column turn would leave a sliver of it at the foot of the page before) */
.paged.par-on:not(.g-word):not(.g-morph) .pnw.pnw-c::after{height:1.69em}   /* a 절 mark, 1.3× taller: on a page the line reaches up to its top too (the scroll view keeps its even spacing; the mark fits in the space between lines there) */
.par-on.g-word .s,.par-on.g-morph .s{position:relative;top:.55em}   /* 단어 · 형태소: a row's marks stand above its boxes (a 절 mark .51em); the sentences sit that much lower in their rows, whose spacing stays, so on a page's first row the marks are not cut off at the top (user, 2026-12-26) */
.g-word .pnw,.g-morph .pnw{display:inline-flex;vertical-align:top;max-width:100%}
.pi{--pld:color-mix(in oklab,var(--plc) 55%,var(--ink));text-decoration:underline 1px var(--pld);text-underline-offset:var(--plo,-1.04em);text-decoration-skip-ink:none}
.g-word .pi,.g-morph .pi{vertical-align:top;line-height:1.35}
/* 구문 트리 선 (보기, L; insight.js paintTreeLine): over each word, and each space between two words of one sentence, a 5 px
   band in the colour of the word's height in the 구문 트리 (--tl; a gradient where the height changes), in the 병렬 lines'
   track (user, 2026-12-26): its lower edge on the lower edge of the 병렬 marks, where a 병렬 item's thin line runs (.168em
   below the top of a word's box; that line, drawn with the text, shows on the band's lower edge), so it sits just over the
   letters. It is a background in a top padding (an inline's padding moves no line); the second, empty layer keeps the 보기's
   highlight colour to the letters as before. The band keeps level with the sentence's own letters for a word set larger or
   smaller (--tlf: the sentence's letter size, 1.137 / .969: the letters' ascent and the mark's lower edge in em). In 단어 ·
   형태소 a word's box reaches up by a negative margin (its place stays), the spaces raised to the words' first line. */
@property --tlf{syntax:'<length>';inherits:true;initial-value:0px}
.tl-on .s{--tlf:1em}
.tl-on .s .w[data-tl],.tl-on .s .tlsp{--tl:linear-gradient(90deg,var(--tlL),var(--tlC) 50%,var(--tlR))}
.tl-on:not(.g-word):not(.g-morph) .s .w[data-tl],.tl-on:not(.g-word):not(.g-morph) .s .tlsp{--tlb:calc(1.137em - .969 * var(--tlf));padding-top:max(0px,calc(5px - var(--tlb)));background-image:var(--tl),linear-gradient(#0000,#0000)!important;background-size:100% 5px,auto!important;background-position:0 max(0px,calc(var(--tlb) - 5px)),0 0!important;background-repeat:no-repeat!important;background-clip:padding-box,content-box!important}
.tl-on .s .tlsp{margin:0 -1px;padding-left:1px;padding-right:1px}   /* a space's band reaches 1 px over each word beside it (no seam where they meet; the space keeps its width) */
.tl-on.g-word .s span.w[data-tl],.tl-on.g-morph .s span.w[data-tl]{margin-top:min(0px,calc(.168em - 5px));padding-top:max(0px,calc(5px - .168em));background-image:var(--tl)!important;background-size:100% 5px!important;background-repeat:no-repeat!important;background-position:0 max(0px,calc(.168em - 5px))!important}
.tl-on.g-word .s .tlsp,.tl-on.g-morph .s .tlsp{vertical-align:top;line-height:1.35;padding-top:max(0px,calc(5px - .209em));background:var(--tl) 0 max(0px,calc(.209em - 5px))/100% 5px no-repeat}
.tl-on.g-word .s .pi span.w[data-tl],.tl-on.g-morph .s .pi span.w[data-tl]{background-image:linear-gradient(var(--pld),var(--pld)),var(--tl)!important;background-size:100% 1px,100% 5px!important;background-position:0 calc(max(5px,.168em) - 1px),0 max(0px,calc(.168em - 5px))!important}
/* 물결 (트리 선 › 물결, ⇧L; user, 2026-12-27): the line's thickness follows the height too (insight.js paintTreeLine: --ta ·
   --tm · --tz, its thickness at a word's left edge, middle and right edge in 7.5 px) — 7.5 px at the top of the sentence's
   tree, down to .75 px at its lowest. Its lower edge stays where it is; only its top rises and falls. A word holds its own thickness in its
   middle and goes over to the one beside it in an S curve out to its edge (smoothstep), where the space between the two
   (flat) takes their mean, so the line runs on like a wave. Where the thickness changes over a word, that half of its band
   is six strips side by side, each as tall as the curve over it and in the colours of the line there; drawn as
   backgrounds, it keeps to a word broken over two lines as the plain line does and never touches the letters (a clip-path
   would cut a broken word's second line away). The rules are written by the script below this stylesheet. */
.g-word .pi .w,.g-morph .pi .w{background-image:linear-gradient(var(--pld),var(--pld))!important;background-size:100% 1px!important;background-repeat:no-repeat!important;background-position:0 calc(.168em - 1px)!important}
/* a 병렬 item's mark (절1 · 명2 …) sits just over the letters of the item's first word (≈1.5 px above a Hangul top), its left edge on the word's, and its item's thin line (.pi, an underline raised to the mark's lower edge) comes out of its lower right corner (user, 2026-12-26); the text keeps its spacing.
   The shape is the kind of 병렬 — pill 절 · 전치사구, square 명사 · 형용사, pointed 서술어 · 부사; hollow for the 구 that modify
   (::after paints the inside) — and the colour (--pnc) its height in the 구문 트리. Each has a 1 px outline in a deeper shade
   of that colour (--pnd), and its item's line is in that shade too, so a mark stands out from the 구문 트리 선 and the
   highlights in the same pastel colours (user, 2026-12-26: the marks were hard to make out). A filled mark's outline is
   always dark (it rims a pastel); a hollow one's ring and the line take the text colour's side, so they show on a dark page */
.pn[data-n]::before{content:attr(data-n)}
.pn[data-n]{--pnc:var(--ink);--pnd:color-mix(in oklab,var(--pnc) 55%,#000);position:absolute;left:0;bottom:calc(100% - .4em);z-index:1;isolation:isolate;display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;height:1.25em;padding:0 .42em;margin:0;border-radius:99px;background:var(--pnd);color:var(--plt);font:700 .42em/1 var(--ui);font-style:normal;font-variant-numeric:tabular-nums;letter-spacing:-.02em;text-indent:0;white-space:nowrap;user-select:none;-webkit-user-select:none;cursor:default}
.pn[data-k=clause]{font-size:.546em;bottom:calc(100% - .3077em)}   /* 절 marks 1.3× as large (user, 2026-12-26), their lower edge where the others' is (.4em / 1.3) */
.pn[data-n]::after{content:"";position:absolute;inset:1px;z-index:-1;border-radius:inherit;background:var(--pnc)}
.pn[data-k=VP]::after{inset:1px 1.35px;border-radius:0;clip-path:polygon(0 50%,.44em 0,calc(100% - .44em) 0,100% 50%,calc(100% - .44em) 100%,.44em 100%)}
.pn[data-k=NP],.pn[data-k=ADJP]{border-radius:.25em}
.pn[data-k=VP],.pn[data-k=ADVP]{border-radius:0;padding:0 .7em;clip-path:polygon(0 50%,.55em 0,calc(100% - .55em) 0,100% 50%,calc(100% - .55em) 100%,.55em 100%)}
.pn[data-k=ADJP],.pn[data-k=ADVP],.pn[data-k=PP]{--pnd:color-mix(in oklab,var(--pnc) 55%,var(--ink));color:var(--pnd)}
.pn[data-k=ADJP]::after,.pn[data-k=PP]::after{inset:.17em;background:var(--paper)}
.pn[data-k=ADVP]::after{inset:.18em .3em;background:var(--paper);clip-path:polygon(0 50%,.42em 0,calc(100% - .42em) 0,100% 50%,calc(100% - .42em) 100%,.42em 100%)}
.psk{--plt:var(--paper);display:inline-flex;flex-wrap:wrap;align-items:center;gap:2px 0;font:500 11px var(--ui);color:var(--mute);vertical-align:middle}
.psk .pn[data-n]{position:relative;left:auto;bottom:auto;--pnc:var(--mute);font-size:9px;vertical-align:0;margin:0 3px 0 7px}
`;
  /* 물결 (see its note above). A band as thick all along (most words, and every space) is one layer; where the thickness
     changes over a word (data-tw: l its left half, r its right, lr both, insight.js) that half is six strips side by side —
     strip i covers [i/12, (i+1)/12] of the word, going from --ta to --tm in the left half and from --tm to --tz in the
     right, as tall as the S curve at its middle, in the colours of the line there. (Notes here as in the style sheet, so
     the kept copy leaves them out: gas/web.js lean.) */
  const r4 = x => String(+x.toFixed(4)), mix = (p, q, f) => f < 1e-6 ? 'var(' + p + ')' : f > 1 - 1e-6 ? 'var(' + q + ')' : 'color-mix(in oklab,var(' + p + '),var(' + q + ') ' + r4(f * 100) + '%)';
  const T5 = '100% calc(var(--tm) * 7.5px)', P5 = '0 calc(var(--tyb) - var(--tm) * 7.5px)', SL = [];   /* SL: [height, image, size, position] a strip */
  for (let i = 0; i < 12; i++) {
    const R = i > 5, j = i % 6, u = (j + .5) / 6, s = u * u * (3 - 2 * u), x0 = r4(i * 100 / 12) + '%', x1 = r4((i + 1) * 100 / 12) + '%';
    const p = R ? '--tlC' : '--tlL', q = R ? '--tlR' : '--tlC', a = R ? '--tm' : '--ta', b = R ? '--tz' : '--tm', k = r4(7.5 * (1 - s));
    SL.push(['--h' + i + ':calc((var(' + a + ') * ' + k + ' + var(' + b + ') * ' + r4(7.5 - k) + ') * 1px)',
      'linear-gradient(90deg,#0000 ' + x0 + ',' + mix(p, q, j / 6) + ' ' + x0 + ',' + mix(p, q, (j + 1) / 6) + ' ' + x1 + ',#0000 ' + x1 + ')',
      '100% var(--h' + i + ')', '0 calc(var(--tyb) - var(--h' + i + '))']);
  }
  const half = (L, R) => ['', 'linear-gradient(90deg,' + L + ',' + R + ')', T5, P5];   /* the half that keeps its thickness */
  const V = { l: SL.slice(0, 6).concat([half('#0000 50%,var(--tlC) 50%', 'var(--tlR)')]), r: [half('var(--tlL)', 'var(--tlC) 50%,#0000 50%')].concat(SL.slice(6)), lr: SL };
  const P = '.tw-on:not(.g-word):not(.g-morph) .s ', Q = s => '.tw-on.g-word .s ' + s + ',.tw-on.g-morph .s ' + s, col = (L, n) => L.map(x => x[n]).join(',');
  let wave = '\n' + P + '.w[data-tl],' + P + '.tlsp{--tyb:max(7.5px,var(--tlb));padding-top:max(0px,calc(7.5px - var(--tlb)));background-size:' + T5 + ',auto!important;background-position:' + P5 + ',0 0!important}'   /* --tyb: the band's lower edge from the top of the box */
    + Q('span.w[data-tl]') + '{--tyb:max(7.5px,.168em);margin-top:min(0px,calc(.168em - 7.5px));padding-top:max(0px,calc(7.5px - .168em));background-size:' + T5 + '!important;background-position:' + P5 + '!important}'
    + Q('.pi span.w[data-tl]') + '{background-size:100% 1px,' + T5 + '!important;background-position:0 calc(var(--tyb) - 1px),' + P5 + '!important}'
    + Q('.tlsp') + '{--tyb:max(7.5px,.209em);padding-top:max(0px,calc(7.5px - .209em));background-size:' + T5 + ';background-position:' + P5 + '}';
  for (const t in V) {
    const L = V[t], w = '.w[data-tw=' + t + ']', h = L.map(x => x[0]).filter(Boolean).join(';') + ';';
    wave += P + w + '{' + h + 'background-image:' + col(L, 1) + ',linear-gradient(#0000,#0000)!important;background-size:' + col(L, 2) + ',auto!important;background-position:' + col(L, 3) + ',0 0!important;background-clip:' + 'padding-box,'.repeat(L.length) + 'content-box!important}'
      + Q('span' + w) + '{' + h + 'background-image:' + col(L, 1) + '!important;background-size:' + col(L, 2) + '!important;background-position:' + col(L, 3) + '!important}'
      + Q('.pi span' + w) + '{background-image:linear-gradient(var(--pld),var(--pld)),' + col(L, 1) + '!important;background-size:100% 1px,' + col(L, 2) + '!important;background-position:0 calc(var(--tyb) - 1px),' + col(L, 3) + '!important}';
  }
  const st = document.createElement('style'); st.id = 'lvStyle'; st.textContent = css + wave;
  (document.head || document.documentElement).appendChild(st);
});
