const bookId = new URLSearchParams(window.location.search).get('id');

function toFastCdnUrl(url) {
  if (!url) return '';
  const rawPrefix = 'https://' + 'raw.' + 'githubusercontent.com' + '/';
  if (!url.startsWith(rawPrefix)) return url;
  const parts = url.slice(rawPrefix.length).split('/');
  if (parts.length < 4) return url;
  const cdnBase = 'https://' + 'cdn.' + 'jsdelivr.net' + '/gh/';
  return cdnBase + parts[0] + '/' + parts[1] + '@' + parts[2] + '/' + parts.slice(3).join('/');
}

async function loadBook() {
  const wrap = document.getElementById('bookPage');
  try {
    const cacheBucket = Math.floor(Date.now() / 180000);
    const res = await fetch('books.json?v=' + cacheBucket);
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

  const isAdult = book.ageRating === '18+';
  const layout = document.createElement('div');
  layout.className = 'bp-layout';

  // Обложка через быстрый CDN
  const cover = document.createElement('div');
  cover.className = 'bp-cover';
  if (book.cover) {
    const img = document.createElement('img');
    img.src = toFastCdnUrl(book.cover);
    img.alt = book.title;
    img.decoding = 'async';
    img.onerror = () => {
      if (img.src !== book.cover) img.src = book.cover;
    };
    cover.appendChild(img);
  } else {
    cover.textContent = book.title;
  }

  // Блок информации
  const info = document.createElement('div');
  info.className = 'bp-info';

  const title = document.createElement('div');
  title.className = 'bp-title';
  title.textContent = book.title;

  const author = document.createElement('div');
  author.className = 'bp-author';
  author.textContent = book.author || '';

  info.append(title, author);

  // Жанр + возрастная плашка
  if (book.genre || book.ageRating) {
    const metaRow = document.createElement('div');
    metaRow.style.cssText = 'display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:8px;margin-bottom:14px;';

    if (book.genre) {
      const genre = document.createElement('div');
      genre.className = 'bp-genre';
      genre.style.marginBottom = '0';
      genre.textContent = book.genre;
      metaRow.appendChild(genre);
    }

    if (book.ageRating) {
      const ageBadge = document.createElement('div');
      ageBadge.textContent = isAdult ? '🔞 18+' : book.ageRating;
      ageBadge.style.cssText = isAdult
        ? 'display:inline-block;font-size:11px;letter-spacing:0.8px;font-weight:800;color:#fff;background:#dc2626;padding:7px 14px;border-radius:50px;box-shadow:0 4px 14px rgba(220,38,38,0.4);'
        : 'display:inline-block;font-size:11px;letter-spacing:0.8px;font-weight:800;color:#cbd5e1;background:rgba(255,255,255,0.08);border:1px solid rgba(255,255,255,0.15);padding:6px 14px;border-radius:50px;';
      metaRow.appendChild(ageBadge);
    }

    info.appendChild(metaRow);
  }

  // Поджанры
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

  // Сворачиваемое описание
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

    desc.append(descText, toggleBtn);
    info.appendChild(desc);

    requestAnimationFrame(() => {
      if (descText.scrollHeight > descText.clientHeight) {
        toggleBtn.style.display = 'inline-flex';
      }
    });
  }

  // Прогресс и главная кнопка чтения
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
    bindAgeProtectedLink(resumeBtn, isAdult);
    info.appendChild(resumeBtn);
  } else {
    const btn = document.createElement('a');
    btn.className = 'bp-read-btn';
    btn.href = 'index.html?book=' + book.id;
    btn.textContent = '📖 Читать онлайн';
    bindAgeProtectedLink(btn, isAdult);
    info.appendChild(btn);
  }

  // Кнопка «Моя библиотека»
  const libBtn = document.createElement('button');
  libBtn.type = 'button';
  const updateLibBtnStyle = (added) => {
    libBtn.textContent = added ? '✅ В моей библиотеке' : '➕ Добавить в библиотеку';
    libBtn.style.cssText = added
      ? 'display:block;width:100%;margin-top:10px;padding:12px 16px;border-radius:12px;border:1px solid #3b82f6;background:rgba(59,130,246,0.16);color:#60a5fa;font-weight:700;font-size:15px;cursor:pointer;text-align:center;'
      : 'display:block;width:100%;margin-top:10px;padding:12px 16px;border-radius:12px;border:1px solid #334155;background:#1e293b;color:#f8fafc;font-weight:700;font-size:15px;cursor:pointer;text-align:center;';
  };
  updateLibBtnStyle(isBookInLibrary(book.id));
  libBtn.onclick = () => updateLibBtnStyle(toggleBookInLibrary(book.id));
  info.appendChild(libBtn);

  // Панель быстрой модерации (видна только при наличии токена админа)
  if (typeof renderBookModeratorPanel === 'function') {
    renderBookModeratorPanel(info, book, (updatedBook) => renderBook(updatedBook));
  }

  // Компактное оглавление
  if (book.chapters && book.chapters.length > 1) {
    renderBookToc(info, book, saved, isAdult);
  }

  layout.append(cover, info);
  wrap.appendChild(layout);
}

