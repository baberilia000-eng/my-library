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

function renderBooks() {
  const query = document.getElementById('searchInput').value.toLowerCase().trim();
  const grid = document.getElementById('booksGrid');
  const prevBtn = document.getElementById('carouselPrevBtn');
  const nextBtn = document.getElementById('carouselNextBtn');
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

  const useCarousel = !isSearchingOrFiltering && filtered.length > 0;
  grid.classList.toggle('carousel-mode', useCarousel);
  if (prevBtn && nextBtn) {
    prevBtn.classList.toggle('hidden', !useCarousel);
    nextBtn.classList.toggle('hidden', !useCarousel);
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
  filtered.forEach(book => fragment.appendChild(createBookCard(book)));
  grid.appendChild(fragment);
}
