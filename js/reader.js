let fontSize = 18, currentReaderBook = null, currentChapters = [], currentChapterIdx = 0;
const textCache = {};
const getProgressKey = id => 'libhub_progress_' + id;
const getSavedProgress = id => { try { return JSON.parse(localStorage.getItem(getProgressKey(id)) || 'null'); } catch { return null; } };

function saveReadingProgress() {
  if (!currentReaderBook || !currentChapters.length) return;
  const wrap = document.querySelector('.reader-content-wrap');
  if (!wrap) return;
  const ratio = Math.min(1, Math.max(0, wrap.scrollTop / Math.max(1, wrap.scrollHeight - wrap.clientHeight)));
  const percent = Math.min(100, Math.round(((currentChapterIdx + ratio) / currentChapters.length) * 100));
  const bar = document.getElementById('readerProgressBar');
  if (bar) bar.style.width = percent + '%';
  localStorage.setItem(getProgressKey(currentReaderBook.id), JSON.stringify({
    chapterIdx: currentChapterIdx,
    chapterTitle: currentChapters[currentChapterIdx]?.title || `Глава ${currentChapterIdx + 1}`,
    scrollTop: wrap.scrollTop,
    percent,
    updatedAt: Date.now()
  }));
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
  const wrap = document.querySelector('.reader-content-wrap');
  if (wrap && !wrap.dataset.progressBound) {
    wrap.dataset.progressBound = '1';
    wrap.addEventListener('scroll', saveReadingProgress, { passive: true });
  }
}

function showResumeBanner(saved) {
  const toast = document.getElementById('readerResumeToast');
  if (!toast || !saved || saved.percent <= 0) return;
  toast.innerHTML = `
    <span style="line-height:1.35;">📌 Вы остановились: <b>${saved.chapterTitle}</b> (${saved.percent}%)</span>
    <button type="button" id="resumeGoBtn" style="background:#3b82f6;color:#fff;border:none;border-radius:8px;padding:6px 10px;font-weight:700;font-size:12px;cursor:pointer;white-space:nowrap;">Продолжить</button>
    <button type="button" id="resumeCloseBtn" style="background:none;border:none;color:#94a3b8;font-size:15px;cursor:pointer;padding:0 4px;">✕</button>`;
  toast.style.display = 'flex';
  document.getElementById('resumeGoBtn').onclick = () => { toast.style.display = 'none'; renderChapter(saved.chapterIdx, saved.scrollTop); };
  document.getElementById('resumeCloseBtn').onclick = () => { toast.style.display = 'none'; };
}

function toFastCdnUrl(url) {
  if (!url) return '';
  const rawPrefix = 'https://githubusercontent.com';
  if (!url.startsWith(rawPrefix)) return url;
  const parts = url.slice(rawPrefix.length).split('/');
  return parts.length < 4 ? url : `https://jsdelivr.net{parts[0]}/${parts[1]}@${parts[2]}/${parts.slice(3).join('/')}`;
}

function parseBookPayload(rawText) {
  if (!rawText) return [];
  try {
    const parsed = JSON.parse(rawText);
    if (parsed?.format === 'libhub-chapters-v1' && Array.isArray(parsed.chapters)) return parsed.chapters;
  } catch {}
  return [{ title: '', content: rawText }];
}

