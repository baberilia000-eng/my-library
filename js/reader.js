let fontSize = 18, currentReaderBook = null, currentChapters = [], currentChapterIdx = 0;
const textCache = {};

function toFastCdnUrl(url) {
  if (!url) return '';
  const rawPrefix = 'https://' + 'raw.' + 'githubusercontent.com' + '/';
  if (!url.startsWith(rawPrefix)) return url;
  const parts = url.slice(rawPrefix.length).split('/');
  if (parts.length < 4) return url;
  const cdnBase = 'https://' + 'cdn.' + 'jsdelivr.net' + '/gh/';
  return cdnBase + parts[0] + '/' + parts[1] + '@' + parts[2] + '/' + parts.slice(3).join('/');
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
  if (book.ageRating === '18+' && typeof askAgeConfirmation === 'function') {
    return askAgeConfirmation(
      () => startReaderSession(book, startChapterIdx),
      () => { window.location.href = 'book.html?id=' + book.id; }
    );
  }
  startReaderSession(book, startChapterIdx);
}

async function startReaderSession(book, startChapterIdx) {
  ensureReaderProgressUI();
  toggleZenMode(false);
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

  bodyEl.textContent = 'Загружаем книгу...';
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
    bodyEl.textContent = 'Ошибка загрузки текста (' + err.message + ').';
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
    if (isZenMode) navBar.style.display = 'none';
    document.getElementById('chapterCounterLabel').textContent = `${currentChapterIdx + 1} / ${currentChapters.length}`;
    document.getElementById('prevChapterBtn').disabled = currentChapterIdx === 0;
    document.getElementById('nextChapterBtn').disabled = currentChapterIdx === currentChapters.length - 1;
    buildTocList();
  } else {
    tocBtn.classList.add('hidden');
    navBar.classList.add('hidden');
  }

  if (typeof stopVoiceReader === 'function') stopVoiceReader();
  if (typeof initVoiceReaderUI === 'function') initVoiceReaderUI();

  saveReadingProgress(true);
}

function switchChapter(delta) {
  const toast = document.getElementById('readerResumeToast');
  if (toast) toast.style.display = 'none';
  renderChapter(currentChapterIdx + delta, 0);
}

function buildTocList() {
  const list = document.getElementById('readerTocList');
  list.innerHTML = '';
  const fragment = document.createDocumentFragment();
  currentChapters.forEach((ch, idx) => {
    const item = document.createElement('button');
    item.className = 'toc-item' + (idx === currentChapterIdx ? ' active' : '');
    item.textContent = `${idx + 1}. ${ch.title || 'Глава ' + (idx + 1)}`;
    item.onclick = () => { document.getElementById('readerTocPanel').classList.add('hidden'); renderChapter(idx, 0); };
    fragment.appendChild(item);
  });
  list.appendChild(fragment);
}

function toggleTocDrawer() { document.getElementById('readerTocPanel').classList.toggle('hidden'); }

function closeReader() {
  if (typeof stopVoiceReader === 'function') stopVoiceReader();
  toggleZenMode(false);
  saveReadingProgress(true);
  document.getElementById('readerOverlay').classList.remove('open');
  document.getElementById('readerTocPanel').classList.add('hidden');
  const toast = document.getElementById('readerResumeToast');
  if (toast) toast.style.display = 'none';
  history.replaceState(null, '', window.location.pathname);
}

function changeFontSize(delta) {
  fontSize = Math.min(28, Math.max(14, fontSize + delta));
  document.getElementById('readerBody').style.fontSize = fontSize + 'px';
  saveReadingProgress(true);
}

function toggleTheme() { document.getElementById('readerOverlay').classList.toggle('sepia'); }
