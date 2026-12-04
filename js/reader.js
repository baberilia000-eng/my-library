let fontSize = 18;
const textCache = {};

// Переводим медленную ссылку https://githubusercontent.com на быстрый CDN jsDelivr
function toFastCdnUrl(url) {
  if (!url) return '';
  return url.replace(
    /^https:\/\/raw\.githubusercontent\.com\/([^/]+)\/([^/]+)\/([^/]+)\/(.+)$/,
    'https://jsdelivr.net'
  );
}

async function openReader(book) {
  const bodyEl = document.getElementById('readerBody');
  const subsLine = (book.subgenres && book.subgenres.length) ? ` (${book.subgenres.join(', ')})` : '';
  document.getElementById('readerTitle').textContent = book.title;
  document.getElementById('readerAuthor').textContent = `${book.author} • ${book.genre}${subsLine}`;
  document.getElementById('readerOverlay').classList.add('open');
  document.querySelector('.reader-content-wrap').scrollTop = 0;

  history.replaceState(null, '', `?book=${book.id}`);

  if (textCache[book.id]) {
    bodyEl.textContent = textCache[book.id];
    return;
  }
  if (book.content) {
    textCache[book.id] = book.content;
    bodyEl.textContent = book.content;
    return;
  }

  if (book.textUrl) {
    bodyEl.textContent = '⏳ Загружаем текст книги...';
    try {
      const fastUrl = toFastCdnUrl(book.textUrl);
      let res = await fetch(fastUrl);

      if (!res.ok && fastUrl !== book.textUrl) {
        res = await fetch(book.textUrl + '?v=' + book.id);
      }

      if (!res.ok) throw new Error('Не удалось загрузить текст');
      const text = await res.text();
      textCache[book.id] = text;
      bodyEl.textContent = text;
    } catch (err) {
      bodyEl.textContent = '❌ Ошибка загрузки текста книги. Проверь интернет и попробуй снова.';
    }
  } else {
    bodyEl.textContent = 'Текст книги отсутствует.';
  }
}

function closeReader() {
  document.getElementById('readerOverlay').classList.remove('open');
  history.replaceState(null, '', window.location.pathname);
}

function changeFontSize(delta) {
  fontSize = Math.min(28, Math.max(14, fontSize + delta));
  document.getElementById('readerBody').style.fontSize = fontSize + 'px';
}

function toggleTheme() {
  document.getElementById('readerOverlay').classList.toggle('sepia');
}
