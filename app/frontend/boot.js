/* LinguaVec Web — frontend/boot.js
 * The one loader for both editions.
 *
 *  - Artifact (claude.ai): index.html loads this file, and it loads the rest from the artifact's own files.
 *  - Web edition (Google Apps Script): the server page (gas/Code.gs) sets window.LV_BOOT and loads this very
 *    file from the short address's GitHub Pages site (…/linguavec/app/), where every artifact publish also puts
 *    the same files. (Until 2026-12 it read the artifact's own address; claude.ai no longer serves artifact files
 *    to other sites.) That copy of this file carries BUILD, a stamp of the files it came with: the other files
 *    are asked for with ?v=BUILD, so a page never mixes files of two publishes and a new publish is never cached.
 *
 * The two editions differ in one file: the backend client. The artifact uses backend/service.js (Claude and
 * the Google Drive connector of claude.ai), the web edition uses gas/web.js (the reader's own AI key and Drive).
 * frontend/dev.js is the developer side and is left out of the web edition.
 *
 * Every file in the list is written as  LV_FILE('its/path.js', function (G) { … });
 * LV_FILE runs the function and keeps it, so the page holds each file's text (fn.toString()). The web edition's
 * owner page uses that to renew the copy the server keeps for the day these live files cannot be reached
 * (gas/web.js → renewCopy). The styles are in frontend/style.js for the same reason: a page on another site
 * cannot read a .css file's text, but it can run a script.
 *
 * To add a script to the app, add it to `files` below — both editions and the kept copy pick it up.
 */
(function (G) {
  'use strict';
  if (G.LV_STARTED) return;                               // the web page already gave up on us and opened its kept copy
  G.LV_STARTED = true;
  const LV = G.LV = G.LV || {};
  const me = document.currentScript;
  const base = me && me.src ? me.src.replace(/frontend\/boot\.js(?:[?#].*)?$/, '') : '';
  const web = !!G.LV_BOOT;
  const BUILD = 'f058307a3d';                                       // filled in the GitHub Pages copy when the files are copied there; empty here
  const ver = BUILD ? '?v=' + BUILD : '';
  LV.WEB_APP = 'https://script.google.com/macros/s/AKfycbyeuG2LqJ3M0QQ1CUwwSkBCZK7BtbUm6pH_zuxhs_VvFMSo-UpwpP03At5nB4-EgzLNRw/exec';   // the address general users open
  LV.SHORT = 'https://omnianomino.github.io/linguavec/';   // the short address (GitHub Pages) that opens LV.WEB_APP
  const NLP = 'https://unpkg.com/compromise@14.14.0/builds/compromise.js';
  const files = forWeb => ['frontend/style.js', 'frontend/page.js', 'backend/engine.js', 'backend/lexicon.js', 'backend/translate.js', forWeb ? 'backend/openmt.js' : '', 'backend/ai.js', forWeb ? 'gas/web.js' : 'backend/service.js',
    forWeb ? '' : 'frontend/dev.js', 'frontend/ink.js', 'frontend/pdf.js', 'frontend/pdfin.js', 'frontend/insight.js', 'frontend/pager.js', 'frontend/app.js'].filter(Boolean);
  const FILES = files(web);
  LV.boot = { base, web, files, nlp: NLP };
  LV.src = {};
  G.LV_FILE = (name, fn) => { LV.src[name] = fn; fn(G); };

  const head = document.head || document.documentElement;
  const add = (tag, props) => { const el = document.createElement(tag); Object.keys(props).forEach(k => { el[k] = props[k]; }); head.appendChild(el); return el; };

  /* The scripts, run in this order. If one does not arrive the web page opens its kept copy (LV_FAIL). */
  let left = FILES.length, failed = false;
  const fail = what => {
    if (failed) return; failed = true;
    if (G.LV_FAIL) G.LV_FAIL(what);
    else { G.LV_HALT = true; if (document.body) document.body.insertAdjacentHTML('beforeend', '<p style="font:15px/1.6 system-ui,sans-serif;text-align:center;margin:20vh 20px;color:#b3261e">앱 파일을 불러오지 못했습니다 (' + what + '). 페이지를 새로 고쳐 보세요.</p>'); }
  };
  FILES.forEach(f => add('script', { src: base + f + ver, async: false, onload: () => { if (!--left && !failed && G.LV_OK) G.LV_OK(); }, onerror: () => fail(f) }));
  // the English tagger; the app waits for it (a few seconds at most) and works without it
  add('script', { src: NLP, async: true, onload: () => { if (G.LVApp) G.LVApp.nlpReady(); }, onerror: () => { if (G.LVApp) G.LVApp.nlpReady(); } });
})(window);
