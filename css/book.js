const bookId = new URLSearchParams(window.location.search).get('id');

async function loadBook() {
  const wrap = document.getElementById('bookPage');
  try {
    const res = await fetch('books.json?v=' + Date.now());
    if (!res.ok) throw new Error('books.json недоступен');
    const data = await res.json();
    const book = (data.books || []).find(b => String(b.id) === String(bookId));

    if (!book) {
      wrap.innerHTML = '<p class="bp-empty">Книга не найдена. Возможно, она была удалена.</p>';
      document.title = 'Книга не найдена — LIBHUB';
      return;
    }

    document.title = book.title + ' — LIBHUB';
    renderBook(book);
  } catch (e) {
    wrap.innerHTML = '<p class="bp-empty">Не удалось загрузить книгу. Проверь интернет и обнови страницу.</p>';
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
