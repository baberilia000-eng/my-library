let selectedSubgenres = [];
let booksData = [];
let fileSha = '';
let loadedFileText = '';

function initGenresSelect() {
  const select = document.getElementById('bGenre');
  select.innerHTML = '<option value="">— Выбери основной жанр —</option>';
  Object.keys(GENRES_MAP).forEach(genre => {
    const opt = document.createElement('option');
    opt.value = genre;
    opt.textContent = genre;
    select.appendChild(opt);
  });
}

function renderSubgenres() {
  const genre = document.getElementById('bGenre').value;
  const wrap = document.getElementById('subgenresWrap');
  const list = document.getElementById('subgenresList');
  selectedSubgenres = [];
  list.innerHTML = '';

  if (!genre || !GENRES_MAP[genre]) {
    wrap.classList.add('hidden');
    return;
  }

  wrap.classList.remove('hidden');
  GENRES_MAP[genre].forEach(sub => {
    const chip = document.createElement('div');
    chip.className = 'sub-chip';
    chip.textContent = sub;
    chip.onclick = () => toggleSubgenre(sub, chip);
    list.appendChild(chip);
  });
}

function toggleSubgenre(sub, chipEl) {
  const idx = selectedSubgenres.indexOf(sub);
  if (idx !== -1) {
    selectedSubgenres.splice(idx, 1);
    chipEl.classList.remove('active');
  } else {
    if (selectedSubgenres.length >= 3) return alert('Можно выбрать максимум 3 поджанра!');
    selectedSubgenres.push(sub);
    chipEl.classList.add('active');
  }
}

function saveToken() {
  const val = document.getElementById('tokenInput').value.trim();
  if (!val) return alert('Вставь токен!');
  localStorage.setItem('gh_token', val);
  init();
}

function logout() {
  localStorage.removeItem('gh_token');
  location.reload();
}

async function init() {
  initGenresSelect();
  if (!getToken()) return;
  document.getElementById('authBox').classList.add('hidden');
  document.getElementById('adminBox').classList.remove('hidden');
  try {
    const data = await fetchBooksCatalog();
    booksData = data.books;
    fileSha = data.sha;
    renderList();
  } catch (e) {
    document.getElementById('booksList').innerHTML = `<span style="color:#ef4444;">Ошибка: ${e.message}</span>`;
  }
}

function renderList() {
  const box = document.getElementById('booksList');
  box.innerHTML = '';
  if (!booksData.length) {
    box.textContent = 'Книг пока нет';
    return;
  }
  booksData.forEach((b, i) => {
    const item = document.createElement('div');
    item.className = 'book-item';

    const info = document.createElement('div');
    const titleEl = document.createElement('b');
    titleEl.textContent = b.title;

    const subEl = document.createElement('small');
    subEl.style.color = '#9ca3af';
    const subsText = (b.subgenres && b.subgenres.length) ? ` (${b.subgenres.join(', ')})` : '';
    subEl.textContent = `${b.author} • ${b.genre}${subsText}`;

    info.appendChild(titleEl);
    info.appendChild(document.createElement('br'));
    info.appendChild(subEl);

    const delBtn = document.createElement('button');
    delBtn.className = 'btn btn-red';
    delBtn.textContent = 'Удалить';
    delBtn.onclick = () => deleteBook(i);

    item.appendChild(info);
    item.appendChild(delBtn);
    box.appendChild(item);
  });
}

async function handleBookFile(input) {
  const file = input.files[0];
  if (!file) return;
  try {
    const { text, suggestedTitle, suggestedAuthor, suggestedDesc } = await parseBookFile(file);
    loadedFileText = text;
    document.getElementById('bContent').value = '';
    document.getElementById('manualTextWrap').classList.add('hidden');
    document.getElementById('fileLoadedInfo').textContent = `📄 Загружено символов: ${text.length.toLocaleString('ru-RU')}`;
    document.getElementById('fileLoadedBadge').classList.remove('hidden');

    if (!document.getElementById('bTitle').value && suggestedTitle) {
      document.getElementById('bTitle').value = suggestedTitle;
    }
    if (!document.getElementById('bAuthor').value && suggestedAuthor) {
      document.getElementById('bAuthor').value = suggestedAuthor;
    }
    if (!document.getElementById('bDesc').value && suggestedDesc) {
      document.getElementById('bDesc').value = suggestedDesc;
    }
  } catch (e) {
    alert(e.message);
  }
}

function clearLoadedFile() {
  loadedFileText = '';
  document.getElementById('bFile').value = '';
  document.getElementById('fileLoadedBadge').classList.add('hidden');
  document.getElementById('manualTextWrap').classList.remove('hidden');
}

async function addBook() {
  const title = document.getElementById('bTitle').value.trim();
  const author = document.getElementById('bAuthor').value.trim();
  const genre = document.getElementById('bGenre').value;
  const description = document.getElementById('bDesc').value.trim();
  const content = loadedFileText || document.getElementById('bContent').value.trim();
  const coverFile = document.getElementById('bCover').files[0];

  if (!title || !author || !genre || !content) {
    return alert('Заполни название, автора, основной жанр и текст книги!');
  }

  const btn = document.getElementById('pubBtn');
  const status = document.getElementById('statusMsg');
  btn.disabled = true;

  try {
    const id = Date.now();
    status.textContent = '⚡ Параллельно загружаем текст и обложку...';

    // Запускаем загрузку текста и сжатие/загрузку обложки одновременно
    const textPromise = uploadToStorage(`texts/${id}.txt`, b64Encode(content), `Text ${id}`);
    const coverPromise = coverFile
      ? compressCover(coverFile).then(compressed => uploadToStorage(`covers/${id}.jpg`, compressed, `Cover ${id}`))
      : Promise.resolve('');

    const [textUrl, cover] = await Promise.all([textPromise, coverPromise]);

    status.textContent = 'Обновляем каталог...';
    booksData.unshift({ id, title, author, genre, subgenres: [...selectedSubgenres], cover, description, textUrl });
    fileSha = await saveBooksCatalog(booksData, fileSha, `Добавлена книга: ${title}`);

    ['bTitle', 'bAuthor', 'bGenre', 'bDesc', 'bContent', 'bCover', 'bFile'].forEach(el => document.getElementById(el).value = '');
    clearLoadedFile();
    renderSubgenres();
    renderList();
    status.textContent = '✅ Готово! Книга опубликована.';
  } catch (e) {
    status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`;
  } finally {
    btn.disabled = false;
  }
}

async function deleteBook(index) {
  const book = booksData[index];
  if (!confirm(`Удалить книгу «${book.title}»?`)) return;
  const status = document.getElementById('statusMsg');
  status.textContent = 'Удаляем книгу и файлы...';
  try {
    // Удаляем обложку и текст параллельно
    await Promise.all([
      deleteFromStorage(book.cover),
      deleteFromStorage(book.textUrl)
    ]);
    booksData.splice(index, 1);
    fileSha = await saveBooksCatalog(booksData, fileSha, `Удалена книга: ${book.title}`);
    renderList();
    status.textContent = '🗑 Книга удалена';
  } catch (e) {
    status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`;
  }
}

init();
