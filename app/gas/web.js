/* LinguaVec Web — gas/web.js
 * The web edition's backend client. In the web edition (Google Apps Script) this file takes the place of
 * backend/service.js and answers the same contract:  await LV.api(route, payload, onText)
 * The web page loads it, with the rest of the app, straight from the artifact (frontend/boot.js).
 *
 * Both connections are the reader's choice; the app opens and works without either.
 *  - AI: the reader may connect Claude, ChatGPT or Gemini with an API key of their own. The key is kept by the
 *    Apps Script server in that reader's private store and handed to that reader's page only; requests go
 *    from the browser straight to the chosen service. Prompts and result checks are the shared ones in backend/ai.js.
 *  - Google Drive: the web app has two addresses. The usual one asks Google for no permission at all. The
 *    other one ("Drive address") is the same app with one permission, drive.file; the reader goes there by
 *    pressing "Google Drive 연결", and Google asks once. There the browser calls the Drive API itself with the
 *    reader's token (server: lvToken); the token reaches only files this app created, in a folder "LinguaVec".
 *    Both addresses are one site for the browser, so the work kept in the browser is the same in both.
 *  - Downloads: an ordinary browser download.
 * The server (gas/Code.gs) makes no outbound request at all. That keeps the web app free of the
 * "connect to an external service" permission, which Google treats as sensitive (unverified-app warning).
 * The e-mail address shown here comes from Drive. The server stays small and stable.
 *
 * The kept copy: when the artifact's files cannot be reached, the server page opens a copy of the app it keeps.
 * renewCopy (below) writes that copy from the files this page has just run, whenever the owner opens the web app.
 */
