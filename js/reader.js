 let fontSize = 18;
const textCache = {};

// Собираем быструю ссылку jsDelivr через сложение строк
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

      if (!res.ok) throw new Error('Код ответа: ' + res.status);
      const text = await res.text();
      textCache[book.id] = text;
      bodyEl.textContent = text;
    } catch (err) {
      console.error('Ошибка загрузки книги:', err);
      bodyEl.textContent = '❌ Ошибка загрузки текста (' + err.message + '). Проверь, что репозиторий libhub-storage открытый (Public).';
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
