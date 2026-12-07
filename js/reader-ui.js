let isZenMode = false;
let saveProgressTimer = null;
const getProgressKey = id => 'libhub_progress_' + id;
const getSavedProgress = id => {
  try {
    return JSON.parse(localStorage.getItem(getProgressKey(id)) || 'null');
  } catch {
    return null;
  }
};

function flushReadingProgressToStorage(percent, scrollTop) {
  if (!currentReaderBook || !currentChapters.length) return;
  try {
    localStorage.setItem(getProgressKey(currentReaderBook.id), JSON.stringify({
      chapterIdx: currentChapterIdx,
      chapterTitle: currentChapters[currentChapterIdx]?.title || `Глава ${currentChapterIdx + 1}`,
      scrollTop,
      percent,
      updatedAt: Date.now()
    }));
  } catch (_) {}
}

function saveReadingProgress(immediate = false) {
  if (!currentReaderBook || !currentChapters.length) return;
  const wrap = document.querySelector('.reader-content-wrap');
  if (!wrap) return;
  const ratio = Math.min(1, Math.max(0, wrap.scrollTop / Math.max(1, wrap.scrollHeight - wrap.clientHeight)));
  const percent = Math.min(100, Math.round(((currentChapterIdx + ratio) / currentChapters.length) * 100));
  const bar = document.getElementById('readerProgressBar');
  if (bar) bar.style.width = percent + '%';

  const currentScroll = wrap.scrollTop;
  clearTimeout(saveProgressTimer);
  if (immediate) {
    flushReadingProgressToStorage(percent, currentScroll);
  } else {
    saveProgressTimer = setTimeout(() => {
      flushReadingProgressToStorage(percent, currentScroll);
    }, 450);
  }
}

function toggleZenMode(forceState) {
  const overlay = document.getElementById('readerOverlay');
  if (!overlay) return;
  isZenMode = typeof forceState === 'boolean' ? forceState : !isZenMode;
  const header = overlay.querySelector('.reader-header') || overlay.firstElementChild;
  const navBar = document.getElementById('readerChapterNav');
  const exitBtn = document.getElementById('zenExitBtn');
  if (header && header.id !== 'readerProgressTrack') header.style.display = isZenMode ? 'none' : '';
  if (navBar && currentChapters.length > 1) navBar.style.display = isZenMode ? 'none' : '';
  if (exitBtn) exitBtn.style.display = isZenMode ? 'flex' : 'none';
  if (isZenMode && document.documentElement.requestFullscreen && !document.fullscreenElement) {
    document.documentElement.requestFullscreen().catch(() => {});
  } else if (!isZenMode && document.exitFullscreen && document.fullscreenElement) {
    document.exitFullscreen().catch(() => {});
  }
}

function ensureReaderProgressUI() {
  const overlay = document.getElementById('readerOverlay');
  if (!overlay) return;
  if (!document.getElementById('readerProgressTrack')) {
    const track = document.createElement('div');
    track.id = 'readerProgressTrack';
    track.style.cssText = 'position:fixed;top:0;left:0;width:100%;height:4px;background:rgba(148,163,184,0.2);z-index:99999;pointer-events:none;';
    track.innerHTML = '<div id="readerProgressBar" style="height:100%;width:0%;background:linear-gradient(90deg,#3b82f6,#60a5fa);transition:width 0.12s ease-out;"></div>';
    overlay.appendChild(track);
  }
  if (!document.getElementById('readerResumeToast')) {
    const toast = document.createElement('div');
    toast.id = 'readerResumeToast';
    toast.style.cssText = 'display:none;position:fixed;bottom:74px;left:50%;transform:translateX(-50%);z-index:99999;background:#1e293b;color:#f8fafc;border:1px solid #3b82f6;border-radius:12px;padding:10px 14px;box-shadow:0 10px 25px rgba(0,0,0,0.45);align-items:center;gap:10px;max-width:92vw;font-size:13px;';
    overlay.appendChild(toast);
  }
  if (!document.getElementById('zenToggleBtn')) {
    const themeBtn = overlay.querySelector('[onclick*="toggleTheme"]');
    if (themeBtn && themeBtn.parentElement) {
      const zenBtn = document.createElement('button');
      zenBtn.id = 'zenToggleBtn';
      zenBtn.type = 'button';
      zenBtn.className = themeBtn.className;
      zenBtn.textContent = '⛶';
      zenBtn.title = 'На весь экран';
      zenBtn.onclick = () => toggleZenMode(true);
      themeBtn.parentElement.appendChild(zenBtn);
    }
  }
  if (!document.getElementById('zenExitBtn')) {
    const exitBtn = document.createElement('button');
    exitBtn.id = 'zenExitBtn';
    exitBtn.type = 'button';
    exitBtn.textContent = '✕';
    exitBtn.style.cssText = 'display:none;position:fixed;bottom:18px;right:18px;z-index:99999;width:38px;height:38px;border-radius:50%;border:1px solid rgba(148,163,184,0.35);background:rgba(15,23,42,0.55);color:#e2e8f0;font-size:16px;align-items:center;justify-content:center;cursor:pointer;backdrop-filter:blur(4px);';
    exitBtn.onclick = () => toggleZenMode(false);
    overlay.appendChild(exitBtn);
  }
  const wrap = document.querySelector('.reader-content-wrap');
  if (wrap && !wrap.dataset.progressBound) {
    wrap.dataset.progressBound = '1';
    wrap.addEventListener('scroll', () => saveReadingProgress(false), { passive: true });
  }
}

function showResumeBanner(saved) {
  const toast = document.getElementById('readerResumeToast');
  if (!toast || !saved || saved.percent <= 0) return;
  toast.innerHTML = `<span style="line-height:1.35;">📌 Вы остановились: <b>${saved.chapterTitle}</b> (${saved.percent}%)</span><button type="button" id="resumeGoBtn" style="background:#3b82f6;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap;">Продолжить</button><button type="button" id="resumeCloseBtn" style="background:none;border:none;color:#94a3b8;font-size:15px;cursor:pointer;padding:0 4px;">✕</button>`;
  toast.style.display = 'flex';
  document.getElementById('resumeGoBtn').onclick = () => {
    toast.style.display = 'none';
    renderChapter(saved.chapterIdx, saved.scrollTop);
  };
  document.getElementById('resumeCloseBtn').onclick = () => {
    toast.style.display = 'none';
  };
}