async function openReader(book, startChapterIdx) {
  ensureReaderProgressUI();
  currentReaderBook = book;
  const bodyEl = document.getElementById('readerBody');
  document.getElementById('readerTitle').textContent = book.title;
  document.getElementById('readerAuthor').textContent = book.author ? `Автор: ${book.author}` : '';
  document.getElementById('readerOverlay').classList.add('open');
  document.getElementById('readerTocPanel').classList.add('hidden');
  document.getElementById('readerResumeToast').style.display = 'none';
  document.querySelector('.reader-content-wrap').scrollTop = 0;

  const urlParams = new URLSearchParams(window.location.search);
  const hasExplicitCh = Number.isInteger(startChapterIdx) || urlParams.has('ch');
  const shouldAutoResume = urlParams.get('resume') === '1';
  const saved = getSavedProgress(book.id);

  let chParam = 0, initialScroll = 0;
  if (shouldAutoResume && saved) { chParam = saved.chapterIdx || 0; initialScroll = saved.scrollTop || 0; }
  else if (hasExplicitCh) chParam = Number.isInteger(startChapterIdx) ? startChapterIdx : (parseInt(urlParams.get('ch'), 10) || 0);

  history.replaceState(null, '', `?book=${book.id}${chParam > 0 ? '&ch=' + chParam : ''}`);
  const finishOpen = () => {
    renderChapter(chParam, initialScroll);
    if (!shouldAutoResume && !hasExplicitCh && saved && (saved.chapterIdx > 0 || saved.scrollTop > 120)) showResumeBanner(saved);
  };

  if (textCache[book.id]) { currentChapters = textCache[book.id]; return finishOpen(); }
  if (book.content) { currentChapters = parseBookPayload(book.content); textCache[book.id] = currentChapters; return finishOpen(); }
  if (!book.textUrl) { bodyEl.textContent = 'Текст книги отсутствует.'; return; }

  bodyEl.textContent = '⏳ Загружаем книгу...';
  document.getElementById('readerChapterTitle').classList.add('hidden');
  document.getElementById('readerChapterNav').classList.add('hidden');
  try {
    const fastUrl = toFastCdnUrl(book.textUrl);
    let res = await fetch(fastUrl);
    if (!res.ok && fastUrl !== book.textUrl) res = await fetch(book.textUrl + '?v=' + book.id);
    if (!res.ok) throw new Error('Код ответа: ' + res.status);
    currentChapters = parseBookPayload(await res.text());
    textCache[book.id] = currentChapters;
    finishOpen();
  } catch (err) {
    bodyEl.textContent = '❌ Ошибка загрузки текста (' + err.message + ').';
  }
}

function renderChapter(index, targetScrollTop = 0) {
  if (!currentChapters.length) return;
  currentChapterIdx = Math.max(0, Math.min(currentChapters.length - 1, index));
  const ch = currentChapters[currentChapterIdx];
  const chHeading = document.getElementById('readerChapterTitle');
  const tocBtn = document.getElementById('tocToggleBtn');
  const navBar = document.getElementById('readerChapterNav');

  if (ch.title) { chHeading.textContent = ch.title; chHeading.classList.remove('hidden'); }
  else chHeading.classList.add('hidden');

  document.getElementById('readerBody').textContent = ch.content;
  document.querySelector('.reader-content-wrap').scrollTop = targetScrollTop;
  if (currentReaderBook) history.replaceState(null, '', `?book=${currentReaderBook.id}&ch=${currentChapterIdx}`);

  if (currentChapters.length > 1) {
    tocBtn.classList.remove('hidden');
    navBar.classList.remove('hidden');
    document.getElementById('chapterCounterLabel').textContent = `${currentChapterIdx + 1} / ${currentChapters.length}`;
    document.getElementById('prevChapterBtn').disabled = currentChapterIdx === 0;
    document.getElementById('nextChapterBtn').disabled = currentChapterIdx === currentChapters.length - 1;
    buildTocList();
  } else {
    tocBtn.classList.add('hidden');
    navBar.classList.add('hidden');
  }
  saveReadingProgress();
}

function switchChapter(delta) {
  const toast = document.getElementById('readerResumeToast');
  if (toast) toast.style.display = 'none';
  renderChapter(currentChapterIdx + delta, 0);
}

function buildTocList() {
  const list = document.getElementById('readerTocList');
  list.innerHTML = '';
  currentChapters.forEach((ch, idx) => {
    const item = document.createElement('button');
    item.className = 'toc-item' + (idx === currentChapterIdx ? ' active' : '');
    item.textContent = `${idx + 1}. ${ch.title || 'Глава ' + (idx + 1)}`;
    item.onclick = () => { document.getElementById('readerTocPanel').classList.add('hidden'); renderChapter(idx, 0); };
    list.appendChild(item);
  });
}

function toggleTocDrawer() { document.getElementById('readerTocPanel').classList.toggle('hidden'); }

function closeReader() {
  saveReadingProgress();
  document.getElementById('readerOverlay').classList.remove('open');
  document.getElementById('readerTocPanel').classList.add('hidden');
  const toast = document.getElementById('readerResumeToast');
  if (toast) toast.style.display = 'none';
  history.replaceState(null, '', window.location.pathname);
}

function changeFontSize(delta) {
  fontSize = Math.min(28, Math.max(14, fontSize + delta));
  document.getElementById('readerBody').style.fontSize = fontSize + 'px';
  saveReadingProgress();
}

function toggleTheme() { document.getElementById('readerOverlay').classList.toggle('sepia'); }
