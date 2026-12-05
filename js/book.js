const bookId = new URLSearchParams(window.location.search).get('id');

function getSavedBookProgress(id) {
  try {
    return JSON.parse(localStorage.getItem('libhub_progress_' + id) || 'null');
  } catch (e) {
    return null;
  }
}

function getLibraryList() {
  try {
    return JSON.parse(localStorage.getItem('libhub_my_library') || '[]').map(String);
  } catch (e) {
    return [];
  }
}

function isBookInLibrary(id) {
  return getLibraryList().includes(String(id));
}

function toggleBookInLibrary(id) {
  const strId = String(id);
  let list = getLibraryList();
  if (list.includes(strId)) {
    list = list.filter(x => x !== strId);
  } else {
    list.unshift(strId);
  }
  localStorage.setItem('libhub_my_library', JSON.stringify(list));
  return list.includes(strId);
}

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

    const descText = document.createElement('div');
    descText.className = 'bp-desc-text';
    descText.textContent = book.description;

    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'bp-desc-toggle';
    toggleBtn.textContent = 'Читать полностью ▾';

    toggleBtn.addEventListener('click', () => {
      const isExpanded = desc.classList.toggle('expanded');
      toggleBtn.textContent = isExpanded ? 'Свернуть ▴' : 'Читать полностью ▾';
    });

    desc.appendChild(descText);
    desc.appendChild(toggleBtn);
    info.appendChild(desc);

    requestAnimationFrame(() => {
      if (descText.scrollHeight > descText.clientHeight) {
        toggleBtn.style.display = 'inline-flex';
      }
    });
  }

  const saved = getSavedBookProgress(book.id);

  if (saved && saved.percent > 0) {
    const progBox = document.createElement('div');
    progBox.style.cssText = 'margin:14px 0;padding:12px 14px;background:#1e293b;border:1px solid #334155;border-radius:10px;';
    progBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;margin-bottom:8px;color:#e2e8f0;">
        <span>📖 Прочитано: <b>${saved.percent}%</b></span>
        <span style="color:#94a3b8;">${saved.chapterTitle || ''}</span>
      </div>
      <div style="width:100%;height:6px;background:#0f172a;border-radius:999px;overflow:hidden;">
        <div style="width:${saved.percent}%;height:100%;background:linear-gradient(90deg,#3b82f6,#60a5fa);border-radius:999px;"></div>
      </div>
    `;
    info.appendChild(progBox);

    const resumeBtn = document.createElement('a');
    resumeBtn.className = 'bp-read-btn';
    resumeBtn.href = `index.html?book=${book.id}&resume=1`;
    resumeBtn.textContent = `▶️ Продолжить (${saved.percent}%)`;
    info.appendChild(resumeBtn);
  } else {
    const btn = document.createElement('a');
    btn.className = 'bp-read-btn';
    btn.href = 'index.html?book=' + book.id;
    btn.textContent = '📖 Читать онлайн';
    info.appendChild(btn);
  }

  // Кнопка добавления / удаления из «Моей библиотеки»
  const libBtn = document.createElement('button');
  libBtn.type = 'button';
  const updateLibBtnStyle = (added) => {
    libBtn.textContent = added ? '✅ В моей библиотеке' : '➕ Добавить в библиотеку';
    libBtn.style.cssText = added
      ? 'display:block;width:100%;margin-top:10px;padding:12px 16px;border-radius:12px;border:1px solid #3b82f6;background:rgba(59,130,246,0.16);color:#60a5fa;font-weight:700;font-size:15px;cursor:pointer;text-align:center;'
      : 'display:block;width:100%;margin-top:10px;padding:12px 16px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:15px;cursor:pointer;text-align:center;';
  };
  updateLibBtnStyle(isBookInLibrary(book.id));
  libBtn.onclick = () => {
    const nowAdded = toggleBookInLibrary(book.id);
    updateLibBtnStyle(nowAdded);
  };
  info.appendChild(libBtn);

  // Оглавление со сворачиванием (если глав больше 5)
  if (book.chapters && book.chapters.length > 1) {
    const tocBox = document.createElement('div');
    tocBox.style.marginTop = '22px';
    tocBox.style.paddingTop = '16px';
    tocBox.style.borderTop = '1px solid #334155';

    const tocTitle = document.createElement('div');
    tocTitle.style.fontWeight = '700';
    tocTitle.style.fontSize = '15px';
    tocTitle.style.marginBottom = '10px';
    tocTitle.textContent = `📑 Оглавление (${book.chapters.length})`;
    tocBox.appendChild(tocTitle);

    const list = document.createElement('div');
    list.style.display = 'flex';
    list.style.flexDirection = 'column';
    list.style.gap = '6px';

    const MAX_VISIBLE = 5;
    const totalChapters = book.chapters.length;
    const hiddenLinks = [];

    book.chapters.forEach((chTitle, idx) => {
      const isCurrent = saved && saved.chapterIdx === idx;
      const link = document.createElement('a');
      link.href = `index.html?book=${book.id}&ch=${idx}`;
      link.textContent = `${idx + 1}. ${chTitle}${isCurrent ? '  •  📍 Вы здесь' : ''}`;
      link.style.padding = '9px 12px';
      link.style.background = isCurrent ? 'rgba(59,130,246,0.16)' : '#1e293b';
      link.style.border = isCurrent ? '1px solid #3b82f6' : '1px solid #334155';
      link.style.borderRadius = '8px';
      link.style.color = '#f8fafc';
      link.style.textDecoration = 'none';
      link.style.fontSize = '14px';

      // Скрываем главы после 5-й (кроме той, на которой сейчас читатель)
      if (totalChapters > MAX_VISIBLE && idx >= MAX_VISIBLE && !isCurrent) {
        link.style.display = 'none';
        hiddenLinks.push(link);
      }

      list.appendChild(link);
    });

    tocBox.appendChild(list);

    if (hiddenLinks.length > 0) {
      const tocToggleBtn = document.createElement('button');
      tocToggleBtn.type = 'button';
      tocToggleBtn.className = 'bp-desc-toggle';
      tocToggleBtn.style.display = 'inline-flex';
      tocToggleBtn.style.marginTop = '12px';
      tocToggleBtn.textContent = `Показать все главы (${totalChapters}) ▾`;

      let isTocExpanded = false;
      tocToggleBtn.addEventListener('click', () => {
        isTocExpanded = !isTocExpanded;
        hiddenLinks.forEach(item => {
          item.style.display = isTocExpanded ? 'block' : 'none';
        });
        tocToggleBtn.textContent = isTocExpanded
          ? 'Свернуть оглавление ▴'
          : `Показать все главы (${totalChapters}) ▾`;
      });

      tocBox.appendChild(tocToggleBtn);
    }

    info.appendChild(tocBox);
  }

  layout.appendChild(cover);
  layout.appendChild(info);
  wrap.appendChild(layout);
}

loadBook();
