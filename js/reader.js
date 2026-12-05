let fontSize = 18;
const textCache = {};
let currentReaderBook = null;
let currentChapters = [];
let currentChapterIdx = 0;

function toFastCdnUrl(url) {
  if (!url) return '';
  const rawPrefix = 'https://' + 'raw.' + 'https://githubusercontent.com';
  if (!url.startsWith(rawPrefix)) return url;

  const rest = url.slice(rawPrefix.length);
  const parts = rest.split('/');
  if (parts.length < 4) return url;

  const user = parts[0];
  const repo = parts[1];
  const branch = parts[2];
  const filePath = parts.slice(3).join('/');

  const cdnHost = 'https://' + 'cdn.' + 'jsdelivr.net/gh/';
  return cdnHost + user + '/' + repo + '@' + branch + '/' + filePath;
}

function parseBookPayload(rawText) {
  if (!rawText) return [];
  try {
    const parsed = JSON.parse(rawText);
    if (parsed && parsed.format === 'libhub-chapters-v1' && Array.isArray(parsed.chapters)) {
      return parsed.chapters;
    }
  } catch (e) {
    // Обычный сплошной текст (старый формат)
  }
  return [{ title: '', content: rawText }];
}

async function openReader(book, startChapterIdx) {
  currentReaderBook = book;
  const bodyEl = document.getElementById('readerBody');
  const subsLine = (book.subgenres && book.subgenres.length) ? ` (${book.subgenres.join(', ')})` : '';
  document.getElementById('readerTitle').textContent = book.title;
  document.getElementById('readerAuthor').textContent = `${book.author} • ${book.genre}${subsLine}`;
  document.getElementById('readerOverlay').classList.add('open');
  document.getElementById('readerTocPanel').classList.add('hidden');
  document.querySelector('.reader-content-wrap').scrollTop = 0;

  const chParam = Number.isInteger(startChapterIdx) ? startChapterIdx : (parseInt(new URLSearchParams(window.location.search).get('ch'), 10) || 0);
  history.replaceState(null, '', `?book=${book.id}${chParam > 0 ? '&ch=' + chParam : ''}`);

  if (textCache[book.id]) {
    currentChapters = textCache[book.id];
    renderChapter(chParam);
    return;
  }

  if (book.content) {
    currentChapters = parseBookPayload(book.content);
    textCache[book.id] = currentChapters;
    renderChapter(chParam);
    return;
  }

  if (book.textUrl) {
    bodyEl.textContent = '⏳ Загружаем книгу...';
    document.getElementById('readerChapterTitle').classList.add('hidden');
    document.getElementById('readerChapterNav').classList.add('hidden');
    try {
      const fastUrl = toFastCdnUrl(book.textUrl);
      let res = await fetch(fastUrl);

      if (!res.ok && fastUrl !== book.textUrl) {
        res = await fetch(book.textUrl + '?v=' + book.id);
      }

      if (!res.ok) throw new Error('Код ответа: ' + res.status);
      const rawText = await res.text();
      currentChapters = parseBookPayload(rawText);
      textCache[book.id] = currentChapters;
      renderChapter(chParam);
    } catch (err) {
      console.error('Ошибка загрузки книги:', err);
      bodyEl.textContent = '❌ Ошибка загрузки текста (' + err.message + ').';
    }
  } else {
    bodyEl.textContent = 'Текст книги отсутствует.';
  }
}

function renderChapter(index) {
  if (!currentChapters.length) return;
  currentChapterIdx = Math.max(0, Math.min(currentChapters.length - 1, index));

  const ch = currentChapters[currentChapterIdx];
  const chHeading = document.getElementById('readerChapterTitle');
  const bodyEl = document.getElementById('readerBody');
  const tocBtn = document.getElementById('tocToggleBtn');
  const navBar = document.getElementById('readerChapterNav');

  if (ch.title) {
    chHeading.textContent = ch.title;
    chHeading.classList.remove('hidden');
  } else {
    chHeading.classList.add('hidden');
  }

  bodyEl.textContent = ch.content;
  document.querySelector('.reader-content-wrap').scrollTop = 0;

  if (currentReaderBook) {
    history.replaceState(null, '', `?book=${currentReaderBook.id}&ch=${currentChapterIdx}`);
  }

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
}

function switchChapter(delta) {
  renderChapter(currentChapterIdx + delta);
}

function buildTocList() {
  const list = document.getElementById('readerTocList');
  list.innerHTML = '';
  currentChapters.forEach((ch, idx) => {
    const item = document.createElement('button');
    item.className = 'toc-item' + (idx === currentChapterIdx ? ' active' : '');
    item.textContent = `${idx + 1}. ${ch.title || 'Глава ' + (idx + 1)}`;
    item.onclick = () => {
      document.getElementById('readerTocPanel').classList.add('hidden');
      renderChapter(idx);
    };
    list.appendChild(item);
  });
}

function toggleTocDrawer() {
  document.getElementById('readerTocPanel').classList.toggle('hidden');
}

function closeReader() {
  document.getElementById('readerOverlay').classList.remove('open');
  document.getElementById('readerTocPanel').classList.add('hidden');
  history.replaceState(null, '', window.location.pathname);
}

function changeFontSize(delta) {
  fontSize = Math.min(28, Math.max(14, fontSize + delta));
  document.getElementById('readerBody').style.fontSize = fontSize + 'px';
}

function toggleTheme() {
  document.getElementById('readerOverlay').classList.toggle('sepia');
}
