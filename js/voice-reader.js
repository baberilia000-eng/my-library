(function () {
  const synth = window.speechSynthesis;
  let isSpeaking = false;
  let isPaused = false;
  let paragraphsData = [];
  let currentParaIdx = 0;
  let speechRate = parseFloat(localStorage.getItem('libhub_voice_rate') || '1.0');
  let selectedVoiceURI = localStorage.getItem('libhub_voice_uri') || '';
  let cachedVoices = [];

  function loadRussianVoices() {
    if (!synth) return [];
    const all = synth.getVoices() || [];
    const ru = all.filter(v => v.lang && v.lang.toLowerCase().startsWith('ru'));
    ru.sort((a, b) => {
      const score = v => {
        const n = v.name.toLowerCase();
        if (n.includes('natural') || n.includes('online') || n.includes('neural')) return 3;
        if (n.includes('dmitry') || n.includes('svetlana') || n.includes('google') || n.includes('yandex')) return 2;
        return 1;
      };
      return score(b) - score(a);
    });
    cachedVoices = ru.length ? ru : all;
    return cachedVoices;
  }

  if (synth && typeof synth.onvoiceschanged !== 'undefined') {
    synth.onvoiceschanged = () => {
      loadRussianVoices();
      populateVoiceSelect();
    };
  }

  function populateVoiceSelect() {
    const sel = document.getElementById('voiceSelectDropdown');
    if (!sel) return;
    const voices = cachedVoices.length ? cachedVoices : loadRussianVoices();
    if (!voices.length) {
      sel.innerHTML = '<option value="">Системный голос</option>';
      return;
    }
    sel.innerHTML = '';
    voices.forEach((v, idx) => {
      const opt = document.createElement('option');
      opt.value = v.voiceURI;
      opt.textContent = v.name.replace(/Microsoft |Google |Online \(Natural\) - /g, '');
      if (selectedVoiceURI ? v.voiceURI === selectedVoiceURI : idx === 0) {
        opt.selected = true;
        selectedVoiceURI = v.voiceURI;
      }
      sel.appendChild(opt);
    });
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
          isSpeaking = true;
          updatePlayerUI();
          speakParagraph(currentParaIdx);
        }
      };

      const isDialogue = /^[—–\-«"]/.test(line);
      paragraphsData.push({
        el: p,
        text: line,
        isDialogue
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

  function speakParagraph(idx) {
    if (!synth || !isSpeaking) return;

    if (idx >= paragraphsData.length) {
      if (typeof currentChapters !== 'undefined' && typeof currentChapterIdx !== 'undefined' && currentChapterIdx < currentChapters.length - 1) {
        switchChapter(1);
        setTimeout(() => {
          prepareChapterParagraphs();
          currentParaIdx = 0;
          isSpeaking = true;
          updatePlayerUI();
          speakParagraph(0);
        }, 150);
      } else {
        stopVoiceReader();
      }
      return;
    }

    currentParaIdx = Math.max(0, idx);
    const item = paragraphsData[currentParaIdx];
    highlightParagraph(currentParaIdx);

    const cleanSpeechText = item.text.replace(/\.\.\.|…/g, ', ');

    const utter = new SpeechSynthesisUtterance(cleanSpeechText);
    const voices = cachedVoices.length ? cachedVoices : loadRussianVoices();
    const chosenVoice = voices.find(v => v.voiceURI === selectedVoiceURI) || voices[0];
    if (chosenVoice) utter.voice = chosenVoice;

    utter.lang = 'ru-RU';
    utter.rate = item.isDialogue ? Math.min(2.0, speechRate * 1.04) : speechRate;
    utter.pitch = item.isDialogue ? 1.08 : 0.96;

    utter.onend = () => {
      if (isSpeaking && !isPaused) {
        speakParagraph(currentParaIdx + 1);
      }
    };

    utter.onerror = (e) => {
      if (e.error !== 'interrupted' && e.error !== 'canceled') {
        stopVoiceReader();
      }
    };

    synth.speak(utter);
  }

  function stopVoiceInternal(resetBar = true) {
    if (synth) synth.cancel();
    isSpeaking = false;
    isPaused = false;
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
    if (!synth) {
      alert('Твой браузер не поддерживает голосовую озвучку.');
      return;
    }

    if (!paragraphsData.length) {
      prepareChapterParagraphs();
    }

    const bar = document.getElementById('voicePlayerBar');
    if (bar) bar.style.display = 'flex';

    if (!isSpeaking && !isPaused) {
      isSpeaking = true;
      isPaused = false;
      updatePlayerUI();
      speakParagraph(currentParaIdx);
    } else if (isSpeaking && !isPaused) {
      synth.pause();
      isPaused = true;
      updatePlayerUI();
    } else if (isPaused) {
      synth.resume();
      isPaused = false;
      updatePlayerUI();
    }
  };

  window.stepVoiceParagraph = function (delta) {
    if (!paragraphsData.length) return;
    if (synth) synth.cancel();
    isSpeaking = true;
    isPaused = false;
    currentParaIdx = Math.max(0, Math.min(paragraphsData.length - 1, currentParaIdx + delta));
    updatePlayerUI();
    speakParagraph(currentParaIdx);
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
      btn.title = 'Озвучить главу';
      btn.onclick = () => window.toggleVoiceReader();
      controls.insertBefore(btn, controls.firstChild);
    }

    if (!document.getElementById('voicePlayerBar')) {
      const bar = document.createElement('div');
      bar.id = 'voicePlayerBar';
      bar.style.cssText = 'display:none;position:fixed;bottom:16px;left:50%;transform:translateX(-50%);z-index:99998;background:#1e293b;color:#f8fafc;border:1px solid #3b82f6;border-radius:14px;padding:8px 12px;box-shadow:0 12px 30px rgba(0,0,0,0.55);align-items:center;gap:8px;max-width:95vw;flex-wrap:wrap;justify-content:center;';
      bar.innerHTML = `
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
        <select id="voiceSelectDropdown" title="Выбор диктора" style="background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:8px;padding:6px 8px;font-size:12px;max-width:140px;"></select>
        <button type="button" onclick="stopVoiceReader()" title="Закрыть плеер" style="background:none;border:none;color:#94a3b8;font-size:16px;cursor:pointer;padding:2px 6px;">✕</button>
      `;
      overlay.appendChild(bar);

      const speedSel = document.getElementById('voiceSpeedSelect');
      speedSel.value = String(speechRate);
      speedSel.onchange = () => {
        speechRate = parseFloat(speedSel.value) || 1.0;
        localStorage.setItem('libhub_voice_rate', String(speechRate));
        if (isSpeaking && !isPaused) {
          synth.cancel();
          speakParagraph(currentParaIdx);
        }
      };

      const voiceSel = document.getElementById('voiceSelectDropdown');
      voiceSel.onchange = () => {
        selectedVoiceURI = voiceSel.value;
        localStorage.setItem('libhub_voice_uri', selectedVoiceURI);
        if (isSpeaking && !isPaused) {
          synth.cancel();
          speakParagraph(currentParaIdx);
        }
      };
    }

    loadRussianVoices();
    populateVoiceSelect();
    prepareChapterParagraphs();
    currentParaIdx = 0;
  };
})();
