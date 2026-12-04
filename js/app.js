let allBooks = [];
let fontSize = 18;
const textCache = {};

// Состояние фильтров
const filterState = {
  genre: 'all',
  subgenre: 'all',
  excludeGenre: 'none',
  sort: 'newest'
};

async function loadBooks() {
  try {
    const res = await fetch('books.json?v=' + Date.now());
    if (!res.ok) throw new Error('Ошибка чтения books.json');

    const data = await res.json();
    allBooks = data.books || [];
    initFilterOptions();
    renderBooks();

    const bookId = new URLSearchParams(window.location.search).get('book');
    if (bookId) {
      const target = allBooks.find(b => String(b.id) === String(bookId));
      if (target) openReader(target);
    }
  } catch (err) {
    console.error(err);
    document.getElementById('booksGrid').innerHTML = '<p style="color:#94a3b8;">Пока нет загруженных книг.</p>';
  }
}

function initFilterOptions() {
  const genreSel = document.getElementById('fGenre');
  const exSel = document.getElementById('fExclude');
  const genres = typeof GENRES_MAP !== 'undefined' ? Object.keys(GENRES_MAP) : [...new Set(allBooks.map(b => b.genre))];

  genres.forEach(g => {
    genreSel.insertAdjacentHTML('beforeend', `<option value="${g}">${g}</option>`);
    exSel.insertAdjacentHTML('beforeend', `<option value="${g}">${g}</option>`);
  });
}

function onModalGenreChange() {
  const genre = document.getElementById('fGenre').value;
  const subRow = document.getElementById('fSubgenreRow');
  const subSel = document.getElementById('fSubgenre');
  subSel.innerHTML = '<option value="all">Любой поджанр</option>';

  if (genre === 'all' || typeof GENRES_MAP === 'undefined' || !GENRES_MAP[genre]) {
    subRow.classList.add('hidden');
    return;
  }

  subRow.classList.remove('hidden');
  GENRES_MAP[genre].forEach(sub => {
    subSel.insertAdjacentHTML('beforeend', `<option value="${sub}">${sub}</option>`);
  });
}

function openFilterModal() {
  document.getElementById('fGenre').value = filterState.genre;
  onModalGenreChange();
  document.getElementById('fSubgenre').value = filterState.subgenre;
  document.getElementById('fExclude').value = filterState.excludeGenre;
  document.getElementById('fSort').value = filterState.sort;
  document.getElementById('filterModal').classList.add('open');
}

function closeFilterModal() {
  document.getElementById('filterModal').classList.remove('open');
}

function applyFilters() {
  filterState.genre = document.getElementById('fGenre').value;
  filterState.subgenre = document.getElementById('fSubgenre').value;
  filterState.excludeGenre = document.getElementById('fExclude').value;
  filterState.sort = document.getElementById('fSort').value;
  updateFilterBadge();
  closeFilterModal();
  renderBooks();
}

function resetFilters() {
  filterState.genre = 'all';
  filterState.subgenre = 'all';
  filterState.excludeGenre = 'none';
  filterState.sort = 'newest';
  document.getElementById('fGenre').value = 'all';
  onModalGenreChange();
  document.getElementById('fExclude').value = 'none';
  document.getElementById('fSort').value = 'newest';
  updateFilterBadge();
  closeFilterModal();
  renderBooks();
}

function updateFilterBadge() {
  let count = 0;
  if (filterState.genre !== 'all') count++;
  if (filterState.subgenre !== 'all') count++;
  if (filterState.excludeGenre !== 'none') count++;
  if (filterState.sort !== 'newest') count++;

  const btn = document.getElementById('filterOpenBtn');
  const badge = document.getElementById('filterCountBadge');
  if (count > 0) {
    btn.classList.add('has-filters');
    badge.textContent = `(${count})`;
  } else {
    btn.classList.remove('has-filters');
    badge.textContent = '';
  }
}

function renderBooks() {
  const query = document.getElementById('searchInput').value.toLowerCase().trim();
  const grid = document.getElementById('booksGrid');
  grid.innerHTML = '';

  let filtered = allBooks.filter(book => {
    const bookSubs = book.subgenres || [];
    if (filterState.genre !== 'all' && book.genre !== filterState.genre) return false;
    if (filterState.subgenre !== 'all' && !bookSubs.includes(filterState.subgenre)) return false;
    if (filterState.excludeGenre !== 'none' && book.genre === filterState.excludeGenre) return false;

    if (query) {
      const matchTitle = book.title.toLowerCase().includes(query);
      const matchAuthor = book.author.toLowerCase().includes(query);
      const matchSub = bookSubs.some(s => s.toLowerCase().includes(query));
      if (!matchTitle && !matchAuthor && !matchSub) return false;
    }
    return true;
  });

  // Сортировка
  if (filterState.sort === 'oldest') {
    filtered = [...filtered].reverse();
  } else if (filterState.sort === 'alpha') {
    filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }

  document.getElementById('booksCount').textContent = `Найдено книг: ${filtered.length}`;

  if (!filtered.length) {
    grid.innerHTML = '<p style="color:#94a3b8;grid-column:1/-1;padding:20px 0;">По выбранным параметрам книг не найдено.</p>';
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach(book => {
    const card = document.createElement('div');
    card.className = 'book-card';
    card.onclick = () => { window.location.href = 'book.html?id=' + book.id; };

    const coverHtml = book.cover
      ? `<img src="${book.cover}" alt="${book.title}" loading="lazy">`
      : `<div class="cover-stub">
           <span class="stub-genre">${book.genre || ''}</span>
           <span class="stub-title">${book.title}</span>
           <span class="stub-author">${book.author}</span>
         </div>`;

    const subsHtml = (book.subgenres && book.subgenres.length)
      ? `<div class="book-subs">${book.subgenres.map(s => `<span>${s}</span>`).join('')}</div>`
      : '';

    card.innerHTML = `
      <div class="book-cover">${coverHtml}</div>
      <div class="book-body">
        <div class="book-genre">${book.genre || 'Книга'}</div>
        <div class="book-title">${book.title}</div>
        <div class="book-author">${book.author}</div>
        ${subsHtml}
        <div class="book-desc">${book.description || ''}</div>
        <button class="read-btn">Читать онлайн</button>
      </div>
    `;

    card.querySelector('.read-btn').addEventListener('click', (e) => {
      e.stopPropagation();
      openReader(book);
    });
    fragment.appendChild(card);
  });
  grid.appendChild(fragment);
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
      const res = await fetch(book.textUrl + '?v=' + book.id);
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

document.getElementById('searchInput').addEventListener('input', renderBooks);

loadBooks();
