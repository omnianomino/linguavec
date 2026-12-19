/* LinguaVec Web — backend/openmt.js
 * Open-source translation inside the browser (web edition only): English → Korean.
 *
 * The model is OPUS-MT (Helsinki-NLP/opus-mt-tc-big-en-ko, CC-BY 4.0) in its ONNX int8 form, run by Transformers.js
 * on WebAssembly. The reader downloads it once (about 280 MB); the browser keeps it (Cache API), so later visits
 * load it in a second or two. Sentences are translated on this computer: the only requests are for the library
 * and the model files, and no text leaves the page. No key, no installation, no server.
 *
 * Not in the claude.ai artifact: a page inside claude.ai may not fetch from other sites, so frontend/boot.js
 * lists this file for the web edition only.
 *
 *   LVOpenMT.usable()            → can this browser run it
 *   LVOpenMT.can(lang, target)   → 'en' → 'ko' only
 *   LVOpenMT.cached()            → Promise<boolean>: the model files are already in this browser
 *   LVOpenMT.load()              → Promise: library, tokenizers and model in memory (state: idle → loading → ready | error)
 *   LVOpenMT.translate(text)     → Promise<string>: one sentence; calls are run one after another
 *   LVOpenMT.onchange = fn       → called when state or download progress changes
 */
LV_FILE('backend/openmt.js', function (G) {
  'use strict';
  const LIB = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2';
  // A converted copy published by an individual, so it is pinned to one revision: what runs is what was tested.
  const MODEL = 'teamwon/opus-mt-en-ko-onnx', REV = '02880a71a90306e381027ce6621e38d262fef479';
  const HUB = 'https://huggingface.co/' + MODEL + '/resolve/' + REV + '/';
  const BIG = ['onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];   // 110 + 169 MB
  const BYTES = 277e6;                                                                              // the two together, for the progress bar
  const CACHE = 'transformers-cache';                                                               // where Transformers.js keeps what it downloads

  const M = {
    name: 'OPUS-MT', source: 'en', target: 'ko', sizeMB: 280,
    credit: 'Helsinki-NLP OPUS-MT (opus-mt-tc-big-en-ko) · CC-BY 4.0',
    state: 'idle', loaded: 0, total: 0, error: '', worker: false, onchange: null,
  };
  let T = null, tok = null, tgt = null, model = null, loading = null, chain = Promise.resolve(), told = 0;
  // The model runs in a worker so that the page stays responsive while a sentence is translated. Where a worker
  // cannot be started the model runs on the page itself (each sentence then holds the page for about a second);
  // that is remembered, because the runtime decides it once per page.
  let direct = false; try { direct = localStorage.getItem('lv.mtDirect') === '1'; } catch (e) { /* no storage: found out again each visit */ }
  const emit = () => { try { if (M.onchange) M.onchange(M); } catch (e) { /* the listener's problem */ } };
  const set = (state, error) => { M.state = state; M.error = error || ''; emit(); };

  M.usable = () => typeof WebAssembly === 'object' && typeof fetch === 'function' && typeof Promise === 'function';
  M.can = (lang, target) => lang === M.source && target === M.target;
  M.cached = async () => {
    try { const c = await caches.open(CACHE); for (const f of BIG) if (!await c.match(HUB + f)) return false; return true; }
    catch (e) { return false; }
  };
  /* a small JSON file of the model, kept in the same cache so that a later visit needs no network for it */
  async function json(file) {
    const url = HUB + file; let c = null;
    try { c = await caches.open(CACHE); const hit = await c.match(url); if (hit) return await hit.json(); } catch (e) { c = null; }
    const r = await fetch(url); if (!r.ok) throw new Error(file + ' ' + r.status);
    if (c) { try { await c.put(url, r.clone()); } catch (e) { /* no room: it is fetched again next time */ } }
    return r.json();
  }
  M.load = () => {
    if (model) return Promise.resolve(true);
    if (loading) return loading;
    M.loaded = 0; M.total = 0; set('loading');
    const got = {};
    loading = (async () => {
      T = T || await import(LIB);
      tok = await T.AutoTokenizer.from_pretrained(MODEL, { revision: REV });
      // The model has separate source and target vocabularies; the library's own pipeline would decode Korean with the English one.
      tgt = new T.MarianTokenizer(await json('tokenizer_target.json'), await json('tokenizer_config.json'));
      const build = worker => {
        const w = T.env && T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm; if (w) w.proxy = worker;
        return T.AutoModelForSeq2SeqLM.from_pretrained(MODEL, {
          revision: REV, dtype: 'q8', device: 'wasm',
          progress_callback: p => {
            if (!p || !p.file || !p.total) return;
            got[p.file] = [p.loaded || 0, p.total];
            const sum = Object.keys(got).reduce((a, k) => [a[0] + got[k][0], a[1] + got[k][1]], [0, 0]);
            M.loaded = sum[0]; M.total = Math.max(sum[1], BYTES);      // the second file is announced only when it starts
            const now = Date.now(); if (now - told > 200) { told = now; emit(); }
          },
        });
      };
      try { model = await build(!direct); }
      catch (e) {
        // the files are all here, so it was not the download: the worker is what failed — once more, on the page itself
        if (direct || !await M.cached()) throw e;
        direct = true; try { localStorage.setItem('lv.mtDirect', '1'); } catch (x) { /* found out again next visit */ }
        model = await build(false);
      }
      M.worker = !direct;
      set('ready'); return true;
    })().catch(e => {
      loading = null; model = null;
      set('error', String((e && e.message) || e).slice(0, 200));
      throw e;
    });
    return loading;
  };
  async function one(text) {
    await M.load();
    const enc = tok(String(text), { truncation: true, max_length: 512 });
    const n = enc.input_ids.dims[1];
    // a bound on the output: a translation model that loses its way repeats itself until it is stopped
    const ids = await model.generate(Object.assign({}, enc, { max_new_tokens: Math.min(400, n * 3 + 24) }));
    const list = Array.from(ids.tolist()[0], Number).slice(1);       // the first id only starts the decoder; the target vocabulary has no such entry
    return tgt.decode(list, { skip_special_tokens: true }).replace(/\s+/g, ' ').trim();
  }
  M.translate = text => { const job = chain.then(() => one(text)); chain = job.catch(() => {}); return job; };
  G.LVOpenMT = M;
});