function createChapterLink(book, chTitle, idx, isCurrent, isAdult) {
  const link = document.createElement('a');
  link.href = `index.html?book=${book.id}&ch=${idx}`;
  link.textContent = `${idx + 1}. ${chTitle}${isCurrent ? '  •  📍 Вы здесь' : ''}`;
  link.style.cssText = `padding:9px 12px;background:${isCurrent ? 'rgba(59,130,246,0.16)' : '#1e293b'};border:1px solid ${isCurrent ? '#3b82f6' : '#334155'};border-radius:8px;color:#f8fafc;text-decoration:none;font-size:14px;`;
  bindAgeProtectedLink(link, isAdult);
  return link;
}

function renderBookToc(container, book, saved, isAdult) {
  const tocBox = document.createElement('div');
  tocBox.style.cssText = 'margin-top:22px;padding-top:16px;border-top:1px solid #334155;';

  const tocTitle = document.createElement('div');
  tocTitle.style.cssText = 'font-weight:700;font-size:15px;margin-bottom:10px;';
  tocTitle.textContent = `📑 Оглавление (${book.chapters.length})`;
  tocBox.appendChild(tocTitle);

  const list = document.createElement('div');
  list.style.cssText = 'display:flex;flex-direction:column;gap:6px;';

  const MAX_VISIBLE = 5;
  const totalChapters = book.chapters.length;
  let hasHidden = false;

  const renderTocItems = (expanded) => {
    list.innerHTML = '';
    const fragment = document.createDocumentFragment();
    book.chapters.forEach((chTitle, idx) => {
      const isCurrent = saved && saved.chapterIdx === idx;
      if (!expanded && totalChapters > MAX_VISIBLE && idx >= MAX_VISIBLE && !isCurrent) {
        hasHidden = true;
        return;
      }
      fragment.appendChild(createChapterLink(book, chTitle, idx, isCurrent, isAdult));
    });
    list.appendChild(fragment);
  };

  renderTocItems(false);
  tocBox.appendChild(list);

  if (hasHidden) {
    const tocToggleBtn = document.createElement('button');
    tocToggleBtn.type = 'button';
    tocToggleBtn.className = 'bp-desc-toggle';
    tocToggleBtn.style.cssText = 'display:inline-flex;margin-top:12px;';
    tocToggleBtn.textContent = `Показать все главы (${totalChapters}) ▾`;

    let isTocExpanded = false;
    tocToggleBtn.addEventListener('click', () => {
      isTocExpanded = !isTocExpanded;
      renderTocItems(isTocExpanded);
      tocToggleBtn.textContent = isTocExpanded ? 'Свернуть оглавление ▴' : `Показать все главы (${totalChapters}) ▾`;
    });

    tocBox.appendChild(tocToggleBtn);
  }

  container.appendChild(tocBox);
}

loadBook();
