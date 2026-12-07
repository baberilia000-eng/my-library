const filterState = {
  genre: 'all',
  subgenre: 'all',
  excludeGenre: 'none',
  sort: 'newest',
  onlyLibrary: false
};

function initFilterOptions() {
  const genreSel = document.getElementById('fGenre');
  const exSel = document.getElementById('fExclude');
  const genres = typeof GENRES_MAP !== 'undefined'
    ? Object.keys(GENRES_MAP)
    : [...new Set(allBooks.map(b => b.genre))];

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

  onModalGenreChange();
}

function getAllUniqueFilterSubgenres() {
  const set = new Set();
  if (typeof GENRES_MAP !== 'undefined') {
    Object.values(GENRES_MAP).forEach(arr => arr.forEach(s => set.add(s)));
  }
  if (Array.isArray(allBooks)) {
    allBooks.forEach(b => (b.subgenres || []).forEach(s => set.add(s)));
  }
  return Array.from(set);
}

function onModalGenreChange() {
  const genre = document.getElementById('fGenre').value;
  const subRow = document.getElementById('fSubgenreRow');
  const subSel = document.getElementById('fSubgenre');
  const prevValue = subSel.value;

  subSel.innerHTML = '<option value="all">Любой поджанр / форма</option>';
  const allSubs = getAllUniqueFilterSubgenres();

  if (!allSubs.length) {
    subRow.classList.add('hidden');
    return;
  }

  subRow.classList.remove('hidden');

  if (genre === 'all' || typeof GENRES_MAP === 'undefined' || !GENRES_MAP[genre]) {
    allSubs.forEach(sub => {
      const opt = document.createElement('option');
      opt.value = sub;
      opt.textContent = sub;
      subSel.appendChild(opt);
    });
  } else {
    const primary = GENRES_MAP[genre];
    const others = allSubs.filter(s => !primary.includes(s));

    const grpMain = document.createElement('optgroup');
    grpMain.label = genre;
    primary.forEach(sub => {
      const opt = document.createElement('option');
      opt.value = sub;
      opt.textContent = sub;
      grpMain.appendChild(opt);
    });
    subSel.appendChild(grpMain);

    if (others.length) {
      const grpOther = document.createElement('optgroup');
      grpOther.label = 'Другие теги и формы';
      others.forEach(sub => {
        const opt = document.createElement('option');
        opt.value = sub;
        opt.textContent = sub;
        grpOther.appendChild(opt);
      });
      subSel.appendChild(grpOther);
    }
  }

  if (Array.from(subSel.options).some(o => o.value === prevValue)) {
    subSel.value = prevValue;
  }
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
  document.getElementById('fSubgenre').value = 'all';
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
