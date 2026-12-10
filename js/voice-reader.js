(function () {
  const RU_VOICES = [
    { id: 'ru_RU-dmitri-medium', label: 'Дмитрий (60 МБ)' },
    { id: 'ru_RU-irina-medium', label: 'Ирина (60 МБ)' },
    { id: 'ru_RU-ruslan-medium', label: 'Руслан (60 МБ)' },
    { id: 'ru_RU-denis-medium', label: 'Денис (60 МБ)' }
  ];

  const WORKER_CODE = [
    "let tts = null;",
    "const cachedVoices = new Set();",
    "const WASM_BASE = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/';",
    "const PIPER_DIST = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/dist/';",
    "async function initEngine() {",
    "  if (tts) return tts;",
    "  self.postMessage({ type: 'status', text: 'Загрузка движка Piper...' });",
    "  importScripts(WASM_BASE + 'ort.min.js');",
    "  if (self.ort && self.ort.env && self.ort.env.wasm) {",
    "    self.ort.env.wasm.numThreads = 1;",
    "    self.ort.env.wasm.proxy = false;",
    "    self.ort.env.wasm.wasmPaths = {",
    "      'ort-wasm.wasm': WASM_BASE + 'ort-wasm.wasm',",
    "      'ort-wasm-simd.wasm': WASM_BASE + 'ort-wasm-simd.wasm',",
    "      'ort-wasm-threaded.wasm': WASM_BASE + 'ort-wasm-threaded.wasm',",
    "      'ort-wasm-simd-threaded.wasm': WASM_BASE + 'ort-wasm-simd-threaded.wasm'",
    "    };",
    "  }",
    "  const ortBridgeUrl = URL.createObjectURL(new Blob([",
    "    'export const InferenceSession = self.ort.InferenceSession;',",
    "    'export const Tensor = self.ort.Tensor;',",
    "    'export const env = self.ort.env;',",
    "    'export default self.ort;'",
    "  ].join('\\n'), { type: 'application/javascript' }));",
    "  const res = await fetch(PIPER_DIST + 'piper-tts-web.js');",
    "  let code = await res.text();",
    "  code = code.split('\"onnxruntime-web/wasm\"').join('\"' + ortBridgeUrl + '\"').split(\"'onnxruntime-web/wasm'\").join('\"' + ortBridgeUrl + '\"');",
    "  code = code.split('\"onnxruntime-web\"').join('\"' + ortBridgeUrl + '\"').split(\"'onnxruntime-web'\").join('\"' + ortBridgeUrl + '\"');",
    "  code = code.split('\"./').join('\"' + PIPER_DIST).split(\"'./\").join(\"'\" + PIPER_DIST);",
    "  const blobUrl = URL.createObjectURL(new Blob([code], { type: 'application/javascript' }));",
    "  tts = await import(blobUrl);",
    "  URL.revokeObjectURL(blobUrl);",
    "  return tts;",
    "}",
    "self.onmessage = async function(e) {",
    "  const { reqId, action, text, voiceId } = e.data;",
    "  try {",
    "    const engine = await initEngine();",
    "    if (!cachedVoices.has(voiceId) && typeof engine.stored === 'function') {",
    "      try {",
    "        const list = await engine.stored();",
    "        if (Array.isArray(list) && list.includes(voiceId)) cachedVoices.add(voiceId);",
    "      } catch (_) {}",
    "    }",
    "    if (action === 'preload') {",
    "      if (!cachedVoices.has(voiceId) && typeof engine.download === 'function') {",
    "        await engine.download(voiceId, (p) => {",
    "          if (p && p.total > 0) {",
    "            const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));",
    "            self.postMessage({ type: 'status', text: 'Скачивание голоса: ' + pct + '%...' });",
    "          }",
    "        });",
    "        cachedVoices.add(voiceId);",
    "      }",
    "      self.postMessage({ type: 'ready', reqId });",
    "      return;",
    "    }",
    "    if (action === 'speak') {",
    "      const blob = await engine.predict({ text, voiceId }, (p) => {",
    "        if (cachedVoices.has(voiceId)) return;",
    "        if (p && p.total > 0) {",
    "          const pct = Math.min(100, Math.round((p.loaded / p.total) * 100));",
    "          self.postMessage({ type: 'status', text: 'Скачивание голоса: ' + pct + '%...' });",
    "        }",
    "      });",
    "      cachedVoices.add(voiceId);",
    "      const buffer = await blob.arrayBuffer();",
    "      self.postMessage({ type: 'audio', reqId, buffer }, [buffer]);",
    "    }",
    "  } catch (err) {",
    "    self.postMessage({ type: 'error', reqId, message: (err && (err.message || String(err))) || 'Ошибка Worker' });",
    "  }",
    "};"
  ].join("\n");

  let worker = null, reqCounter = 0;
  const pendingReqs = new Map();
  let isSpeaking = false, isPaused = false, paragraphsData = [];
  let currentParaIdx = 0, currentSentenceIdx = 0, currentAudio = null;
  let prefetchedPromise = null, prefetchedKey = '', runSessionId = 0;
  let speechRate = parseFloat(localStorage.getItem('libhub_voice_rate') || '1.0');
  let selectedVoiceId = localStorage.getItem('libhub_piper_voice') || RU_VOICES[0].id;

  function setStatus(msg) {
    const el = document.getElementById('voiceStatusLabel');
    if (!el) return;
    el.textContent = msg || '';
    el.style.display = msg ? 'block' : 'none';
  }

  function getWorker() {
    if (worker) return worker;
    worker = new Worker(URL.createObjectURL(new Blob([WORKER_CODE], { type: 'application/javascript' })));
    worker.onmessage = (e) => {
      const d = e.data || {};
      if (d.type === 'status') return setStatus(d.text);
      const entry = pendingReqs.get(d.reqId);
      if (!entry) return;
      pendingReqs.delete(d.reqId);
      if (d.type === 'error') entry.reject(new Error(d.message));
      else if (d.type === 'audio') entry.resolve(new Blob([d.buffer], { type: 'audio/wav' }));
      else entry.resolve(true);
    };
    worker.onerror = (err) => setStatus('Ошибка потока: ' + (err.message || 'сбой'));
    return worker;
  }

  function callWorker(payload) {
    const reqId = ++reqCounter;
    return new Promise((resolve, reject) => {
      pendingReqs.set(reqId, { resolve, reject });
      getWorker().postMessage({ reqId, ...payload });
    });
  }

  function prepareChapterParagraphs() {
    const bodyEl = document.getElementById('readerBody');
    if (!bodyEl) return;
    const lines = (bodyEl.textContent || '').split(/\n+/).map(l => l.trim()).filter(Boolean);
    bodyEl.innerHTML = '';
    paragraphsData = [];
    const frag = document.createDocumentFragment();
    lines.forEach((line, idx) => {
      const p = document.createElement('p');
      p.textContent = line;
      p.style.cssText = 'margin:0 0 0.85em 0;padding:4px 8px;border-radius:8px;cursor:pointer;';
      p.onclick = () => {
        if (isSpeaking || isPaused) {
          stopVoiceInternal(false);
          currentParaIdx = idx;
          currentSentenceIdx = 0;
          isSpeaking = true;
          updatePlayerUI();
          playLoop(++runSessionId);
        }
      };
      const cleaned = line.replace(/\s+/g, ' ').replace(/\.\.\.|…/g, '… ').trim();
      const sentences = (cleaned.match(/[^.!?…]+[.!?…]+(?:[»"”)]+)?|[^.!?…]+$/g) || [cleaned]).map(s => s.trim()).filter(Boolean);
      paragraphsData.push({ el: p, sentences });
      frag.appendChild(p);
    });
    bodyEl.appendChild(frag);
  }

  function highlightParagraph(idx) {
    paragraphsData.forEach((item, i) => {
      item.el.style.background = i === idx ? 'rgba(59,130,246,0.18)' : 'transparent';
      item.el.style.boxShadow = i === idx ? 'inset 3px 0 0 #3b82f6' : 'none';
      if (i === idx) item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    });
  }

  function requestSentenceAudio(text, voiceId) {
    const clean = text.replace(/^[—–\-]+\s*/, '').replace(/[«»"„“”]/g, '').replace(/…/g, '.').replace(/\s+/g, ' ').trim();
    if (!clean || !/[а-яА-ЯёЁa-zA-Z0-9]/.test(clean)) return Promise.resolve(null);
    return callWorker({ action: 'speak', text: clean, voiceId });
  }

  async function playLoop(session) {
    try {
      await callWorker({ action: 'preload', voiceId: selectedVoiceId });
      if (session !== runSessionId || !isSpeaking) return;

      while (session === runSessionId && isSpeaking) {
        if (isPaused) { await new Promise(r => setTimeout(r, 120)); continue; }
        if (currentParaIdx >= paragraphsData.length) {
          if (typeof currentChapters !== 'undefined' && currentChapterIdx < currentChapters.length - 1) {
            switchChapter(1);
            await new Promise(r => setTimeout(r, 200));
            prepareChapterParagraphs();
            currentParaIdx = 0; currentSentenceIdx = 0; prefetchedPromise = null; prefetchedKey = '';
            continue;
          }
          return stopVoiceReader();
        }

        const para = paragraphsData[currentParaIdx];
        if (!para || currentSentenceIdx >= para.sentences.length) {
          currentParaIdx++; currentSentenceIdx = 0; continue;
        }
        if (currentSentenceIdx === 0) highlightParagraph(currentParaIdx);

        const key = `${selectedVoiceId}:${currentParaIdx}:${currentSentenceIdx}`;
        let wavBlob = prefetchedKey === key && prefetchedPromise
          ? await prefetchedPromise
          : await requestSentenceAudio(para.sentences[currentSentenceIdx], selectedVoiceId);
        prefetchedPromise = null; prefetchedKey = '';
        setStatus('');
        if (session !== runSessionId || !isSpeaking) return;

        let nextP = currentParaIdx, nextS = currentSentenceIdx + 1;
        if (nextS >= para.sentences.length) { nextP++; nextS = 0; }
        if (nextP < paragraphsData.length) {
          prefetchedKey = `${selectedVoiceId}:${nextP}:${nextS}`;
          prefetchedPromise = requestSentenceAudio(paragraphsData[nextP].sentences[nextS], selectedVoiceId).catch(() => null);
        }

        if (wavBlob && wavBlob.size > 44) {
          const audioUrl = URL.createObjectURL(wavBlob);
          await new Promise((resolve) => {
            const audio = new Audio(audioUrl);
            audio.playbackRate = speechRate;
            currentAudio = audio;
            const done = () => { URL.revokeObjectURL(audioUrl); if (currentAudio === audio) currentAudio = null; resolve(); };
            audio.onended = done; audio.onerror = done; audio.play().catch(done);
          });
        }
        if (session !== runSessionId || !isSpeaking) return;

        currentSentenceIdx++;
        if (currentSentenceIdx >= para.sentences.length) {
          currentParaIdx++; currentSentenceIdx = 0;
          await new Promise(r => setTimeout(r, 200));
        }
      }
    } catch (err) {
      setStatus('Ошибка Piper: ' + ((err && err.message) || 'сбой').slice(0, 85));
      isSpeaking = false; isPaused = false; updatePlayerUI();
    }
  }

  function stopVoiceInternal(resetBar = true) {
    runSessionId++;
    if (currentAudio) { currentAudio.pause(); currentAudio = null; }
    prefetchedPromise = null; prefetchedKey = '';
    isSpeaking = false; isPaused = false; currentSentenceIdx = 0;
    setStatus('');
    paragraphsData.forEach(i => { i.el.style.background = 'transparent'; i.el.style.boxShadow = 'none'; });
    if (resetBar) {
      const bar = document.getElementById('voicePlayerBar');
      if (bar) bar.style.display = 'none';
    }
    updatePlayerUI();
  }

  window.stopVoiceReader = () => stopVoiceInternal(true);

  window.toggleVoiceReader = function () {
    if (!paragraphsData.length) prepareChapterParagraphs();
    const bar = document.getElementById('voicePlayerBar');
    if (bar) bar.style.display = 'flex';

    if (!isSpeaking && !isPaused) {
      try { new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA').play().catch(() => {}); } catch (_) {}
      isSpeaking = true; isPaused = false; updatePlayerUI();
      playLoop(++runSessionId);
    } else if (isSpeaking && !isPaused) {
      isPaused = true; if (currentAudio) currentAudio.pause(); updatePlayerUI();
    } else if (isPaused) {
      isPaused = false; if (currentAudio) currentAudio.play().catch(() => {}); updatePlayerUI();
    }
  };

  window.stepVoiceParagraph = function (delta) {
    if (!paragraphsData.length) return;
    stopVoiceInternal(false);
    isSpeaking = true; isPaused = false;
    currentParaIdx = Math.max(0, Math.min(paragraphsData.length - 1, currentParaIdx + delta));
    currentSentenceIdx = 0; updatePlayerUI();
    playLoop(++runSessionId);
  };

  function updatePlayerUI() {
    const hBtn = document.getElementById('voiceToggleBtn');
    const pBtn = document.getElementById('voicePlayPauseBtn');
    if (hBtn) hBtn.textContent = isSpeaking && !isPaused ? '🔊 Пауза' : '🎧 Слушать';
    if (pBtn) pBtn.textContent = isSpeaking && !isPaused ? '⏸' : '▶';
  }

  window.initVoiceReaderUI = function () {
    const overlay = document.getElementById('readerOverlay');
    if (!overlay) return;
    const controls = overlay.querySelector('.reader-controls');
    if (controls && !document.getElementById('voiceToggleBtn')) {
      const btn = document.createElement('button');
      btn.id = 'voiceToggleBtn'; btn.type = 'button'; btn.textContent = '🎧 Слушать';
      btn.onclick = () => window.toggleVoiceReader();
      controls.insertBefore(btn, controls.firstChild);
    }
    if (!document.getElementById('voicePlayerBar')) {
      const bar = document.createElement('div');
      bar.id = 'voicePlayerBar';
      bar.style.cssText = 'display:none;position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:99998;background:#1e293b;color:#f8fafc;border:1px solid #3b82f6;border-radius:14px;padding:8px 12px;box-shadow:0 12px 30px rgba(0,0,0,0.55);align-items:center;gap:8px;max-width:95vw;flex-wrap:wrap;justify-content:center;';
      bar.innerHTML = '<div id="voiceStatusLabel" style="display:none;width:100%;text-align:center;font-size:11px;color:#60a5fa;font-weight:700;margin-bottom:2px;"></div>' +
        '<button type="button" onclick="stepVoiceParagraph(-1)" style="background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">⏮</button>' +
        '<button type="button" id="voicePlayPauseBtn" onclick="toggleVoiceReader()" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:6px 14px;cursor:pointer;font-weight:800;font-size:15px;">▶</button>' +
        '<button type="button" onclick="stepVoiceParagraph(1)" style="background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">⏭</button>' +
        '<select id="voiceSpeedSelect" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:12px;font-weight:700;"><option value="0.85">0.85x</option><option value="1">1.0x</option><option value="1.15">1.15x</option><option value="1.3">1.3x</option><option value="1.5">1.5x</option></select>' +
        '<select id="voiceSelectDropdown" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:12px;max-width:165px;"></select>' +
        '<button type="button" onclick="stopVoiceReader()" style="background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;padding:2px 6px;">✕</button>';
      overlay.appendChild(bar);

      const speedSel = document.getElementById('voiceSpeedSelect');
      speedSel.value = String(speechRate);
      speedSel.onchange = () => { speechRate = parseFloat(speedSel.value) || 1.0; localStorage.setItem('libhub_voice_rate', String(speechRate)); if (currentAudio) currentAudio.playbackRate = speechRate; };

      const voiceSel = document.getElementById('voiceSelectDropdown');
      RU_VOICES.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id; opt.textContent = v.label;
        if (v.id === selectedVoiceId) opt.selected = true;
        voiceSel.appendChild(opt);
      });
      voiceSel.onchange = () => {
        selectedVoiceId = voiceSel.value; localStorage.setItem('libhub_piper_voice', selectedVoiceId);
        prefetchedPromise = null; prefetchedKey = '';
        if (isSpeaking && !isPaused) { stopVoiceInternal(false); isSpeaking = true; updatePlayerUI(); playLoop(++runSessionId); }
      };
    }
    prepareChapterParagraphs();
    currentParaIdx = 0; currentSentenceIdx = 0;
  };
})();
