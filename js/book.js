const bookId = new URLSearchParams(window.location.search).get('id');

function getSavedBookProgress(id) {
  try {
    return JSON.parse(localStorage.getItem('libhub_progress_' + id) || 'null');
  } catch (e) {
    return null;
  }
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
    desc.textContent = book.description;
    info.appendChild(desc);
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
      list.appendChild(link);
    });

    tocBox.appendChild(list);
    info.appendChild(tocBox);
  }

  layout.appendChild(cover);
  layout.appendChild(info);
  wrap.appendChild(layout);
}

loadBook();
