function renderList() {
  const box = $('booksList');
  box.innerHTML = booksData.length ? '' : 'Книг пока нет';
  booksData.forEach((b, i) => {
    const item = document.createElement('div');
    item.className = 'book-item';
    const isFilterOnly = b.placement === 'filter';
    const ch = b.chapters?.length ? ` • Глав: ${b.chapters.length}` : '';
    item.innerHTML = `<div><b>${b.title}</b><br><small style="color:#9ca3af">${b.author} • ${b.genre}${ch}</small></div>`;

    const btns = document.createElement('div');
    btns.style.cssText = 'display:flex;gap:6px;flex-shrink:0;';

    const placeBtn = document.createElement('button');
    placeBtn.className = 'ch-mini-btn';
    placeBtn.textContent = isFilterOnly ? '⚙️ В фильтре' : '🏠 На главной';
    placeBtn.title = 'Нажми, чтобы переключить показ на главной';
    placeBtn.onclick = () => toggleBookPlacement(i);

    const del = document.createElement('button');
    del.className = 'btn btn-red';
    del.textContent = 'Удалить';
    del.onclick = () => deleteBook(i);

    btns.append(placeBtn, del);
    item.appendChild(btns);
    box.appendChild(item);
  });
}

async function toggleBookPlacement(index) {
  const book = booksData[index];
  const status = $('statusMsg');
  status.textContent = 'Меняем раздел...';
  try {
    const latest = await fetchBooksCatalog();
    booksData = latest.books;
    const target = booksData.find(b => String(b.id) === String(book.id));
    if (target) {
      target.placement = target.placement === 'filter' ? 'home' : 'filter';
      fileSha = await saveBooksCatalog(booksData, latest.sha, `Размещение: ${target.title}`);
      renderList();
      status.textContent = target.placement === 'filter'
        ? `⚙️ «${target.title}» убрана с главной (доступна в фильтре)`
        : `🏠 «${target.title}» возвращена на главную`;
    }
  } catch (e) {
    status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`;
  }
}

async function addBook() {
  syncChapters();
  const title = $('bTitle').value.trim();
  const author = $('bAuthor').value.trim();
  const genre = $('bGenre').value;
  const description = $('bDesc').value.trim();
  const coverFile = $('bCover').files[0];

  const valid = chaptersList
    .map((c, i) => ({ title: c.title.trim() || `Глава ${i + 1}`, content: c.content.trim() }))
    .filter(c => c.content);

  if (!title || !author || !genre || !valid.length) {
    return alert('Заполни название, автора, жанр и хотя бы одну главу!');
  }

  const btn = $('pubBtn'), status = $('statusMsg');
  btn.disabled = true;
  try {
    const id = Date.now();
    const payload = JSON.stringify({ format: 'libhub-chapters-v1', chapters: valid });
    status.textContent = '1/3 Загружаем главы...';
    const textUrl = await uploadToStorage(`texts/${id}.txt`, b64Encode(payload), `Chapters ${id}`);

    let cover = '';
    if (coverFile) {
      await sleep(400);
      status.textContent = '2/3 Загружаем обложку...';
      cover = await uploadToStorage(`covers/${id}.jpg`, await compressCover(coverFile), `Cover ${id}`);
    }

    await sleep(400);
    status.textContent = '3/3 Обновляем каталог...';
    const latest = await fetchBooksCatalog();
    booksData = latest.books;
    booksData.unshift({
      id,
      title,
      author,
      genre,
      subgenres: [...selectedSubgenres],
      placement: publishPlacement,
      cover,
      description,
      textUrl,
      chapters: valid.map(c => c.title)
    });
    fileSha = await saveBooksCatalog(booksData, latest.sha, `Добавлена книга: ${title}`);

    ['bTitle', 'bAuthor', 'bGenre', 'bDesc', 'bCover', 'bFile'].forEach(el => $(el).value = '');
    clearLoadedFile();
    renderSubgenres();
    setPlacement('home');
    chaptersList = [{ title: 'Глава 1', content: '', collapsed: false }];
    renderChaptersEditor();
    renderList();
    status.textContent = publishPlacement === 'filter'
      ? `✅ Готово! Опубликовано в фильтр/поиск (глав: ${valid.length})`
      : `✅ Готово! Опубликовано на главную (глав: ${valid.length})`;
  } catch (e) {
    status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`;
  } finally {
    btn.disabled = false;
  }
}

async function deleteBook(index) {
  const book = booksData[index];
  if (!confirm(`Удалить «${book.title}»?`)) return;
  const status = $('statusMsg');
  status.textContent = 'Удаляем...';
  try {
    if (book.cover) { await deleteFromStorage(book.cover); await sleep(400); }
    if (book.textUrl) { await deleteFromStorage(book.textUrl); await sleep(400); }
    const latest = await fetchBooksCatalog();
    booksData = latest.books.filter(b => String(b.id) !== String(book.id));
    fileSha = await saveBooksCatalog(booksData, latest.sha, `Удалена книга: ${book.title}`);
    renderList();
    status.textContent = '🗑 Удалено';
  } catch (e) {
    status.innerHTML = `<span style="color:#ef4444;">❌ ${e.message}</span>`;
  }
}
