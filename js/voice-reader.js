(function () {
  const TRANSFORMERS_CDN = 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js';
  const MODEL_ID = 'Xenova/mms-tts-rus';
  const SPEAKERS = [
    { id: 'default', label: 'Диктор (Нейросеть MMS)' }
  ];

  let synthesizerPromise = null;
  let isSpeaking = false;
  let isPaused = false;
  let paragraphsData = [];
  let currentParaIdx = 0;
  let currentSentenceIdx = 0;
  let currentAudio = null;
  let prefetchedPromise = null;
  let prefetchedKey = '';
  let speechRate = parseFloat(localStorage.getItem('libhub_voice_rate') || '1.0');
  let runSessionId = 0;

  function setStatusText(msg) {
    const el = document.getElementById('voiceStatusLabel');
    if (!el) return;
    if (msg) {
      el.textContent = msg;
      el.style.display = 'block';
    } else {
      el.textContent = '';
      el.style.display = 'none';
    }
  }

  function loadTransformersScript() {
    if (window.Transformers) return Promise.resolve(window.Transformers);
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = TRANSFORMERS_CDN;
      s.onload = () => resolve(window.Transformers);
      s.onerror = () => reject(new Error('Не удалось загрузить движок Transformers.js'));
      document.head.appendChild(s);
    });
  }

  async function getSynthesizer() {
    if (synthesizerPromise) return synthesizerPromise;
    synthesizerPromise = (async () => {
      setStatusText('Загружаем нейросеть в браузер...');
      const T = await loadTransformersScript();
      if (!T) throw new Error('Transformers не инициализирован');

      T.env.allowLocalModels = false;
      T.env.useBrowserCache = true;
      if (T.env.backends && T.env.backends.onnx && T.env.backends.onnx.wasm) {
        T.env.backends.onnx.wasm.numThreads = 1;
        T.env.backends.onnx.wasm.proxy = false;
      }

      const pipe = await T.pipeline('text-to-speech', MODEL_ID, {
        progress_callback: (info) => {
          if (!info) return;
          if (info.status === 'progress' && info.total > 0) {
            const pct = Math.min(100, Math.round((info.loaded / info.total) * 100));
            setStatusText(`Скачиваем нейросеть: ${pct}% (1 раз в кэш)...`);
          } else if (info.status === 'initiate') {
            setStatusText('Подготовка файлов нейросети...');
          }
        }
      });

      return pipe;
    })().catch((err) => {
      synthesizerPromise = null;
      throw err;
    });

    return synthesizerPromise;
  }

  function encodeWavBlob(float32Samples, sampleRate) {
    const numSamples = float32Samples.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      const s = Math.max(-1, Math.min(1, float32Samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
      offset += 2;
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  function splitIntoSentences(text) {
    const cleaned = text
      .replace(/\s+/g, ' ')
      .replace(/\.\.\.|…/g, '… ')
      .trim();
    const parts = cleaned.match(/[^.!?…]+[.!?…]+(?:[»"”)]+)?|[^.!?…]+$/g);
    if (!parts) return [cleaned];
    return parts.map(s => s.trim()).filter(Boolean);
  }

  function prepareChapterParagraphs() {
    const bodyEl = document.getElementById('readerBody');
    if (!bodyEl) return;

    const rawText = bodyEl.textContent || '';
    const lines = rawText.split(/\n+/).map(l => l.trim()).filter(Boolean);

    bodyEl.innerHTML = '';
    paragraphsData = [];

    const frag = document.createDocumentFragment();
    lines.forEach((line, idx) => {
      const p = document.createElement('p');
      p.textContent = line;
      p.dataset.vIdx = idx;
      p.style.cssText = 'margin:0 0 0.85em 0;padding:4px 8px;border-radius:8px;transition:background 0.25s ease, color 0.25s ease;cursor:pointer;';
      p.title = 'Нажми, чтобы читать с этого абзаца';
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

      const sentences = splitIntoSentences(line);
      paragraphsData.push({
        el: p,
        text: line,
        sentences
      });
      frag.appendChild(p);
    });

    bodyEl.appendChild(frag);
  }

  function highlightParagraph(idx) {
    paragraphsData.forEach((item, i) => {
      if (i === idx) {
        item.el.style.background = 'rgba(59, 130, 246, 0.18)';
        item.el.style.boxShadow = 'inset 3px 0 0 #3b82f6';
        item.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      } else {
        item.el.style.background = 'transparent';
        item.el.style.boxShadow = 'none';
      }
    });
  }

  function clearHighlights() {
    paragraphsData.forEach(item => {
      item.el.style.background = 'transparent';
      item.el.style.boxShadow = 'none';
    });
  }

  function sanitizeText(text) {
    return text
      .replace(/^[—–\-]+\s*/, '')
      .replace(/[«»"„“”]/g, '')
      .replace(/…/g, '.')
      .replace(/\s+/g, ' ')
      .trim();
  }

  async function synthesizeSentence(pipe, text) {
    const cleanText = sanitizeText(text);
    if (!cleanText || !/[а-яА-ЯёЁa-zA-Z0-9]/.test(cleanText)) {
      return null;
    }
    const out = await pipe(cleanText);
    if (!out || !out.audio) return null;
    return encodeWavBlob(out.audio, out.sampling_rate || 16000);
  }

  function getNextPointer(pIdx, sIdx) {
    if (pIdx >= paragraphsData.length) return null;
    const para = paragraphsData[pIdx];
    if (sIdx + 1 < para.sentences.length) {
      return { pIdx, sIdx: sIdx + 1 };
    }
    if (pIdx + 1 < paragraphsData.length) {
      return { pIdx: pIdx + 1, sIdx: 0 };
    }
    return null;
  }

  async function playLoop(session) {
    try {
      const pipe = await getSynthesizer();
      if (session !== runSessionId || !isSpeaking) return;

      while (session === runSessionId && isSpeaking) {
        if (isPaused) {
          await new Promise(r => setTimeout(r, 120));
          continue;
        }

        if (currentParaIdx >= paragraphsData.length) {
          if (typeof currentChapters !== 'undefined' && typeof currentChapterIdx !== 'undefined' && currentChapterIdx < currentChapters.length - 1) {
            switchChapter(1);
            await new Promise(r => setTimeout(r, 200));
            prepareChapterParagraphs();
            currentParaIdx = 0;
            currentSentenceIdx = 0;
            prefetchedPromise = null;
            prefetchedKey = '';
            continue;
          } else {
            stopVoiceReader();
            return;
          }
        }

        const para = paragraphsData[currentParaIdx];
        if (!para || currentSentenceIdx >= para.sentences.length) {
          currentParaIdx++;
          currentSentenceIdx = 0;
          continue;
        }

        if (currentSentenceIdx === 0) {
          highlightParagraph(currentParaIdx);
        }

        const key = `${currentParaIdx}:${currentSentenceIdx}`;
        const sentenceText = para.sentences[currentSentenceIdx];
        let wavBlob = null;

        if (prefetchedKey === key && prefetchedPromise) {
          wavBlob = await prefetchedPromise;
          prefetchedPromise = null;
          prefetchedKey = '';
        } else {
          setStatusText('Нейросеть озвучивает фразу...');
          wavBlob = await synthesizeSentence(pipe, sentenceText);
        }

        setStatusText('');
        if (session !== runSessionId || !isSpeaking) return;

        const nextPtr = getNextPointer(currentParaIdx, currentSentenceIdx);
        if (nextPtr) {
          const nextKey = `${nextPtr.pIdx}:${nextPtr.sIdx}`;
          const nextText = paragraphsData[nextPtr.pIdx].sentences[nextPtr.sIdx];
          prefetchedKey = nextKey;
          prefetchedPromise = synthesizeSentence(pipe, nextText).catch(() => null);
        }

        if (wavBlob && wavBlob.size > 44) {
          const audioUrl = URL.createObjectURL(wavBlob);
          await new Promise((resolve) => {
            const audio = new Audio(audioUrl);
            audio.playbackRate = speechRate;
            currentAudio = audio;

            const cleanup = () => {
              URL.revokeObjectURL(audioUrl);
              if (currentAudio === audio) currentAudio = null;
              resolve();
            };

            audio.onended = cleanup;
            audio.onerror = cleanup;
            audio.play().catch(cleanup);
          });
        }

        if (session !== runSessionId || !isSpeaking) return;

        currentSentenceIdx++;
        if (currentSentenceIdx >= para.sentences.length) {
          currentParaIdx++;
          currentSentenceIdx = 0;
          await new Promise(r => setTimeout(r, 240));
        } else {
          await new Promise(r => setTimeout(r, 90));
        }
      }
    } catch (err) {
      console.error('Transformers TTS error:', err);
      const errMsg = (err && (err.message || String(err))) || 'сбой';
      setStatusText('Ошибка нейросети: ' + errMsg.slice(0, 80));
      isSpeaking = false;
      isPaused = false;
      updatePlayerUI();
    }
  }

  function stopVoiceInternal(resetBar = true) {
    runSessionId++;
    if (currentAudio) {
      currentAudio.pause();
      currentAudio = null;
    }
    prefetchedPromise = null;
    prefetchedKey = '';
    isSpeaking = false;
    isPaused = false;
    currentSentenceIdx = 0;
    setStatusText('');
    clearHighlights();
    if (resetBar) {
      const bar = document.getElementById('voicePlayerBar');
      if (bar) bar.style.display = 'none';
    }
    updatePlayerUI();
  }

  window.stopVoiceReader = function () {
    stopVoiceInternal(true);
  };

  window.toggleVoiceReader = function () {
    if (!paragraphsData.length) {
      prepareChapterParagraphs();
    }

    const bar = document.getElementById('voicePlayerBar');
    if (bar) bar.style.display = 'flex';

    if (!isSpeaking && !isPaused) {
      try {
        const unlock = new Audio('data:audio/wav;base64,UklGRigAAABXQVZFZm10IBIAAAABAAEARKwAAIhYAQACABAAAABkYXRhAgAAAAEA');
        unlock.play().catch(() => {});
      } catch (_) {}

      isSpeaking = true;
      isPaused = false;
      updatePlayerUI();
      playLoop(++runSessionId);
    } else if (isSpeaking && !isPaused) {
      isPaused = true;
      if (currentAudio) currentAudio.pause();
      updatePlayerUI();
    } else if (isPaused) {
      isPaused = false;
      if (currentAudio) currentAudio.play().catch(() => {});
      updatePlayerUI();
    }
  };

  window.stepVoiceParagraph = function (delta) {
    if (!paragraphsData.length) return;
    stopVoiceInternal(false);
    isSpeaking = true;
    isPaused = false;
    currentParaIdx = Math.max(0, Math.min(paragraphsData.length - 1, currentParaIdx + delta));
    currentSentenceIdx = 0;
    updatePlayerUI();
    playLoop(++runSessionId);
  };

  function updatePlayerUI() {
    const headerBtn = document.getElementById('voiceToggleBtn');
    const playPauseBtn = document.getElementById('voicePlayPauseBtn');
    if (headerBtn) {
      headerBtn.textContent = isSpeaking && !isPaused ? '🔊 Пауза' : '🎧 Слушать';
    }
    if (playPauseBtn) {
      playPauseBtn.textContent = isSpeaking && !isPaused ? '⏸' : '▶';
    }
  }

  window.initVoiceReaderUI = function () {
    const overlay = document.getElementById('readerOverlay');
    if (!overlay) return;

    const controls = overlay.querySelector('.reader-controls');
    if (controls && !document.getElementById('voiceToggleBtn')) {
      const btn = document.createElement('button');
      btn.id = 'voiceToggleBtn';
      btn.type = 'button';
      btn.textContent = '🎧 Слушать';
      btn.title = 'Нейросетевая озвучка';
      btn.onclick = () => window.toggleVoiceReader();
      controls.insertBefore(btn, controls.firstChild);
    }

    if (!document.getElementById('voicePlayerBar')) {
      const bar = document.createElement('div');
      bar.id = 'voicePlayerBar';
      bar.style.cssText = 'display:none;position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:99998;background:#1e293b;color:#f8fafc;border:1px solid #3b82f6;border-radius:14px;padding:8px 12px;box-shadow:0 12px 30px rgba(0,0,0,0.55);align-items:center;gap:8px;max-width:95vw;flex-wrap:wrap;justify-content:center;';
      bar.innerHTML = `
        <div id="voiceStatusLabel" style="display:none;width:100%;text-align:center;font-size:11px;color:#60a5fa;font-weight:700;margin-bottom:2px;"></div>
        <button type="button" onclick="stepVoiceParagraph(-1)" title="Предыдущий абзац" style="background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">⏮</button>
        <button type="button" id="voicePlayPauseBtn" onclick="toggleVoiceReader()" title="Пауза / Продолжить" style="background:#2563eb;color:#fff;border:none;border-radius:8px;padding:6px 14px;cursor:pointer;font-weight:800;font-size:15px;">▶</button>
        <button type="button" onclick="stepVoiceParagraph(1)" title="Следующий абзац" style="background:#0f172a;color:#e2e8f0;border:1px solid #334155;border-radius:8px;padding:6px 10px;cursor:pointer;font-weight:700;">⏭</button>
        <select id="voiceSpeedSelect" title="Скорость речи" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:12px;font-weight:700;">
          <option value="0.85">0.85x</option>
          <option value="1">1.0x</option>
          <option value="1.15">1.15x</option>
          <option value="1.3">1.3x</option>
          <option value="1.5">1.5x</option>
        </select>
        <span style="background:#0f172a;color:#93c5fd;border:1px solid #334155;border-radius:8px;padding:6px 10px;font-size:12px;font-weight:700;">🎙 Нейросеть AI</span>
        <button type="button" onclick="stopVoiceReader()" title="Закрыть плеер" style="background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;padding:2px 6px;">✕</button>
      `;
      overlay.appendChild(bar);

      const speedSel = document.getElementById('voiceSpeedSelect');
      speedSel.value = String(speechRate);
      speedSel.onchange = () => {
        speechRate = parseFloat(speedSel.value) || 1.0;
        localStorage.setItem('libhub_voice_rate', String(speechRate));
        if (currentAudio) currentAudio.playbackRate = speechRate;
      };
    }

    prepareChapterParagraphs();
    currentParaIdx = 0;
    currentSentenceIdx = 0;
  };
})();