LV_FILE('gas/web.js', function (G) {
  'use strict';
  const BOOT = G.LV_BOOT || {};
  const LANGS = G.LVAi.LANGS;
  const err = (code, message) => Object.assign(new Error(message), { code });
  const $ = s => document.querySelector(s);

  /* ---------------- server calls ---------------- */
  function run(name, ...args) {
    return new Promise((res, rej) => {
      const gs = G.google && G.google.script && G.google.script.run;
      if (!gs) return rej(err('offline', '서버에 연결할 수 없습니다. 페이지를 새로 고쳐 보세요.'));
      gs.withSuccessHandler(r => (r && r.ok ? res(r.data) : rej(err((r && r.code) || 'server', (r && r.message) || '요청을 처리하지 못했습니다.'))))
        .withFailureHandler(e => rej(err('server', (e && e.message) || '서버 오류가 났습니다. 잠시 후 다시 시도하세요.')))[name](...args);
    });
  }

  /* ---------------- AI providers ---------------- */
  const PROV = {                                          // in the order shown; the first is the one offered by default
    anthropic: { name: 'Claude',  maker: 'Anthropic', keyUrl: 'https://console.anthropic.com/settings/keys',   hint: 'sk-ant-…' },
    openai:    { name: 'ChatGPT', maker: 'OpenAI',    keyUrl: 'https://platform.openai.com/api-keys',          hint: 'sk-…' },
    gemini:    { name: 'Gemini',  maker: 'Google',    keyUrl: 'https://aistudio.google.com/apikey',            hint: 'AIza…' },
  };
  const NAMES = Object.keys(PROV).map(p => PROV[p].name).join(' · ');
  const conf = Object.assign({ provider: '', model: '', keys: {} }, BOOT.ai || {});
  conf.folder = BOOT.folder || '';
  /* Drive: `here` = this address has the Drive permission; `url` = the Drive address; `open` = the address without it;
     `used` = this reader connected Drive before. A server from before the two addresses says nothing: Drive is on. */
  const DRV = BOOT.drive || { here: true, url: '', open: '', used: true };
  const driveOn = () => !!DRV.here;
  const aiReady = () => !!(conf.provider && conf.model && conf.keys[conf.provider]);
  const aiName = () => (aiReady() ? PROV[conf.provider].name : 'AI');
  const ANTHROPIC_VERSION = '2026-10-21';
  // Claude 5 models can decline a request outright; with this setting the API answers through a fallback model instead
  const FALLBACK = /^claude-(fable-5|opus-5|sonnet-5-5)/;

  function request(provider, model, prompt, plain) {
    if (provider === 'openai') return { provider, path: '/v1/chat/completions', method: 'post', body: { model, messages: [{ role: 'user', content: prompt }] } };
    if (provider === 'anthropic') {
      const req = { provider, path: '/v1/messages', method: 'post', headers: { 'anthropic-version': ANTHROPIC_VERSION }, body: { model, max_tokens: 16000, messages: [{ role: 'user', content: prompt }] } };
      if (!plain && FALLBACK.test(model)) { req.headers['anthropic-beta'] = 'server-side-fallback-2026-07-01'; req.body.fallbacks = 'default'; }
      return req;
    }
    return { provider, path: '/v1beta/models/' + model + ':generateContent', method: 'post', body: { contents: [{ role: 'user', parts: [{ text: prompt }] }] } };
  }
  function httpError(provider, status, j, text) {
    const e = j && j.error, detail = (e && (e.message || (typeof e === 'string' ? e : ''))) || String(text || '').slice(0, 200);
    const name = PROV[provider].name;
    if (status === 401 || status === 403 || (status === 400 && /api key not valid|api_key_invalid/i.test(detail))) return err('ai_auth', `${name} API 키가 올바르지 않거나 권한이 없습니다. AI 연결에서 키를 확인하세요.`);
    if (status === 429) return err(/quota|billing|credit|insufficient/i.test(detail) ? 'ai_quota' : 'rate_limited', /quota|billing|credit|insufficient/i.test(detail) ? `${name} API 사용 한도나 결제 잔액을 확인하세요.` : '요청이 많습니다. 잠시 후 다시 시도하세요.');
    if (status === 404) return err('ai_model', `선택한 모델을 쓸 수 없습니다. AI 연결에서 모델을 다시 고르세요.`);
    if (status >= 500) return err('ai_busy', `${name} 서버가 잠시 응답하지 않습니다. 잠시 후 다시 시도하세요.`);
    return err('ai_error', `${name} 요청 오류 (${status}): ${detail}`);
  }
  // → {text, cut}: the answer, and whether it stopped at the length limit
  function answer(provider, j) {
    const refused = () => err('ai_refused', `${PROV[provider].name}가 이 요청에는 답하지 않았습니다. 범위를 바꿔 다시 시도하세요.`);
    if (provider === 'openai') {
      const c = j.choices && j.choices[0], m = c && c.message;
      if (!m) throw err('ai_error', '응답이 비어 있습니다.');
      if (m.refusal || c.finish_reason === 'content_filter') throw refused();
      const text = typeof m.content === 'string' ? m.content : (m.content || []).map(p => p.text || '').join('');
      return { text, cut: c.finish_reason === 'length' };
    }
    if (provider === 'anthropic') {
      if (j.stop_reason === 'refusal') throw refused();
      return { text: (j.content || []).filter(b => b.type === 'text').map(b => b.text).join(''), cut: j.stop_reason === 'max_tokens' };
    }
    if (j.promptFeedback && j.promptFeedback.blockReason) throw refused();
    const c = j.candidates && j.candidates[0];
    const text = c && c.content ? (c.content.parts || []).filter(p => !p.thought).map(p => p.text || '').join('') : '';
    if (!text && c && c.finishReason && c.finishReason !== 'STOP' && c.finishReason !== 'MAX_TOKENS') throw refused();
    return { text, cut: !!c && c.finishReason === 'MAX_TOKENS' };
  }
  /* The request goes from this page to the service's official API host. The reader's key comes from their
     private store on the server once per visit and stays in memory only. */
  const HOST = { openai: 'https://api.openai.com', anthropic: 'https://api.anthropic.com', gemini: 'https://generativelanguage.googleapis.com' };
  const AUTH = {
    openai: k => ({ Authorization: 'Bearer ' + k }),
    anthropic: k => ({ 'x-api-key': k, 'anthropic-dangerous-direct-browser-access': 'true' }),   // Anthropic asks for this header on calls made from a browser
    gemini: k => ({ 'x-goog-api-key': k }),
  };
  const keyOf = new Map();
  async function apiKey(provider) { if (!keyOf.has(provider)) keyOf.set(provider, (await run('lvKey', provider)).key); return keyOf.get(provider); }
  async function http(req) {                              // → {status, text}
    const headers = Object.assign({}, req.headers || {}, AUTH[req.provider](await apiKey(req.provider)));
    const opt = { method: String(req.method || 'get').toUpperCase(), headers };
    if (opt.method !== 'GET') { headers['content-type'] = 'application/json'; opt.body = JSON.stringify(req.body || {}); }
    let r;
    try { r = await fetch(HOST[req.provider] + req.path, opt); }
    catch (e) { throw err('ai_net', `${PROV[req.provider].name} 서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.`); }
    return { status: r.status, text: await r.text() };
  }
  async function send(req) {
    let r = await http(req);
    // an optional setting the model or account does not accept: once more without it
    if (r.status === 400 && req.body && req.body.fallbacks) { delete req.body.fallbacks; delete req.headers['anthropic-beta']; r = await http(req); }
    let j = null; try { j = JSON.parse(r.text); } catch (e) { /* not JSON */ }
    if (r.status >= 400 || !j) throw httpError(req.provider, r.status, j, r.text);
    return j;
  }
  const memo = new Map();
  async function ask(prompt, opts) {
    if (!aiReady()) throw err(conf.keys[conf.provider] ? 'ai_off' : 'ai_key', 'AI가 연결되어 있지 않습니다. 위쪽 AI 표시를 눌러 연결하세요.');
    const key = conf.provider + '|' + conf.model + '|' + prompt;
    if (opts && opts.cache && memo.has(key)) return memo.get(key);
    const out = answer(conf.provider, await send(request(conf.provider, conf.model, prompt)));
    if (opts && opts.cache && !out.cut) { if (memo.size > 300) memo.clear(); memo.set(key, out); }
    return out;
  }
  function parseJSON(text) {
    let t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
    try { return JSON.parse(t); } catch (e) { /* look for the outermost value */ }
    const a = t.search(/[[{]/), b = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
    if (a >= 0 && b > a) { try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { /* fall through */ } }
    throw err('ai_format', 'AI 응답을 읽지 못했습니다. 다시 시도하세요.');
  }
  async function askJSON(prompt, opts) {
    const r = await ask(prompt + '\n\nAnswer with the JSON value only: no code fence, no text before or after it.', opts);
    if (r.cut) throw err('ai_long', '응답이 너무 길어 중간에 끊겼습니다. 범위를 줄여 다시 시도하세요.');
    return parseJSON(r.text);
  }
  async function askText(prompt, opts) {
    const r = await ask(prompt, opts);
    if (opts && opts.onText) { try { opts.onText(r.text); } catch (e) { /* display only */ } }
    return r.text;
  }
  const ai = G.LVAi.make(askJSON, askText);

  async function listModels(provider) {
    const get = (path, headers) => send({ provider, path, method: 'get', headers });
    let list;
    if (provider === 'openai') {
      const j = await get('/v1/models');
      list = (j.data || []).filter(m => /^(gpt-|o\d|chatgpt-)/.test(m.id) && !/(audio|realtime|tts|transcribe|whisper|embedding|image|moderation|search|instruct|codex)/.test(m.id))
        .sort((a, b) => (b.created || 0) - (a.created || 0)).map(m => ({ id: m.id, label: m.id }));
    } else if (provider === 'anthropic') {
      const j = await get('/v1/models?limit=100', { 'anthropic-version': ANTHROPIC_VERSION });
      list = (j.data || []).map(m => ({ id: m.id, label: m.display_name || m.id }));
    } else {
      const j = await get('/v1beta/models?pageSize=200');
      list = (j.models || []).filter(m => (m.supportedGenerationMethods || []).includes('generateContent') && /gemini/.test(m.name) && !/(embedding|aqa|imagen|tts|image|audio|live)/.test(m.name))
        .map(m => ({ id: m.name.replace(/^models\//, ''), label: m.displayName || m.name.replace(/^models\//, '') }));
    }
    return list.filter(m => /^[\w.\-:]+$/.test(m.id));
  }
  const PREFER = {
    openai: [/^gpt-[\d.]+$/, /^gpt-/],
    anthropic: [/^claude-opus-5-5$/, /^claude-opus-/, /^claude-sonnet-/],
    gemini: [/^gemini-[\d.]+-pro$/, /^gemini-[\d.]+-flash$/, /pro/],
  };
  const preferred = (provider, list) => { for (const re of PREFER[provider]) { const m = list.find(x => re.test(x.id)); if (m) return m.id; } return list[0] ? list[0].id : ''; };

  /* ---------------- helpers ---------------- */
  function b64ToBytes(b) { const s = atob(String(b).replace(/\s/g, '')); const u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; }
  function bytesToB64(u) { let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000)); return btoa(s); }

  /* ---------------- Google Drive: the reader's own "LinguaVec" folder, called from this page ----------------
     The token is the reader's own and carries drive.file only: Drive shows this app the folder and files it
     created itself and nothing else. */
  const FILES = 'https://www.googleapis.com/drive/v3/files', UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';
  const FOLDER_NAME = 'LinguaVec', FOLDER_MIME = 'application/vnd.google-apps.folder';
  const okId = s => /^[\w-]{10,100}$/.test(String(s || ''));
  const enc = encodeURIComponent;
  let tok = { value: '', at: 0 }, folderId = '', folderSeen = false;
  async function token(fresh) {
    if (fresh || !tok.value || Date.now() - tok.at > 4 * 60 * 1000) {
      const r = await run('lvToken');
      tok = { value: r.token, at: Date.now() };
      if (!folderId && okId(r.folderId)) folderId = r.folderId;
    }
    return tok.value;
  }
  async function gd(url, opt, again) {
    const auth = { Authorization: 'Bearer ' + await token(again) };
    let r;
    try { r = await fetch(url, Object.assign({}, opt, { headers: Object.assign(auth, (opt && opt.headers) || {}) })); }
    catch (e) { throw err('drive_error', 'Google Drive에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.'); }
    if (r.status === 401 && !again) return gd(url, opt, true);          // the token ran out: once more with a new one
    if (!r.ok) {
      let m = ''; try { m = (await r.json()).error.message; } catch (e) { /* no detail */ }
      const s = r.status;
      if (s === 403 && /insufficient.*scope/i.test(m)) throw Object.assign(err('needs_reauth', 'Google Drive 권한이 없습니다. 위쪽 Drive 표시를 눌러 다시 연결하세요.'), { status: s });
      throw Object.assign(err(s === 401 || s === 403 ? 'needs_reauth' : s === 429 ? 'rate_limited' : 'drive_error', 'Google Drive 오류: ' + String(m || s).slice(0, 300)), { status: s });
    }
    return r;
  }
  const gdJson = async (url, opt) => (await gd(url, opt)).json();
  let me = null;                                                        // the reader's Google account, asked of Drive once (the server reads no e-mail address)
  const whoAmI = async () => me || (me = (await gdJson('https://www.googleapis.com/drive/v3/about?fields=' + enc('user(displayName,emailAddress)'))).user || {});
  /* the folder's id; with make = false an absent folder is not created ('' comes back): looking makes nothing */
  async function folder(make) {
    await token();
    if (folderId && folderSeen) return folderId;
    if (folderId) {
      try { if (!(await gdJson(`${FILES}/${folderId}?fields=id,trashed`)).trashed) { folderSeen = true; return folderId; } }
      catch (e) { if (e.status !== 404) throw e; }                      // deleted: look for it again, or make a new one
    }
    const q = `name = '${FOLDER_NAME}' and mimeType = '${FOLDER_MIME}' and trashed = false`;
    const found = (await gdJson(`${FILES}?fields=${enc('files(id)')}&pageSize=1&q=${enc(q)}`)).files || [];
    if (!found.length && !make) { folderId = ''; return ''; }
    folderId = found.length ? found[0].id
      : (await gdJson(`${FILES}?fields=id`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: FOLDER_NAME, mimeType: FOLDER_MIME }) })).id;
    folderSeen = true;
    run('lvSetFolder', folderId).catch(() => { /* remembered for this visit anyway */ });
    return folderId;
  }
  async function driveList() {
    const f = await folder(false);
    if (!f) return { folder: '', files: [] };
    const q = `'${f}' in parents and trashed = false and mimeType != '${FOLDER_MIME}'`;
    const j = await gdJson(`${FILES}?orderBy=${enc('modifiedTime desc')}&pageSize=200&fields=${enc('files(id,name,mimeType,modifiedTime)')}&q=${enc(q)}`);
    return { folder: 'https://drive.google.com/drive/folders/' + f, files: (j.files || []).map(x => ({ id: x.id, name: x.name, mimeType: x.mimeType, modified: x.modifiedTime })) };
  }
  async function driveOpen(id) {
    if (!okId(id)) throw err('bad_request', '파일을 찾을 수 없습니다.');
    const meta = await gdJson(`${FILES}/${id}?fields=id,name,mimeType,size`);
    if (Number(meta.size || 0) > 30 * 1024 * 1024) throw err('too_large', '파일이 너무 큽니다 (30MB 초과).');
    const isDoc = meta.mimeType === 'application/vnd.google-apps.document';
    const r = await gd(`${FILES}/${id}${isDoc ? '/export?mimeType=text/plain' : '?alt=media'}`);
    const isPdf = /pdf/i.test(meta.mimeType) || /\.pdf$/i.test(meta.name);
    return isPdf ? { name: meta.name, mimeType: meta.mimeType, base64: bytesToB64(new Uint8Array(await r.arrayBuffer())), text: null }
      : { name: meta.name, mimeType: meta.mimeType, base64: null, text: await r.text() };
  }
  /* {name, content | base64, mimeType, id, replace} → {id, name, updated, recreated} */
  async function driveSave(a) {
    const f = await folder(true);
    const name = String(a.name || '제목 없음').slice(0, 200), mime = a.mimeType || 'application/json';
    const data = a.base64 ? b64ToBytes(a.base64) : String(a.content || '');
    const body = meta => {
      const b = 'lv' + Math.random().toString(36).slice(2) + Date.now().toString(36);
      return { method: meta.parents ? 'POST' : 'PATCH', headers: { 'Content-Type': 'multipart/related; boundary=' + b },
        body: new Blob(['--' + b + '\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n' + JSON.stringify(meta) + '\r\n--' + b + '\r\nContent-Type: ' + mime + '\r\n\r\n', data, '\r\n--' + b + '--']) };
    };
    let id = okId(a.id) ? a.id : null;
    if (!id && a.replace) {
      const q = `'${f}' in parents and trashed = false and name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
      const ex = (await gdJson(`${FILES}?pageSize=1&fields=${enc('files(id)')}&q=${enc(q)}`)).files || [];
      if (ex.length) id = ex[0].id;
    }
    let res = null, recreated = false;
    if (id) {
      try { res = await gdJson(`${UPLOAD}/${id}?uploadType=multipart&fields=id,name`, body({ name })); }
      catch (e) { if (!e.status || e.status === 401 || e.status === 429 || e.status >= 500) throw e; recreated = true; }   // deleted or not writable: make a new file
    }
    if (!res) res = await gdJson(`${UPLOAD}?uploadType=multipart&fields=id,name`, body({ name, parents: [f] }));
    return { id: res.id, name, updated: !!id && !recreated, recreated };
  }

  function showFolder() { const fl = document.getElementById('folderLink'); if (fl && conf.folder && driveOn()) { fl.href = conf.folder; fl.style.display = ''; } }
  const needAiGuard = fn => (p, on) => { if (!aiReady()) return Promise.reject(err(conf.provider ? 'ai_key' : 'ai_off', 'AI가 연결되어 있지 않습니다. 위쪽 AI 표시를 눌러 연결하세요.')); return fn(p, on); };

  const needDrive = fn => p => (driveOn() ? fn(p) : Promise.reject(err('drive_idle', 'Google Drive가 연결되어 있지 않습니다. 위쪽 Drive 표시를 눌러 연결하세요.')));

  /* ---------------- router ---------------- */
  const routes = {
    'status': async () => ({ ai: aiReady(), drive: driveOn() ? 'ready' : 'idle', downloads: true, folder: driveOn() ? conf.folder : '', langs: LANGS }),
    'engine.build': async ({ text, meta, figs }) => G.LVEngine.buildDocument(text, meta, figs),
    'drive.list': needDrive(async () => { const r = await driveList(); conf.folder = r.folder || conf.folder; showFolder(); return r.files; }),
    'drive.open': needDrive(async ({ id, name }) => {
      const r = await driveOpen(id);
      if (r.base64) return { kind: 'pdf', data: r.base64 };
      if (/\.(lv|lvproj\.json|lv\.json)$/i.test(r.name || name || '')) { try { return { kind: 'project', data: JSON.parse(r.text) }; } catch (e) { /* plain text below */ } }
      return { kind: 'text', data: r.text || '' };
    }),
    'drive.save': needDrive(async ({ name, content, base64, mimeType, id, replace }) => {
      const r = await driveSave({ name, content, base64, mimeType, id, replace });
      if (folderId) { conf.folder = 'https://drive.google.com/drive/folders/' + folderId; showFolder(); }
      return r;
    }),
    'file.download': async ({ filename, data, mimeType }) => {
      const blob = data instanceof Blob ? data : new Blob([data], { type: mimeType || (typeof data === 'string' ? 'text/plain;charset=utf-8' : 'application/octet-stream') });
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = filename || 'linguavec'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return 'saved';
    },
  };
  Object.keys(ai).forEach(k => { routes['ai.' + k] = needAiGuard(ai[k]); });

  const LV = G.LV = G.LV || {};
  LV.edition = 'web';
  LV.FOLDER_URL = conf.folder;
  LV.b64ToBytes = b64ToBytes;
  LV.api = function (route, payload, onText) {
    const fn = routes[route];
    if (!fn) return Promise.reject(err('bad_route', 'unknown route ' + route));
    return Promise.resolve().then(() => fn(payload || {}, onText));
  };

  /* ---------------- texts of this edition ---------------- */
  LV.text = {
    get ai() { return aiName(); },
    get aiOn() { return aiReady() ? `${PROV[conf.provider].name} 연결됨 (${conf.model}) — 눌러서 바꾸기` : ''; },
    aiOff: 'AI는 선택 사항입니다. 연결하면 해설·AI 번역·정밀분석을 쓸 수 있습니다 — 눌러서 연결',
    aiNeed: '이 기능은 AI 연결이 필요합니다. 위쪽 AI 표시를 눌러 연결하세요.',
    aiHelp: '<p>해설·AI 번역·질문·정밀분석은 연결한 AI로 동작합니다. 연결하지 않아도 자체 분석(품사·문장성분·절·유사도)과 기본 번역(영어 → 한국어 직역 초안), 오픈소스 번역(공개 번역 모델을 브라우저에 내려받아 쓰는 방식)은 쓸 수 있습니다.</p>',
    aiBtn: 'AI 연결',
    dlOff: '이 브라우저에서는 내려받기를 쓸 수 없습니다. ‘Drive에 저장’을 쓰세요.',
    driveOff: 'Google Drive에 연결할 수 없습니다.',
    driveMissing: 'Google Drive에 연결할 수 없습니다. 페이지를 새로 고쳐 다시 로그인하세요.',
    driveListOff: 'Google Drive에 연결할 수 없습니다. 지금은 내 컴퓨터의 파일을 여세요.',
    driveSaveOff: 'Google Drive에 연결할 수 없습니다. 지금 작업은 이 브라우저에 자동 보관됩니다.',
    driveIdle: DRV.used ? '이 계정은 Google Drive를 연결한 적이 있습니다. 아래를 눌러 Drive가 켜진 화면으로 여세요.'
      : 'Google Drive는 연결하지 않아도 됩니다. 연결하면 문서와 노트를 내 Drive의 LinguaVec 폴더에 보관하고 다른 기기에서 이어서 볼 수 있습니다.',
    driveNeed: 'Google Drive가 연결되어 있지 않습니다. 위쪽 Drive 표시를 눌러 연결하세요.',
    driveChip: { ready: '내 Google Drive의 LinguaVec 폴더 — 눌러서 보기', idle: DRV.used ? 'Google Drive 꺼짐 — 눌러서 Drive 켜기' : 'Google Drive 연결 안 함 (선택 사항) — 눌러서 연결', reauth: 'Google 로그인이 다시 필요합니다 (새로 고침)', missing: 'Google Drive에 연결할 수 없습니다', off: 'Google Drive에 연결할 수 없습니다', unknown: '내 Google Drive' },
    driveOk: '내 Google Drive의 LinguaVec 폴더에 연결됨 — 눌러서 보기',
    trNeed: 'AI를 연결해 번역한 뒤 내보내세요.',
    trHow: 'AI 번역은 AI를 연결하면 쓸 수 있습니다 (선택 사항). 위의 ‘AI 번역’을 누르면 연결 화면이 열립니다.',
  };

  /* ---------------- dialogs of this edition ---------------- */
  const css = document.createElement('style');
  css.textContent = '.lv-prov{display:flex;gap:8px;margin:12px 0}.lv-prov button{flex:1;padding:10px 6px;border-radius:10px;border:1.5px solid var(--line,#c5d0d6);background:transparent;color:inherit;font:inherit;cursor:pointer}' +
    '.lv-prov button[aria-pressed=true]{border-color:var(--accent,#1f6f78);box-shadow:inset 0 0 0 1px var(--accent,#1f6f78);font-weight:600}.lv-prov small{display:block;opacity:.7;font-weight:400}' +
    '.lv-row{display:flex;gap:8px;align-items:center;margin:8px 0;flex-wrap:wrap}.lv-row input[type=password],.lv-row input[type=text],.lv-row select{flex:1;min-width:180px;padding:8px 10px;border-radius:8px;border:1px solid var(--line,#c5d0d6);font:inherit;background:var(--paper,#fff);color:inherit}' +
    '.lv-msg{min-height:1.4em;margin:6px 0;font-size:.92em}.lv-msg.bad{color:#b3261e}.lv-msg.good{color:#1b6e3c}.lv-note{font-size:.88em;opacity:.85;border-left:3px solid var(--line,#c5d0d6);padding:2px 0 2px 10px;margin:12px 0 4px}.lv-kv{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;margin:8px 0}.lv-kv b{font-weight:600}';
  document.head.appendChild(css);

  function aiDialog(ctx, want) {
    const esc = ctx.esc;
    let sel = (PROV[want] && want) || conf.provider || Object.keys(PROV).find(p => conf.keys[p]) || Object.keys(PROV)[0];
    ctx.dialog('AI 연결', `
      <p>AI 연결은 <b>선택 사항</b>입니다. 해설·AI 번역·정밀분석에 쓸 AI를 고르고, 그 서비스에서 받은 <b>API 키</b>를 넣으세요. 연결하지 않아도 자체 분석과 기본 번역·오픈소스 번역(영어 → 한국어), 필기·단어장은 그대로 쓸 수 있습니다.</p>
      <div class="lv-prov" role="group" aria-label="AI 선택">${Object.keys(PROV).map(p => `<button type="button" data-p="${p}"><b>${PROV[p].name}</b><small>${PROV[p].maker}</small></button>`).join('')}</div>
      <div class="lv-row"><input type="password" id="lvKey" autocomplete="off" spellcheck="false" aria-label="API 키"><button type="button" class="btn sm" id="lvTest">연결 확인</button></div>
      <div class="lv-row"><a id="lvKeyUrl" target="_blank" rel="noopener">API 키 받는 곳 ↗</a><button type="button" class="btn sm ghost" id="lvForget" hidden>저장된 키 지우기</button></div>
      <div class="lv-row"><select id="lvModel" aria-label="모델" disabled><option value="">모델 — 먼저 연결을 확인하세요</option></select><button type="button" class="btn sm primary" id="lvUse" disabled>이 AI 사용</button></div>
      <p class="lv-msg" id="lvMsg" role="status"></p>
      <p class="lv-note">Claude Pro · ChatGPT Plus · Gemini 구독에는 API 사용이 들어 있지 않습니다. API 키는 각 서비스의 개발자 페이지에서 따로 받고, 요금도 쓴 만큼 따로 냅니다.<br>키는 내 Google 계정 전용 저장소에 보관되고, 내 브라우저에서 고른 AI 서비스로만 보냅니다. 다른 사용자나 운영자에게는 보이지 않습니다.</p>`);
    const msg = (t, kind) => { const m = $('#lvMsg'); if (m) { m.textContent = t || ''; m.className = 'lv-msg ' + (kind || ''); } };
    const fill = list => {
      const s = $('#lvModel'); if (!s) return;
      s.innerHTML = list.map(m => `<option value="${esc(m.id)}">${esc(m.label)}</option>`).join('');
      s.value = (sel === conf.provider && list.some(m => m.id === conf.model)) ? conf.model : preferred(sel, list);
      s.disabled = !list.length; $('#lvUse').disabled = !list.length;
    };
    async function load() {
      msg('모델 목록을 불러오는 중…');
      try { const list = await listModels(sel); if (!$('#lvModel')) return; fill(list); msg(list.length ? `연결되었습니다. 모델을 고르고 ‘이 AI 사용’을 누르세요.` : '쓸 수 있는 모델이 없습니다.', list.length ? 'good' : 'bad'); return true; }
      catch (e) { if ($('#lvModel')) { fill([]); msg(e.message, 'bad'); } return false; }
    }
    function show() {
      document.querySelectorAll('.lv-prov button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.p === sel)));
      const has = !!conf.keys[sel], k = $('#lvKey');
      k.value = ''; k.placeholder = has ? '저장된 키가 있습니다 — 바꾸려면 새 키를 넣으세요' : `${PROV[sel].name} API 키 (${PROV[sel].hint})`;
      $('#lvKeyUrl').href = PROV[sel].keyUrl; $('#lvKeyUrl').textContent = `${PROV[sel].maker}에서 API 키 받기 ↗`;
      $('#lvForget').hidden = !has; fill([]); msg('');
      if (has) load();
    }
    document.querySelectorAll('.lv-prov button').forEach(b => { b.onclick = () => { sel = b.dataset.p; show(); }; });
    $('#lvTest').onclick = async () => {
      const key = $('#lvKey').value.trim(), fresh = !!key;
      if (!fresh && !conf.keys[sel]) { msg('API 키를 넣으세요.', 'bad'); $('#lvKey').focus(); return; }
      $('#lvTest').disabled = true;
      try {
        if (fresh) { msg('키를 저장하는 중…'); await run('lvSetKey', sel, key); conf.keys[sel] = true; keyOf.set(sel, key); $('#lvKey').value = ''; }
        const ok = await load();
        if (!ok && fresh) { await run('lvClearKey', sel).catch(() => {}); conf.keys[sel] = false; keyOf.delete(sel); }   // a key that does not work is not kept
        if ($('#lvForget')) $('#lvForget').hidden = !conf.keys[sel];
      } catch (e) { msg(e.message, 'bad'); }
      finally { if ($('#lvTest')) $('#lvTest').disabled = false; }
    };
    $('#lvKey').onkeydown = e => { if (e.key === 'Enter') $('#lvTest').click(); };
    $('#lvForget').onclick = async () => {
      try { await run('lvClearKey', sel); conf.keys[sel] = false; keyOf.delete(sel); if (conf.provider === sel) { conf.provider = ''; conf.model = ''; } show(); msg('저장된 키를 지웠습니다.'); ctx.refreshStatus(); }
      catch (e) { msg(e.message, 'bad'); }
    };
    $('#lvUse').onclick = async () => {
      const model = $('#lvModel').value; if (!model) return;
      try {
        await run('lvSetAi', sel, model); conf.provider = sel; conf.model = model; memo.clear();
        ctx.closeDialog(); await ctx.refreshStatus();
        ctx.toast(`${PROV[sel].name} (${model})을(를) 연결했습니다.${FALLBACK.test(model) ? ' 이 모델이 답하지 않는 요청은 대체 모델이 답하도록 설정되어 있습니다.' : ''}`, 5000);
      } catch (e) { msg(e.message, 'bad'); }
    };
    show();
    return true;
  }


  /* Google Drive: connect it (this address has no Drive permission), or see where things are kept */
  function driveDialog(ctx) {
    const esc = ctx.esc, r = BOOT.copy || {};
    const aiRow = `<b>AI</b><span>${aiReady() ? esc(PROV[conf.provider].name + ' · ' + conf.model) : '연결되지 않음 (선택 사항)'}</span>`;
    const copyRow = BOOT.owner ? `<b>보관본</b><span>${r.v ? esc(r.v + (r.at ? ' · ' + new Date(r.at).toLocaleString('ko-KR', { dateStyle: 'medium', timeStyle: 'short' }) : '')) : '아직 없음'} <small>(소유자에게만 보입니다)</small></span>` : '';
    if (!driveOn()) {
      ctx.dialog('Google Drive 연결', `
        <p>Google Drive는 <b>선택 사항</b>입니다. 연결하면 문서와 노트를 내 Drive의 <b>LinguaVec 폴더</b>에 보관하고, 다른 기기에서도 이어서 볼 수 있습니다.</p>
        <p class="muted">연결하지 않아도 작업은 이 브라우저에 자동으로 보관되고, ⋯ 메뉴에서 LinguaVec 파일(.lv)로 내려받을 수 있습니다.</p>
        ${DRV.url ? `<div class="lv-row"><a class="btn primary" id="lvDriveGo" target="_top" href="${esc(DRV.url)}">${DRV.used ? 'Google Drive 켜기' : 'Google Drive 연결'}</a></div>
        <p class="lv-note">${DRV.used ? '이 계정은 Drive를 연결한 적이 있어, 누르면 바로 Drive가 켜진 화면으로 열립니다.' : '누르면 Drive가 켜진 주소로 옮겨 가고, 처음 한 번 Google이 권한을 묻습니다. 이 앱이 볼 수 있는 것은 이 앱으로 만든 파일뿐이고, 내 Drive의 다른 파일은 볼 수 없습니다.'} 지금 보던 문서는 그대로 이어집니다.</p>`
        : '<p class="lv-note">이 웹 앱에는 Drive를 쓰는 주소가 아직 마련되어 있지 않습니다.</p>'}
        <div class="lv-kv">${aiRow}${copyRow}</div>`);
      const go = $('#lvDriveGo'); if (go) go.addEventListener('click', () => { if (ctx.keep) ctx.keep(); });
      return true;
    }
    ctx.dialog('저장 위치 — Google Drive', `<div class="lv-kv">
      <b>Google 계정</b><span id="lvWho">확인하는 중…</span>
      <b>저장 위치</b><span>${conf.folder ? `<a href="${esc(conf.folder)}" target="_blank" rel="noopener">내 Google Drive › LinguaVec 폴더 ↗</a>` : '내 Google Drive › LinguaVec 폴더 (처음 저장할 때 만들어집니다)'}</span>
      ${aiRow}${copyRow}</div>
      <p class="lv-note">문서함에는 이 앱으로 저장한 파일만 보입니다. 다른 PDF·텍스트는 ‘내 컴퓨터에서 열기’로 연 뒤 ‘Drive에 저장’하면 이 폴더에 프로젝트로 보관됩니다.</p>
      ${DRV.open ? `<div class="lv-row"><a class="btn sm" id="lvDriveGo" target="_top" href="${esc(DRV.open)}">Drive 없이 열기</a></div>
      <p class="lv-note">Drive 없이 여는 주소로 옮겨 갑니다. 지금 보던 문서는 그대로 이어지고, Drive에 저장한 파일도 그대로 남습니다. 권한을 아주 거두려면 Google 계정의 <a href="https://myaccount.google.com/connections" target="_blank" rel="noopener">서드 파티 앱 및 서비스 ↗</a>에서 LinguaVec을 지우세요.</p>` : ''}`);
    const go = $('#lvDriveGo'); if (go) go.addEventListener('click', () => { if (ctx.keep) ctx.keep(); });
    const who = t => { const el = $('#lvWho'); if (el) el.textContent = t; };
    whoAmI().then(u => who(u.emailAddress || u.displayName || '확인할 수 없음'), () => who('확인할 수 없음'));
    return true;
  }

  /* ---------------- the kept copy (owner's page only) ----------------
     The server keeps one self-contained copy of the app for the day the artifact's files cannot be reached.
     This page has just run those files and holds their text (LV.src, see frontend/boot.js). So each time the
     owner opens the web app, the copy is written again if anything changed. Nothing is done by hand. */
  const hash = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36); };
  function copyFiles() {                                                 // [[path, the file's function as text], …] in running order
    const b = LV.boot, src = LV.src;
    if (!b || !b.web || !src) return null;                               // this page is itself the kept copy: nothing to build from
    const names = b.files(true);
    return names.some(n => typeof src[n] !== 'function') ? null : names.map(n => [n, lean(n, src[n].toString())]);
  }
  /* The copy is only there to run, and the server keeps at most 380 KB of it once packed: it leaves out notes that are
     there only to be read — CSS comments in the style sheet, and in every script the lines that are a note and nothing
     else. A line inside a `…` string is text, not a note, so it is kept (the backticks before it are counted); the page's
     markup (page.js) is one such string and is left whole. Nothing else changes. (2026-12-20: the reader, the engine and
     the page view alone no longer left room once the 분석 · 보기 · 표시 panel came.) Since 2026-12-26 a script line outside
     such a string also loses its indent and a note after its code ("x = 1;   // why"), unless a quote is still open before
     the note or the line has a backtick; if a script no longer reads as code after that, it is kept as before. */
  function lean(n, t, deep = true) {
    if (n === 'frontend/style.js') return t.replace(/\/\*[\s\S]*?\*\//g, '');
    if (n === 'frontend/page.js') return t;
    const out = []; let note = false, tick = 0;
    for (const l of t.split('\n')) {
      const s = l.trim();
      if (note) { if (s.endsWith('*/')) note = false; else if (s.includes('*/')) return t; continue; }   // (code after a note: keep all)
      let x = l;
      if (tick % 2 === 0) {
        if (s.startsWith('//')) continue;
        if (s.startsWith('/*') && !s.includes('*/', 2)) { note = true; continue; }
        if (s.startsWith('/*') && s.endsWith('*/') && s.indexOf('*/', 2) === s.length - 2) continue;
        if (deep) { x = l.replace(/^\s+/, ''); if (!x.includes('`')) x = tailNote(x); }
      }
      tick += (l.replace(/\\`/g, '').match(/`/g) || []).length;
      out.push(x);
    }
    if (note) return t;
    const r = out.join('\n');
    if (deep) {
      try { const p = pack(r); new Function('return ' + p); return p; } catch (e) { /* kept as the lines above left it */ }
      try { new Function('return ' + r); } catch (e) { if (e instanceof SyntaxError) return lean(n, t, false); }
    }
    return r;
  }
  /* Since 2026-12-27 (the copy was 20 bytes under its limit) a script also loses, in its code only, the spaces next to a
     bracket, comma or operator ("x = f(a, b)" → "x=f(a,b)") and the notes left inside a line; the lines stay as they are.
     Strings, `…` text and regular expressions are copied as they are: a / is taken for a regular expression after an operator,
     an opening bracket or a word such as return, else for a division. Anything it cannot read (a string or expression left
     open at the line's end) throws, and the script is kept as the lines above left it; so is one that no longer reads as code. */
  function pack(t) {
    const W = c => /[\w$\\\u0080-\uffff]/.test(c);
    const keep = (p, q) => (W(p) && W(q)) || (p === q && '+-'.includes(p)) || (p === '/' && '/*'.includes(q)) || (p === '*' && q === '/') || (p === '<' && q === '!') || (/\d/.test(p) && q === '.');
    const KW = /(?:^|[^\w$.])(?:return|typeof|case|in|of|new|delete|void|throw|else|do|yield|await|instanceof)$/;
    // the result is kept in pieces (adding to one long text letter by letter took seconds); sig: its last letters, each run
    // of spaces and line ends as one space, enough to tell what stands before a /
    const o = []; let i = 0, d = 0, last = '\n', sig = '';
    const up = [];   // d: { open in the code being read; up: the same for the code around each ${
    const put = s => { o.push(s); last = s[s.length - 1]; sig = (sig + (s.length > 16 ? s.slice(-16) : s).replace(/\s+/g, ' ')).slice(-16); };
    const tpl = () => {   // a template's text, from where it starts or goes on to its closing quote or the next ${
      for (let j = i; j < t.length; j++) {
        const c = t[j];
        if (c === '\\') { j++; continue; }
        if (c === '\x60') { put(t.slice(i, j + 1)); i = j + 1; return; }
        if (c === '$' && t[j + 1] === '{') { put(t.slice(i, j + 2)); i = j + 2; up.push(d); d = 0; return; }
      }
      throw new Error('\x60');
    };
    while (i < t.length) {
      const c = t[i];
      if (c === ' ' || c === '\t') {
        let j = i; while (t[j] === ' ' || t[j] === '\t') j++;
        const q = t[j] || '\n';
        if (last !== '\n' && q !== '\n' && q !== '\r' && keep(last, q)) put(' ');
        i = j; continue;
      }
      if (c === '"' || c === "'") {
        let j = i + 1;
        for (; j < t.length && t[j] !== c; j++) { if (t[j] === '\\') j++; else if (t[j] === '\n') throw new Error(c); }
        put(t.slice(i, j + 1)); i = j + 1; continue;
      }
      if (c === '\x60') { i++; put('\x60'); tpl(); continue; }
      if (c === '{') d++;
      if (c === '}') { if (!d && up.length) { i++; put('}'); d = up.pop(); tpl(); continue; } d--; }
      if (c === '/') {
        if (t[i + 1] === '/' || t[i + 1] === '*') {   // a note: left out (a space stays where two words would meet)
          const e = t[i + 1] === '/' ? t.indexOf('\n', i) : t.indexOf('*/', i + 2) + 2;
          if (t[i + 1] === '*' && e < 2) throw new Error('/*');
          i = e < 0 ? t.length : e;
          if (W(last) && W(t[i] || '')) put(' ');
          continue;
        }
        const s = sig.trimEnd(), l = s[s.length - 1] || '';
        if (!l || '(,=:[!&|?{};+-*%<>~^}'.includes(l) || KW.test(s)) {
          let j = i + 1, cls = false;
          for (; j < t.length; j++) {
            const ch = t[j];
            if (ch === '\\') { j++; continue; }
            if (ch === '\n') throw new Error('/');
            if (cls) { if (ch === ']') cls = false; } else if (ch === '[') cls = true; else if (ch === '/') break;
          }
          j++; while (/[a-z]/i.test(t[j] || '')) j++;
          put(t.slice(i, j)); i = j; continue;
        }
      }
      put(c); i++;
    }
    if (up.length) throw new Error('${');
    return o.join('');
  }
  function tailNote(x) {
    const m = /\s\/\/\s/.exec(x); if (!m) return x;
    const pre = x.slice(0, m.index), q = pre.replace(/\\./g, '');
    return (q.match(/'/g) || []).length % 2 || (q.match(/"/g) || []).length % 2 ? x : pre.replace(/\s+$/, '');
  }
  async function renewCopy() {
    if (!BOOT.owner) return null;
    const files = copyFiles(); if (!files) return null;
    const text = JSON.stringify(files), v = 'c' + hash(text) + '-' + text.length.toString(36);
    if ((BOOT.copy || {}).v === v) return v;
    BOOT.copy = (await run('lvCopyStore', JSON.stringify({ app: 'LinguaVec', kind: 'copy', v, built: new Date().toISOString(), nlp: LV.boot.nlp, files }))).copy;
    return BOOT.copy.v;
  }

  LV.ui = {
    aiOnDemand: true,
    ai: aiDialog,
    drive: driveDialog,
    ready(ctx) {
      showFolder();
      let seen = true; try { seen = !!localStorage.getItem('lv.web.hello'); localStorage.setItem('lv.web.hello', '1'); } catch (e) { /* private mode */ }
      const want = BOOT.ask && BOOT.ask.ai;                              // the artifact's AI dialog sends the reader here to connect this one
      if (PROV[want] && !(aiReady() && conf.provider === want)) aiDialog(ctx, want);
      else if (G.LV_COPY) ctx.toast('최신 파일을 불러오지 못해 보관본으로 열었습니다. 쓰는 방법은 같고, 최근에 바뀐 점이 빠져 있을 수 있습니다.', 8000);
      else if (!seen) ctx.toast('바로 쓰면 됩니다. AI와 Google Drive는 선택 사항이라, 필요할 때 위쪽 표시를 눌러 연결하세요.', 8000);
      else if (!driveOn() && DRV.used && DRV.url) ctx.toast('이 주소는 Drive 없이 열립니다. Drive를 쓰려면 위쪽 Drive 표시를 누르세요.', 6000);
      setTimeout(() => { renewCopy().catch(e => { try { console.warn('[LinguaVec] 보관본을 갱신하지 못했습니다:', e && e.message); } catch (x) { /* no console */ } }); }, 4000);
    },
  };
  LV.menu = [{ act: 'lvAi', label: `AI 연결 (${NAMES})` }, { act: 'lvDrive', label: driveOn() ? '저장 위치 — Google Drive' : 'Google Drive 연결' }];
  LV.onMenu = (act, ctx) => (act === 'lvAi' ? aiDialog(ctx) : act === 'lvDrive' ? driveDialog(ctx) : false);
  LV.web = { conf, listModels, request, answer, parseJSON, http, whoAmI, copyFiles, renewCopy, drive: { list: driveList, open: driveOpen, save: driveSave } };   // for tests
});
