let allBooks = [];

const filterState = {
  genre: 'all',
  subgenre: 'all',
  excludeGenre: 'none',
  sort: 'newest',
  onlyLibrary: false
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
    const opt1 = document.createElement('option');
    opt1.value = g;
    opt1.textContent = g;
    genreSel.appendChild(opt1);

    const opt2 = document.createElement('option');
    opt2.value = g;
    opt2.textContent = g;
    exSel.appendChild(opt2);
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
    const opt = document.createElement('option');
    opt.value = sub;
    opt.textContent = sub;
    subSel.appendChild(opt);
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
  filterState.onlyLibrary = false;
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
    badge.textContent = count;
  } else {
    btn.classList.remove('has-filters');
    badge.textContent = '';
  }
}

function renderBooks() {
  const query = document.getElementById('searchInput').value.toLowerCase().trim();
  const grid = document.getElementById('booksGrid');
  grid.innerHTML = '';

  const myLibIds = typeof getMyLibraryIds === 'function' ? getMyLibraryIds() : [];

  const isSearchingOrFiltering = Boolean(
    filterState.onlyLibrary ||
    query ||
    filterState.genre !== 'all' ||
    filterState.subgenre !== 'all' ||
    filterState.excludeGenre !== 'none' ||
    filterState.sort !== 'newest'
  );

  let filtered = allBooks.filter(book => {
    if (filterState.onlyLibrary && !myLibIds.includes(String(book.id))) return false;
    if (!isSearchingOrFiltering && book.placement === 'filter') return false;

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

  if (filterState.sort === 'oldest') {
    filtered = [...filtered].reverse();
  } else if (filterState.sort === 'alpha') {
    filtered = [...filtered].sort((a, b) => a.title.localeCompare(b.title, 'ru'));
  }

  if (filterState.onlyLibrary) {
    document.getElementById('booksCount').textContent = `Моя библиотека: ${filtered.length}`;
  } else {
    document.getElementById('booksCount').textContent = isSearchingOrFiltering
      ? `Найдено книг: ${filtered.length}`
      : `На главной: ${filtered.length} (всего в базе: ${allBooks.length})`;
  }

  if (!filtered.length) {
    grid.innerHTML = filterState.onlyLibrary
      ? '<p style="color:#94a3b8;grid-column:1/-1;padding:20px 0;">В твоей библиотеке пока пусто. Открой любую книгу и нажми «Добавить в библиотеку».</p>'
      : '<p style="color:#94a3b8;grid-column:1/-1;padding:20px 0;">По выбранным параметрам книг не найдено.</p>';
    return;
  }

  const fragment = document.createDocumentFragment();
  filtered.forEach(book => {
    const card = document.createElement('div');
    card.className = 'book-card';
    card.onclick = () => { window.location.href = 'book.html?id=' + book.id; };

    const coverWrap = document.createElement('div');
    coverWrap.className = 'book-cover';

    if (book.ageRating) {
      const ageBadge = document.createElement('span');
      ageBadge.className = 'book-age-badge' + (book.ageRating === '18+' ? ' age-18' : '');
      ageBadge.textContent = book.ageRating;
      coverWrap.appendChild(ageBadge);
    }

    if (book.cover) {
      const img = document.createElement('img');
      img.src = typeof toFastCdnUrl === 'function' ? toFastCdnUrl(book.cover) : book.cover;
      img.alt = book.title;
      img.loading = 'lazy';
      img.onerror = () => {
        if (img.src !== book.cover) img.src = book.cover;
      };
      coverWrap.appendChild(img);
    } else {
      const stub = document.createElement('div');
      stub.className = 'cover-stub';

      const sGenre = document.createElement('span');
      sGenre.className = 'stub-genre';
      sGenre.textContent = book.genre || '';

      const sTitle = document.createElement('span');
      sTitle.className = 'stub-title';
      sTitle.textContent = book.title;

      const sAuthor = document.createElement('span');
      sAuthor.className = 'stub-author';
      sAuthor.textContent = book.author;

      stub.append(sGenre, sTitle, sAuthor);
      coverWrap.appendChild(stub);
    }

    const body = document.createElement('div');
    body.className = 'book-body';

    const genreEl = document.createElement('div');
    genreEl.className = 'book-genre';
    genreEl.textContent = book.genre || 'Книга';

    const titleEl = document.createElement('div');
    titleEl.className = 'book-title';
    titleEl.textContent = book.title;

    const authorEl = document.createElement('div');
    authorEl.className = 'book-author';
    authorEl.textContent = book.author;

    body.append(genreEl, titleEl, authorEl);
    card.append(coverWrap, body);
    fragment.appendChild(card);
  });

  grid.appendChild(fragment);
}

document.getElementById('searchInput').addEventListener('input', renderBooks);
loadBooks();
