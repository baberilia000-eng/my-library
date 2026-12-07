let allBooks = [];
let searchDebounceTimer = null;

async function loadBooks() {
  if (typeof setupCarouselControls === 'function') setupCarouselControls();
  try {
    const cacheBucket = Math.floor(Date.now() / 180000);
    const res = await fetch('books.json?v=' + cacheBucket);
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

document.getElementById('searchInput').addEventListener('input', () => {
  clearTimeout(searchDebounceTimer);
  searchDebounceTimer = setTimeout(renderBooks, 220);
});

loadBooks();
