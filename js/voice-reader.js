(function () {
  const PIPER_CDN = 'https://cdn.jsdelivr.net/npm/@mintplex-labs/piper-tts-web@1.0.5/+esm';
  const RU_VOICES = [
    { id: 'ru_RU-dmitri-medium', label: 'Дмитрий (Нейросеть HD)' },
    { id: 'ru_RU-irina-medium', label: 'Ирина (Нейросеть HD)' },
    { id: 'ru_RU-ruslan-medium', label: 'Руслан (Нейросеть HD)' },
    { id: 'ru_RU-denis-medium', label: 'Денис (Нейросеть HD)' }
  ];

  let ttsModule = null;
  let isSpeaking = false;
  let isPaused = false;
  let paragraphsData = [];
  let currentParaIdx = 0;
  let currentSentenceIdx = 0;
  let currentAudio = null;
  let prefetchedPromise = null;
  let prefetchedKey = '';
  let speechRate = parseFloat(localStorage.getItem('libhub_voice_rate') || '1.0');
  let selectedVoiceId = localStorage.getItem('libhub_piper_voice') || RU_VOICES[0].id;
  let runSessionId = 0;

  async function ensurePiperLoaded(onStatus) {
    if (ttsModule) return ttsModule;
    if (onStatus) onStatus('Загружаем движок нейросети...');
    ttsModule = await import(PIPER_CDN);
    return ttsModule;
  }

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

  function synthesizeSentence(tts, text, voiceId, showDownloadProgress) {
    const cleanText = text.replace(/^[—–\-]\s*/, '').trim();
    if (!cleanText) return Promise.resolve(null);

    return tts.predict(
      { text: cleanText, voiceId },
      (progress) => {
        if (!showDownloadProgress) return;
        if (progress && progress.total > 0) {
          const pct = Math.min(100, Math.round((progress.loaded / progress.total) * 100));
          setStatusText(`Скачиваем голос нейросети: ${pct}% (один раз в кэш)...`);
        } else {
          setStatusText('Загружаем нейросеть в браузер...');
        }
      }
    );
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
      const tts = await ensurePiperLoaded(setStatusText);
      if (session !== runSessionId || !isSpeaking) return;

      const stored = await tts.stored();
      const isModelCached = Array.isArray(stored) && stored.includes(selectedVoiceId);
      if (!isModelCached) {
        setStatusText('Первая загрузка модели голоса (~45 МБ) в кэш браузера...');
      }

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

        const key = `${selectedVoiceId}:${currentParaIdx}:${currentSentenceIdx}`;
        const sentenceText = para.sentences[currentSentenceIdx];

        let wavBlob = null;
        if (prefetchedKey === key && prefetchedPromise) {
          wavBlob = await prefetchedPromise;
          prefetchedPromise = null;
          prefetchedKey = '';
        } else {
          if (!isModelCached) {
            setStatusText('Скачиваем модель голоса в кэш (1 раз)...');
          } else {
            setStatusText('Синтез речи...');
          }
          wavBlob = await synthesizeSentence(tts, sentenceText, selectedVoiceId, !isModelCached);
        }

        setStatusText('');
        if (session !== runSessionId || !isSpeaking) return;

        // Заранее генерируем следующее предложение в фоне, пока играет текущее
        const nextPtr = getNextPointer(currentParaIdx, currentSentenceIdx);
        if (nextPtr) {
          const nextKey = `${selectedVoiceId}:${nextPtr.pIdx}:${nextPtr.sIdx}`;
          const nextText = paragraphsData[nextPtr.pIdx].sentences[nextPtr.sIdx];
          prefetchedKey = nextKey;
          prefetchedPromise = synthesizeSentence(tts, nextText, selectedVoiceId, false).catch(() => null);
        }

        if (wavBlob) {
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
          await new Promise(r => setTimeout(r, 260));
        } else {
          await new Promise(r => setTimeout(r, 110));
        }
      }
    } catch (err) {
      console.error('Piper TTS error:', err);
      setStatusText('Ошибка загрузки нейросети (проверь интернет)');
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
      if (currentAudio) {
        currentAudio.play().catch(() => {});
      }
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
        <select id="voiceSelectDropdown" title="Нейросетевой диктор" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:12px;max-width:165px;"></select>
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

      const voiceSel = document.getElementById('voiceSelectDropdown');
      RU_VOICES.forEach(v => {
        const opt = document.createElement('option');
        opt.value = v.id;
        opt.textContent = v.label;
        if (v.id === selectedVoiceId) opt.selected = true;
        voiceSel.appendChild(opt);
      });
      voiceSel.onchange = () => {
        selectedVoiceId = voiceSel.value;
        localStorage.setItem('libhub_piper_voice', selectedVoiceId);
        prefetchedPromise = null;
        prefetchedKey = '';
        if (isSpeaking && !isPaused) {
          stopVoiceInternal(false);
          isSpeaking = true;
          updatePlayerUI();
          playLoop(++runSessionId);
        }
      };
    }

    prepareChapterParagraphs();
    currentParaIdx = 0;
    currentSentenceIdx = 0;
  };
})();
