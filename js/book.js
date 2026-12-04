const bookId = new URLSearchParams(window.location.search).get('id');

function showEmpty(msg) {
  const wrap = document.getElementById('bookPage');
  wrap.innerHTML = '<p class="bp-empty">' + msg + '</p>';
}

async function loadBook() {
  const wrap = document.getElementById('bookPage');

  // Нет параметра ?id= в адресе
  if (!bookId) {
    showEmpty('Книга не указана. Вернись к списку и выбери книгу.');
    document.title = 'LIBHUB';
    return;
  }

  try {
    const res = await fetch('books.json?v=' + Date.now());
    if (!res.ok) throw new Error('books.json недоступен, код ' + res.status);

    const data = await res.json();
    const books = data.books || [];
    const book = books.find(b => String(b.id) === String(bookId));

    if (!book) {
      showEmpty('Книга не найдена. Возможно, она была удалена.');
      document.title = 'Книга не найдена — LIBHUB';
      return;
    }

    document.title = book.title + ' — LIBHUB';
    renderBook(book);
  } catch (e) {
    console.error('Ошибка загрузки книги:', e);
    showEmpty('Не удалось загрузить книгу: ' + e.message + '. Проверь интернет и обнови страницу.');
  }
}

function renderBook(book) {
  const wrap = document.getElementById('bookPage');
  wrap.innerHTML = '';

  const layout = document.createElement('div');
  layout.className = 'bp-layout';

  // Обложка
  const cover = document.createElement('div');
  cover.className = 'bp-cover';
  if (book.cover) {
    const img = document.createElement('img');
    img.src = book.cover;
    img.alt = book.title;
    cover.appendChild(img);
  } else {
    cover.textContent = book.title;
  }

  // Информация
  const info = document.createElement('div');
  info.className = 'bp-info';

  const title = document.createElement('div');
  title.className = 'bp-title';
  title.textContent = book.title;

  const author = document.createElement('div');
  author.className = 'bp-author';
  author.textContent = book.author || '';

  info.appendChild(title);
  info.appendChild(author);

  if (book.genre) {
    const genre = document.createElement('div');
    genre.className = 'bp-genre';
    genre.textContent = book.genre;
    info.appendChild(genre);
  }

  if (book.subgenres && book.subgenres.length) {
    const subs = document.createElement('div');
    subs.className = 'bp-subs';
    book.subgenres.forEach(s => {
      const span = document.createElement('span');
      span.textContent = s;
      subs.appendChild(span);
    });
    info.appendChild(subs);
  }

  if (book.description) {
    const desc = document.createElement('div');
    desc.className = 'bp-desc';
    desc.textContent = book.description;
    info.appendChild(desc);
  }

  const btn = document.createElement('a');
  btn.className = 'bp-read-btn';
  btn.href = 'index.html?book=' + book.id;
  btn.textContent = '📖 Читать онлайн';
  info.appendChild(btn);

  layout.appendChild(cover);
  layout.appendChild(info);
  wrap.appendChild(layout);
}

loadBook();
/* --- ФИКС СКРОЛЛА ЧИТАЛКИ (JS) --- */
(function fixReaderScroll() {
  // Ищем контейнер читалки по самым частым именам
  const reader = document.getElementById('reader-container') 
              || document.getElementById('reader') 
              || document.querySelector('.reader, .reader-container');

  if (!reader) return; // Если читалки нет на странице — выходим

  let originalScrollY = 0;

  // Если у тебя уже есть функция openReader — оборачиваем её
  if (typeof window.openReader === 'function') {
    const oldOpen = window.openReader;
    window.openReader = function(...args) {
      originalScrollY = window.scrollY;
      document.body.classList.add('reader-open');
      reader.scrollTop = 0; // Сбрасываем скролл в начало книги
      return oldOpen.apply(this, args);
    };
  }

  // Если у тебя уже есть функция closeReader — оборачиваем её
  if (typeof window.closeReader === 'function') {
    const oldClose = window.closeReader;
    window.closeReader = function(...args) {
      document.body.classList.remove('reader-open');
      // Возвращаем страницу на то место, где пользователь был до открытия книги
      window.scrollTo(0, originalScrollY); 
      return oldClose.apply(this, args);
    };
  }
})();
