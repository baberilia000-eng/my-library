const CAROUSEL_LIMIT = 15;
const GRID_BATCH_SIZE = 30;

let currentFilteredList = [];
let renderedGridCount = 0;
let gridObserver = null;

function createBookCard(book) {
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
    img.decoding = 'async';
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
  return card;
}

function createGenreSection(title, books, genreFilterValue) {
  const section = document.createElement('section');
  section.className = 'genre-section';

  const head = document.createElement('div');
  head.className = 'genre-section-head';

  const titleWrap = document.createElement('div');
  titleWrap.className = 'genre-section-title-wrap';

  const h2 = document.createElement('h2');
  h2.className = 'genre-section-title';
  h2.textContent = title;

  const countSpan = document.createElement('span');
  countSpan.className = 'genre-section-count';
  countSpan.textContent = books.length;

  titleWrap.append(h2, countSpan);
  head.appendChild(titleWrap);

  if (genreFilterValue) {
    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'genre-show-all';
    moreBtn.textContent = 'Показать все ›';
    moreBtn.onclick = () => {
      filterState.genre = genreFilterValue;
      updateFilterBadge();
      renderBooks();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    head.appendChild(moreBtn);
  }

  const track = document.createElement('div');
  track.className = 'genre-track';
  books.slice(0, CAROUSEL_LIMIT).forEach(b => track.appendChild(createBookCard(b)));

  section.append(head, wrapWithCarousel(track));
  return section;
}

function cleanupGridPagination() {
  if (gridObserver) {
    gridObserver.disconnect();
    gridObserver = null;
  }
  const oldMore = document.getElementById('gridLoadMoreWrap');
  if (oldMore) oldMore.remove();
}

function appendNextGridBatch() {
  const grid = document.getElementById('booksGrid');
  if (!grid || renderedGridCount >= currentFilteredList.length) {
    cleanupGridPagination();
    return;
  }

  cleanupGridPagination();

  const nextSlice = currentFilteredList.slice(renderedGridCount, renderedGridCount + GRID_BATCH_SIZE);
  const fragment = document.createDocumentFragment();
  nextSlice.forEach(book => fragment.appendChild(createBookCard(book)));
  grid.appendChild(fragment);
  renderedGridCount += nextSlice.length;

  if (renderedGridCount < currentFilteredList.length) {
    const remaining = currentFilteredList.length - renderedGridCount;
    const moreWrap = document.createElement('div');
    moreWrap.id = 'gridLoadMoreWrap';
    moreWrap.style.cssText = 'grid-column:1/-1;display:flex;justify-content:center;padding:18px 0 8px;';

    const moreBtn = document.createElement('button');
    moreBtn.type = 'button';
    moreBtn.className = 'btn-apply';
    moreBtn.style.cssText = 'padding:10px 22px;border-radius:10px;cursor:pointer;';
    moreBtn.textContent = `Показать ещё (${remaining})`;
    moreBtn.onclick = appendNextGridBatch;

    moreWrap.appendChild(moreBtn);
    grid.appendChild(moreWrap);

    if ('IntersectionObserver' in window) {
      gridObserver = new IntersectionObserver((entries) => {
        if (entries[0] && entries[0].isIntersecting) {
          appendNextGridBatch();
        }
      }, { rootMargin: '300px' });
      gridObserver.observe(moreWrap);
    }
  }
}

function renderBooks() {
  cleanupGridPagination();

  const query = document.getElementById('searchInput').value.toLowerCase().trim();
  const grid = document.getElementById('booksGrid');
  grid.innerHTML = '';

  const myLibSet = new Set(
    (typeof getMyLibraryIds === 'function' ? getMyLibraryIds() : []).map(String)
  );
  const isSearchingOrFiltering = Boolean(
    filterState.onlyLibrary ||
    query ||
    filterState.genre !== 'all' ||
    filterState.subgenre !== 'all' ||
    filterState.excludeGenre !== 'none' ||
    filterState.sort !== 'newest'
  );

  let filtered = allBooks.filter(book => {
    if (filterState.onlyLibrary && !myLibSet.has(String(book.id))) return false;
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
    grid.classList.remove('sections-mode');
    grid.innerHTML = filterState.onlyLibrary
      ? '<p style="color:#94a3b8;grid-column:1/-1;padding:20px 0;">В твоей библиотеке пока пусто. Открой любую книгу и нажми «Добавить в библиотеку».</p>'
      : '<p style="color:#94a3b8;grid-column:1/-1;padding:20px 0;">По выбранным параметрам книг не найдено.</p>';
    return;
  }

  // На главной странице строим карусели по жанрам
  if (!isSearchingOrFiltering) {
    grid.classList.add('sections-mode');
    const fragment = document.createDocumentFragment();

    // 1. Общая лента «Новинки» сверху
    fragment.appendChild(createGenreSection('Новинки', filtered.slice(0, 12), null));

    // 2. Группировка по жанрам
    const byGenre = new Map();
    filtered.forEach(book => {
      const g = book.genre || 'Другое';
      if (!byGenre.has(g)) byGenre.set(g, []);
      byGenre.get(g).push(book);
    });

    byGenre.forEach((books, genreName) => {
      fragment.appendChild(createGenreSection(genreName, books, genreName));
    });

    grid.appendChild(fragment);
    return;
  }

  // При поиске или фильтрации — порционная сетка
  grid.classList.remove('sections-mode');
  currentFilteredList = filtered;
  renderedGridCount = 0;
  appendNextGridBatch();
}
